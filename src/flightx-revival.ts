import source from "./content/flightx-source.json";
import { atmelAtmosphere } from "./atmel-atmosphere";
import type { AgentWorldCommand, AgentWorldDefinition, AgentWorldEntityDefinition, GraphysXAgentWorldApi } from "./agent-world-runtime";

export const FLIGHTX_SOURCE = source;
export const FLIGHTX_START: [number, number, number] = [0, source.presentation.liftY, 0];
const scale = source.presentation.worldScale;
const [chaseX, chaseY, chaseZ] = source.sourceCamera.offset;
export const FLIGHTX_CHASE = [chaseX * scale, chaseY * scale, -chaseZ * scale] as const;
// TV3DMoteur selects degrees. FlightXScene passes factor * PI / 180 * elapsed milliseconds.
const degreesPerSecond = Math.PI / 180 * 1000;
const visitSpeed = 18;
// MoveRelative takes a distance in scene coordinates, independent of the model's display scale.
const sourceSpeed = source.sourceControls.thrustPerElapsedUnit * 1000 * scale;

/** Preserve the source origins and relative transforms behind one disclosed world scale/lift. */
export function buildRecoveredFlightX(): AgentWorldDefinition {
  return {
    schema: "graphysx.agent-world/v2", id: "archive-flightx", label: "FlightX · original TVM airplane and native pipe composition",
    environment: { background: "#7eabc6", ground: { visible: true, size: 2000, color: "#4a655d", grid: true, gridColor: "#739588" },
      envelope: { cameraFar: 600, fogNear: 300, fogFar: 550 },
      lighting: { source: "studio", intensity: .8, yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 } },
    entities: [
      { id: "flight-fill", type: "ambient-light", intensity: 1 },
      { id: "flight-plane", type: "group", label: "FlightX · Airplane.tvm", transform: { position: [...FLIGHTX_START] },
        behaviors: [{ id: "flight-control", type: "flight", speed: visitSpeed, forwardAxis: "-z",
          rollRateDegrees: .9 * degreesPerSecond, pitchUpDegrees: .4 * degreesPerSecond, pitchDownDegrees: .5 * degreesPerSecond }],
        tags: ["archive", "adapted-kinematics", "archive-motion", "flightx-tv3d-axes"] },
      { id: "flight-plane-model", type: "model", parentId: "flight-plane", label: "Airplane.tvm · 48 original surface groups",
        asset: { id: source.models.airplane.id, url: source.models.airplane.url }, transform: { scale: [scale, scale, scale], rotationDegrees: [0, 0, 0] },
        tags: ["native-tvm", "source-origin-preserved", "source-orientation", "source-materials-pbr-adapter"] },
      { id: "flight-source-pipe", type: "model", label: "pipe1.tvm · original scale 5 and position (0,−500,0)",
        asset: { id: source.models.pipe.id, url: source.models.pipe.url },
        transform: { position: [0, FLIGHTX_START[1] + source.sourceComposition.pipe.position[1] * scale, 0],
          scale: [5 * scale, 5 * scale, 5 * scale] }, tags: ["native-tvm", "source-origin-preserved", "source-relative-placement", "source-materials-pbr-adapter"] },
      ...Array.from({ length: 8 }, (_, index): AgentWorldEntityDefinition => ({
        id: "flight-guide-" + index, type: "torus", label: "Repère de visite moderne " + (index + 1),
        geometry: { radius: 6, tube: .15 }, transform: { position: [Math.cos(index) * 6, 16 + Math.sin(index) * 6, -25 - index * 35] },
        material: { color: "#ffcc78", emissive: "#7a471a", emissiveIntensity: .2 }, tags: ["adapted-inspection-marker", "no-source-race-layout"],
      })),
    ],
  };
}

/** An undoable pose preset, preserving material edits, labels, extra entities and model data. */
export function applyFlightxPose(api: GraphysXAgentWorldApi, native: boolean, revision: "atmel" | "ballz2011" = "atmel", phase = 0) {
  const modelScale = scale * (native && revision === "ballz2011" ? .1 : 1);
  const document = api.exportDocument();
  const plane = document?.entities.find(entity => entity.id === "flight-plane");
  const control = plane?.behaviors?.find(behavior => behavior.type === "flight" && behavior.id === "flight-control");
  const speed = native ? sourceSpeed : visitSpeed;
  const changes: AgentWorldCommand[] = [];
  const atmel = native && revision === "atmel";
  const state = api.state();
  const sky = state?.environment.dayNight;
  if (state && (atmel || (sky?.day.sky === "lostvalley" && sky.night.sky === "clearnight"))) {
    changes.push({ op: "set-environment", environment: {
      dayNight: atmel ? atmelAtmosphere(phase, state.elapsedSeconds) : null,
      ground: { ...state.environment.ground, visible: !atmel, grid: !atmel },
    } });
  }
  if (control?.type === "flight" && control.speed !== speed) {
    changes.push(
      { op: "detach-behavior", id: "flight-plane", behaviorId: "flight-control" },
      { op: "attach-behavior", id: "flight-plane", behavior: { ...control, speed } },
    );
  }
  return api.transaction([
    ...changes,
    { op: "update", id: "flight-plane", patch: { transform: { position: [...FLIGHTX_START], rotationDegrees: [0, 0, 0] } } },
    { op: "update", id: "flight-plane-model", patch: { transform: { rotationDegrees: [0, 0, 0], scale: [modelScale, modelScale, modelScale] } } },
    ...Array.from({ length: 8 }, (_, index) => ({ op: "update" as const, id: "flight-guide-" + index, patch: { visible: !native } })),
  ]);
}
