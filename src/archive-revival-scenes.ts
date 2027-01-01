import type { AgentWorldDefinition, AgentWorldEntityDefinition, GraphysXAgentWorldApi } from "./agent-world-runtime";

export const CUISINE_PROVENANCE = {
  source: "blenderModel/Maison/Cuisine.blend → cuisine-best.fbx",
  sourceSha256: "24846d8ec083477f87e91f46ed31da952a575b7f7cd3b234b6d11a4603b5b14e",
  faithful: ["76 complete named mesh parts, source transforms, UVs, normals and material groups", "Blender centimetres converted by 0.01", "Original Blender viewport reference photo in the Cuisine visit"],
  adapted: ["Object hierarchy baked into one editable model", "Modern ambient/fill lighting; source camera direction with host field of view"],
  absent: [],
} as const;

export function buildArchiveCuisine(): AgentWorldDefinition {
  return {
    schema: "graphysx.agent-world/v2", id: "archive-cuisine", label: "Cuisine · Blender archive",
    environment: { background: "#cbd2ce", ground: { visible: false, size: 20, color: "#cbd2ce", grid: false, gridColor: "#cbd2ce" },
      lighting: { source: "studio", intensity: 0.65, yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 } },
    entities: [
      { id: "cuisine-model", type: "model", label: "Cuisine · 76 recovered mesh parts",
        asset: { id: "archive-cuisine", fitSize: 9.2429292 },
        transform: { position: [2.1908659, 1.1766912, -4.3490643] },
        tags: ["archive", "cuisine", "faithful-geometry", "source:blenderModel/Maison/Cuisine.blend"] },
      { id: "cuisine-fill", type: "ambient-light", intensity: 1.15, material: { color: "#f5f3ea" }, tags: ["adapted-lighting"] },
      { id: "cuisine-point-1", type: "point-light", intensity: 12, distance: 7.62, marker: false,
        transform: { position: [2.224452, 2.09272, -7.671852] }, material: { color: "#ffffff" }, tags: ["archive", "adapted-lighting"] },
      { id: "cuisine-point-2", type: "point-light", intensity: 12, distance: 7.62, marker: false,
        transform: { position: [1.864434, 2.443339, -1.97] }, material: { color: "#ffffff" }, tags: ["archive", "adapted-lighting"] },
    ],
  };
}

export const NATIVE_INTRO_PROVENANCE = {
  revision: "e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d",
  source: "ArduinoGUI/ArduinoGUI/ScreenSys/IntroScreen.cs",
  geometrySource: "GraphysX/Mesh.cpp, PhysGeom.cpp, MeshSprite.cpp",
  faithful: ["20 cylinders with source dimensions, masses and placements", "Alien floor, Coke.jpg, SkyX, two light positions, entry camera and vertex strip", "FormLevels.cs · wrapping level selector and source screenshots"],
  adapted: ["Rapier, copper PBR, light intensities and click impulses", "funky.shade at time zero with white diffuse and Web normal lighting", "Responsive preview, browser controls and Studio handoff"],
  absent: ["Exact TV3D shader sampling and Newton contact behaviour"],
} as const;

export const NATIVE_INTRO_ID = "archive-native-intro";

function introSprite(): AgentWorldEntityDefinition {
  // MeshSprite.cpp uses a triangle strip with red at vertices 0/3 and aqua at 1/2.
  // Bake the diffuse term of funky.shade at its declared time (0) into the editable mesh.
  const size = 32;
  const rgba: number[] = [];
  const channel = (phase: number) => Math.round(127.5 * (1 + Math.cos(phase)));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const red = Math.abs(1 - (x + y) / (size - 1));
      const aqua = 1 - red;
      rgba.push(channel(4 * red), channel(8 * aqua), channel(2 * aqua), 255);
    }
  }
  return {
    id: "intro-sprite", type: "mesh", label: "Panneau · funky.shade",
    transform: { position: [20, 2, 20], rotationDegrees: [0, 0, 30] },
    mesh: {
      positions: [0, 0, 0, 0, 3.25, 0, 5.5, 0, 0, 5.5, 3.25, 0],
      indices: [0, 1, 2, 2, 1, 3],
      normals: [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1],
      uvs: [0, 0, 0, 1, 1, 0, 1, 1],
    },
    material: {
      color: "#ffffff", texture: { id: "inline", pixels: { width: size, height: size, rgba } },
      normalTexture: { id: "arduino-ring-normal", repeat: [2, 2] },
    },
    tags: ["archive", "native-intro", "source:MeshSprite.cpp"],
  };
}

export function buildNativeIntro(): AgentWorldDefinition {
  const cylinders: AgentWorldEntityDefinition[] = [];
  for (let index = 0; index < 10; index++) {
    for (const family of [0, 1]) {
      const id = `intro-cylinder-${family}-${index}`;
      cylinders.push({ id, type: "cylinder", label: `${family ? "Canette Coke" : "Disque de cuivre"} ${index + 1}`,
        geometry: { radius: family ? 0.2 : 0.5, height: family ? 0.5 : 0.25, radialSegments: 8 },
        transform: { position: family ? [5, 0.5 + index * 0.75, 7.5] : [10, 0.5 + index, 10] },
        material: family ? { color: "#ffffff", texture: { id: "arduino-coke" } }
          : { color: "#b87333", roughness: 0.3, metalness: 0.65 },
        physics: { mode: "dynamic", mass: family ? 0.05 : 0.1 },
        interactions: [{ id: `nudge-${id}`, type: "apply-impulse", targetIds: [id], impulse: [0.09, 0.15, 0.08] }],
        tags: ["archive", "native-intro", "source:IntroScreen.cs"],
      });
    }
  }
  return {
    schema: "graphysx.agent-world/v2", id: NATIVE_INTRO_ID, label: "ArduinoGUI · Intro Physics",
    environment: { background: "#7695aa", sky: "skyx", ground: { visible: false, size: 40, color: "#7695aa", grid: false, gridColor: "#7695aa" } },
    entities: [
      { id: "intro-floor", type: "box", label: "Sol Alien · 40 × 40", geometry: { width: 40, height: 2, depth: 40 },
        transform: { position: [20, -1, 20] },
        material: { color: "#ffffff", roughness: 0.8, texture: { id: "classic-alien01", repeat: [16, 16] }, normalTexture: { id: "classic-alien01-normal", repeat: [16, 16] } },
        physics: { mode: "static" }, tags: ["archive", "native-intro"] },
      { id: "intro-fill", type: "ambient-light", intensity: 0.7, material: { color: "#b8c5d4" }, tags: ["adapted-lighting"] },
      ...[[8, 20, 8], [32, 20, 32]].map((position, index): AgentWorldEntityDefinition => ({
        id: `intro-light-${index}`, type: "point-light", intensity: 70, distance: 40, marker: false,
        transform: { position: position as [number, number, number] }, material: { color: "#ffffff" }, tags: ["archive", "adapted-lighting"],
      })),
      introSprite(),
      ...cylinders,
    ],
  };
}

export function composeArchiveRevival(api: GraphysXAgentWorldApi, scene: "cuisine" | "native-intro"): void {
  const result = api.create(scene === "cuisine" ? buildArchiveCuisine() : buildNativeIntro());
  if (!result.ok) throw new Error(result.error ?? `Could not compose ${scene}`);
}
