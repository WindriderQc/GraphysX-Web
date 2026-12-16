import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import { BALLZ2015_PICKUP_PRESET } from "./agent-world-native-particles";
import source from "../server/ballz2015-course.json";
import { ballz2015HostEntities } from "./ballz2015-host-scene";
import { ballz2015LiftJoint } from "./ballz2015-slider";

export const BALLZ2015_BALL = "ballz2015-ball";
export const BALLZ2015_AIM = "ballz2015-ball-aim";
export const BALLZ2015_ARENA = "ballz2015-arena";
export const BALLZ2015_BURST = "ballz2015-burst";

const { radius, position: [x, y, z], mass, maximumTorque, aimRadiusMultiplier } = source.player;
const spawn: AgentWorldVector3 = [x, y, -z];

export function buildBallz2015Course(rings: AgentWorldEntityDefinition[]): AgentWorldDefinition {
  return {
    schema: "graphysx.agent-world/v2",
    id: "archive-ballz2015-course",
    label: "BallZ2015 · Deux anneaux",
    environment: {
      background: "#101f2c",
      ground: { visible: false, grid: false, size: 14, color: "#233c50", gridColor: "#53708a" },
      lighting: { source: "studio", intensity: .8, yawDegrees: 0, backgroundIntensity: 0, backgroundBlur: 0 },
    },
    entities: [
      { id: "ballz2015-fill", type: "ambient-light", label: "Lumière du plateau", intensity: 1.1, material: { color: "#d8ebff" } },
      {
        id: "ballz2015-key", type: "directional-light", label: "Éclairage de Suzanne",
        transform: { position: [-4, 8, 5] }, intensity: 2.2, material: { color: "#fff4df" },
      },
      {
        id: BALLZ2015_ARENA, type: "model", label: "Suzanne · maillage de la sauvegarde",
        asset: { id: source.arena.asset },
        physics: { mode: "static", material: "ground", collider: "trimesh", friction: .55, restitution: .26 },
        receiveShadow: true, tags: ["archive", "ballz2015-course"],
      },
      {
        id: BALLZ2015_BALL, type: "sphere", label: "BallZShell",
        transform: { position: spawn }, geometry: { radius, radialSegments: 32 },
        material: { color: "#b9eaff", opacity: .35, roughness: .18, metalness: .18 },
        physics: { mode: "dynamic", material: "ball", mass, friction: .55, restitution: .26 },
        steering: { headingDegrees: 0, driveMode: "torque", force: maximumTorque, speedCap: 2.3, turnRateDegrees: 240, jumpImpulse: 3, arrowId: BALLZ2015_AIM, arrowLift: 0 },
        tags: ["player", "ballz2015-course"],
      },
      {
        id: BALLZ2015_AIM, type: "model", label: "BallZCtrl · FireArrow", transform: { position: spawn },
        asset: { id: source.arrow.asset, fitSize: radius * 2 * aimRadiusMultiplier }, castShadow: false,
      },
      ...rings.map((ring): AgentWorldEntityDefinition => ({
        ...ring,
        physics: { mode: "trigger" },
        tags: [...(ring.tags ?? []), "ballz2015-course-ring"],
        interactions: [{ id: "collect", type: "toggle-visibility", label: "Ramasser", targetIds: [ring.id!] }],
      })),
      {
        id: BALLZ2015_BURST, type: "emitter", label: "Éclat de ramassage",
        emitter: { preset: BALLZ2015_PICKUP_PRESET, enabled: false },
        interactions: [{ id: "coin", type: "play-sound", label: "Son de pièce", sound: "coin", positional: false }],
      },
      ...ballz2015HostEntities(),
    ],
    joints: [ballz2015LiftJoint],
    rules: {
      schema: "graphysx.agent-rules/v1", subjectId: BALLZ2015_BALL,
      spawn: { entityId: BALLZ2015_BALL, position: spawn },
      completion: "collectibles",
      // The archived Newton query compares a .1 sphere and a .05 sphere.
      collectibles: { tag: "ballz2015-course-ring", targetCount: source.rings.toFinish, proximityRadius: radius + source.rings.radius },
      presentation: {
        sourceId: "ballz2015", hud: { fields: ["time", "score", "speed"], speed: "velocity", ringTokens: true },
        camera: { mode: "follow", position: [0, 2.9, 2.4], fov: 48, smoothing: 9 },
      },
    },
  };
}
