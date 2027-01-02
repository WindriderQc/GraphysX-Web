import type {
  AgentWorldDefinition,
  AgentWorldEntityDefinition as Entity,
  AgentWorldVector3 as V,
} from "./agent-world-runtime";
import { ARCHIVE_MILKYWAY_CONSTANTS as source } from "./archive-milkyway";

type Body = "earth" | "moon" | "venus" | "mars";
type Course = {
  name: string;
  hint: string;
  start: number;
  wells: [Body, number, number, number][];
  gates: [number, number][];
  end: number;
};
export const courses: Record<string, Course> = {
  moon: {
    name: "Premier envol",
    hint: "Passe sous la Lune. Ajuste l’angle pour que le pointillé touche le portail.",
    start: 2,
    wells: [["moon", 0, 0, 95]],
    gates: [],
    end: -1.6,
  },
  venus: {
    name: "Le crochet",
    hint: "Franchis la balise dorée avant de rejoindre le portail turquoise.",
    start: 0,
    wells: [["venus", -1, -1, 170]],
    gates: [[0, -4.6]],
    end: -2.9,
  },
  earth: {
    name: "Terre et Lune",
    hint: "La prévision s’arrête à mi-parcours. Réduis la puissance pour courber davantage.",
    start: 3,
    wells: [
      ["earth", 0, 0, 220],
      ["moon", 9, -5, 90],
    ],
    gates: [[0, 4.6]],
    end: -2.9,
  },
  mars: {
    name: "Le grand détour",
    hint: "Frôle Mars par le haut et traverse les deux balises dans l’ordre.",
    start: -4,
    wells: [["mars", 0, 0, 330]],
    gates: [
      [-5, -6.9],
      [6, -6.8],
    ],
    end: -4.3,
  },
  trio: {
    name: "Entre trois mondes",
    hint: "Vise l’ouverture entre Vénus et la Terre. Compare tes essais avec la trace du dernier tir.",
    start: 4,
    wells: [
      ["venus", -7, -2, 170],
      ["earth", 2, 5, 238],
      ["moon", 9, -4, 110],
    ],
    gates: [
      [-6, 1],
      [4, -4.1],
    ],
    end: -2.1,
  },
};
export const routes = Object.keys(courses);
export const orbitalId = (route: string) => "voie-lactee-shot-" + route;
export const probeId = "orbital-probe";
export const stepSeconds = 1 / 60;
export const shotLimit = 7;
export function buildShot(route: string): AgentWorldDefinition {
  if (!routes.includes(route)) throw Error("Unknown orbital course");
  const level = courses[route];
  const entities: Entity[] = [
    {
      id: "starlight",
      type: "directional-light",
      transform: { position: [-14, 18, -12] },
      intensity: 2.35,
      material: { color: "#fffbef" },
    },
    { id: "sky-light", type: "ambient-light", intensity: 0.56, material: { color: "#bdceff" } },
    {
      id: probeId,
      type: "sphere",
      label: "Sonde",
      transform: { position: [-16, 0, level.start] },
      geometry: { radius: 0.4 },
      material: { color: "#ffffff", emissive: "#ffcb77", emissiveIntensity: 1.7 },
      physics: { mode: "dynamic", mass: 1, friction: 0, linearDamping: 0, angularDamping: 0, restitution: 0 },
      steering: { headingDegrees: 90, kickImpulse: 20 },
      tags: ["orbital-probe"],
    },
  ];
  // The archive radii share one display scale. This game lays them out in
  // the XZ plane. Each separate well can be adjusted in Studio.
  for (const [body, x, z, strength] of level.wells) {
    const radius = source[body].radius * 0.5,
      position: V = [x, 0, z];
    const tilt = body === "earth" ? source.earth.tiltDegrees : 0;
    entities.push(
      {
        id: body,
        type: "sphere",
        geometry: { radius, radialSegments: 64 },
        transform: { position, rotationDegrees: [72, 0, tilt] },
        material: { color: "#ffffff", texture: { id: body === "earth" ? "earth-surface" : body }, roughness: 1 },
        tags: ["orbital-body", "archive-voie-lactee"],
        ...(body === "earth"
          ? {
              behaviors: [
                {
                  id: "earth-spin",
                  type: "spin" as const,
                  axis: "y" as const,
                  speedDegrees: source.earth.spinDegreesPerSecond,
                },
              ],
            }
          : {}),
      },
      {
        id: body + "-gravity",
        type: "force-field",
        transform: { position: [...position] },
        forceField: {
          kind: "attractor",
          shape: "sphere",
          radius: 18,
          minimumDistance: radius,
          edgeSoftness: 1 / 6,
          strength,
          visualize: false,
          affectsTags: [probeId],
        },
        tags: ["orbital-gravity"],
      },
    );
    if (body === "earth")
      entities.push({
        id: "clouds",
        type: "sphere",
        geometry: { radius: source.clouds.radius * 0.5, radialSegments: 64 },
        transform: { position: [...position], rotationDegrees: [72, 0, tilt] },
        material: { texture: { id: "earth-clouds-alpha" }, opacity: 0.68, color: "#ffffff" },
        behaviors: [
          { id: "cloud-spin", type: "spin", axis: "y", speedDegrees: source.clouds.spinDegreesPerSecond },
        ],
      });
  }
  function ring(id: string, position: V, radius: number, color: string) {
    entities.push(
      {
        id,
        type: "sphere",
        visible: false,
        transform: { position },
        geometry: { radius },
        physics: { mode: "trigger" },
      },
      {
        id: id + "-rim",
        type: "torus",
        geometry: { radius, tube: 0.11, radialSegments: 64 },
        transform: { position: [...position], rotationDegrees: [90, 0, 0] },
        material: { color, emissive: color, emissiveIntensity: 1.35 },
      },
    );
    return { triggerId: id, centerOnly: true };
  }
  const checkpoints = level.gates.map(([x, z], i) => ({
    ...ring("gate-" + i, [x, 0, z], 1.32, "#ffb343"),
    label: "Balise " + (i + 1),
  }));
  const finish = ring("portal", [16, 0, level.end], 1.6, "#36eac7");
  return {
    schema: "graphysx.agent-world/v2",
    id: orbitalId(route),
    label: "Fronde · " + level.name,
    environment: {
      sky: "clearnight",
      background: "#060921",
      envelope: { fogNear: 210, fogFar: 440, cameraFar: 650 },
      ground: { visible: false, grid: false, size: 50, color: "#101124", gridColor: "#101124" },
      physics: { gravity: [0, 0, 0] },
    },
    entities,
    rules: {
      schema: "graphysx.agent-rules/v1",
      subjectId: probeId,
      spawn: { entityId: probeId },
      presentation: { sourceId: orbitalId(route) },
      checkpoints,
      finish,
      timer: { limitSeconds: shotLimit },
    },
  };
}
