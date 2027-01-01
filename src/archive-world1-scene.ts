/**
 * World 1 — the first true MESH world port (§14.5), composed as pure v2 vocabulary.
 *
 * Level3.TVM is the master textured export, partitioned exactly into the five
 * sibling TVMs. Each piece uses the matching master triangles and UVs, at their
 * original registration. The two actual apertures are 11.34 units apart on X.
 * The Web challenge drops through the first, rolls across the lower plate and
 * rides the adapted elevator to the core deck. The native host is still unknown.
 */
import {
  GRAPHYSX_AGENT_WORLD_SCHEMA,
  GRAPHYSX_AGENT_RULES_SCHEMA,
  type AgentWorldDefinition,
  type AgentWorldEntityDefinition,
  type AgentWorldVector3,
  type GraphysXAgentWorldApi,
} from "./agent-world-runtime";
import { Vector3 } from "three";
import { ARCHIVE_WORLD1_SHA256 } from "./archive-world1-manifest";
import type { PlatformHost } from "./platform-host";
import nativeMaterials from "./content/world1-native-materials.json";
import assembly from "./content/world1-assembly.json";

export const WORLD1_SCENE_ID = "archive-world1";
export const WORLD1_TVM_ID = "archive-world1-tvm";

const BALL_RADIUS = 0.42;

const record = (role: string) => {
  const found = assembly.parts.find((mesh) => mesh.role === role);
  if (!found) throw new Error(`World 1 manifest is missing role: ${role}`);
  return found;
};

const centre = (r: { bounds: { min: number[]; max: number[] } }): AgentWorldVector3 => [
  (r.bounds.min[0] + r.bounds.max[0]) / 2,
  (r.bounds.min[1] + r.bounds.max[1]) / 2,
  (r.bounds.min[2] + r.bounds.max[2]) / 2,
];

// The one mirror plane: the terrain (and core) span the full assembly, so their shared
// z-centre is the assembly's.
const terrain = nativeMaterials.models.find(mesh => mesh.role === "terrain")!;
const MIRROR_Z = (terrain.bounds.min[2] + terrain.bounds.max[2]) / 2;
const flipZ = (z: number): number => 2 * MIRROR_Z - z;

export const WORLD1_PROVENANCE = {
  source: "src/content/world1-level.json (Level3.TVM assembly)",
  sha256: ARCHIVE_WORLD1_SHA256,
  faithful: "all 528 Level3.TVM triangles match the five sibling TVMs exactly, with the original master UVs and materials; two 32-vertex apertures at their source locations",
  adapted:
    "one world mirror about the shared z-centre; static triangle and kinematic hull Rapier contacts; elevator ride from its authored pose to the core deck edge; holes as ordered checkpoints",
  absent: "no recorded spawn, camera, timer or rings — spawn is the column above hole-1, and none of the rest is imitated",
} as const;

function elevatorStations() {
  const elevator = record("elevator");
  const [ex, ey, ez] = centre(elevator);
  const [,, deckZ] = assembly.dock;
  const dockY = assembly.dock[1] - elevator.bounds.size[1] / 2;
  const dockZ = deckZ - elevator.bounds.size[2] / 2;
  const low: AgentWorldVector3 = [ex, ey, flipZ(ez)];
  const dock: AgentWorldVector3 = [ex, dockY, flipZ(dockZ)];
  return { low, dock };
}

/** Inspect the two ends without moving the platform or editing the saved scene. */
export function frameWorld1Station(host: PlatformHost, station: "low" | "dock"): void {
  const target = host.world.getClock().worldId === WORLD1_TVM_ID
    ? host.world.getEntityObject("world1-elevator")?.getWorldPosition(new Vector3()).toArray()
    : elevatorStations()[station];
  if (!target) return;
  const distance = Math.max(1, 1 / host.camera.aspect);
  const [x, y, z] = target;
  host.frameView([x + 10 * distance, y + 5 * distance, z - 9 * distance], target, 0);
}

function world1Pieces(sourceOnly: boolean): AgentWorldEntityDefinition[] {
  return assembly.parts.map(mesh => {
    const [x, y, z] = centre(mesh);
    // The loader recentres each payload. Restore its original offset with
    // a single TV3D-to-Web Z reflection, without the course translation.
    return {
      id: "world1-" + mesh.role,
      type: "model",
      label: mesh.source,
      transform: { position: [x, y, sourceOnly ? -z : flipZ(z)] },
      asset: { id: "world1-" + mesh.role, url: mesh.url, format: "graphysx-mesh-json", fitSize: mesh.nativeFitSize },
      tags: ["world1", "archive-mesh", mesh.role],
    };
  });
}

export function buildWorld1TvmAssembly(): AgentWorldDefinition {
  return {
    schema: GRAPHYSX_AGENT_WORLD_SCHEMA,
    id: WORLD1_TVM_ID,
    label: "World1 · cinq pièces TVM",
    environment: {
      background: "#102131",
      envelope: { fogNear: 150, fogFar: 320, cameraFar: 420 },
      ground: { visible: false, grid: false, size: 80, color: "#102131", gridColor: "#1d6f8a" },
    },
    entities: [
      ...world1Pieces(true),
      { id: "world1-ambient", type: "ambient-light", intensity: .8, material: { color: "#dbeaff" } },
      { id: "world1-sun", type: "directional-light", intensity: 2.4, transform: { position: [-20, 26, -14] }, material: { color: "#fff0d0" } },
    ],
  };
}

function buildDefinition(): AgentWorldDefinition {
  const entities: AgentWorldEntityDefinition[] = [];
  const holes = [record("hole-1"), record("hole-2")];
  const { low, dock } = elevatorStations();
  // Dwell at the two stations. The timing and ride are current gameplay,
  // anchored to the two native pieces, and live in the scene document.
  const elevatorMotion = {
    id: "world1-elevator-ride", type: "keyframes" as const, loop: true, durationSeconds: 42, carryContacts: true,
    positions: [
      [0, ...low], [10, ...low], [20, ...dock], [32, ...dock], [42, ...low],
    ] as [number, number, number, number][],
  };

  // The five visible pieces are the entire original master geometry once.
  // The older master and part URLs still serve previously saved documents.
  for (const mesh of world1Pieces(false)) {
    const moving = mesh.id === "world1-elevator";
    entities.push({
      ...mesh,
      physics: moving
        ? { mode: "kinematic", collider: "convex-hull", material: "ground", friction: 1 }
        : { mode: "static", collider: "trimesh", material: "ground" },
      ...(moving ? { behaviors: [elevatorMotion] } : {}),
    });
  }

  // A sensor below each measured aperture only counts a real descent.
  holes.forEach((hole, index) => {
    const opening = hole.opening!;
    const [hx,, hz] = opening.center;
    entities.push({
      id: `world1-hole-gate-${index + 1}`,
      type: "box",
      label: `Hole ${index + 1} gate`,
      transform: { position: [hx, opening.bottom - .65, flipZ(hz)] },
      geometry: { width: opening.size[0], height: .8, depth: opening.size[2] },
      visible: false,
      physics: { mode: "trigger" },
      castShadow: false,
      tags: ["world1", "gate", `hole-${index + 1}`],
    });
  });
  const finish = record("finish");
  const [fx, fy, fz] = centre(finish);
  entities.push(
    {
      id: "world1-finish-gate",
      type: "box",
      label: "Finish pad",
      transform: { position: [fx, fy + 1, flipZ(fz)] },
      geometry: { width: finish.bounds.size[0], height: 2.4, depth: finish.bounds.size[2] },
      material: { color: "#f9c74f", emissive: "#b97a1e", emissiveIntensity: 0.7, opacity: 0.32, roughness: 0.3 },
      physics: { mode: "trigger" },
      castShadow: false,
      tags: ["world1", "finish", "gate"],
    },
    {
      id: "world1-finish-beacon",
      type: "emitter",
      label: "Finish Beacon",
      transform: { position: [fx, fy + 0.4, flipZ(fz)] },
      emitter: { preset: "firetrail", sizeScale: 3.2, speed: 2.4, spread: 1.8, maxParticles: 90, color: "#f9c74f" },
      tags: ["world1", "finish", "effect"],
    },
  );

  // ---- containment: perimeter rails at the assembly bounds + a catch floor ---------
  const minX = terrain.bounds.min[0] - 1;
  const maxX = terrain.bounds.max[0] + 1;
  const minZ = flipZ(terrain.bounds.max[2]) - 1;
  const maxZ = flipZ(terrain.bounds.min[2]) + 1;
  const midY = (terrain.bounds.min[1] + terrain.bounds.max[1]) / 2;
  const railHeight = terrain.bounds.size[1] + 6;
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const rails: Array<{ id: string; position: AgentWorldVector3; size: AgentWorldVector3 }> = [
    { id: "world1-rail-west", position: [minX, midY, (minZ + maxZ) / 2], size: [0.5, railHeight, spanZ] },
    { id: "world1-rail-east", position: [maxX, midY, (minZ + maxZ) / 2], size: [0.5, railHeight, spanZ] },
    { id: "world1-rail-north", position: [(minX + maxX) / 2, midY, minZ], size: [spanX, railHeight, 0.5] },
    { id: "world1-rail-south", position: [(minX + maxX) / 2, midY, maxZ], size: [spanX, railHeight, 0.5] },
  ];
  for (const rail of rails) {
    entities.push({
      id: rail.id,
      type: "box",
      label: rail.id.replace(/-/g, " "),
      transform: { position: rail.position },
      geometry: { width: rail.size[0], height: rail.size[1], depth: rail.size[2] },
      material: { color: "#aaf0ff", opacity: 0.12, roughness: 0.15 },
      physics: { mode: "static", material: "wall" },
      visible: false,
      castShadow: false,
      tags: ["world1", "rail"],
    });
  }
  entities.push({
    id: "world1-catch-floor",
    type: "box",
    label: "Catch floor",
    transform: { position: [(minX + maxX) / 2, terrain.bounds.min[1] - 2.2, (minZ + maxZ) / 2] },
    geometry: { width: spanX, height: 0.5, depth: spanZ },
    material: { color: "#101c26" },
    physics: { mode: "static", material: "ground" },
    visible: false,
    castShadow: false,
    tags: ["world1", "collision"],
  });

  // Begin above the original upper aperture. Gravity lands the ball on the
  // lower plate, from which the player must steer to its offset opening.
  const upper = holes[0].opening!;
  const spawn: AgentWorldVector3 = [
    upper.center[0],
    terrain.bounds.max[1] + 2.5,
    flipZ(upper.center[2]),
  ];
  entities.push({
    id: "world1-ball",
    type: "sphere",
    label: "Ball",
    transform: { position: spawn },
    geometry: { radius: BALL_RADIUS },
    material: { color: "#e8f4ff", roughness: 0.35, metalness: 0.1, texture: { id: "checker" as const, repeat: [0.2, 0.2] as [number, number] } },
    physics: { mode: "dynamic", material: "ball", mass: 1.6 },
    interactions: (
      [
        ["push-north", "Push north", [0, 0, -1]],
        ["push-south", "Push south", [0, 0, 1]],
        ["push-west", "Push west", [-1, 0, 0]],
        ["push-east", "Push east", [1, 0, 0]],
      ] as Array<[string, string, AgentWorldVector3]>
    ).map(([id, label, vector]) => ({
      id,
      label,
      type: "apply-impulse" as const,
      targetIds: ["world1-ball"],
      impulse: vector.map((axis) => axis * 2.6) as AgentWorldVector3,
    })),
    tags: ["world1", "ball", "player"],
  });

  // ---- lights -----------------------------------------------------------------------
  entities.push(
    { id: "world1-ambient", type: "ambient-light", intensity: 0.6, material: { color: "#bcd4e8" } },
    { id: "world1-sun", type: "directional-light", intensity: 2.4, transform: { position: [-20, 26, -14] }, material: { color: "#fff0d0" }, castShadow: true },
    { id: "world1-depth-glow", type: "point-light", intensity: 6, distance: 40, marker: false, transform: { position: [low[0], low[1] + 4, low[2]] }, material: { color: "#78f0d0", emissive: "#78f0d0" } },
  );

  return {
    schema: GRAPHYSX_AGENT_WORLD_SCHEMA,
    id: WORLD1_SCENE_ID,
    label: "World 1",
    rules: {
      schema: GRAPHYSX_AGENT_RULES_SCHEMA,
      subjectId: "world1-ball",
      spawn: { entityId: "world1-ball", position: spawn },
      checkpoints: [
        { triggerId: "world1-hole-gate-1", label: "Upper hole" },
        { triggerId: "world1-hole-gate-2", label: "Lower hole" },
      ],
      finish: { triggerId: "world1-finish-gate" },
      laps: 1,
    },
    environment: {
      background: "#0a1622",
      // No sky was recorded for this world; skyx is the era's stock set. Inferred, said so.
      sky: "skyx",
      // The assembly is 56 x 30 x 73 — the first scene that genuinely needs the envelope
      // this port programme built: host default fog (34–130) would eat the finish from
      // the spawn, and far=260 leaves no margin from elevated framings.
      envelope: { fogNear: 90, fogFar: 320, cameraFar: 420 },
      post: { bloom: { strength: 0.55, threshold: 0.6, radius: 0.4 } },
      ground: { visible: false, size: 36, color: "#0a1622", grid: false, gridColor: "#1d6f8a" },
    },
    entities,
  };
}

/** Compose World 1 into the live world. One `api.create`, like every composed scene. */
export function composeArchiveWorld1(api: GraphysXAgentWorldApi) {
  return api.create(buildDefinition());
}

/**
 * Frame the descent, garage-precedent style: high on the near corner, looking down the
 * length of the world at the spawn column. The host default framing was authored for the
 * ~36-unit showroom and puts the visitor inside this 73-unit assembly's wall.
 */
export function frameArchiveWorld1(host: PlatformHost): void {
  const [cx] = centre(terrain);
  const cz = flipZ((terrain.bounds.min[2] + terrain.bounds.max[2]) / 2);
  host.camera.position.set(cx - 46, terrain.bounds.max[1] + 30, cz - 52);
  host.focusOn(new Vector3(cx, (terrain.bounds.min[1] + terrain.bounds.max[1]) / 2, cz), 34, 1.2);
}
