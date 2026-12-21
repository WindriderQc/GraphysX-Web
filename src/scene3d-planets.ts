import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { AgentWorldTextureId } from "./agent-world-textures";
import { ARCHIVE_MILKYWAY_CONSTANTS as milkyWay } from "./archive-milkyway";

export const SCENE3D_PLANET_TAG = "scene3d-planets";

export function scene3dPlanets(place: (point: AgentWorldVector3) => AgentWorldVector3, scale: number, sourceTag: string): AgentWorldEntityDefinition[] {
  const bodies: [string, { position: AgentWorldVector3; radius: number }, AgentWorldTextureId][] = [
    ["Earth", milkyWay.earth, "scene3d-earth"], ["Clouds", milkyWay.clouds, "scene3d-clouds"],
    ["Moon", milkyWay.moon, "moon"], ["Mars", milkyWay.mars, "scene3d-mars"], ["Venus", milkyWay.venus, "venus"],
  ];
  // Scene3D calls the static C++ composition, without the earlier planetary update routine.
  return bodies.map(([label, body, texture]) => ({
    id: `scene3d-${label.toLowerCase()}`, label, type: "sphere",
    transform: { position: place(body.position), rotationDegrees: [0, 0, label === "Earth" ? milkyWay.earth.tiltDegrees : 0] },
    geometry: { radius: body.radius * scale, radialSegments: 32 },
    material: {
      color: "#ffffff", roughness: .9, texture: { id: texture },
      ...(label === "Clouds" && { opacity: .34 }),
    },
    castShadow: false, receiveShadow: false, tags: [sourceTag, SCENE3D_PLANET_TAG],
  }));
}
