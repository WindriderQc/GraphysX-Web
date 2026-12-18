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

// BallZScreen builds cells row by row, adds the floor and runway, then the
// player and cans. Keep that physical creation sequence on every reload.
// The Web's ring and lap-zone sensors come afterward in their source order.
export function orderArduinoCanEntities(source: AgentWorldDefinition): AgentWorldEntityDefinition[] {
  const rules = source.rules;
  if (rules?.presentation?.sourceId !== "arduino-level3") return source.entities;
  const cans = source.entities.filter(entity =>
    /^arduino-coke-\d+$/.test(entity.id ?? "") && entity.tags?.includes(ARDUINO_CAN_SUPPORT_TAG));
  if (cans.length === 0) return source.entities;
  cans.sort((a, b) => canNumber(a) - canNumber(b));
  const blocks = source.entities.filter(entity => entity.tags?.includes("platform"));
  blocks.sort((a, b) => {
    const [x, , z] = a.transform?.position ?? [0, 0, 0];
    const [u, , v] = b.transform?.position ?? [0, 0, 0];
    return z - v || x - u || compareId(a, b);
  });
  const find = (id: string | undefined) => id === undefined ? undefined : source.entities.find(entity => entity.id === id);
  const native = [...new Set([
    ...blocks, find("archive-level3-floor") ?? find("ballz-floor"),
    find("arduino-runway"), find(rules.subjectId), ...cans,
  ].filter((entity): entity is AgentWorldEntityDefinition => entity !== undefined))];
  const known = new Set(native);
  const rank = (entity: AgentWorldEntityDefinition) => {
    if (entity.id === rules.finish?.triggerId) return 1001;
    if (entity.id === rules.checkpoints?.[0]?.triggerId) return 1000;
    return entity.tags?.includes("arduino-ring") ? canNumber(entity) : 0;
  };
  const remaining = source.entities.filter(entity => !known.has(entity));
  remaining.sort((a, b) => rank(b) - rank(a) || compareId(a, b));
  // loadDefinition consumes its pending entities from the end.
  return [...remaining, ...native.reverse()];
}
