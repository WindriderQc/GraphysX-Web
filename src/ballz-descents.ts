import { instantiateAgentWorldPrefab } from "./agent-world-prefabs";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 as Vec } from "./agent-world-runtime";
import type { TrackSource } from "./archive-ballz-tracks-scene";

// Web routes, in a centered, uniformly scaled presentation frame. Turn each
// export around Y so heading zero points down the selected line (-Z).
type Route = { yaw: number; spawn: Vec; rings: Vec[]; finish: Vec; label: string; ringYaw?: number[]; gateYaw?: number; camera?: Vec };
const routes = new Map<string, Route>([
  ["level-slides", {
    label: "Les terrasses", yaw: 0, spawn: [2, 21.6, 25],
    rings: [[2, 21.7, 20], [2, 18.6, 6], [2, 10, -11]], finish: [2, 3, -26],
  }],
  ["slide-bump", {
    label: "La combe", yaw: 180, spawn: [0, 26.5, 31],
    rings: [[0, 26.8, 21], [0, 26.6, 10], [0, 17.4, -14]], finish: [0, 6.5, -32],
  }],
  ["level-steps", {
    label: "Les marches", yaw: -90, gateYaw: 90, ringYaw: [0, 0, 90], spawn: [-15, 61, 32],
    rings: [[-15, 61.3, 26], [-15, 43.2, -10], [12, 28, -25.5]], finish: [27, 15.5, -25],
  }],
  ["slide-bump-gridtex", {
    label: "Le slalom", yaw: 180, spawn: [0, 26.5, 31],
    rings: [[-3, 26.8, 20], [3, 26.6, 8], [-2, 17.4, -14]], finish: [1, 6.5, -32],
  }],
  ["slide1-atmel-active", {
    label: "La flèche", yaw: 180, spawn: [0, 41.6, 34],
    rings: [[0, 37.8, 26], [0, 23, 0], [0, 10.2, -22]], finish: [0, 4.6, -32],
  }],
  ["ballz-track1", {
    label: "Le tunnel", yaw: 180, spawn: [2.2, 49, 32], camera: [0, 5.8, 5.5],
    rings: [[2.2, 49.5, 26], [2.2, 33.5, 6], [2.2, 15.5, -15]], finish: [2.2, 5.5, -27],
  }],
  ["slide1-stockroom-revision", {
    label: "Le puits", yaw: 0, spawn: [13, 11.3, 32],
    rings: [[13, 11.5, 26], [13, 4, 9], [1, 3.6, -9]], ringYaw: [0, 0, 45],
    finish: [-17.9, -.6, -23.6],
  }],
  ["slide1a-legacy-active", {
    label: "Les lacets", yaw: 45, spawn: [-4.8, 18.5, 12], camera: [0, 16, 5],
    rings: [[-4.8, 16.4, 4], [2.5, 10.8, -10.5], [12, 6.1, -18.5]], ringYaw: [0, -45, -90],
    finish: [23, 3.4, -18.5], gateYaw: 90,
  }],
  ["level1-ballz2015", {
    label: "Les passerelles", yaw: 90, spawn: [-18, 29.4, 31], camera: [0, 14, 8],
    rings: [[-18, 29.6, 17], [-18, 21.5, -8], [-6, 10, -24]], ringYaw: [0, 0, 90],
    finish: [10, 5.6, -27], gateYaw: 90,
  }],
]);

// Level.Steps has ten disconnected closed prisms. Fit one solid per
// 20-vertex block using the opposite-corner midpoint and three edge axes.
// Coordinates include the -90° route yaw. The test checks all 200 corners.
function treads(): AgentWorldEntityDefinition[] {
  return [
    [26.09494, 12.56082, -27.46448, 13.77112, 0.47261, 13.77112, 0, 0, 0],
    [-27.78311, 65.2429, 28.51495, 14.2381, 1.32153, 14.2381, 0, 0, 0],
    [-14.034, 53.28873, 16.94811, 14.23804, 1.32153, 14.23804, 0, 0, 0],
    [-3.85162, 31.64304, -20.6348, 14.23804, 1.32153, 14.23804, 0, 1.71222, 0],
    [-15.65089, 40.99377, -8.43148, 14.23804, 1.32153, 14.23804, 0, 0, 0],
    [-16.85802, 35.21462, -21.33043, 14.2381, 1.42849, 14.23804, 0, 0, 0],
    [-15.24113, 47.50957, 4.04919, 14.2381, 1.42849, 14.2381, 0, 0, 0],
    [9.00548, 25.86386, -22.22683, 14.2381, 1.42843, 14.2381, 0, 1.71222, 0],
    [-15.49208, 59.10318, 28.88092, 14.2381, 1.42849, 14.2381, 0, 0, 0],
    [26.04911, 6.14016, -27.16605, 17.512, 12.1526, 17.51202, 0.12003, -0.42951, 0.29931]
  ].map(([x, y, z, width, height, depth, rx, ry, rz], index) => ({
    id: "tread-" + index, type: "box", label: "Collision · marche " + (index + 1),
    visible: false, tags: ["descent-step"], geometry: { width, height, depth },
    transform: { position: [x, y, z], rotationDegrees: [rx, ry, rz] },
    physics: { mode: "static", material: "ground", friction: .55, restitution: .04 },
  }));
}

export const descentOrder = Array.from(routes.keys());

export function nextDescent(id: string) {
  return routes.has(id) ? descentOrder[descentOrder.indexOf(id) + 1] : undefined;
}

export const descentLabel = (id: string) => routes.get(id)?.label;

export function buildDescent(source: TrackSource, id: string): AgentWorldDefinition {
  const route = routes.get(id), model = source.models.find(m => m.id === id);
  if (!route || !model) throw Error("Unknown descent " + id);
  const { yaw, spawn, rings, finish, label } = route;
  const stairs = id === "level-steps";
  const displayScale = model.normalization?.displayScale ?? 72 / Math.max(model.bounds.size[0], model.bounds.size[2]);
  const pit = id === "slide1-stockroom-revision";
  const gateYaw = route.gateYaw ?? 0;
  const angle = gateYaw * Math.PI / 180;
  const acrossX = Math.cos(angle), acrossZ = -Math.sin(angle);
  // Light the inside of the untextured tube. The shell blocks the outside view.
  const tunnel = id === "ballz-track1";
  const lights = tunnel ? rings.map(([x, y, z], i): AgentWorldEntityDefinition => ({
    id: "tunnel-light-" + i, type: "point-light", label: "Éclairage du tunnel " + (i + 1),
    intensity: 95, distance: 24, transform: { position: [x, y + 3, z] },
    material: { color: ["#66bcff", "#ff9847", "#28eac1"][i] },
  })) : [];
  const ball = instantiateAgentWorldPrefab("ballz-ball-revival", { idPrefix: "runner", position: spawn, tags: ["player"] });
  ball[0].physics = { ...ball[0].physics, mode: "dynamic", restitution: .08, linearDamping: .55 };
  ball[0].steering = { ...ball[0].steering, turnRateDegrees: 110, jumpImpulse: 8 };
  const pickups = rings.map((position, i): AgentWorldEntityDefinition => ({
    id: "hoop-" + i, type: "torus", label: "Anneau " + (i + 1),
    transform: { position, rotationDegrees: [0, route.ringYaw?.[i] ?? 0, 0] },
    geometry: { radius: 1.65, tube: .18, radialSegments: 40 },
    material: { color: "#ffc126", emissive: "#bb5504", roughness: .34 },
    physics: { mode: "trigger" }, tags: ["collectible", "ballz", "ring"],
    interactions: [{ id: "take", type: "toggle-visibility", targetIds: ["hoop-" + i] }],
  }));
  const post = (side: number): AgentWorldEntityDefinition => ({
    id: side < 0 ? "left-post" : "right-post", type: "box", label: "Balise d’arrivée",
    geometry: { width: .35, height: 7, depth: .45 },
    transform: { position: [finish[0] + side * 4 * acrossX, finish[1], finish[2] + side * 4 * acrossZ] },
    material: { color: "#24f3cf", emissive: "#00977c" },
  });
  return {
    schema: "graphysx.agent-world/v2", id: "descent-" + id, label,
    environment: {
      background: "#173549", ground: { visible: false, size: 140, color: "#234255", grid: false, gridColor: "#426074" },
      physics: { gravity: [0, -22, 0] },
    },
    entities: [
      { id: "slope", type: "model", label: model.label,
        asset: { url: model.url, format: "graphysx-mesh-json", fitSize: Math.max(...model.bounds.size) * displayScale },
        transform: { position: [0, model.bounds.size[1] * displayScale / 2, 0], rotationDegrees: [0, yaw, 0] },
        physics: stairs ? undefined : { mode: "static", collider: "trimesh", material: "ground", friction: .55, restitution: .04 },
        tags: ["archive", "track:" + id, "adapted:web-descent"], receiveShadow: true },
      ...(stairs ? treads() : []),
      ...ball, ...pickups, ...lights,
      ...(pit ? [{
        id: "rim", type: "torus" as const, label: "Bord du puits",
        geometry: { radius: 4.45, tube: .22, radialSegments: 48 },
        transform: { position: [finish[0], 1.7, finish[2]] as Vec, rotationDegrees: [90, 0, 0] as Vec },
        material: { color: "#24f3cf", emissive: "#00977c" },
      }] : [post(-1), post(1)]),
      { id: "finish", type: "box", label: "Arrivée", physics: { mode: "trigger" },
        transform: { position: finish, rotationDegrees: [0, gateYaw, 0] },
        geometry: pit ? { width: 8, height: .4, depth: 8 } : { width: 8, height: 7, depth: .5 },
        material: { color: "#06ffce", opacity: .32, emissive: "#00a078" }, castShadow: false },
      { id: "sky", type: "ambient-light", intensity: tunnel ? .55 : 1.1, material: { color: "#f1f8ff" } },
      { id: "sun", type: "directional-light", intensity: tunnel ? 1.3 : 2.2, transform: { position: [20, 60, 35] }, material: { color: "#fff5df" } },
    ],
    rules: {
      schema: "graphysx.agent-rules/v1", subjectId: "runner", spawn: { entityId: "runner", position: spawn },
      collectibles: { tag: "collectible", requiredToFinish: true, proximityRadius: 2.4 }, finish: { triggerId: "finish" },
      presentation: { sourceId: "descent-" + id, camera: { mode: "follow", position: route.camera ?? [0, 11, 12], fov: 59 } },
    },
  };
}
