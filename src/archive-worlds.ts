import common from "./content/common-scenes.json" with { type: "json" };
import houseRecord from "./content/inspection-maison.json" with { type: "json" };
import { buildArchiveBuilding } from "./archive-buildings";
import { buildBallz2015Early } from "./ballz2015-early-scene";
import { buildArchiveCuisine } from "./archive-revival-scenes";
import { noteBlockEntities } from "./notes-block";
import { buildCubzTracks, buildFlightX } from "./archive-world-motion";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";

export type ArchiveWorldId = "maison" | "arena" | "common-room" | "notes" | "cubz" | "flightx" | "ballz2015-early";
const ground = { visible: false, size: 60, color: "#263039", grid: false, gridColor: "#263039" };
const fill = (intensity = 0.9): AgentWorldEntityDefinition => ({ id: "archive-world-fill", type: "ambient-light", intensity,
  material: { color: "#e0e9ee" }, tags: ["adapted-lighting"] });
const environment = { background: "#b8c3c4", ground,
  lighting: { source: "studio" as const, intensity: 0.6, yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 } };
export const ARCHIVE_WORLD_LABELS: Record<ArchiveWorldId, string> = {
  maison: "Maison & Cuisine", arena: "Unity Arena", "common-room": "Common Room", notes: "Notes 3D · CubX",
  cubz: "CubZ · pistes TVA en 3D", flightx: "FlightX · l’avion retrouvé",
  "ballz2015-early": "BallZ2015 · premier banc C++",
};
export const MAISON_VIEWS = ["house", "kitchen", "massing"] as const;
export type MaisonView = typeof MAISON_VIEWS[number];

export function buildMaisonExplorer(): AgentWorldDefinition {
  const kitchen = buildArchiveCuisine().entities.filter((entity) => entity.type !== "ambient-light");
  const massing = buildArchiveBuilding().entities;
  return { schema: "graphysx.agent-world/v2", id: "archive-maison-explorer", label: "Maison & Cuisine · source-separated explorer", environment,
    entities: [fill(),
      { id: "maison-house", type: "group", label: "House · complete source geometry", visible: true, tags: ["archive", "maison-view:house"] },
      { id: "maison-kitchen", type: "group", label: "Kitchen · complete source geometry", visible: false, tags: ["archive", "maison-view:kitchen"] },
      { id: "maison-massing", type: "group", label: "Earlier massing adaptation", visible: false, tags: ["archive", "maison-view:massing", "adapted"] },
      { id: "maison-source-model", type: "model", parentId: "maison-house", label: "House · 24 source mesh parts",
        asset: { id: "archive-maison", fitSize: 17.9687165 }, transform: { position: [-2.8890234, 2.2987227, -0.7030624] },
        tags: ["archive", "faithful-geometry", "source:maison.blend"] },
      ...kitchen.map((entity) => ({ ...entity, parentId: "maison-kitchen" })),
      ...massing.map((entity) => ({ ...entity, parentId: entity.parentId ?? "maison-massing" })),
    ] };
}

export function buildUnityArena(): AgentWorldDefinition {
  return { schema: "graphysx.agent-world/v2", id: "archive-unity-arena", label: "Unity Arena · authored environment, no gameplay", environment,
    entities: [fill(0.8),
      { id: "arena-source-model", type: "model", label: "Arena · source OBJ and painted atlas", asset: { id: "archive-unity-arena", fitSize: 40 },
        transform: { position: [1.4151101, 0.69250107, -1.6516027] }, tags: ["archive", "source:Arena.unity", "no-gameplay"] },
      { id: "arena-source-sun", type: "directional-light", intensity: 1, transform: { position: [0, 7.51, -13.44], rotationDegrees: [50, -49.32, 0] },
        material: { color: "#fff4e7" }, tags: ["archive", "adapted-lighting"] },
    ] };
}

function commonMesh(id: "common-room" | "common-sky-space") {
  const source = common.scenes.find((scene) => scene.id === id)!;
  const indices = source.indices.slice();
  for (let index = 0; index < indices.length; index += 3) [indices[index + 1], indices[index + 2]] = [indices[index + 2], indices[index + 1]];
  // Mirror TV3D's Z axis and restore the original V for DirectX DDS uploads.
  return {
    positions: source.positions.map((value, index) => index % 3 === 2 ? -value : value),
    normals: source.normals.map((value, index) => index % 3 === 2 ? -value : value),
    uvs: source.uvs!.map((value, index) => index % 2 === 1 ? 1 - value : value),
    indices,
  };
}

export function commonSky(): AgentWorldEntityDefinition {
  const sky = common.scenes.find(scene => scene.id === "common-sky-space")!;
  const textures = { "common/mid_day.dds": "common-mid-day", "common/top_pole.dds": "common-top-pole", "common/bottom_pole.dds": "common-bottom-pole" } as const;
  return {
    id: "common-sky", type: "mesh", label: "sky.tvm · 6 groupes",
    // The unit sphere is enlarged only for the Studio visit.
    transform: { position: [0, 12.5, 0], scale: [25, 25, 25] },
    mesh: {
      ...commonMesh("common-sky-space"),
      groups: sky.groups.map((group, materialIndex) => ({ start: group.triangleStart * 3, count: group.triangleCount * 3, materialIndex })),
      materials: sky.materials.map(material => ({ texture: { id: textures[material.colorMap as keyof typeof textures] } })),
    },
    material: { side: "front", color: "#ffffff", roughness: 1, metalness: 0 },
    castShadow: false, receiveShadow: false,
    tags: ["archive", "faithful-geometry", "adapted-display", "source:common/sky.tvm"],
  };
}

export function buildCommonRoom(): AgentWorldDefinition {
  return { schema: "graphysx.agent-world/v2", id: "archive-common-room", label: "Common Room · exact decoded shell", environment: { ...environment, background: "#102131" },
    entities: [fill(1.25),
      { id: "common-room-shell", type: "mesh", label: "room.tvm · 180 vertices / 250 triangles",
        mesh: commonMesh("common-room"),
        material: { color: "#ffffff", roughness: 0.68, metalness: 0,
          texture: { id: "common-tv3dlogo-diffuse" }, normalTexture: { id: "common-tv3dlogo-normal" } },
        tags: ["archive", "faithful-geometry", "adapted-camera-and-light", "source:common/room.tvm"] },
      { id: "common-room-light", type: "point-light", intensity: 80, distance: 35, marker: false,
        transform: { position: [0, 18, 0] }, material: { color: "#ffd8a8" }, tags: ["adapted-lighting"] },
    ] };
}

export function buildNotesBlock(): AgentWorldDefinition {
  const entities = [fill(), ...noteBlockEntities()];
  return { schema: "graphysx.agent-world/v2", id: "archive-notes", label: "CubX notes · spatial plates, no text editor",
    environment: { ...environment, background: "#172a3a" }, entities };
}

export function buildArchiveWorld(id: ArchiveWorldId): AgentWorldDefinition {
  if (id === "maison") return buildMaisonExplorer();
  if (id === "arena") return buildUnityArena();
  if (id === "ballz2015-early") return buildBallz2015Early();
  if (id === "common-room") return buildCommonRoom();
  if (id === "cubz") return buildCubzTracks();
  if (id === "flightx") return buildFlightX();
  return buildNotesBlock();
}

export function maisonSourceView(view: MaisonView): { position: AgentWorldVector3; target: AgentWorldVector3 } {
  if (view === "kitchen") return { position: [-3.002289, 1.140502, -2.731321], target: [1.935196, 0.965262, -1.962851] };
  if (view === "massing") return { position: [0, 24, 34], target: [0, 3, 0] };
  const camera = houseRecord.objects.find((object) => object.type === "CAMERA")!.camera!;
  const position: AgentWorldVector3 = [camera.worldLocation[0], camera.worldLocation[2], -camera.worldLocation[1]];
  return { position, target: [position[0] + camera.worldForward[0] * 8, position[1] + camera.worldForward[2] * 8, position[2] - camera.worldForward[1] * 8] };
}
