import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const archive = option("archive", "C:/Users/Yanik/codes/GraphysX");
const stockroom = option("stockroom", "E:/Media/Datalake/StockRoom");
const pickup = JSON.parse(readFileSync(new URL("../server/ballz2015-pickup.json", import.meta.url), "utf8"));
const course = JSON.parse(readFileSync(new URL("../server/ballz2015-course.json", import.meta.url), "utf8"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

for (const pin of [pickup.source, ...pickup.bindings, pickup.texture]) {
  assert.equal(digest(readFileSync(path.join(archive, pin.path))), pin.sha256, pin.path);
}
assert.equal(digest(readFileSync(path.join(stockroom, pickup.sound.path))), pickup.sound.sha256);
assert.equal(digest(readFileSync(new URL("../public/assets/audio/ballz2015/coin.wav", import.meta.url))), pickup.sound.sha256);
assert.equal(digest(readFileSync(new URL("../public/assets/textures/suzanne1/particle.dds", import.meta.url))), pickup.texture.sha256);
assert.equal(digest(readFileSync(new URL("../public" + pickup.texture.url, import.meta.url))), pickup.texture.pngSha256);

const { arena, arrow } = course;
for (const [file, sha256] of [...course.sources, [arena.path, arena.sha256], [arena.texture.path, arena.texture.sha256], [arrow.path, arrow.sha256]]) {
  assert.equal(digest(readFileSync(path.join(archive, course.archive, file))), sha256, file);
}
assert.equal(digest(readFileSync(path.join(stockroom, course.activeXml.path))), course.activeXml.sha256);
for (const { url, sha256 } of [arrow, arena.texture]) {
  assert.equal(digest(readFileSync(new URL("../public" + url, import.meta.url))), sha256);
}
const surface = readFileSync(new URL("../public" + arena.url, import.meta.url));
assert.equal(digest(surface), arena.portableSha256);
assert.equal(JSON.parse(surface).sourceSha256, arena.sha256);
const backup = "Archive/bckup/BallZ2015.bckup/Media";
const cases = [
  { id: "ballz2015", file: `${backup}/Suzanne1.obj`, root: archive, sha256: "79bbed2a175ee6e56e5e54eb12d21ab1bd7c23d8a22aa10e580bbfa3aef74f38", count: 12 },
  { id: "stockroom", file: "Anneaux.xml", root: stockroom, sha256: "bdb2fb40828462db42cb8fe1aaf2bafb84bc78e01e5ee61000ab28e45ba16bc8", count: 3 },
  { id: "draft", file: `${backup}/Anneaux.xml`, root: archive, sha256: "4211777da68fd841e1a97729cfbbeff3522b453d13cf012227a1c89e3a10197c", count: 60 },
];

const sources = cases.map(({ id, file, root, sha256, count }) => {
  const bytes = readFileSync(path.join(root, file));
  assert.equal(digest(bytes), sha256, file);
  // The modified tinyobj loader reads raw v positions, including line-only objects.
  // The XML loader walks every child in order, including coincident records.
  const pattern = file.endsWith(".obj") ? /^v (\S+) (\S+) (\S+)$/gm : /<point x="([^"]+)" y="([^"]+)" z="([^"]+)"\s*\/>/g;
  const points = [...bytes.toString().matchAll(pattern)].map(([, x, y, z]) => [Number(x), Number(y), Number(z)]);
  assert.equal(points.length, count, file);
  assert.ok(points.flat().every(Number.isFinite), file);
  return { id, file, sha256, points };
});

const output = new URL("../src/content/ballz-ring-field.json", import.meta.url);
const generated = JSON.stringify(sources, null, 2) + "\n";
if (process.argv.includes("--check")) assert.equal(readFileSync(output, "utf8").replaceAll("\r\n", "\n"), generated);
else writeFileSync(output, generated);
console.log("Verified 12 OBJ positions, 63 XML positions, pickup media, course sources and Suzanne mesh.");
