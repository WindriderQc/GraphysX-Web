import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Which files under public/ the *product* actually needs, derived from the registries that
// define the editor's vocabulary rather than hand-listed.
//
// public/ is ~120 MB, but the product — the default showroom route, the Scene Editor, and
// everything an agent can reach through `window.__GRAPHYSX__` — only ever requests ~44 MB
// of it. The rest is reachable solely through the legacy archive player at `?host=legacy`
// (milky-way, the ballz worlds, the village, the object library, the dominus galleries…).
// Vite copies public/ verbatim, so every push was shipping ~80 MB of archive to production
// that no production visitor can request.
//
// This module is the manifest. vite.config.ts uses it to copy only these files into dist/
// for a production build; `vite dev` still serves all of public/, so `?host=legacy` keeps
// working locally. Set GRAPHYSX_FULL_ASSETS=1 to build the unpruned 140 MB dist.
//
// The manifest is DERIVED, not maintained by hand: it reads the same registry sources the
// runtime reads. Add a sky, a texture, or a mesh to a registry and it ships automatically.
// Regenerating the asset catalog cannot silently drop a model out of the release.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");

// Every `url: "/assets/..."` / `basePath: "/assets/..."` literal in a registry source.
async function assetLiterals(relSource, key) {
  const src = await readFile(path.join(ROOT, relSource), "utf8");
  const rx = new RegExp(`${key}:\\s*"(/assets/[^"]*)"`, "g");
  return [...src.matchAll(rx)].map((m) => decodeURIComponent(m[1]));
}

/** Every `/assets/...` string literal in a module, whatever key holds it. */
async function anyAssetLiterals(relSource) {
  const src = await readFile(path.join(ROOT, relSource), "utf8");
  return [...src.matchAll(/"(\/assets\/[^"]*)"/g)].map((m) => decodeURIComponent(m[1]));
}

async function filesUnder(relDir) {
  const abs = path.join(PUBLIC, relDir.replace(/^\//, ""));
  const entries = await readdir(abs, { withFileTypes: true });
  return entries.filter((e) => e.isFile()).map((e) => path.posix.join(relDir, e.name));
}

/** A model manifest and the mesh/texture files it makes reachable at runtime. */
export async function modelManifestAssets(publicDir, manifestUrl) {
  const urls = new Set([manifestUrl]);
  const readJson = async (url) => JSON.parse(await readFile(path.join(publicDir, url.replace(/^\//, "")), "utf8"));
  const manifest = await readJson(manifestUrl);
  for (const asset of manifest.assets ?? []) {
    if (typeof asset.url !== "string") throw new Error(`Invalid asset URL in ${manifestUrl}`);
    urls.add(asset.url);
  }
  for (const entry of Object.values(manifest.models ?? {})) {
    if (typeof entry?.url !== "string") throw new Error(`Invalid model URL in ${manifestUrl}`);
    urls.add(entry.url);
    const payload = await readJson(entry.url);
    for (const mesh of payload.meshes ?? []) {
      for (const material of mesh.materials ?? []) {
        if (material.textureUrl) urls.add(decodeURIComponent(material.textureUrl));
      }
    }
  }
  return [...urls];
}

/**
 * The legacy home screen and its Scene Editor card — the surface `scripts/smoke-foundation.mjs`
 * drives — pull a handful of small textures before any archive world is opened. 464 KB total,
 * so they ride along and `?host=legacy` still boots (not *plays*) in a production build.
 * Opening an actual archive world in production will show missing textures; that route is a
 * reference fallback, and the full archive stays available in dev.
 */
const LEGACY_BOOT_ASSETS = [
  "/assets/textures/sun.jpg",
  "/assets/textures/archive/haze.png",
  "/assets/textures/archive/Concrete.jpg",
  "/assets/textures/archive/twoway.jpg",
  "/assets/textures/ball/FireArrow800.jpg",
  "/assets/textures/classic/Alien01_B_diff.bmp",
  "/assets/textures/classic/Alien01_B_normal.bmp",
];

/** Same small input-model package for the main product and isolated XR applications. */
export async function xrAssetManifest() {
  return anyAssetLiterals("src/xr/vr-input.ts");
}

export async function productAssetManifest() {
  const wanted = new Set();
  // Native TV3D library textures are lossless decoded sprites, reachable in the
  // preset player and in every saved native emitter, including Studio documents.
  const nativeParticles = JSON.parse(await readFile(path.join(ROOT, "server/native-particles-v2.json"), "utf8"));
  wanted.add("/assets/ports/native-particles-v1.json");
  wanted.add("/assets/ports/native-particles-v2.json");
  wanted.add("/assets/ports/native-particles-v3.json");
  wanted.add("/assets/ports/native-gameplay-v1.json");
  wanted.add("/assets/ports/native-gameplay-v2.json");
  wanted.add("/assets/ports/native-gameplay-v3.json");
  wanted.add("/assets/ports/native-gameplay-v4.json");
  wanted.add("/assets/ports/native-gameplay-v5.json");
  wanted.add("/assets/ports/native-gameplay-v6.json");
  wanted.add("/assets/ports/archive-zombiekiller.json");
  for (const url of await filesUnder("/assets/ports/arduino-native")) wanted.add(url);
  const arenas = JSON.parse(await readFile(path.join(ROOT, "src/content/arduino-arenas.json"), "utf8"));
  for (const { screenshot } of arenas.levels) wanted.add(screenshot.url);
  for (const texture of nativeParticles.textures) wanted.add(texture.url);
  for (const texture of nativeParticles.reconstructedTextures) wanted.add(texture.url);
  // The XR adapter uses same-origin generic input profiles, never a required model CDN.
  for (const url of await xrAssetManifest()) wanted.add(url);
  // The Nestor VR station page names its sky textures in one file (src/station/station-assets.ts).
  for (const source of ["src/quest3-scene.ts", "src/agent-world-gltf.ts", "src/maison-app.ts", "src/station/station-assets.ts"]) {
    for (const url of await anyAssetLiterals(source)) wanted.add(url);
  }

  // Skies: every set in the vocabulary, all six cube faces. Whole directory rather than
  // guessing face names off `extension`, so a set with an odd file still ships complete.
  for (const basePath of await assetLiterals("src/agent-world-skies.ts", "basePath")) {
    for (const file of await filesUnder(basePath)) wanted.add(file);
  }

  // Curated HDR reflection environments. URLs and license provenance live together in the
  // registry; deriving the release entry here prevents a locally working look from being
  // pruned out of production.
  for (const url of await assetLiterals("src/agent-world-hdris.ts", "url")) wanted.add(url);

  // Curated textures the editor palette offers.
  for (const url of await assetLiterals("src/agent-world-textures.ts", "url")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/selector-water-normals.ts")) wanted.add(url);
  // The archive sound samples `sound` entities reference by id. Until this line they
  // 404'd in production — nothing claimed them, so the manifest pruned all four.
  for (const url of await assetLiterals("src/agent-world-sounds.ts", "url")) wanted.add(url);
  // The BallZ level styles reference their surfaces by raw URL rather than by registry id, so
  // nothing else claims them and the manifest would prune four of the six — shipping levels whose
  // floors and walls 404 in production while looking perfect in dev. Derived from the module so
  // adding a style cannot silently drop its textures.
  for (const url of await anyAssetLiterals("src/classic-level-style.ts")) wanted.add(url);
  // Vendored source text for recovered shader-pack translations. They are fetched by the
  // player-visible labs and smokes, and their URLs live beside translation provenance.
  for (const url of await anyAssetLiterals("src/archive-meshlight-material.ts")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/archive-ppl-material.ts")) wanted.add(url);

  // The connected house loads this manifest even when no custom model is installed.
  // Include its models and their textures too, so adding a GLB works in release builds.
  for (const url of await anyAssetLiterals("src/ecosystem-app.ts")) {
    for (const asset of await modelManifestAssets(PUBLIC, url)) wanted.add(asset);
  }

  // Every mesh in the generated catalog, plus the textures each mesh's materials name.
  // The mesh JSON carries absolute `textureUrl`s, so this cannot drift from the meshes.
  for (const url of await assetLiterals("src/agent-world-asset-catalog.ts", "url")) {
    wanted.add(url);
    if (!url.endsWith(".json")) continue; // Native GLB files are already self-contained.
    const payload = JSON.parse(await readFile(path.join(PUBLIC, url.replace(/^\//, "")), "utf8"));
    for (const mesh of payload.meshes ?? []) {
      for (const material of mesh.materials ?? []) {
        if (material.textureUrl) wanted.add(decodeURIComponent(material.textureUrl));
      }
    }
  }

  // The World 1 mesh assembly: its records live in the generated port manifest rather
  // than the asset catalog (they are a world, not palette vocabulary), so the release
  // manifest scrapes that module the same way it scrapes the level styles.
  for (const url of await anyAssetLiterals("src/archive-world1-manifest.ts")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/world1-native-materials.json")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/world1-assembly.json")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/blender-gate-studies.json")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/stockroom-scenes.json")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/ballz2015-actors.json")) wanted.add(url);
  // Complete TVA rigs load only on the CubZ route; their source data is not JS boot code.
  for (const url of await anyAssetLiterals("src/cubz-menu-scene.ts")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/cubx-atmel-scene.ts")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/device-lab-scene.ts")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/atmel-io-controls-source.json")) wanted.add(url);
  for (const url of await anyAssetLiterals("src/content/ballz2015-stockroom.json")) {
    for (const asset of await modelManifestAssets(PUBLIC, url)) wanted.add(asset);
  }
  wanted.add("/assets/ports/archive-xml-worlds.json");
  wanted.add("/assets/ports/archive-ballz-tracks.json");
  wanted.add("/assets/ports/archive-ballz-tracks-v2.json");
  // Older selector clients still request v2 from the public asset namespace.
  wanted.add("/assets/ports/archive-selectors-v2.json");
  const ballz2015Host = JSON.parse(await readFile(path.join(ROOT, "server/ballz2015-host.json"), "utf8"));
  for (const frame of ballz2015Host.fire.frames) {
    wanted.add(frame.modelUrl);
    wanted.add(frame.textureUrl);
  }
  for (const source of ["src/archive-playground-scene.ts", "src/archive-dominus-scene.ts", "src/archive-ballz-tracks-scene.ts", "src/archive-xml-worlds-scene.ts", "src/ballz18-scene.ts", "src/zombiekiller-scene.ts", "src/archive-selectors-source.ts", "src/archive-prototypes-source.ts"]) {
    for (const url of await anyAssetLiterals(source)) {
      if (url.endsWith(".json")) for (const asset of await modelManifestAssets(PUBLIC, url)) wanted.add(asset);
      else wanted.add(url);
    }
  }
  // Native Impreza model payloads, their original textures and both source heightfields.
  // Existing browser builds still request the first published manifest URL.
  wanted.add("/assets/ports/impreza/manifest.json");
  for (const url of await anyAssetLiterals("src/impreza-source.ts")) {
    for (const asset of await modelManifestAssets(PUBLIC, url)) wanted.add(asset);
  }

  // The front-door galleries are generated release assets rather than runtime vocabulary.
  // Claim the whole generated directory so `npm run assets:shelf-thumbnails` can add or
  // refresh a scene without a second hand-maintained filename list.
  for (const url of await filesUnder("/assets/shelf-thumbnails")) wanted.add(url);

  for (const url of LEGACY_BOOT_ASSETS) wanted.add(url);

  // KidX's document covers are small product assets; original PDFs stay in the local library.
  const documents = JSON.parse(await readFile(path.join(ROOT, "src/kidx-document-catalog.json"), "utf8"));
  for (const document of documents) wanted.add(document.coverUrl);
  for (const model of ["track3r", "spike3r"]) {
    const build = JSON.parse(await readFile(path.join(ROOT, `src/kidx-${model}-build.json`), "utf8"));
    for (const step of build.steps) {
      wanted.add(step.url);
      for (const piece of step.pieces) if (piece.url) wanted.add(piece.url);
    }
    wanted.add(`/assets/kidx/builds/${model}/credits.json`);
  }

  // Fail loudly rather than shipping a release with a hole in the vocabulary.
  const missing = [];
  let bytes = 0;
  for (const url of wanted) {
    try {
      bytes += (await stat(path.join(PUBLIC, url.replace(/^\//, "")))).size;
    } catch {
      missing.push(url);
    }
  }
  if (missing.length) {
    throw new Error(`product asset manifest references ${missing.length} missing file(s):\n  ${missing.join("\n  ")}`);
  }

  return { files: [...wanted].sort(), bytes };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("product-assets.mjs")) {
  const { files, bytes } = await productAssetManifest();
  console.log(`${files.length} files, ${(bytes / 1048576).toFixed(1)} MB`);
  if (process.argv.includes("--list")) for (const f of files) console.log(f);
}
