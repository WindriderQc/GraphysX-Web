import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeDds } from "../src/dds-decode.ts";
import { encodeRgbaPng } from "./vendor-emitter-animation.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = JSON.parse(await readFile(new URL("../server/ballz2015-host.json", import.meta.url), "utf8"));
const option = process.argv.find(arg => arg.startsWith("--archive="));
const archive = path.join(option?.slice("--archive=".length) ?? "C:/Users/Yanik/codes/GraphysX", source.archive);
const check = process.argv.includes("--check");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const publicFile = url => path.join(root, "public", url);

async function archiveFile(name, sha) {
  const bytes = await readFile(path.join(archive, name));
  assert.equal(sha256(bytes), sha, name);
  return bytes;
}

const nativeSources = new Map();
for (const [name, sha] of source.sources) nativeSources.set(name, (await archiveFile(name, sha)).toString("latin1"));
for (const texture of source.reusedTextures) {
  await archiveFile(texture.path, texture.sha256);
  assert.equal(sha256(await readFile(publicFile(texture.url))), texture.sha256, texture.url);
}
const cubeDiffuse = source.props.shader.diffuse;
const archivedLogo = source.reusedTextures.find(texture => texture.id === cubeDiffuse.sourceId);
assert.ok(archivedLogo, "Missing archived ShadedCube diffuse source");
// Decode the original top mip to PNG so both maps use the same upload orientation on the Web box.
const dds = await readFile(publicFile(archivedLogo.url));
const { width: logoWidth, height: logoHeight, pixels } = decodeDds(Uint8Array.from(dds).buffer);
const diffusePng = encodeRgbaPng(logoWidth, logoHeight, Buffer.from(pixels));
if (check) assert.deepEqual(await readFile(publicFile(cubeDiffuse.url)), diffusePng, cubeDiffuse.url);
else await writeFile(publicFile(cubeDiffuse.url), diffusePng);

const cubeNormal = source.props.shader.normal;
const originalNormal = await archiveFile(cubeNormal.path, cubeNormal.sha256);
if (check) {
  assert.equal(sha256(await readFile(publicFile(cubeNormal.url))), cubeNormal.sha256, cubeNormal.url);
} else {
  await mkdir(path.dirname(publicFile(cubeNormal.url)), { recursive: true });
  await writeFile(publicFile(cubeNormal.url), originalNormal);
}

const { position: [x, y, z], width, height, frames, framesPerSecond, rotationAtCenter } = source.fire;
const sceneCpp = nativeSources.get("3DScenes.cpp");
assert.ok(sceneCpp.includes("LoadTexture(FullPath, FullName, -1, -1, cTV_COLORKEY_BLACK)"), "BallZ2015 flame key colour");
assert.ok(sceneCpp.includes(`CreateTextureCycle(${frames.length}, iFlamesTex, ${framesPerSecond}, "Flames")`), "BallZ2015 flame rate");
assert.ok(sceneCpp.includes(`BILLBOARD, "Flame", NULL, iFlamesTexCycle, cTV_3DVECTOR(${x}, ${y}, ${z}), cTV_3DVECTOR(${width}, ${height}, 0)`), "BallZ2015 flame pose");
assert.match(sceneCpp, /SetBlendingMode\(cTV_BLEND_ALPHA\);\s+clSceneStaff->cl3DObjMgr->VecObjects\.back\(\)->Mesh->SetAlphaTest\(true\);/);
assert.ok(nativeSources.get("3DObject.cpp").includes(
  `CreateBillboard(Texture, Pos.x, Pos.y, Pos.z, Scale.x, Scale.y, name, ${rotationAtCenter})`,
), "BallZ2015 flame pivot");
const half = width / 2;
for (const [index, frame] of frames.entries()) {
  const original = await archiveFile(frame.path, frame.sha256);
  // Preserve the crossed-quad models for Studio documents saved before the sprite port.
  const model = {
    source: source.archive + "/" + frame.path,
    meshes: [{
      name: `BallZ2015 flame ${index + 1}`,
      positions: [-half, 0, 0, half, 0, 0, half, height, 0, -half, height, 0,
        0, 0, half, 0, 0, -half, 0, height, -half, 0, height, half],
      indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1],
      materials: [{ name: "BallZ2015 flame", textureUrl: frame.textureUrl, emissive: [.04, .01, 0] }],
    }],
  };
  const text = JSON.stringify(model) + "\n";
  if (check) {
    assert.equal(sha256(await readFile(publicFile(frame.textureUrl))), frame.sha256, frame.textureUrl);
    assert.equal((await readFile(publicFile(frame.modelUrl), "utf8")).replaceAll("\r\n", "\n"), text, frame.modelUrl);
  } else {
    await mkdir(path.dirname(publicFile(frame.modelUrl)), { recursive: true });
    await writeFile(publicFile(frame.textureUrl), original);
    await writeFile(publicFile(frame.modelUrl), text);
  }
}
console.log(`Verified BallZ2015 host sources, ${source.reusedTextures.length} reused textures, both cube maps and ${frames.length} original flame frames.`);
