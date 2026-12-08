// No legacy tree is written. Published models are the already decoded, pinned source meshes.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), evidence = JSON.parse(await fs.readFile(path.join(root, "scripts/fixtures/zombiekiller-sources.json"), "utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
for (const asset of evidence.assets) {
  let bytes = await fs.readFile(path.join(root, "public", asset.url));
  if (asset.hashEncoding === "git-lf") bytes = Buffer.from(bytes.toString("utf8").replace(/\r\n/g, "\n"));
  if (bytes.length !== asset.bytes || hash(bytes) !== asset.sha256) throw Error("Source asset drift: " + asset.url);
}
if (process.argv.includes("--audit-source")) {
  const sourceRoot = process.env.GRAPHYSX_ARCHIVE_ROOT ?? "C:/Users/Yanik/codes/GraphysX";
  for (const source of evidence.sourceFiles) {
    const bytes = await fs.readFile(path.join(sourceRoot, source.path));
    if (bytes.length !== source.bytes || hash(bytes) !== source.sha256) throw Error("Source drift: " + source.path);
  }
}
const payload = {
  schema: "graphysx.archive-zombiekiller/v1",
  sourceFiles: evidence.sourceFiles, assets: evidence.assets, counts: { humans: 14, zombies: 10 },
  models: [
    { id: "archive-suzanne2-super-cage", url: "/assets/ports/archive-suzanne2-super-cage.json", fidelity: "faithful decoded SuperCage.x geometry; playable scale adapted" },
    { id: "archive-ballfire", url: "/assets/ports/archive-ballfire.json", fidelity: "source TVM aim mesh with original FireArrow800 texture; C++ used a generated sphere" },
  ],
  faithful: {
    cpp: "ZombieKiller rolling controller, separate aim sphere, SuperCage.x, FireArrow800.jpg, metal13.jpg bullets, wandering blue Human spheres, flame billboard references, ground-only jump and B key",
    cppValues: { cageScale: .3, innerSphereScale: .225, humanCount: 10, humanDirectionFrames: 20, humanTurnDegrees: 40, bulletRadius: .15, bulletMass: 1, bulletInitialForce: 500, bulletLifetimeFrames: 1000, flameFrames: 50, flameFps: 15 },
    previousWeb: "zombie-hunt 28x28 arena, four walls, three crypts, 14 humans / 10 zombies, nearest-target pursuit, infection at .85 after 3 s, 3.4 / 4.6 forces, 26 m/s shots",
  },
  adapted: {
    composition: "Native ZombieKiller is a player controller used in race scenes. No standalone native zombie arena or completed native Zombie AI is evidenced. Arena and hunt rules come from the first web revival.",
    actors: "Spheres follow the native Human visual vocabulary; green infection rings, deterministic separated starts, floor guides, plain night background and readable lighting are new. The prior-web arena used clearnight. Previous web humanoids were procedural, not native character assets.",
    physics: "Rapier torque, player radius .88 and mass 1.7, contact jump impulse 8, AI speed cap 3.4. These are playable web tuning, not Newton/TV3D equivalence.",
    combat: "Only infected actors can be squashed; distance includes height. Swept shots avoid missed contacts; physical obstacles block projectiles. Shot height and lift are adapted to the native spherical targets. Shot expiry is the previous web 1 s, not the C++ 1000 update frames. No invented 75 s deadline.",
    fire: "Current campfire emitter is from the decoded TVPJ library, not the missing 50-frame native flame cycle.",
    persistence: "Scene-native rules.hunt, role/defeat tags, editable actors, Studio handoff, save/cold reopen, and replay controls are current platform integration.",
  },
  remaining: [
    "Locate the exact Flames/256X256/50 frames/fire1_ 01.png through fire1_ 50.png bundle; references alone do not recover its pixels.",
    "Zombie.cpp in both inspected native forks is a stub. Earlier web pursuit/infection must not be described as recovered completed native AI.",
    "Native Newton/TV3D timing and force units are not reproduced bit-for-bit by the current Rapier solver.",
  ],
};
const output = path.join(root, "public/assets/ports/archive-zombiekiller.json"), text = JSON.stringify(payload, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if ((await fs.readFile(output, "utf8")).replace(/\r\n/g, "\n") !== text) throw Error("ZombieKiller manifest is stale; run node scripts/vendor-zombiekiller.mjs");
} else await fs.writeFile(output, text);
const recovery = JSON.parse(await fs.readFile(path.join(root, "src/content/arduino-native.json"), "utf8"));
const flame = recovery.flame;
const atlas = await fs.readFile(path.join(root, "public", flame.atlas.url));
if (atlas.length !== flame.atlas.bytes || hash(atlas) !== flame.atlas.sha256) throw Error("Recovered flame atlas drift");
const current = {
  ...payload,
  assets: [...payload.assets, flame.atlas],
  flame: { revision: recovery.revision, ...flame },
  adapted: { ...payload.adapted, fire: "Lossless 256x256 frames from the native 50-image cycle are packed into one atlas, played at the source 15 fps on a facing billboard. The standalone Web hunt shares the recovered flame across roles and keeps its own indicator rings and scale." },
  remaining: payload.remaining.filter(item => !item.startsWith("Locate the exact Flames")),
};
const currentPath = path.join(root, "public/assets/ports/archive-zombiekiller-v2.json");
const currentText = JSON.stringify(current, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if ((await fs.readFile(currentPath, "utf8")).replace(/\r\n/g, "\n") !== currentText) throw Error("ZombieKiller v2 manifest is stale");
} else await fs.writeFile(currentPath, currentText);
console.log(`PASS ZombieKiller provenance: ${evidence.sourceFiles.length} source pins, ${evidence.assets.length} exact assets${process.argv.includes("--audit-source") ? ", native archive rechecked read-only" : ""}`);
