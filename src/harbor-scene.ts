import type {
  AgentWorldDefinition,
  AgentWorldEntityDefinition as Entity,
  AgentWorldVector3 as V,
} from "./agent-world-runtime";

// The meshes are Dominus. The bay and all the routes are new layouts.
const docks = {
  market: ["Marché", -11, 8, "market", 6.5, 1.41],
  mill: ["Moulin", -11, -8, "windmill", 7.4, 3.7],
  light: ["Phare", 0, -9.7, "lighthouse", 7, 3.5],
  fish: ["Pêcherie", 11, -8, "fishhouse", 6, 2.22],
  yard: ["Chantier", 11, 8, "shipyard", 7, 0.84],
  home: ["Entrepôt", 0, 9.7, "crateshed", 5, 1.48],
} as const;
type Stop = keyof typeof docks;
export const voyages = {
  bay: {
    title: "La baie",
    seconds: 45,
    stops: ["market", "mill", "light"],
    tip: "Livre le marché, le moulin et le phare. Rentre ensuite à l’entrepôt.",
  },
  wreck: {
    title: "Les épaves",
    seconds: 55,
    stops: ["fish", "market", "yard", "mill"],
    tip: "Contourne les épaves pour traverser la baie en diagonale.",
  },
  convoy: {
    title: "Quart de nuit",
    seconds: 60,
    stops: ["yard", "fish", "mill", "market", "light"],
    tip: "Deux navettes croisent dans le chenal. Guette leurs feux rouges.",
  },
} as const;
export type Voyage = keyof typeof voyages;
export const voyageId = (v: Voyage) => "dominus-harbor-" + v;
export const tug = "harbor-tug";

export function buildHarbor(v: Voyage): AgentWorldDefinition {
  const voyage = voyages[v],
    night = v === "convoy";
  const entities: Entity[] = [];
  const spawn: V = [0, 0, 9.7];
  const mat = (color: string, glow = 0) => ({ color, roughness: 0.72, emissive: color, emissiveIntensity: glow });
  function box(id: string, position: V, size: V, color: string, parentId?: string, glow = 0) {
    const [width, height, depth] = size;
    entities.push({
      id,
      type: "box",
      ...(parentId ? { parentId } : {}),
      transform: { position },
      geometry: { width, height, depth },
      material: mat(color, glow),
      castShadow: true,
    });
  }
  function disk(id: string, position: V, radius: number, height: number, color: string, solid = false) {
    entities.push({
      id,
      type: "cylinder",
      transform: { position },
      geometry: { radius, height, radialSegments: 24 },
      material: mat(color),
      receiveShadow: true,
      ...(solid ? { physics: { mode: "static" as const, friction: 0, restitution: 0.27 } } : {}),
    });
  }
  function port(model: string, id: string, x: number, y: number, z: number, fitSize: number, yaw = 0) {
    entities.push({
      id,
      type: "model",
      asset: { id: model === "crateshed" ? "archive-dominus-port-crateshed" : "port-" + model, fitSize },
      label: "Dominus · " + model,
      transform: { position: [x, y, z], rotationDegrees: [0, yaw, 0] },
      castShadow: true,
      receiveShadow: true,
      tags: ["dominus-model:port_" + model, "harbor-landmark"],
    });
  }
  entities.push(
    {
      id: "harbor-water",
      type: "water",
      water: {
        size: 220,
        color: night ? "#073057" : "#10677b",
        reflection: false,
        sunColor: night ? "#13334a" : "#235461",
        flowSpeed: 0.6,
      },
    },
    {
      id: "harbor-sun",
      type: "directional-light",
      castShadow: true,
      intensity: night ? 0.55 : 2,
      material: { color: night ? "#aecaff" : "#ffe2b3" },
      transform: { position: [-18, 28, 12] },
    },
    {
      id: "harbor-sky",
      type: "ambient-light",
      intensity: night ? 0.56 : 1.13,
      material: { color: night ? "#99adff" : "#fff5e8" },
    },
  );
  for (const key of Object.keys(docks) as Stop[]) {
    const [label, x, z, model, fit, lift] = docks[key];
    const a = x ? Math.sign(x) * 17.4 : 0,
      b = x ? z : Math.sign(z) * 16.1;
    disk(key + "-rock", [a, -0.65, b], 3.55, 2.1, "#786451", true);
    disk(key + "-sand", [a, 0.42, b], 3.5, 0.18, "#d0b176");
    port(model, key + "-place", a, 0.51 + lift, b, fit, x < 0 ? 40 : -30);
    const angle = x ? Math.sign(x) * -90 : z > 0 ? 180 : 0;
    port("minidock", key + "-pier", a - Math.sign(a) * 3.45, 0.19, b - (x ? 0 : Math.sign(z) * 3.45), 2.5, angle);
    const id = "dock-" + key;
    entities.push(
      {
        id,
        label,
        type: "sphere",
        geometry: { radius: 1.68 },
        transform: { position: [x, 0, z] },
        visible: false,
        physics: { mode: "trigger" },
        tags: ["harbor-stop"],
      },
      {
        id: id + "-rim",
        type: "torus",
        geometry: { radius: 1.6, tube: 0.095 },
        transform: { position: [x, 0.14, z], rotationDegrees: [90, 0, 0] },
        material: mat("#ffd66c", 1.3),
      },
    );
    if (night)
      entities.push({
        id: id + "-lamp",
        type: "point-light",
        marker: false,
        intensity: 35,
        distance: 10,
        material: { color: "#ffbd60" },
        transform: { position: [(x + a) / 2, 3, (z + b) / 2] },
      });
  }
  for (const side of [-1, 1]) {
    for (const axis of ["x", "z"]) {
      const across = axis === "z",
        id = axis + side;
      entities.push({
        id: "limit" + id,
        type: "box",
        geometry: { width: across ? 42 : 1, depth: across ? 1 : 36, height: 4 },
        transform: { position: across ? [0, 0, side * 16] : [side * 20, 0, 0] },
        physics: { mode: "static", friction: 0, restitution: 0.28 },
        visible: false,
      });
      for (let i = -4; i <= 4; i++) {
        const point: V = across ? [i * 4.3, 0, side * 15.45] : [side * 19.45, 0, i * 3.4];
        disk("buoy" + id + "-" + i, point, 0.27, 0.8, "#fe532c");
        box("buoy-tip" + id + "-" + i, [point[0], 0.45, point[2]], [0.33, 0.26, 0.33], "#fff1cc", undefined, 0.8);
      }
    }
  }
  if (v !== "bay") {
    for (const s of [-1, 1]) {
      const x = s * 5,
        z = v === "wreck" ? s * 1.2 : 0;
      disk("reef" + s, [x, -0.8, z], 2.38, 2, "#4f4645", true);
      port(s === 1 ? "sunkship" : "shippiece", "wreck" + s, x, 1.04, z, 5.2, 40 * s);
    }
  }
  function boat(id: string, position: V, color: string, lane?: number) {
    const hull = id + "-hull",
      player = id === tug;
    const pathId = id + "-route";
    if (lane)
      entities.push({
        id: pathId,
        type: "spline",
        visible: false,
        path: {
          points: [
            [-13, 0, lane],
            [13, 0, lane],
          ],
          closed: true,
          tension: 0,
        },
      });
    // The hidden Rapier body slides in the XZ plane. Steering anchors the
    // visual hull to its centre and yaws its bow toward the throttle.
    entities.push(
      {
        id,
        label: player ? "Remorqueur" : "Navette",
        type: "sphere",
        geometry: { radius: 1 },
        visible: false,
        transform: { position },
        physics: { mode: "dynamic", mass: player ? 1 : 2, friction: 0, restitution: 0.3, linearDamping: 1 },
        steering: {
          arrowId: hull,
          arrowLift: 0,
          headingDegrees: 0,
          force: player ? 24 : 40,
          speedCap: player ? 9 : 6,
          ...(lane ? { waypoints: { pathId, index: lane > 0 ? 1 : 0, reachRadius: 1.2, cruiseSpeed: 5 } } : {}),
        },
      },
      { id: hull, type: "group", transform: { position: [...position] } },
    );
    box(id + "-keel", [0, 0.24, 0], [1.6, 0.65, 2.6], color, hull, 0.32);
    box(id + "-deck", [0, 0.61, 0.04], [1.42, 0.16, 2.38], "#ffedd0", hull, 0.3);
    box(id + "-cabin", [0, 1, -0.3], [1, 0.7, 0.94], "#10344a", hull);
    box(id + "-roof", [0, 1.39, -0.3], [1.16, 0.16, 1.04], player ? "#fff5c2" : "#ff4b39", hull, 1);
    box(id + "-crate", [0, 0.94, 0.75], [0.81, 0.55, 0.75], player ? "#f68c21" : "#a12822", hull, 0.35);
    box(id + "-prow", [0, 0.75, -1.05], [0.87, 0.25, 0.26], player ? "#30ffe3" : "#ff2935", hull, 1.6);
    for (const s of [-1, 1]) box(id + "-fender" + s, [s * 0.84, 0.37, 0.31], [0.17, 0.44, 1.52], "#183044", hull);
  }
  boat(tug, spawn, "#ff8b14");
  if (night) {
    boat("pilot-a", [-10, 0, 4.6], "#df3033", 4.6);
    boat("pilot-b", [10, 0, -4.6], "#df3033", -4.6);
  }
  return {
    schema: "graphysx.agent-world/v2",
    id: voyageId(v),
    label: "Dominus · " + voyage.title,
    environment: {
      envelope: { fogNear: 210, fogFar: 390, cameraFar: 480 },
      sky: null,
      background: night ? "#061932" : "#145472",
      ground: { visible: false, grid: false, size: 60, color: "#125a70", gridColor: "#125a70" },
      physics: { gravity: [0, 0, 0] },
    },
    entities,
    rules: {
      schema: "graphysx.agent-rules/v1",
      subjectId: tug,
      spawn: { entityId: tug },
      presentation: { sourceId: voyageId(v) },
      timer: { limitSeconds: voyage.seconds },
      checkpoints: voyage.stops.map((k) => ({ triggerId: "dock-" + k, label: docks[k][0], centerOnly: true })),
      finish: { triggerId: "dock-home", centerOnly: true },
    },
  };
}
