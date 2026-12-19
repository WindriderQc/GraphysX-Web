import type { AgentWorldDefinition, AgentWorldEntityDefinition } from "./agent-world-runtime";

// The archived Newton 3.14 can probe confirms the per-step reduction.
export const ARDUINO_CAN_ROTATION_TAG = "arduino-newton-can-rotation";
export const ARDUINO_CAN_ROTATION_REDUCTION = .9;
export const ARDUINO_CAN_SUPPORT_TAG = "arduino-newton-can-support";

function canNumber(entity: AgentWorldEntityDefinition): number {
  return Number(entity.id?.split("-").at(-1) ?? 0);
}

function compareId(a: AgentWorldEntityDefinition, b: AgentWorldEntityDefinition): number {
  const left = a.id ?? a.label ?? "";
  const right = b.id ?? b.label ?? "";
  return left < right ? -1 : left > right ? 1 : 0;
}

// BallZScreen builds cells row by row, then the floor. Register the
// continuous support first in Rapier to stabilize edge contacts. Keep the
// rings, lap zones, runway, player and cans in source construction order.
export function orderArduinoCanEntities(source: AgentWorldDefinition): AgentWorldEntityDefinition[] | undefined {
  const rules = source.rules;
  if (rules?.presentation?.sourceId !== "arduino-level3") return;
  const cans = source.entities.filter(entity =>
    /^arduino-coke-\d+$/.test(entity.id ?? "") && entity.tags?.includes(ARDUINO_CAN_SUPPORT_TAG));
  if (cans.length === 0) return;
  cans.sort((a, b) => canNumber(a) - canNumber(b));
  const blocks = source.entities.filter(entity => entity.tags?.includes("platform"));
  blocks.sort((a, b) => {
    const [x, , z] = a.transform?.position ?? [0, 0, 0];
    const [u, , v] = b.transform?.position ?? [0, 0, 0];
    return z - v || x - u || compareId(a, b);
  });
  const find = (id: string | undefined) => id === undefined ? undefined : source.entities.find(entity => entity.id === id);
  const native = [...new Set([
    find("archive-level3-floor") ?? find("ballz-floor"), ...blocks,
    ...source.entities.filter(entity => entity.tags?.includes("arduino-ring"))
      .sort((a, b) => canNumber(a) - canNumber(b) || compareId(a, b)),
    find(rules.finish?.triggerId), find(rules.checkpoints?.[0]?.triggerId),
    find("arduino-runway"), find(rules.subjectId), ...cans,
  ].filter((entity): entity is AgentWorldEntityDefinition => entity !== undefined))];
  const known = new Set(native);
  const remaining = source.entities.filter(entity => !known.has(entity));
  remaining.sort(compareId);
  // loadDefinition consumes its pending entities from the end.
  return [...remaining, ...native.reverse()];
}
