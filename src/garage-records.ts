// Keep separate best times even if persistent storage is unavailable.
export function garageRecords() {
  const session = new Map<string, number>();
  function read(key: string) {
    let best = session.get(key) ?? null;
    try {
      const value = Number(localStorage.getItem(key));
      if (Number.isFinite(value) && value > 0) best = Math.min(value, best ?? Infinity);
    } catch { /* Session only. */ }
    return best;
  }
  function save(key: string, seconds: number) {
    const best = Math.min(seconds, read(key) ?? Infinity);
    session.set(key, best);
    try { localStorage.setItem(key, String(best)); return true; }
    catch { return false; }
  }
  return {read, save};
}
