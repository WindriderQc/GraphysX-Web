import type { AgentWorldEntityDefinition, AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";
import type { PlatformHost } from "./platform-host";
import evidence from "./content/shadow-room2.json";

const vector = (tuple: number[]): AgentWorldVector3 => [tuple[0], tuple[1], tuple[2]];
const scaled = (value: number): AgentWorldVector3 => [value, value, value];

export const SHADOW_ROOM2_ID = "archive-shadow-room2";

export function composeShadowRoom2(api: GraphysXAgentWorldApi) {
  const source = evidence.native;
  const lightPosition = vector(source.light.position);
  // The room keeps its source diffuse and normal maps. The cubic D3D depth
  // pass is represented by the current renderer's point-shadow sampler.
  const entities: AgentWorldEntityDefinition[] = [
    {
      id: "room2-shell", type: "mesh", label: "Salle · room2.tvm", mesh: evidence.room,
      transform: { position: vector(source.room.position), scale: scaled(source.room.scale) },
      material: {
        color: "#ffffff", texture: { id: "common-tv3dlogo-diffuse" },
        normalTexture: { id: "common-tv3dlogo-normal" }, normalScale: 1,
        shader: { id: "archive-meshlight", lightPosition, lightColor: source.light.color, parallaxStrength: .04, specularMultiplier: 5,
          specularTexture: { id: "common-tv3dlogo-diffuse" } },
      },
      castShadow: true, receiveShadow: true, tags: ["archive", "room2-source-shell", "environment-backdrop"],
    },
    {
      id: "room2-teapot", type: "mesh", label: "Théière · CreateTeapot", mesh: evidence.teapot,
      transform: { position: vector(source.teapot.position), scale: scaled(source.teapot.scale) },
      material: { color: "#dedad2", roughness: .42, metalness: .06 },
      castShadow: true, receiveShadow: true, tags: ["archive", "room2-source-teapot"],
    },
    {
      id: "room2-light", type: "point-light", label: "Point lumineux · Room2", transform: { position: lightPosition },
      material: { color: source.light.color }, intensity: 380, distance: 96, marker: false, castShadow: true,
      tags: ["archive", "room2-source-light"],
    },
    {
      id: "room2-light-sphere", type: "sphere", label: "Repère du point lumineux",
      transform: { position: lightPosition }, geometry: { radius: source.light.radius, radialSegments: 4 },
      material: { color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1 }, castShadow: false, receiveShadow: false,
      tags: ["archive", "room2-light-marker"],
    },
    { id: "room2-inspection-fill", type: "ambient-light", label: "Éclairage d’inspection", intensity: .15, material: { color: "#ffffff" } },
  ];
  return api.create({
    schema: "graphysx.agent-world/v2", id: SHADOW_ROOM2_ID, label: "Salle d’ombres Room2",
    environment: {
      background: "#17202d", ground: { visible: false, color: "#384752", grid: false, gridColor: "#4b5964", size: 50 },
      lighting: { source: "studio", intensity: .13, yawDegrees: 0, backgroundIntensity: 0, backgroundBlur: 0 },
      envelope: { cameraFar: 1500, fogNear: 1000, fogFar: 1500 },
    }, entities,
  });
}

export function frameShadowRoom2(host: PlatformHost) {
  const [x, y, z] = evidence.native.camera.position;
  host.frameView([x, y, -z], vector(evidence.native.camera.target), 0);
}
