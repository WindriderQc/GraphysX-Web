// Extend the published track catalog without changing either immutable predecessor.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const archive = process.argv.find(argument => argument.startsWith("--archive="))?.slice(10) ?? "C:/Users/Yanik/codes/GraphysX";
const check = process.argv.includes("--check");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const ports = path.join(root, "public/assets/ports");
const predecessor = await fs.readFile(path.join(ports, "archive-ballz-tracks-v2.json"));
const previousSha256 = "7c10cbf95d8b740976c6bc7733d4fa8af2582b06cb99a21bf34d8f96f5f4a5ac";
assert.equal(sha(predecessor), previousSha256);
const old = JSON.parse(predecessor);

const code = [...old.source.code];
for (const receipt of code) assert.equal(sha(await fs.readFile(path.join(archive, receipt.path))), receipt.sha256, receipt.path);
for (const relative of ["AtmelCubx/AtmelCubx/Anneau.cpp", "AtmelCubx/AtmelCubx/Input.cpp", "AtmelCubx/AtmelCubx/Simulation.cpp", "Archive/GNet/Deps/Include/TV3D65/CTVMesh.h"]) {
  code.push({ path: relative, sha256: sha(await fs.readFile(path.join(archive, relative))) });
}
const sourceText = relative => fs.readFile(path.join(archive, relative), "latin1");
const [level, rings, area, header] = await Promise.all([
  sourceText("AtmelCubx/AtmelCubx/Level.cpp"),
  sourceText("AtmelCubx/AtmelCubx/Anneau.cpp"),
  sourceText("AtmelCubx/AtmelCubx/Area.cpp"),
  sourceText("Archive/GNet/Deps/Include/TV3D65/CTVMesh.h"),
]);
assert.match(level, /VecPosAnneaux\[i\]\.x\s*=\s*0\s*\+\s*i\*10/);
assert.match(level, /VecPosAnneaux\[i\]\.y\s*=\s*0\s*\+\s*100-i/);
assert.match(level, /VecPosAnneaux\[i\]\.z\s*=\s*0\s*\+\s*i\*10/);
assert.match(rings, /CreateSphere\(20,12,12\)/);
assert.match(rings, /SetColor\(RGBA\(1,1,0,1\),true\)/);
assert.match(header, /CreateSphere\(float fRadius, int iNumSlices = 12, int iNumStacks = 12\)/);
assert.match(area, /ChaseCamera\(pCameraAim,new cTV_3DVECTOR\(0,350,300\),new cTV_3DVECTOR\(0,0,0\),1000,true,-1\)/);

const manifest = {
  ...old,
  schema: "graphysx.archive-ballz-tracks/v3",
  source: { ...old.source, previousSha256, code },
  assembly: { ...old.assembly, rings: { ...old.assembly.rings, step: [10,-1,10], geometry: { type: "sphere", radius: 20, slices: 12, stacks: 12, color: "#ffff00" } } },
  evidence: {
    faithful: [...old.evidence.faithful,
      "Les 100 repères sphériques jaunes d’Atmel gardent leur rayon 20, leur pas (10, −1, 10) et leurs positions dans le même repère que la piste.",
      "Le suivi de bille reprend le décalage fixe (0, 350, 300) de Area.cpp et affiche les trois composantes de vitesse dans le repère source."],
    adapted: [...old.evidence.adapted,
      "Les sphères utilisent la primitive et l’éclairage Web. Le suivi adoucit la caméra et le HUD indique la vitesse en unités source par seconde Web."],
    unestablished: ["Les contrôles BallZ d’origine étaient incomplets : A/W/D accumulaient une impulsion, et seule la branche RotBack (S) l’appliquait. Les 100 repères étaient temporaires, sans collecte ni circuit confirmé.", ...old.evidence.unestablished.slice(1)],
  },
};
const file = path.join(ports, "archive-ballz-tracks-v3.json");
const bytes = Buffer.from(JSON.stringify(manifest));
if (check) assert.deepEqual(await fs.readFile(file), bytes);
else await fs.writeFile(file, bytes);
console.log(JSON.stringify({ check, manifest: path.basename(file), sha256: sha(bytes), sourceFiles: code.length, markers: manifest.assembly.rings.count }));
