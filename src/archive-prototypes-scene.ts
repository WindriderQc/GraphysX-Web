import { CatmullRomCurve3, Euler, Quaternion, Vector3 } from "three";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldSplinePath } from "./agent-world-runtime";
import type { ArchivePrototypesSource, PrototypeKind, PrototypeVector } from "./archive-prototypes-source";
import { createSplineChordClock } from "./agent-world-spline-clock";
export const PROTOTYPE_CARRIER = "spline-airplane-carrier";
export const prototypeWorldId = (kind: PrototypeKind) => `archive-${kind}`;
export function prototypePathLength(path: AgentWorldSplinePath, lookAheadNodes?: number): number {
  const curve = new CatmullRomCurve3(path.points.map(point => new Vector3(...point)), path.closed ?? false, "catmullrom", path.tension ?? .5);
  return Math.max(.0001, lookAheadNodes === undefined ? curve.getLength() : createSplineChordClock(curve, lookAheadNodes).length);
}
/** Rebase only this follower on the existing clock; never replace the user's document. */
export function restartSplinePhase(elapsed: number, speed: number, length: number): number { return ((-(elapsed * speed / length) % 1) + 1) % 1; }
export function buildPrototypeScene(source: ArchivePrototypesSource, kind: PrototypeKind): AgentWorldDefinition {
  const entities: AgentWorldEntityDefinition[] = [{ id: "prototype-fill", type: "ambient-light", intensity: .95, material: { color: "#dce9f3" }, tags: ["presentation-adapter"] }];
  if (kind === "blender-level1") entities.push(
    { id: "blender-level1-surface", label: "Level1 · surface Blender évaluée", type: "model", asset: { ...source.models.level1, format: "graphysx-mesh-json" }, tags: ["archive-prototype", "native-blender", "prototype-subject"] },
    { id: "blender-level1-lamp", label: "Lamp · position d’origine, intensité adaptée", type: "point-light", transform: { position: source.level1.lamp.position }, intensity: 100, distance: source.level1.lamp.distance, material: { color: "#ffffff" }, tags: ["source-lamp", "presentation-adapter"] },
    { id: "prototype-key", type: "directional-light", transform: { position: [10, 45, 35] }, intensity: 2, material: { color: "#fff5e0" }, tags: ["presentation-adapter"] },
  );
  else {
    entities.push({ id: "prototype-key", type: "directional-light", transform: { position: [40, 80, 20] }, intensity: 2.4, material: { color: "#fff2d9" }, tags: ["presentation-adapter"] },
      { id: "spline-current-path", label: "Boucle BallZ2015 · spline TV3D", type: "spline", path: { points: source.spline.points, closed: true, tension: source.spline.tension }, material: { color: "#45dfd0" }, tags: ["archive-prototype", "prototype-subject"] },
      { id: PROTOTYPE_CARRIER, label: "Airplane · contrôleur de trajet", type: "group", transform: { position: source.spline.points[0] }, behaviors: [{ id: "source-spline-follow", type: "follow-spline", splineId: "spline-current-path", speed: source.spline.speed, loop: true, orientToPath: true, lookAheadNodes: source.spline.lookAheadNodes }], tags: ["archive-prototype", "prototype-subject"] },
      { id: "spline-airplane", label: "Airplane.x · modèle du formulaire BallZ2015", parentId: PROTOTYPE_CARRIER, type: "model", asset: { ...source.models.plane, format: "graphysx-mesh-json", fitSize: source.spline.planeFitSize }, transform: { position: source.spline.planeOffset, rotationDegrees: [0, 180, 0] }, tags: ["archive-prototype", "native-x", "prototype-subject"] });
    const up = new Vector3(0, 1, 0);
    for (const [i, point] of source.spline.points.entries()) {
      entities.push({ id: `spline-node-${i}`, label: `Point d’origine ${i + 1}`, type: "sphere", transform: { position: point }, geometry: { radius: .35 }, material: { color: "#ffcf65", emissive: "#664519" }, tags: ["archive-prototype", "source-node", "prototype-subject"] });
      if (!i) continue;
      const a = new Vector3(...source.spline.points[i - 1]), b = new Vector3(...point), d = b.clone().sub(a), e = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(up, d.clone().normalize()));
      entities.push({ id: `spline-source-segment-${i}`, label: `Spline3D · segment ${i}`, type: "cylinder", geometry: { radius: .055, height: d.length() }, transform: { position: a.add(b).multiplyScalar(.5).toArray() as PrototypeVector, rotationDegrees: [e.x, e.y, e.z].map(r => r * 180 / Math.PI) as PrototypeVector }, material: { color: "#ffcf65", emissive: "#664519" }, tags: ["archive-prototype", "source-polyline", "prototype-subject"] });
    }
  }
  return { schema: "graphysx.agent-world/v2", id: prototypeWorldId(kind), label: kind === "blender-level1" ? "Level1 · prototype Blender" : "Spline · le trajet retrouvé", environment: { background: "#0b1c2c", sky: null, ground: { visible: false, grid: false, size: 200, color: "#193748", gridColor: "#356379" }, envelope: { cameraFar: 1500, fogNear: 1200, fogFar: 1450 }, lighting: { source: "sky", intensity: .5, yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 } }, entities };
}
