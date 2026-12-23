import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import { modelMaterialSlotId } from "./agent-world-model-materials";
import type { TrackModel, TrackSource } from "./archive-ballz-tracks-scene";
import source from "./content/legacy-ballz-hosts.json";

type Bounds = { min: number[]; max: number[] };
type BallPart = { assetId: string; url: string; nativeBounds: Bounds; fitSize: number; size: number; opacity: number; mass: number; meshName: string; materialName: string };
const legacyId = "slide1a-legacy-active", racinxId = "ballz-track1";
export const isLegacyHostTrack = (id: string) => id === legacyId || id === racinxId;
const reflect = ([x, y, z]: number[]): AgentWorldVector3 => [x, y, -z || 0];
const nativeCenter = (bounds: Bounds) => bounds.min.map((value, axis) => (value + bounds.max[axis]) / 2);
const stageId = "legacy-host-native-stage";
export const RACINX_PHYSICS_ID = "archive-racinx-ballz-physics";
export const RACINX_SHELL = "legacy-host-shell";
const racinx = source.hosts[racinxId];
export const RACINX_CHASE = {
  initial: reflect(racinx.camera.initial), offset: reflect(racinx.camera.chaseOffset), fov: racinx.camera.fov,
};

/** The saved document contains the source geometry, poses, and reversible whole-scene framing. */
export function buildLegacyBallzHost(tracks: TrackSource, selected: string): AgentWorldDefinition {
  if (!isLegacyHostTrack(selected)) throw Error("No verified legacy host for " + selected);
  const model = (id: string) => {
    const entry = tracks.models.find(m => m.id === id);
    if (!entry) throw Error("Missing track catalog model " + id);
    return entry;
  };
  const track = model(selected);
  const host = selected === legacyId ? source.hosts[legacyId] : source.hosts[racinxId];
  const entities: AgentWorldEntityDefinition[] = [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const include = (bounds: Bounds, position: number[], size = 1) => {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], position[axis] + bounds.min[axis] * size);
      max[axis] = Math.max(max[axis], position[axis] + bounds.max[axis] * size);
    }
  };
  const centered = (entry: TrackModel, id: string, label: string, position: number[], size = 1): AgentWorldEntityDefinition => {
    include(entry.bounds, position, size);
    const center = nativeCenter(entry.bounds);
    return {
      id, label, parentId: stageId, type: "model",
      asset: { url: entry.url, format: "graphysx-mesh-json", fitSize: Math.max(...entry.bounds.size) },
      transform: { position: reflect(position.map((value, axis) => value + center[axis] * size)), scale: [size, size, size] },
      tags: ["archive", "source:" + entry.source], castShadow: false, receiveShadow: false,
    };
  };
  entities.push(centered(track, "legacy-host-track", track.label, host.trackPosition));
  if (selected === legacyId) {
    const legacy = source.hosts[legacyId], { ball, rings } = legacy;
    entities.push(centered(model(ball.id), "legacy-host-ball", "Ball.tvm · Slide 1A", ball.position, ball.size));
    const bounds = { min: [-rings.radius, -rings.radius, -rings.radius], max: [rings.radius, rings.radius, rings.radius] };
    for (let i = 0; i < rings.count; i++) {
      const position = rings.first.map((value, axis) => value + i * rings.step[axis]);
      include(bounds, position);
      entities.push({ id: `legacy-host-ring-${i + 1}`, parentId: stageId, label: `Repère Slide 1A ${i + 1}`, type: "sphere",
        transform: { position: reflect(position) }, geometry: { radius: rings.radius, radialSegments: 12 }, material: { color: rings.color },
        tags: ["archive", "legacy-host-ring", "source:Level.cpp"], castShadow: false, receiveShadow: false });
    }
  } else {
    const racinx = source.hosts[racinxId], { ball, rings } = racinx;
    const part = (record: BallPart, id: string, label: string): AgentWorldEntityDefinition => {
      include(record.nativeBounds, ball.position, record.size);
      const center = nativeCenter(record.nativeBounds), slot = modelMaterialSlotId(record.meshName, 0, record.materialName, 0);
      return {
        id, label, parentId: stageId, type: "model",
        asset: { id: record.assetId, url: record.url, format: "graphysx-mesh-json", fitSize: record.fitSize },
        transform: { position: reflect(ball.position.map((value, axis) => value + center[axis] * record.size)), scale: [record.size, record.size, record.size] },
        modelMaterialOverrides: { [slot]: { color: "#cccccc", opacity: record.opacity, metalness: 0 } },
        tags: ["archive", "source:CLBallZ.cpp", `source-mass:${record.mass}`], castShadow: false, receiveShadow: false,
      };
    };
    entities.push(part(ball.shell, "legacy-host-shell", "BallShell · coque à 50 %"), part(ball.control, "legacy-host-control", "BallCtrl · bille interne"));
    for (let i = 0; i < rings.count; i++) {
      const position = rings.first.map((value, axis) => value + i * rings.step[axis]);
      include(rings.nativeBounds, position, rings.size);
      entities.push({ id: `legacy-host-ring-${i + 1}`, parentId: stageId, label: `Ring.tvm · ${i + 1}`, type: "model",
        asset: { id: rings.assetId, url: rings.url, format: "graphysx-mesh-json" },
        transform: { position: reflect(position), scale: [rings.size, rings.size, rings.size] },
        tags: ["archive", "legacy-host-ring", "source:RacinX/Anneau.cpp"], castShadow: false, receiveShadow: false });
    }
  }
  const factor = 100 / Math.max(...max.map((value, axis) => value - min[axis]));
  const center = nativeCenter({ min, max });
  entities.unshift({ id: stageId, type: "group", label: "Repère natif · présentation ajustable", tags: ["archive", "reversible-display"],
    transform: { position: reflect(center.map(value => -value * factor)), scale: [factor, factor, factor] } },
  { id: "legacy-host-fill", type: "ambient-light", label: "Lumière de visite", intensity: 1.15, material: { color: "#ffffff" } },
  { id: "legacy-host-key", type: "directional-light", label: "Lumière principale", intensity: 2.2, material: { color: "#ffffff" }, transform: { position: [20,40,30] } });
  return { schema: "graphysx.agent-world/v2", id: host.id, label: host.label,
    environment: { background: "#162b3b", ...(selected === racinxId ? { sky: "clearblue" } : {}),
      envelope: { cameraFar: 1500, fogNear: 600, fogFar: 1200 }, ground: { visible: false, grid: false, size: 120, color: "#263039", gridColor: "#263039" } }, entities };
}

/** The native-unit simulation keeps the two independent CL3DObject bodies and the mass-zero hulls. */
export function buildRacinxPhysics(tracks: TrackSource): AgentWorldDefinition {
  const scene = buildLegacyBallzHost(tracks, racinxId);
  const { gravity, damping } = racinx.physics;
  return {
    ...scene, id: RACINX_PHYSICS_ID, label: "RacinX · banc physique BallZ Track 1",
    environment: {
      ...scene.environment,
      physics: { gravity: reflect(gravity) },
      envelope: { cameraFar: 6000, fogNear: 3000, fogFar: 5200 },
    },
    entities: scene.entities.filter(entity => entity.id !== stageId).map<AgentWorldEntityDefinition>(entity => {
      if (entity.parentId !== stageId) return entity;
      const { parentId: _parentId, ...rootEntity } = entity;
      const part = entity.id === RACINX_SHELL ? racinx.ball.shell : entity.id === "legacy-host-control" ? racinx.ball.control : null;
      return {
        ...rootEntity,
        physics: part
          ? { mode: "dynamic", material: "default", collider: "convex-hull", mass: part.mass, linearDamping: damping, angularDamping: damping }
          : { mode: "static", material: "default", collider: "convex-hull" },
        tags: [...(entity.tags ?? []), "source:RacinX/3DObject.cpp", "racinx-physics"],
      };
    }),
  };
}
