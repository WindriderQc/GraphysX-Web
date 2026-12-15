import source from "../server/ballz2015-course.json";

const database = "graphysx.ballz2015-records.v1";
const store = "records";
const capacity = source.records.slots;
const nameLimit = 32;

export type Ballz2015Record = { name: string; seconds: number };

function validRecord(value: unknown): value is Ballz2015Record {
  if (!value || typeof value !== "object") return false;
  const { name, seconds } = value as Partial<Ballz2015Record>;
  return typeof name === "string" && name.trim().length > 0 && name.length <= nameLimit
    && typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds >= 0;
}

export async function ballz2015Records(candidate?: Ballz2015Record) {
  if (candidate && !validRecord(candidate)) throw Error("Invalid BallZ2015 record");
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<{ records: Ballz2015Record[]; placed: boolean }>((resolve, reject) => {
      const tx = candidate ? db.transaction(store, "readwrite", { durability: "strict" }) : db.transaction(store, "readonly");
      const table = tx.objectStore(store);
      const request = table.get("best");
      let records: Ballz2015Record[] = [];
      let placed = false;
      request.onsuccess = () => {
        const stored: unknown = request.result;
        records = Array.isArray(stored)
          ? stored.filter(validRecord).sort((a, b) => a.seconds - b.seconds).slice(0, capacity)
          : [];
        if (candidate) {
          const fasterThan = records.findIndex(row => candidate.seconds < row.seconds);
          if (fasterThan >= 0 || records.length < capacity) {
            records.splice(fasterThan < 0 ? records.length : fasterThan, 0, candidate);
            records = records.slice(0, capacity);
            // Rank inside the write transaction so two tabs cannot overwrite a faster time.
            table.put(records, "best");
            placed = true;
          }
        }
      };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve({ records, placed });
    });
  } finally {
    db.close();
  }
}
