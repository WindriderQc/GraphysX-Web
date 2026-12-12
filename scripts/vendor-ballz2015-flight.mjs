import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const hostPath = "Archive/bckup/BallZ2015.bckup/MainForm.h";
const scenePath = "Archive/bckup/BallZ2015.bckup/3DScenes.cpp";
const splinePath = "Archive/bckup/BallZ2015.bckup/SplineFollow.h";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const read = file => fs.readFile(path.join(root, file));
const json = async file => JSON.parse(await read(file));
const canonicalBytes = async file => Buffer.from((await read(file)).toString().replace(/\r\n/g, "\n"));
const archiveOption = process.argv.find(arg => arg.startsWith("--archive="));
const stockRoomOption = process.argv.find(arg => arg.startsWith("--stockroom="));
const check = process.argv.includes("--check");
const fixture = "scripts/fixtures/prototypes/ballz2015-host.json";
assert.equal(Boolean(archiveOption), Boolean(stockRoomOption), "Supply both source directories");

let host = await json(fixture).catch(error => {
  if (error.code !== "ENOENT") throw error;
  return null;
});
if (archiveOption && stockRoomOption) {
  const archive = archiveOption.slice("--archive=".length);
  const stockRoom = stockRoomOption.slice("--stockroom=".length);
  const sourceFiles = [];
  const source = async (base, file, rootName) => {
    const bytes = await fs.readFile(path.join(base, file));
    sourceFiles.push({ path: file, root: rootName, bytes: bytes.length, sha256: hash(bytes) });
    return bytes.toString("latin1");
  };
  const mainForm = await source(archive, hostPath, "archive");
  const scene = await source(archive, scenePath, "archive");
  const follower = await source(archive, splinePath, "archive");
  const xml = await source(stockRoom, "Suzanne1.xml", "stockroom");
  await source(stockRoom, "Airplane/Airplane.x", "stockroom");
  assert.match(mainForm, /Builder->Deserialized\("[^"]*Suzanne1\.xml"\);[^]*?Builder->BuildScene\([^)]*\);\s*Tools3D->m_Realisateur->GetActiveScene\(\)->AddInteractions\(\);/);
  assert.match(scene, /Find3DObjectWithName\("Airplane"\)/);
  assert.match(scene, /clPlanePATH->SetSpeed\(4\);/);
  assert.match(follower, /SetPathSpeed\(speed,\s*true\)/);
  assert.match(xml, /<Obj3D[^>]+Name="Airplane"[^>]*>[^]*?<PathToMesh>[^<]*Airplane\.x<\/PathToMesh>/);
  const verified = {
    revision: "f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25",
    bootstrap: "MainForm loads StockRoom/Suzanne1.xml and calls AddInteractions after BuildScene.",
    binding: "AddInteractions finds Airplane by name. Suzanne1.xml selects StockRoom/Airplane/Airplane.x.",
    sourceFiles,
  };
  if (check) assert.deepEqual(host, verified);
  else {
    host = verified;
    await fs.writeFile(path.join(root, fixture), JSON.stringify(host, null, 2) + "\n");
  }
}
assert.ok(host, "Missing the pinned BallZ2015 host evidence");
const source = await json("public/assets/ports/archive-prototypes.json");
const planeUrl = "/assets/ports/archive-suzanne2-airplane.json";
const planeBytes = await canonicalBytes("public" + planeUrl);
const plane = JSON.parse(planeBytes);
const motionBytes = await canonicalBytes("scripts/fixtures/suzanne-airplane/tv3d-motion.json");
const motion = JSON.parse(motionBytes);
const flightBytes = await canonicalBytes("scripts/fixtures/prototypes/ballz2015-motion.json");
const flight = JSON.parse(flightBytes);
assert.deepEqual(flight.library, motion.library);
assert.equal(flight.splineSha256, source.sourceFiles.find(file => file.path.endsWith("/Spline.xml")).sha256);
assert.equal(flight.nominalUnitsPerSecond, source.spline.speed);
const level1Material = await json("scripts/fixtures/prototypes/level1-texture.json");
assert.equal(level1Material.sourceSha256, source.level1.sourceSha256);
assert.deepEqual(level1Material.slots.map(slot => [slot.name, slot.typeCode, slot.hasImage, slot.useNodes, slot.hasNodeTree]),
  [["Tex", 0, false, false, false]]);
const planeSource = host.sourceFiles.find(file => file.path === "Airplane/Airplane.x");
assert.equal(plane.provenance.sourceSha256, planeSource.sha256);
assert.equal(plane.vertexCount, 29298);
const [cx, cy, cz] = plane.bounds.min.map((minimum, axis) => (minimum + plane.bounds.max[axis]) / 2);
const result = {
  ...source, schema: "graphysx.archive-prototypes/v2",
  assets: [
    ...source.assets.filter(asset => asset.url !== source.models.plane.url),
    { url: planeUrl, bytes: planeBytes.length, sha256: hash(planeBytes), hashEncoding: "git-lf" },
  ],
  models: {
    ...source.models,
    plane: { id: "archive-suzanne2-airplane", url: planeUrl },
  },
  level1: { ...source.level1, material: level1Material },
  spline: {
    ...source.spline, activation: host.bootstrap, planeBinding: host.binding,
    lookAheadNodes: motion.path.nodeLookAhead, tension: motion.path.tension,
    planeFitSize: Math.max(...plane.bounds.size), planeOffset: [-cx, cy, cz],
  },
  host,
  motionReference: {
    sha256: hash(flightBytes), algorithmSha256: hash(motionBytes),
    library: motion.library, path: motion.path,
    seventhPointSeconds: flight.seventhPointSeconds, firstReturnSeconds: flight.firstReturnSeconds,
    note: "The TV3D spline algorithm was first measured on the StockRoom path. A separate TV3D mesh probe measured the original BallZ2015 XML at speed 4.",
  },
  adapted: [
    source.adapted[0],
    "FBX opacity zero is repaired using native alpha one. The Blender Tex slot has type NONE, no image and no nodes. Current two-sided Phong rendering and fill lighting adapt Blender Internal. The source camera pose and 35mm lens intent are retained.",
    "The archived X uses native +Z forward. The child's half-turn compensates for the X asset loader's Z reflection, and the child offset restores the native pivot. The guide uses the TV3D forward chord on the BallZ2015 nodes.",
    source.adapted[3],
  ],
  remaining: [source.remaining[0], "Blender Internal pixel parity remains open.", "The web visit adapts the historical camera and leaves Newton mesh-controlled coupling outside the replay."],
};
const output = "public/assets/ports/archive-prototypes-v2.json";
const bytes = JSON.stringify(result) + "\n";
if (check) assert.ok((await canonicalBytes(output)).equals(Buffer.from(bytes)), "Regenerate " + output);
else await fs.writeFile(path.join(root, output), bytes);
console.log("PASS BallZ2015 bootstrap, exact X model binding and TV3D follower data");
