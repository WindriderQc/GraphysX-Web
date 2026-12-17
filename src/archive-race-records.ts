/** The id shared by the win board, Archive Cup and personal-ghost storage. */
export function raceRecordIdForWorld(worldId: string): string | null {
  if (!worldId) return null;
  return worldId.startsWith("ballz-level-") ? worldId.slice("ballz-level-".length) : worldId;
}

// Keep the shipped Web medal thresholds stable for existing records. These
// numbers were originally copied from ScoreBest, a score with no time unit.
// Future archive imports must never retune the Cup or invalidate medals.
const cupTargets = new Map([
  ["archive-ballz-level1", 29815.1465],
  ["archive-ballz-level2", 122428.984],
  ["archive-level3-v2", 158507.313],
]);

export function archiveReferenceMs(recordId: string): number | null {
  return cupTargets.get(recordId) ?? null;
}
