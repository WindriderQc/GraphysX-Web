import { Euler, Quaternion } from "three";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";
import type { AgentWorldRulesDefinition } from "./agent-world-rules";
import { composeSuzanne1 } from "./archive-suzanne1-scene";
import { composeSuzanne2 } from "./archive-suzanne2-scene";
import { ARCHIVE_BALLZ_LEVELS, toPlatformRows } from "./archive-ballz-levels";
import { parseLevelAscii } from "./agent-level-library";
import { composeBallzLevel } from "./ballz-level-scene";
import { composeArchiveLevel3 } from "./archive-level3-scene";
import { buildBallz18, type Ballz18Source } from "./ballz18-scene";
import { suzanneAirplaneEntities } from "./suzanne-airplane-scene";
import suzanne1 from "./content/suzanne1-ascii-scene.json";
import suzanne2 from "./content/suzanne2-ascii-scene.json";

export const NATIVE_GAMES_SOURCE = "/assets/ports/native-gameplay-v2.json";
export type NativeGameProfile = { id: string; label: string; base: "suzanne1" | "suzanne2" | "archive1" | "archive2" | "level3" | "ballz18" | "math"; kind: "collection" | "lap-score" | "laps" | "formula"; summary: string; cameraNote: string; sources: string[]; next?: string };
export type NativeGamesSource = { schema: string; sources: { family: string; path: string; bytes: number; sha256: string }[]; profiles: NativeGameProfile[]; unityCamera: { position: AgentWorldVector3; target: AgentWorldVector3; fov: number; followScriptAttached: boolean }; findings: { id: string; state: string; sources: string[]; detail: string }[]; adapters: string[] };

function assertCreated(result: { ok: boolean; error?: string }): void { if (!result.ok) throw Error(result.error ?? "Native composition failed"); }
const v = (value: number[]): AgentWorldVector3 => value as AgentWorldVector3;

function nativeLapBox(id: string, a: number[], b: number[]): AgentWorldEntityDefinition {
  // Native LapChecker tests the world AABB of its rotated0.1×10×length box.
  const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz), nx = length ? Math.abs(dz / length) : 1, nz = length ? Math.abs(dx / length) : 0;
  return { id, type: "box", transform: { position: v([((a[0] + b[0]) / 2 - 20) * 2.4, (a[1] + b[1]) / 2 * 2.4, ((a[2] + b[2]) / 2 - 20) * 2.4]) }, geometry: { width: Math.max(.01, (Math.abs(dx) + .1 * nx) * 2.4), height: 24, depth: Math.max(.01, (Math.abs(dz) + .1 * nz) * 2.4) }, material: { color: "#b4e7d7", opacity: 0 }, physics: { mode: "trigger" }, castShadow: false, tags: ["native-lap-zone"] };
}

export function composeNativeGame(api: GraphysXAgentWorldApi, source: NativeGamesSource, profile: NativeGameProfile, ballz18?: Ballz18Source): void {
  if (source.schema !== "graphysx.native-gameplay/v1" || !source.profiles.some(p => p.id === profile.id)) throw Error("Unknown source gameplay profile");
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
  else if (profile.base === "suzanne2") assertCreated(composeSuzanne2(api));
  else if (profile.base === "level3") assertCreated(composeArchiveLevel3(api));
  else if (profile.base === "ballz18") { if (!ballz18) throw Error("Missing Unity source"); assertCreated(api.create(buildBallz18(ballz18))); }
  else { const original = ARCHIVE_BALLZ_LEVELS[profile.base === "archive1" ? 0 : 1]; composeBallzLevel(api, parseLevelAscii({ id: original.id, label: original.label, cellSize: original.cellSize, rows: toPlatformRows(original) })); }
  const definition = api.export() as AgentWorldDefinition;
  const rules = definition.rules as AgentWorldRulesDefinition;
  const presentation: NonNullable<AgentWorldRulesDefinition["presentation"]> = { sourceId: profile.id, hud: { fields: ["time", "score", "lap", "speed"], speed: "placeholder" }, camera: { mode: "fixed", position: [0, 24, 0], fov: 60 } };
  let entities = definition.entities;
  const authored: AgentWorldRulesDefinition = { ...rules, completion: "manual", presentation };
  delete authored.timer;
  delete authored.laps;
  if (profile.kind === "collection") {
    const data = profile.base === "suzanne1" ? suzanne1.sceneDefaults : suzanne2.sceneDefaults, gates = data.gates;
    const half = nativeLapBox("native-half-zone", gates.halfStart, gates.halfEnd), finish = nativeLapBox("native-finish-zone", gates.finishStart, gates.finishEnd);
    entities = [...entities, half, finish, ...suzanneAirplaneEntities()];
    authored.completion = "collectibles";
    authored.collectibles = { tag: "collectible", targetCount: 2, requiredToFinish: false };
    authored.checkpoints = [{ triggerId: half.id!, label: "Demi-tour source" }]; authored.finish = { triggerId: finish.id! };
    presentation.lastLapTrace = true;
  } else if (profile.kind === "lap-score") {
    // This mesh counter belongs to the current three-lap challenge. Its finite
    // glyph set cannot represent a source session with indefinitely recurring laps.
    entities = entities.map(e => e.id === "ballz-lap-display" ? { ...e, visible: false } : e);
    authored.collectibles = { tag: "collectible", requiredToFinish: false };
    if (authored.finish) authored.scoring = { mode: "collectibles-per-lap-time", timeUnit: "seconds", scale: 1e8 };
    presentation.hud = { fields: ["time", "score", "lap", "last-lap"], score: "lap-score" };
    const original = profile.base === "level3" ? null : ARCHIVE_BALLZ_LEVELS[profile.base === "archive1" ? 0 : 1], scale = original?.cellSize ?? 1, width = original?.provenance.nativeBounds.width ?? 20, height = original?.provenance.nativeBounds.height ?? 19;
    const native = (p: number[]) => v([(p[0] - width / 2) * scale, p[1] * scale, (p[2] - height / 2) * scale]);
    presentation.camera = { mode: "fixed", position: native([0, 10, -10]), target: native([10, 5, 10]), fov: 60 };
    authored.checkpoints = authored.checkpoints?.filter(c => /half/i.test(c.triggerId));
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
  // Portrait overviews and Studio fitting stand farther back than the native play
  // camera. Keep the recovered board visible through the port's modern fog.
  const environment = { ...definition.environment, envelope: { ...definition.environment?.envelope, cameraFar: Math.max(2000, definition.environment?.envelope?.cameraFar ?? 0), fogNear: 1000, fogFar: 1600 } };
  assertCreated(api.create({ ...definition, environment, id: "native-gameplay-" + profile.id, label: profile.label, entities, rules: authored }));
}
