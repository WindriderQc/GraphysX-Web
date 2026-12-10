import type { ArduinoProfile } from "./arduino-profiles";

const DATABASE = "graphysx.arduino-records.v1";
const STORE = "best";
type RecordState = { score: number; saved: number; pending: number };
const records = new Map<ArduinoProfile, RecordState>();

function state(profile: ArduinoProfile): RecordState {
  const current = records.get(profile);
  if (current) return current;
  const empty = { score: 0, saved: 0, pending: 0 };
  records.set(profile, empty);
  return empty;
}

function readScore(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

async function accessRecord(profile: ArduinoProfile, candidate?: number): Promise<number> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = candidate === undefined
        ? db.transaction(STORE)
        : db.transaction(STORE, "readwrite", { durability: "strict" });
      const store = tx.objectStore(STORE);
      const request = store.get(profile);
      let best = 0;
      request.onsuccess = () => {
        const previous = readScore(request.result);
        best = Math.max(previous, candidate ?? 0);
        // Read and compare inside the write transaction so a slower tab cannot
        // replace a better lap that another tab just committed.
        if (best > previous) store.put(best, profile);
      };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve(best);
    });
  } finally {
    db.close();
  }
}

function rememberSaved(current: RecordState, score: number): void {
  current.saved = Math.max(score, current.saved);
  current.score = Math.max(score, current.score);
}

export async function refreshArduinoRecord(profile: ArduinoProfile): Promise<void> {
  try { rememberSaved(state(profile), await accessRecord(profile)); }
  catch { /* Browser storage may be disabled. The in-memory best still works. */ }
}

export async function registerArduinoRecord(profile: ArduinoProfile, score: unknown): Promise<void> {
  const candidate = readScore(typeof score === "number" ? Math.fround(score) : score);
  if (!candidate) return;
  const current = state(profile);
  current.score = Math.max(current.score, candidate);
  if (current.saved >= current.score) return;
  current.pending++;
  try { rememberSaved(current, await accessRecord(profile, current.score)); }
  catch { /* Retain the current session best and retry on the next valid lap. */ }
  finally { current.pending--; }
}

export function arduinoRecord(profile: ArduinoProfile) {
  const { score, saved, pending } = state(profile);
  return { score: score || null, status: !score ? "empty" : saved === score ? "saved" : pending ? "saving" : "session" };
}

export function arduinoRecordLabel(profile: ArduinoProfile): string {
  const { score, status } = arduinoRecord(profile);
  if (score === null) return "Record local : —";
  const value = score.toFixed(2);
  if (status === "saving") return `Record : ${value} (enregistrement…)`;
  if (status === "session") return `Record de la session : ${value} (stockage indisponible)`;
  return `Record local : ${value}`;
}
