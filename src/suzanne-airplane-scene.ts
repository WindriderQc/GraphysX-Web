import { Euler, Quaternion, Vector3 } from "three";
import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import source from "./content/suzanne-airplane.json";

export const SUZANNE_AIRPLANE_ID = "native-suzanne-airplane";
export const SUZANNE_FLIGHT_TAG = "suzanne-source-flight";

const pathId = "native-suzanne-airplane-path";
const carrierId = "native-suzanne-airplane-carrier";
const guideId = "native-suzanne-airplane-guide";
export const SUZANNE_SCALE = 2.4;
export const suzanneWorldPosition = ([x, y, z]: number[]): AgentWorldVector3 => [
  (x - 20) * SUZANNE_SCALE, y * SUZANNE_SCALE, (z - 20) * SUZANNE_SCALE,
];
const scale = SUZANNE_SCALE;

export const suzanneAirplaneEvidence = source;

export function suzanneAirplaneEntities(): AgentWorldEntityDefinition[] {
  // Match both recovered Suzanne boards. The separate spline visit uses a
  // different basis. Scene3D's XML reader forwards x/y/z unchanged.
  const points = source.points.map(suzanneWorldPosition);
  const entities: AgentWorldEntityDefinition[] = [
    {
      id: pathId, type: "spline", label: "Avion · boucle de vol",
      visible: false, path: { points, closed: true, tension: source.native.tension }, tags: [SUZANNE_FLIGHT_TAG],
    },
    {
      id: carrierId, type: "group", label: "Avion · mouvement sur la spline",
      transform: { position: points[0] },
      behaviors: [{
        id: "native-suzanne-airplane-flight", type: "follow-spline", splineId: pathId,
        speed: source.native.speed * scale, loop: source.native.loop, orientToPath: true,
        lookAheadNodes: source.native.lookAheadNodes,
      }],
      tags: [SUZANNE_FLIGHT_TAG],
    },
    {
      id: SUZANNE_AIRPLANE_ID, type: "model", parentId: carrierId, label: "AirplaneLP · TVM",
      asset: { ...source.model, format: "graphysx-mesh-json" },
      transform: { scale: [scale, scale, scale], rotationDegrees: [0, 180, 0] },
      castShadow: false, tags: [SUZANNE_FLIGHT_TAG, "native-tvm"],
    },
    { id: guideId, type: "group", label: "Trajet de l’avion · segments jaunes", tags: [SUZANNE_FLIGHT_TAG] },
  ];

  // The archived Spline3D draws the open polyline, independently of the
  // smooth loop the plane follows. These editable segments keep its corners.
  const up = new Vector3(0, 1, 0);
  for (let index = 1; index < points.length; index++) {
    const start = new Vector3(...points[index - 1]);
    const end = new Vector3(...points[index]);
    const direction = end.clone().sub(start);
    const length = direction.length();
    const rotation = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(up, direction.normalize()));
    entities.push({
      id: guideId + "-" + index, type: "cylinder", parentId: guideId, label: "Trajet de l’avion · segment " + index,
      transform: {
        position: start.add(end).multiplyScalar(.5).toArray(),
        rotationDegrees: [rotation.x, rotation.y, rotation.z].map(angle => angle * 180 / Math.PI) as AgentWorldVector3,
      },
      geometry: { height: length, radius: .065 * scale },
      material: { color: "#ffff00", emissive: "#8c7600" }, castShadow: false,
      tags: [SUZANNE_FLIGHT_TAG],
    });
  }
  return entities;
}
