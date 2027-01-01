import { buildBallz2011, type Ballz2011Host } from "./ballz-2011-scene";
import { Euler, Quaternion } from "three";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";
import type { AgentWorldRulesDefinition } from "./agent-world-rules";
import { composeSuzanne1 } from "./archive-suzanne1-scene";
import { composeSuzanne2, type Suzanne2GateMode } from "./archive-suzanne2-scene";
import { ARCHIVE_BALLZ_LEVELS, toPlatformRows } from "./archive-ballz-levels";
import { parseLevelAscii } from "./agent-level-library";
import { composeBallzLevel } from "./ballz-level-scene";
import { composeArchiveLevel3 } from "./archive-level3-scene";
import { buildBallz18, type Ballz18Source } from "./ballz18-scene";
import { SUZANNE_SCALE, suzanneAirplaneEntities } from "./suzanne-airplane-scene";
import { scene3dHostEntities, scene3dPlayerEntities } from "./scene3d-host-scene";
import { scene3dCubxEntities } from "./scene3d-cubx-scene";
import { composeArduinoRules } from "./arduino-native-scene";
import suzanne1 from "./content/suzanne1-ascii-scene.json";
import suzanne2 from "./content/suzanne2-ascii-scene.json";

export const NATIVE_GAMES_SOURCE = "/assets/ports/native-gameplay-v6.json";
export type NativeGameProfile = { id: string; label: string; base: "suzanne1" | "suzanne2" | "archive1" | "archive2" | "level3" | "ballz18" | "math" | "level0"; kind: "collection" | "lap-score" | "laps" | "formula" | "experiment"; summary: string; cameraNote: string; sources: string[]; next?: string };
export type NativeGamesSource = { ballz2011: Ballz2011Host; schema: string; sources: { family: string; path: string; bytes: number; sha256: string }[]; profiles: NativeGameProfile[]; unityCamera: { position: AgentWorldVector3; target: AgentWorldVector3; fov: number; followScriptAttached: boolean }; findings: { id: string; state: string; sources: string[]; detail: string }[]; adapters: string[] };

function assertCreated(result: { ok: boolean; error?: string }): void { if (!result.ok) throw Error(result.error ?? "Native composition failed"); }
const v = (value: number[]): AgentWorldVector3 => value as AgentWorldVector3;

function nativeLapBox(id: string, a: number[], b: number[]): AgentWorldEntityDefinition {
  // Native LapChecker tests the world AABB of its rotated0.1×10×length box.
  const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz), nx = length ? Math.abs(dz / length) : 1, nz = length ? Math.abs(dx / length) : 0;
  return { id, type: "box", transform: { position: v([((a[0] + b[0]) / 2 - 20) * 2.4, (a[1] + b[1]) / 2 * 2.4, ((a[2] + b[2]) / 2 - 20) * 2.4]) }, geometry: { width: Math.max(.01, (Math.abs(dx) + .1 * nx) * 2.4), height: 24, depth: Math.max(.01, (Math.abs(dz) + .1 * nz) * 2.4) }, material: { color: "#b4e7d7", opacity: 0 }, physics: { mode: "trigger" }, castShadow: false, tags: ["native-lap-zone"] };
}

export function composeNativeGame(api: GraphysXAgentWorldApi, source: NativeGamesSource, profile: NativeGameProfile, ballz18?: Ballz18Source, gateMode: Suzanne2GateMode = "source"): void {
  if (source.schema !== "graphysx.native-gameplay/v1" || !source.profiles.some(p => p.id === profile.id)) throw Error("Unknown source gameplay profile");
  if (profile.base === "level0") {
    assertCreated(api.create(buildBallz2011(source.ballz2011, profile.label)));
    return;
  }
  if (profile.base === "math") {
    const cpp = profile.id === "math-cpp";
    assertCreated(api.create({ schema: "graphysx.agent-world/v2", id: "native-gameplay-" + profile.id, label: profile.label, environment: { sky: "nightsky", background: "#112334", ground: { visible: false, size: 200, color: "#567274", grid: false, gridColor: "#89a8a8" }, envelope: { cameraFar: 5000, fogNear: 3000, fogFar: 5000 } }, entities: [
      { id: "native-molecules", type: "formula-field", label: "10000 molécules · équations sources", material: { color: "#ffffff", roughness: .65, metalness: .05 }, formula: { layout: "native-grid", kind: "parabola", a: 0, b: 0, c: 0, m: cpp ? 0 : 1, xOffset: 0, lanes: 100, perLane: 100, spacing: 1, moleculeSize: .9, nearColor: "#0000ff", farColor: "#ff0000" } },
      { id: "native-math-light", type: "directional-light", material: { color: "#ffffff" }, transform: { position: [30, 120, -70] }, intensity: 2 },
      { id: "native-math-ambient", type: "ambient-light", material: { color: "#ffffff" }, intensity: 1 }
    ], rules: { schema: "graphysx.agent-rules/v1", completion: "manual", presentation: { sourceId: profile.id, hud: { fields: [] }, camera: { mode: "fixed", position: cpp ? [0, 0, -200] : [50, 100, -250], target: [0, 50, 100], fov: 60 } } } }));
    return;
  }
  if (profile.base === "suzanne1") assertCreated(composeSuzanne1(api));
  else if (profile.base === "suzanne2") assertCreated(composeSuzanne2(api, gateMode));
  else if (profile.base === "level3") assertCreated(composeArchiveLevel3(api));
  else if (profile.base === "ballz18") { if (!ballz18) throw Error("Missing Unity source"); assertCreated(api.create(buildBallz18(ballz18, true))); }
  else {
    const original = ARCHIVE_BALLZ_LEVELS[profile.base === "archive1" ? 0 : 1];
    // The Cup closes open edges. BallZScreen lets the ball fall to call AirplaneLP.
    composeBallzLevel(api, parseLevelAscii({
      id: original.id, label: original.label, cellSize: original.cellSize,
      rows: toPlatformRows({ ...original, frame: false }),
    }));
  }
  const definition = api.export() as AgentWorldDefinition;
  const rules = definition.rules as AgentWorldRulesDefinition;
  const presentation: NonNullable<AgentWorldRulesDefinition["presentation"]> = { sourceId: profile.id, hud: { fields: ["time", "score", "lap", "speed"], speed: "placeholder" }, camera: { mode: "fixed", position: [0, 24, 0], fov: 60 } };
  // Portrait overviews and Studio fitting stand farther back than the native play
  // camera. Keep the recovered board visible through the port's modern fog.
  const environment = { ...definition.environment, envelope: { ...definition.environment?.envelope, cameraFar: Math.max(2000, definition.environment?.envelope?.cameraFar ?? 0), fogNear: 1000, fogFar: 1600 } };
  let entities = definition.entities;
  const authored: AgentWorldRulesDefinition = { ...rules, completion: "manual", presentation };
  delete authored.timer;
  delete authored.laps;
  if (profile.kind === "collection") {
    environment.physics = { ...environment.physics, gravity: [0, -9.81 * SUZANNE_SCALE, 0] };
    const data = profile.base === "suzanne1" ? suzanne1.sceneDefaults : suzanne2.sceneDefaults, gates = data.gates;
    const half = nativeLapBox("native-half-zone", gates.halfStart, gates.halfEnd), finish = nativeLapBox("native-finish-zone", gates.finishStart, gates.finishEnd);
    entities = [
      ...scene3dPlayerEntities(entities.filter(entity => !entity.tags?.includes("finish-board")), authored.subjectId),
      half, finish, ...suzanneAirplaneEntities(),
      ...scene3dCubxEntities(profile.base === "suzanne1" ? 0 : 1),
      ...scene3dHostEntities(v(gates.finishStart), v(gates.finishEnd)),
    ];
    authored.completion = "collectibles";
    authored.collectibles = { tag: "collectible", targetCount: 2, requiredToFinish: false };
    authored.checkpoints = [{ triggerId: half.id!, label: "Demi-tour source" }]; authored.finish = { triggerId: finish.id! };
    presentation.lastLapTrace = true;
  } else if (profile.kind === "lap-score") {
    const index = profile.base === "archive1" ? 0 : profile.base === "archive2" ? 1 : 2;
    const scale = ARCHIVE_BALLZ_LEVELS[index]?.cellSize ?? 1;
    environment.physics = { ...environment.physics, gravity: [0, -9.81 * scale, 0] };
    entities = composeArduinoRules(definition, authored, index, scale);
  } else if (profile.kind === "laps") {
    presentation.countdown = { delaySeconds: .5, intervalSeconds: 1, audioEntityId: "ballz18-audio" };
    presentation.hud = { fields: ["time", "last-lap"], clock: "lap" };
    presentation.camera = { mode: "fixed", position: source.unityCamera.position, target: source.unityCamera.target, fov: source.unityCamera.fov };
    // Keep the serialized Unity trigger in the native profile; the modern route keeps its repair.
    if (ballz18) {
      const pose = ballz18.source.finish, euler = new Euler().setFromQuaternion(new Quaternion().fromArray(pose.rotation));
      entities = entities.map(e => e.id === "ballz18-finish" ? { ...e, transform: { position: v(pose.position), rotationDegrees: v([euler.x, euler.y, euler.z].map(n => n * 180 / Math.PI)), scale: v(pose.scale) } } : e);
    }
  }
  assertCreated(api.create({ ...definition, environment, id: "native-gameplay-" + profile.id, label: profile.label, entities, rules: authored }));
}
