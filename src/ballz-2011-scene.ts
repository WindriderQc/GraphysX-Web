import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";

interface TrackModel {
  id: string;
  position: AgentWorldVector3;
  fitSize: number;
}
export interface Ballz2011Host {
  models: Record<"track" | "station" | "ring", TrackModel>;
  entryCamera: { position: AgentWorldVector3; target: AgentWorldVector3 };
  chase: { offset: AgentWorldVector3; fov: number };
}

// The asset loader reflects Z. The source camera, moving path and ring
// positions share the same world coordinates as the two uncentred TVMs.
export function fromTV3D([x, y, z]: AgentWorldVector3): AgentWorldVector3 {
  return [x, y, -z || 0];
}

export function buildBallz2011(host: Ballz2011Host, label: string): AgentWorldDefinition {
  const { track, station, ring } = host.models;
  const spawn: AgentWorldVector3 = [0, 50, 0];
  const subjectId = "level0-shell";
  const terrain = (mesh: TrackModel, name: string): AgentWorldEntityDefinition => ({
    id: mesh.id, label: name, type: "model", asset: { id: mesh.id, fitSize: mesh.fitSize },
    transform: { position: mesh.position }, receiveShadow: true,
    physics: { mode: "static", material: "ground", collider: "trimesh", friction: .01, restitution: .01 },
    tags: ["ballz-2011", "static-track"],
  });
  const points: AgentWorldVector3[] = [[0,20,0], [100,20,0], [100,20,-100], [0,20,-100]];
  return {
    schema: "graphysx.agent-world/v2", id: "native-gameplay-ballz-2011-level0", label,
    environment: {
      sky: "clearblue", ground: { visible: false, size: 400, color: "#394352", grid: false, gridColor: "#687e98" },
      physics: { gravity: [0,-25,0] },
      envelope: { cameraFar: 2000, fogNear: 1500, fogFar: 1900 },
    },
    rules: {
      schema: "graphysx.agent-rules/v1", subjectId, spawn: { entityId: subjectId, position: spawn },
      completion: "manual",
      presentation: {
        sourceId: "ballz-2011-level0", hud: { fields: [] },
        camera: { mode: "follow", position: fromTV3D(host.chase.offset), fov: host.chase.fov },
      },
    },
    entities: [
      terrain(track, "Level0.TVM"),
      terrain(station, "FinishStation.TVM"),
      {
        id: subjectId, type: "sphere", label: "BallZ · Shell", transform: { position: spawn },
        geometry: { radius: 1, radialSegments: 24 },
        material: { color: "#cccccc", opacity: .4, roughness: .2 },
        physics: { mode: "dynamic", mass: 1250, material: "ball", linearDamping: .00001, angularDamping: .00001,
          friction: .01, restitution: .01 },
        // The original b1 applies a fixed 10 * 5000 torque. Web steering
        // lets the player turn it. The local b0 force is not a vertical jump.
        steering: { driveMode: "torque", force: 50000, headingDegrees: -90, jumpImpulse: 0, arrowId: "level0-fire" },
        tags: ["player", "ballz-2011"],
      },
      { id: "level0-fire", type: "model", label: "BallFire · Ctrl", asset: { id: "archive-ballfire", fitSize: 1.3202 },
        transform: { position: spawn }, tags: ["ballz-2011"] },
      // Anneau.cpp sets a nominal value of one. Nothing consumes it.
      ...Array.from({ length: 100 }, (_, i): AgentWorldEntityDefinition => ({
        id: "level0-ring-" + i, label: "Anneau " + i, type: "model",
        asset: { id: ring.id, fitSize: ring.fitSize }, transform: { position: fromTV3D([10*i,-397,10*i]) },
        tags: ["ballz-2011", "reference-ring"],
      })),
      { id: "level0-path", type: "spline", label: "Elevator · trajectoire", visible: false, path: { points, closed: true, tension: .5 } },
      { id: "level0-elevator", type: "sphere", label: "Elevator · test de spline", geometry: { radius: 5 },
        transform: { position: points[0] }, material: { color: "#faad49" },
        behaviors: [{ id: "level0-motion", type: "follow-spline", splineId: "level0-path", speed: 20, loop: true, orientToPath: false }] },
      { id: "level0-box", type: "box", label: "RefBox", transform: { position: [10,10,-10] },
        geometry: { width: 1, height: 1, depth: 1 }, material: { color: "#fad15c" },
        physics: { mode: "dynamic", mass: 1250, material: "ball" } },
      { id: "level0-sun", type: "directional-light", transform: { position: [25,80,55] }, intensity: 2.2, material: { color: "#fff1dc" } },
      { id: "level0-sky", type: "ambient-light", intensity: 1.25, material: { color: "#dcecff" } },
    ],
  };
}
