export type AgentWorldTextureCategory = "pattern" | "surface" | "nature" | "science" | "imported";

export type AgentWorldTextureDescriptor = {
  id: string;
  label: string;
  url: string;
  category: AgentWorldTextureCategory;
  description: string;
  defaultRepeat: [number, number];
  /** The map's embedded alpha is meaningful even when the material opacity is 1. */
  alpha?: boolean;
  /** Provenance. Curated entries name their archive; runtime imports name their datalake path. */
  source: string;
};

/**
 * Small, curated vocabulary for agent-authored materials. Stable IDs keep world
 * documents readable while the browser-facing URLs remain an implementation detail.
 */
export const GRAPHYSX_AGENT_WORLD_TEXTURES = [
  { id: "ballz2015-fire-arrow", label: "BallZ2015 · FireArrow", url: "/assets/textures/ball/FireArrow800.jpg", category: "surface", description: "Original FireArrow800.JPG on the inner control sphere.", defaultRepeat: [1, 1], source: "Archive/bckup/BallZ2015.bckup/Media/FireArrow800.JPG" },
  { id: "arduino-ring", label: "BallZ · Zorro", url: "/assets/ports/arduino-native/Zorro.png", category: "surface", description: "Original CLRing diffuse texture.", defaultRepeat: [1, 1], source: "StockRoom/Zorro.png" },
  { id: "arduino-ring-normal", label: "BallZ · normale Zorro", url: "/assets/ports/arduino-native/ball_Normal.png", category: "surface", description: "Original CLRing bump texture.", defaultRepeat: [1, 1], source: "StockRoom/ball_Normal.png" },
  { id: "arduino-wood03-normal", label: "BallZ · relief Wood03", url: "/assets/ports/arduino-native/Wood03_normal.bmp", category: "surface", description: "Original normal map for Level 2's Z walls.", defaultRepeat: [1, 1], source: "StockRoom/Texture/Wood/Wood03_normal.bmp" },
  { id: "arduino-metal03-normal-a", label: "BallZ · relief Metal03 A", url: "/assets/ports/arduino-native/Metal03_A_normal.bmp", category: "surface", description: "Optional archived Metal03 variant for Level 3.", defaultRepeat: [1, 1], source: "StockRoom/Texture/Metal/Metal03_A_normal.bmp" },
  { id: "arduino-metal03-normal-b", label: "BallZ · relief Metal03 B", url: "/assets/ports/arduino-native/Metal03_B_normal.bmp", category: "surface", description: "Optional archived Metal03 variant for Level 3.", defaultRepeat: [1, 1], source: "StockRoom/Texture/Metal/Metal03_B_normal.bmp" },
  { id: "arduino-metal03-normal-c", label: "BallZ · relief Metal03 C", url: "/assets/ports/arduino-native/Metal03_C_normal.bmp", category: "surface", description: "Optional archived Metal03 variant for Level 3.", defaultRepeat: [1, 1], source: "StockRoom/Texture/Metal/Metal03_C_normal.bmp" },
  { id: "world1-wood", label: "World1 · bois original", url: "/assets/worlds/world1-materials/wood.jpg", category: "surface", description: "Original wood image referenced by Level3.TVM in World1.", defaultRepeat: [1, 1], source: "StockRoom/wood.jpg" },
  { id: "world1-slide3", label: "World1 · Slide3", url: "/assets/worlds/world1-materials/Slide3.png", category: "surface", description: "Original terrain texture referenced by Level3.TVM in World1.", defaultRepeat: [1, 1], source: "StockRoom/Slide3.png" },
  { id: "arduino-runway", label: "ArduinoGUI · piste", url: "/assets/ports/arduino-native/airportRunway.jpg", category: "surface", description: "Original LandingStrip texture.", defaultRepeat: [1, 1], source: "StockRoom/airportRunway.jpg" },
  { id: "arduino-coke", label: "ArduinoGUI · Coke", url: "/assets/ports/arduino-native/COKE.jpg", category: "surface", description: "Original BallZScreen cylinders texture.", defaultRepeat: [1, 1], source: "StockRoom/COKE.jpg" },
  { id: "selector-ground", label: "Garage C++ · sol d’origine", url: "/assets/selectors/car/ground.jpg", category: "nature", description: "Original CLCarSelectScene ground.jpg; the source repeats it ten by ten.", defaultRepeat: [10, 10], source: "Yanik C++ BCKUP/Media/Models/Ground.jpg" },
  { id: "selector-water-dudv", label: "Garage C++ · texture de distorsion", url: "/assets/selectors/car/distortiontexture.dds", category: "surface", description: "Original uncompressed DDS. The archived TV3D engine used it to generate the signed DUDV map used in the Garage.", defaultRepeat: [16, 16], source: "Yanik C++ BCKUP/Media/Models/distortiontexture.dds" },
  { id: "zombiekiller-metal13", label: "ZombieKiller · projectile", url: "/assets/textures/metal13.jpg", category: "surface", description: "Original metal13.jpg requested by GamePlayScreen::shotBullet.", defaultRepeat: [1, 1], source: "Archive/bckup/BallZ2015.bckup/Media/metal13.jpg" },
  { id: "playground-two-way", label: "Playground · panneau d’origine", url: "/assets/threejs-playground/textures/twoway.jpg", category: "pattern", description: "Byte-identical texture from SBQC 3D Playground.", defaultRepeat: [1, 1], source: "SBQC/public/Projects/3D Playground/textures/twoway.jpg" },
  { id: "playground-earth", label: "Playground · Terre d’origine", url: "/assets/threejs-playground/textures/earth/earth_uv_with_topo.jpg", category: "science", description: "The source uses this same Earth texture for all three named planets.", defaultRepeat: [1, 1], source: "SBQC/public/Projects/3D Playground/textures/earth/earth_uv_with_topo.jpg" },
  {
    id: "cubx-atmel-grass",
    label: "CubX · herbe d’origine",
    url: "/assets/ports/cubx-atmel/textures/grass.bmp",
    category: "nature",
    description: "Original Atmel welcome terrain texture; source repeat is ten by ten.",
    defaultRepeat: [10, 10],
    source: "Yanik C++ BCKUP/Media/Models/grass.bmp"
  },
  {
    id: "kidx-first-drive-mat",
    label: "KidX First Drive Mat",
    url: "/assets/kidx/first-drive-mat.svg",
    category: "science",
    description: "Original robotics work mat with a grid, start marks and a finish label.",
    defaultRepeat: [1, 1],
    source: "KidX original SVG artwork"
  },
  {
    id: "checker",
    label: "Checker",
    url: "/assets/textures/Damier.jpg",
    category: "pattern",
    description: "High-contrast checker for scale, motion, contact, and orientation experiments.",
    defaultRepeat: [2, 2],
    source: "BallZ archive"
  },
  {
    id: "green-grid",
    label: "Green Grid",
    url: "/assets/textures/GreenGrid.png",
    category: "pattern",
    description: "GraphysX coordinate grid for spatial reasoning and measured surfaces.",
    defaultRepeat: [2, 2],
    source: "GraphysX archive"
  },
  {
    id: "abstract-cubes",
    label: "Abstract Cubes",
    url: "/assets/textures/AbstractCubes.jpg",
    category: "pattern",
    description: "Geometric cube field for topology, repetition, and visual grouping.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "two-way",
    label: "Two Way",
    url: "/assets/threejs-playground/textures/twoway.jpg",
    category: "pattern",
    description: "Recovered directional tile referenced by historic GraphysX XML scene entities.",
    defaultRepeat: [1, 1],
    source: "SBQC archive"
  },
  {
    id: "eroded-metal",
    label: "Eroded Metal",
    url: "/assets/textures/Eroded%20scratch%20metal.jpg",
    category: "surface",
    description: "Scratched metal useful for machines, collision bodies, and industrial concepts.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "rusted-metal",
    label: "Rusted Metal",
    url: "/assets/textures/Medrust3.png",
    category: "surface",
    description: "Weathered metal for contrasting material and friction experiments.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "marble",
    label: "Marble",
    url: "/assets/textures/marble09.jpg",
    category: "surface",
    description: "Readable polished stone for architectural and mass-comparison scenes.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "notes-marble10", label: "Notes Marble 10", category: "surface",
    url: "/assets/archives/notes-manager/marble10.jpg", defaultRepeat: [1, 1],
    description: "Original marble10 texture referenced by the native CubX notes manager.", source: "GraphysX BlocNote.cpp"
  },
  {
    id: "wood-floor",
    label: "Wood Floor",
    url: "/assets/textures/ballz18/WoodFloor05_col.jpg",
    category: "surface",
    description: "Recovered BallZ18 wood surface for floors, ramps, and rigid-body demonstrations.",
    defaultRepeat: [2, 2],
    source: "BallZ archive"
  },
  {
    id: "classic-alien01",
    label: "Classic Alien 01",
    url: "/assets/textures/classic/Alien01_B_diff.bmp",
    category: "surface",
    description: "Level 1's recovered alien-panel floor diffuse map.",
    defaultRepeat: [10, 10],
    source: "StockRoom Level 1 / BallZ 2015 archive"
  },
  {
    id: "classic-alien01-normal",
    label: "Classic Alien 01 Normal",
    url: "/assets/textures/classic/Alien01_B_normal.bmp",
    category: "surface",
    description: "Level 1's recovered tangent-space alien-panel normal map.",
    defaultRepeat: [10, 10],
    source: "StockRoom Level 1 / BallZ 2015 archive"
  },
  {
    id: "classic-checkerboard",
    label: "Classic Checkerboard",
    url: "/assets/textures/classic/Checkerboard.png",
    category: "pattern",
    description: "Level 2's recovered checkerboard floor, repeated once per authored cell.",
    defaultRepeat: [20, 20],
    source: "StockRoom Level 2 / BallZ 2015 archive"
  },
  {
    id: "classic-alien02",
    label: "Classic Alien 02",
    url: "/assets/textures/classic/Alien02_diff.bmp",
    category: "surface",
    description: "Level 3's recovered purple catch-floor and platform-side diffuse map.",
    defaultRepeat: [10, 10],
    source: "StockRoom Level 3 / BallZ 2015 archive"
  },
  {
    id: "classic-alien02-normal",
    label: "Classic Alien 02 Normal",
    url: "/assets/textures/classic/Alien02_normal.bmp",
    category: "surface",
    description: "Level 3's recovered tangent-space Alien02 normal map.",
    defaultRepeat: [10, 10],
    source: "StockRoom Level 3 / BallZ 2015 archive"
  },
  {
    id: "classic-wood03",
    label: "Classic Wood 03",
    url: "/assets/textures/classic/Wood03_diff.bmp",
    category: "surface",
    description: "Level 2's recovered gold wood wall surface.",
    defaultRepeat: [1, 1],
    source: "StockRoom Level 2 / BallZ 2015 archive"
  },
  {
    id: "worn-wood",
    label: "Worn Wood",
    url: "/assets/textures/village/worn_wood.jpg",
    category: "surface",
    description: "Aged village wood for props, structures, and human-scale scene explanations.",
    defaultRepeat: [2, 2],
    source: "GraphysX archive"
  },
  {
    id: "earth",
    label: "Earth",
    url: "/assets/threejs-playground/textures/earth/earth_uv_with_topo.jpg",
    category: "nature",
    description: "Topographic Earth map for planetary, orbital, and coordinate-system illustrations.",
    defaultRepeat: [1, 1],
    source: "SBQC archive"
  },
  {
    // The recovered Voie Lactée bodies. They shipped in `public/` from the beginning and were
    // unreachable from v2 because nothing registered them — the same trap the vehicle meshes
    // were in, and the reason that archive scene could not be rebuilt: four of its five bodies
    // ARE their textures. Registering them makes them discoverable through `api.textures()` and
    // keeps them in the release manifest, which prunes anything the registries do not claim.
    id: "moon",
    label: "Moon",
    url: "/assets/archives/milky-way/moon.jpg",
    category: "nature",
    description: "Lunar surface map recovered from the Voie Lactée solar-system study.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "mars",
    label: "Mars",
    url: "/assets/archives/milky-way/mars.jpg",
    category: "nature",
    description: "Martian surface map recovered from the Voie Lactée solar-system study.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "venus",
    label: "Venus",
    url: "/assets/archives/milky-way/venus.jpg",
    category: "nature",
    description: "Venusian cloud-deck map recovered from the Voie Lactée solar-system study.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "earth-clouds",
    label: "Earth Clouds",
    url: "/assets/archives/milky-way/earth-clouds.jpg",
    category: "nature",
    description: "Cloud layer for Earth, meant as a translucent shell over the surface map.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "earth-clouds-alpha",
    label: "Earth Clouds · alpha",
    url: "/assets/archives/milky-way/earth-clouds-alpha.png",
    category: "nature",
    description: "Transparent cloud coverage reconstructed pixel for pixel from the archived grayscale map.",
    defaultRepeat: [1, 1],
    alpha: true,
    source: "StockRoom/Galaxy/EarthCloudsLowRes.png (derived alpha)"
  },
  {
    id: "earth-surface",
    label: "Earth Surface",
    url: "/assets/archives/milky-way/earthgood.jpg",
    category: "nature",
    description: "The Voie Lactée study's own Earth map, paired with the cloud shell above.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "scene3d-earth-hi", label: "Scene3D · EarthHI", category: "nature",
    url: "/assets/textures/scene3d/earth-hi-2048.jpg", defaultRepeat: [1, 1],
    description: "The editor test sphere, sampled from the 8192-pixel map.",
    source: "StockRoom/Galaxy/EarthHI.jpg"
  },
  {
    id: "scene3d-damier", label: "Scene3D · Damier", category: "pattern",
    url: "/assets/textures/scene3d/damier.jpg", defaultRepeat: [1, 1],
    description: "The original checkerboard floor from EditorScreen.",
    source: "StockRoom/Damier.jpg"
  },
  {
    id: "scene3d-earth",
    label: "Earth · Scene3D",
    url: "/assets/textures/scene3d/earthgood.jpg",
    category: "nature",
    description: "2048-pixel copy of the archived Earth surface for the distant Scene3D backdrop.",
    defaultRepeat: [1, 1],
    source: "Voie Lactée / earthgood.jpg"
  },
  {
    id: "scene3d-clouds",
    label: "Earth Clouds · Scene3D",
    url: "/assets/textures/scene3d/earth-clouds.jpg",
    category: "nature",
    description: "2048-pixel copy of the archived cloud layer for the distant Scene3D backdrop.",
    defaultRepeat: [1, 1],
    source: "Voie Lactée / EarthClouds.jpg"
  },
  {
    id: "scene3d-mars",
    label: "Mars · Scene3D",
    url: "/assets/textures/scene3d/mars.jpg",
    category: "nature",
    description: "2048-pixel copy of the archived Mars surface for the distant Scene3D backdrop.",
    defaultRepeat: [1, 1],
    source: "Voie Lactée / MarsMap.jpg"
  },
  {
    // The Math Game's own backdrop panel. On disk since the beginning and unregistered, which
    // means the release manifest would have pruned it and the board would have 404'd in
    // production while working in dev — the same trap the vehicle meshes were in.
    id: "electronic-board",
    label: "Electronic Board",
    url: "/assets/textures/archive/ElectronicBoard_fullsize.jpg",
    category: "science",
    description: "Instrument-panel backdrop recovered from the Math Game screen.",
    defaultRepeat: [1, 1],
    source: "GraphysX archive"
  },
  {
    id: "concrete",
    label: "Concrete",
    url: "/assets/textures/archive/concrete.png",
    category: "surface",
    description: "Recovered concrete slab — the source2017 Suzanne floor binding, and a plain hard ground anywhere.",
    defaultRepeat: [4, 4],
    source: "GraphysX archive; Scene3D/BallZLevel.h floor binding"
  },
  {
    id: "objet39",
    label: "Objet 39",
    url: "/assets/textures/suzanne1/objet39.jpg",
    category: "surface",
    description: "The recovered Suzanne wall texture — Scene.cpp binds every `#` wall cube to it.",
    defaultRepeat: [1, 1],
    source: "BallZ archive StockRoom/Suzanne1; Scene3D/BallZLevel.h"
  },
  {
    id: "podium",
    label: "Podium",
    url: "/assets/textures/suzanne1/Podium.JPG",
    category: "surface",
    description: "The recovered Suzanne `z` wall texture.",
    defaultRepeat: [1, 1],
    source: "BallZ archive StockRoom/Suzanne1/Podium.JPG"
  },
  {
    id: "grass-sample",
    label: "Grass Sample",
    url: "/assets/textures/suzanne1/GrassSample.jpg",
    category: "nature",
    description: "The recovered Suzanne grass sample — the `Z` wall binding, and the reference2016 floor.",
    defaultRepeat: [1, 1],
    source: "BallZ archive StockRoom/Suzanne1/GrassSample.jpg"
  },
  {
    id: "z-ring",
    label: "Z Ring",
    url: "/assets/textures/suzanne1/ZRing.png",
    category: "pattern",
    description: "The recovered Suzanne ring-pickup skin.",
    defaultRepeat: [1, 1],
    source: "BallZ archive StockRoom/Suzanne1/ZRing.png"
  },
  {
    id: "archive-ball-normal",
    label: "BallZ PPL Ball Normal",
    url: "/assets/textures/archive/ball_Normal.png",
    category: "surface",
    description: "Exact tangent-space normal/height map bound by BallZ2015's active ppl.shade ring and editor paths.",
    defaultRepeat: [1, 1],
    source: "BallZ2015/StockRoom/ball_Normal.png; SHA-256 F4198F4535F4FEBEB0B7DEABEF6F2F8C2BFD0A6EA94A14C0A952FEBD4354C02B"
  },
  {
    id: "spheres",
    label: "3D Spheres",
    url: "/assets/textures/suzanne1/3D_Spheres.jpg",
    category: "science",
    description: "Recovered sphere study for normals, curvature, and lighting explanations.",
    defaultRepeat: [1, 1],
    source: "BallZ archive"
  },
  { id: "common-mid-day", label: "Common · ciel de midi", url: "/assets/textures/common/mid_day.dds", category: "surface", description: "Four side groups of the original sky.tvm.", defaultRepeat: [1, 1], source: "BallZ2015/common/sky.tvm" },
  { id: "common-top-pole", label: "Common · zénith", url: "/assets/textures/common/top_pole.dds", category: "surface", description: "Upper pole of sky.tvm.", defaultRepeat: [1, 1], source: "BallZ2015/common/sky.tvm" },
  { id: "common-bottom-pole", label: "Common · nadir", url: "/assets/textures/common/bottom_pole.dds", category: "surface", description: "Lower pole of sky.tvm.", defaultRepeat: [1, 1], source: "BallZ2015/common/sky.tvm" },
  {
    id: "common-tv3dlogo-diffuse",
    label: "Room 2 TV3D Logo Diffuse",
    url: "/assets/textures/common/tv3dlogo_d.dds",
    category: "surface",
    description: "Exact DDS diffuse map embedded by the recovered room2.tvm shadow-mapping assembly.",
    defaultRepeat: [1, 1],
    source: "BallZ2015/common/room2.tvm"
  },
  {
    id: "common-tv3dlogo-normal",
    label: "Room 2 TV3D Logo Normal",
    url: "/assets/textures/common/tv3dlogo_n.dds",
    category: "surface",
    description: "Exact tangent-space DDS normal/height map embedded by the recovered room2.tvm assembly.",
    defaultRepeat: [1, 1],
    source: "BallZ2015/common/room2.tvm"
  },
  {
    id: "ballz2015-cube-diffuse",
    label: "BallZ2015 Cube Diffuse",
    url: "/assets/ports/ballz2015-host-v1/cube-diffuse.png",
    category: "surface",
    description: "Original ShadedCube DDS colors decoded for the Web box UV orientation.",
    defaultRepeat: [1, 1],
    source: "BallZ2015 Media/tv3dlogo_d.dds"
  },
  {
    id: "ballz2015-cube-normal",
    label: "BallZ2015 Cube Normal",
    url: "/assets/ports/ballz2015-host-v1/cubenormal.png",
    category: "science",
    description: "Original normal map bound to ShadedCube by the BallZ2015 host.",
    defaultRepeat: [1, 1],
    source: "BallZ2015 Media/cubenormal.png"
  },
  {
    id: "zack",
    label: "Zack Magician",
    url: "/assets/textures/suzanne1/Zack.jpg",
    category: "science",
    description: "Recovered Suzanne magician billboard used by the s cells and Suzanne 2 XML attachment.",
    defaultRepeat: [1, 1],
    source: "BallZ archive StockRoom/Suzanne1/Zack.jpg"
  }
] as const satisfies readonly AgentWorldTextureDescriptor[];

/**
 * Curated ids keep autocomplete; the `string & {}` arm admits runtime-imported ids
 * (media library textures registered while a store is running) without erasing the
 * literal union from tooling.
 */
export type AgentWorldTextureId = (typeof GRAPHYSX_AGENT_WORLD_TEXTURES)[number]["id"] | (string & {});

/**
 * Textures registered at runtime by the media library (agent-world-media.ts). Kept apart
 * from the curated array so the build-time asset manifest, which scrapes THAT array's
 * `url:` literals, never tries to ship a file that only exists in a local asset store.
 */
const DYNAMIC_TEXTURES: AgentWorldTextureDescriptor[] = [];

/** Replace the imported set (idempotent — a manifest refresh re-registers everything). */
export function registerAgentWorldTextures(descriptors: readonly AgentWorldTextureDescriptor[]): void {
  const curated = new Set<string>(GRAPHYSX_AGENT_WORLD_TEXTURES.map((texture) => texture.id));
  DYNAMIC_TEXTURES.length = 0;
  for (const descriptor of descriptors) {
    if (curated.has(descriptor.id)) continue; // a curated id always wins
    DYNAMIC_TEXTURES.push(descriptor);
  }
}

/** Everything usable right now: the curated vocabulary plus any store-backed imports. */
export function allAgentWorldTextures(): readonly AgentWorldTextureDescriptor[] {
  return DYNAMIC_TEXTURES.length ? [...GRAPHYSX_AGENT_WORLD_TEXTURES, ...DYNAMIC_TEXTURES] : GRAPHYSX_AGENT_WORLD_TEXTURES;
}

export function findAgentWorldTexture(id: string): AgentWorldTextureDescriptor | null {
  return (
    GRAPHYSX_AGENT_WORLD_TEXTURES.find((texture) => texture.id === id)
    ?? DYNAMIC_TEXTURES.find((texture) => texture.id === id)
    ?? null
  );
}
