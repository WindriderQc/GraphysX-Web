import type { AgentWorldDefinition, AgentWorldEntityDefinition as Entity } from "./agent-world-runtime";
import type { ImprezaSource, ImprezaVector } from "./impreza-source";
import { assembleImpreza, IMPREZA_PLAYER } from "./impreza-scene";

// Prototype scale/start. The TVM road lies at y=5.2 between concentric
// 28-sided walls. Use their midline instead of mesh vertex storage order.
export function buildRacinxOval(source: ImprezaSource): AgentWorldDefinition {
  const start: ImprezaVector = [29, 4.4, 5];
  const course: Entity[] = [];
  const gates = Array.from({ length: 10 }, (_, i) => {
    const finish = i === 9;
    const angle = (i + 1) * Math.PI / 5;
    const position: ImprezaVector = [29.17 * Math.cos(angle), 5.6, -.965 - 39.35 * Math.sin(angle)];
    const rotationDegrees: ImprezaVector = [0, Math.atan2(29.17 * Math.sin(angle), 39.35 * Math.cos(angle)) * 180 / Math.PI, 0];
    const triggerId = "oval-gate-" + (i + 1);
    const label = finish ? "Arrivée" : "Porte " + (i + 1);
    const width = 14 + 3 * Math.sin(angle) ** 2;
    const color = finish ? "#ffca41" : "#094471";
    course.push(
      { id: triggerId, label, type: "box", transform: { position, rotationDegrees }, visible: false,
        geometry: { width, height: 6, depth: 1 }, physics: { mode: "trigger" }, tags: ["oval-timing"] },
      { id: triggerId + "-arch", label, type: "box", transform: { position: [position[0], 8, position[2]], rotationDegrees },
        geometry: { width, height: .6, depth: .5 }, material: { color }, tags: ["oval-arch"] },
      ...[-1, 1].map(side => ({
        id: triggerId + "-post-" + (side + 1), type: "box" as const, parentId: triggerId + "-arch",
        transform: { position: [side * (width / 2 - 1.25), -2.7, 0] as ImprezaVector },
        geometry: { width: .35, height: 5.4, depth: .5 }, material: { color },
      })),
    );
    return { triggerId, label };
  });
  return {
    schema: "graphysx.agent-world/v2", id: "archive-impreza-oval", label: "RacinX · Piste Ovale",
    environment: {
      background: "#95c6e4", ground: { visible: false, grid: false, size: 200, color: "#395441", gridColor: "#b9caaa" },
      envelope: { cameraFar: 600, fogNear: 180, fogFar: 510 },
      physics: { gravity: [0, -9.81, 0] },
      lighting: { source: "hdri", hdri: "studio-small-08", intensity: .8, yawDegrees: -25, backgroundIntensity: 1, backgroundBlur: 0 },
    },
    entities: [
      { id: "oval-sun", type: "directional-light", intensity: 2.3, transform: { position: [25, 60, 20] }, material: { color: "#fff2da" } },
      { id: "oval-fill", type: "ambient-light", intensity: .8, material: { color: "#d9ecff" } },
      { id: "oval-track", label: "PisteOvale.tvm", type: "model", tags: ["native-tvm", "prototype-oval"],
        asset: { id: "archive-piste-ovale-native", url: "/assets/vehicles/archive-piste-ovale-native.json", format: "graphysx-mesh-json" },
        transform: { scale: [.5, .5, .5] }, physics: { mode: "static", collider: "trimesh" } },
      ...assembleImpreza(source, IMPREZA_PLAYER, start, true), ...course,
    ],
    rules: {
      schema: "graphysx.agent-rules/v1", subjectId: IMPREZA_PLAYER, spawn: { entityId: IMPREZA_PLAYER, position: start },
      checkpoints: gates.slice(0, -1), finish: { triggerId: gates.at(-1)!.triggerId }, laps: 1, timer: {},
    },
  };
}

const key = "graphysx.racinx.oval.v1";
export function readOvalBest(): number | null {
  try {
    const value = Number(localStorage.getItem(key));
    if (Number.isFinite(value) && value > 0) return value;
  } catch { /* Session only. */ }
  return null;
}
export function saveOvalBest(seconds: number): boolean {
  try { localStorage.setItem(key, String(Math.min(seconds, readOvalBest() ?? Infinity))); return true; }
  catch { return false; }
}
