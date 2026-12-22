import { DEFAULT_ECOSYSTEM_CATALOG, type EcosystemCatalog } from "../ecosystem-catalog";
import type { EcoNode } from "../ecosystem-data";
/**
 * Data the station shows, parsed defensively. Pure: no DOM, no three.js.
 *
 * GPU telemetry: accepted in two shapes, the `gpu_status` read (per host: freshness, sample
 * time, GPUs) and the rows of Core's HTTP route. A stale or silent host carries no numbers:
 * the reactor goes grey. Orbits: Core's `agentx.orbit-live/v1` (docs/ECOSYSTEM_LIVE.md).
 */
export type GpuReading = {
  index: number;
  name: string;
  utilizationPct: number;
  vramUsedMiB: number;
  vramTotalMiB: number;
  temperatureC: number;
};
export type GpuHost = { hostId: string; state: "fresh" | "stale" | "noData"; sampledAt: string | null; gpus: GpuReading[] };
export type GpuStatus = { hosts: GpuHost[] };

const HOST_ID = /^[a-z0-9._-]{1,64}$/;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Core's routes answer `{ status: "success", data }`; hosts may pass either the envelope or its data. */
/** Core's dated cloud map, from `GET /api/station/clouds/meta` (AgentX docs/ECOSYSTEM_LIVE.md). */
export type CloudMeta = { acquiredAt: string; expiresAt: string | null; stale: boolean; attribution: string };

export function parseCloudMeta(value: unknown): CloudMeta | null {
  const data = unwrapCoreEnvelope(value) as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return null;
  const acquiredAt = data.acquiredAt;
  if (typeof acquiredAt !== "string" || !Number.isFinite(Date.parse(acquiredAt))) return null;
  const expiresAt = typeof data.expiresAt === "string" && Number.isFinite(Date.parse(data.expiresAt)) ? data.expiresAt : null;
  if (typeof data.stale !== "boolean") return null;
  const attribution = typeof data.attribution === "string" && data.attribution.trim() ? data.attribution.trim().slice(0, 120) : "Contains modified EUMETSAT data";
  return { acquiredAt: new Date(acquiredAt).toISOString(), expiresAt, stale: data.stale, attribution };
}

export function unwrapCoreEnvelope(value: unknown): unknown {
  return record(value) && value.status === "success" && "data" in value ? value.data : value;
}

/**
 * Core's HTTP route `GET /api/nerve-center/inference/gpu-status` answers one row per configured
 * host: `{ hostId, telemetry: { status }, gpus: [{ index, name, utilization, temperature,
 * vramUsed, vramTotal }] }` (core/routes/nerve-center.js, gpuTelemetryService.projectGpu).
 * Converted here to the `gpu_status` shape; only a `fresh` host keeps numbers.
 */
function fromCoreRows(rows: unknown[]): GpuStatus | null {
  const hosts: GpuHost[] = [];
  for (const row of rows) {
    if (!record(row) || typeof row.hostId !== "string") return null;
    // A machine name identifies its module. CPU and lane labels can contain
    // spaces or punctuation, so keep the role ID for those rows.
    const hostname = typeof row.hostname === "string" ? row.hostname.trim().toLowerCase() : "";
    const hostId = HOST_ID.test(hostname) ? hostname : row.hostId;
    const telemetry = record(row.telemetry) ? row.telemetry : {};
    const status = telemetry.status === "fresh" ? "fresh" : telemetry.status === "stale" ? "stale" : "noData";
    const gpus = status === "fresh" && Array.isArray(row.gpus) ? row.gpus.flatMap((gpu) => {
      if (!record(gpu) || !finite(gpu.utilization) || !finite(gpu.temperature) || !finite(gpu.vramUsed) || !finite(gpu.vramTotal)) return [];
      return [{ index: finite(gpu.index) ? gpu.index : 0, name: typeof gpu.name === "string" ? gpu.name : "GPU",
        utilizationPct: gpu.utilization, vramUsedMiB: gpu.vramUsed, vramTotalMiB: gpu.vramTotal, temperatureC: gpu.temperature }];
    }) : [];
    hosts.push({ hostId, state: status, sampledAt: typeof telemetry.sampledAt === "string" ? telemetry.sampledAt : null, gpus });
  }
  return parseGpuStatus({ hosts });
}

export function parseGpuStatus(input: unknown): GpuStatus | null {
  const value = unwrapCoreEnvelope(input);
  if (Array.isArray(value)) return fromCoreRows(value);
  if (!record(value) || !Array.isArray(value.hosts)) return null;
  const hosts: GpuHost[] = [];
  for (const entry of value.hosts) {
    if (!record(entry)) return null;
    const hostId = typeof entry.hostId === "string" ? entry.hostId.toLowerCase() : null;
    const state = entry.state;
    if (!hostId || !HOST_ID.test(hostId)) return null;
    if (state !== "fresh" && state !== "stale" && state !== "noData") return null;
    const gpus: GpuReading[] = [];
    if (state === "fresh") {
      if (!Array.isArray(entry.gpus)) return null;
      for (const gpu of entry.gpus) {
        if (!record(gpu) || !finite(gpu.index) || !finite(gpu.utilizationPct) || !finite(gpu.vramUsedMiB)
          || !finite(gpu.vramTotalMiB) || !finite(gpu.temperatureC) || gpu.vramTotalMiB <= 0) return null;
        gpus.push({
          index: gpu.index,
          name: typeof gpu.name === "string" ? gpu.name.slice(0, 80) : "GPU",
          utilizationPct: Math.min(100, Math.max(0, gpu.utilizationPct)),
          vramUsedMiB: Math.max(0, gpu.vramUsedMiB),
          vramTotalMiB: gpu.vramTotalMiB,
          temperatureC: gpu.temperatureC,
        });
      }
    }
    hosts.push({ hostId, state, sampledAt: typeof entry.sampledAt === "string" ? entry.sampledAt : null, gpus });
  }
  return { hosts };
}

/** How a reactor looks for one GPU reading; `null` (no fresh reading) is a grey, unlit reactor. */
export type ReactorLook = { intensity: number; colour: string; vramFraction: number; label: string; /** 0–1: how hard it works (its rotor speed). */ load: number };

export function reactorLook(gpu: GpuReading | null): ReactorLook {
  if (!gpu) return { intensity: 0.08, colour: "#9aa8be", vramFraction: 0, label: "Sans télémétrie", load: 0 };
  const load = gpu.utilizationPct / 100;
  const temperature = gpu.temperatureC;
  const colour = temperature >= 80 ? "#ff667a" : temperature >= 70 ? "#ffb13b" : temperature >= 55 ? "#ffe08a" : "#4ff2ff";
  return {
    load: Math.min(1, Math.max(0, load)),
    intensity: 0.22 + load * 0.78,
    colour,
    vramFraction: Math.min(1, gpu.vramUsedMiB / gpu.vramTotalMiB),
    label: `${gpu.name} · ${Math.round(gpu.utilizationPct)} % · ${Math.round(temperature)} °C · VRAM ${Math.round((gpu.vramUsedMiB / gpu.vramTotalMiB) * 100)} %`,
  };
}

/** The GPU reading for a host and card index, only when that host is fresh. */
export function gpuFor(status: GpuStatus | null, hostId: string, index: number): GpuReading | null {
  const host = status?.hosts.find((entry) => entry.hostId === hostId);
  if (!host || host.state !== "fresh") return null;
  return host.gpus.find((gpu) => gpu.index === index) ?? null;
}

// ---------------------------------------------------------------- orbits (lot NVR-C5)

export type OrbitResult = "success" | "failure" | "missed" | "unknown";
export type OrbitSatellite = {
  id: string;
  name: string;
  scope: "host" | "fleet";
  hostId: string | null;
  cadenceSeconds: number | null;
  observed: boolean;
  lastRunAt: string | null;
  lastResult: OrbitResult;
  nextRunAt: string | null;
};
export type OrbitLivePayload = { contract: "agentx.orbit-live/v1"; generatedAt: string; expiresAt: string; satellites: OrbitSatellite[] };

const instant = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const RESULTS = new Set(["success", "failure", "missed", "unknown"]);

/** Core's `agentx.orbit-live/v1` (enveloped or not). Refuses anything off-contract. */
export function parseOrbitLive(input: unknown): OrbitLivePayload | null {
  const value = unwrapCoreEnvelope(input);
  if (!record(value) || value.contract !== "agentx.orbit-live/v1" || !instant(value.generatedAt) || !instant(value.expiresAt)) return null;
  if (!Array.isArray(value.satellites) || value.satellites.length > 64) return null;
  const seen = new Set<string>();
  const satellites: OrbitSatellite[] = [];
  for (const entry of value.satellites) {
    if (!record(entry) || typeof entry.id !== "string" || !entry.id || seen.has(entry.id)) return null;
    seen.add(entry.id);
    const scope = entry.scope === "host" || entry.scope === "fleet" ? entry.scope : null;
    if (!scope || !RESULTS.has(String(entry.lastResult)) || typeof entry.observed !== "boolean") return null;
    if (entry.hostId !== null && (typeof entry.hostId !== "string" || !/^[a-z0-9._-]{1,64}$/.test(entry.hostId))) return null;
    if (entry.cadenceSeconds !== null && !(finite(entry.cadenceSeconds) && entry.cadenceSeconds > 0)) return null;
    for (const key of ["lastRunAt", "nextRunAt"] as const) if (entry[key] !== null && !instant(entry[key])) return null;
    satellites.push({
      id: entry.id,
      name: typeof entry.name === "string" && entry.name ? entry.name.slice(0, 80) : entry.id,
      scope,
      hostId: entry.hostId as string | null,
      cadenceSeconds: entry.cadenceSeconds as number | null,
      observed: entry.observed,
      lastRunAt: entry.lastRunAt as string | null,
      lastResult: entry.lastResult as OrbitResult,
      nextRunAt: entry.nextRunAt as string | null,
    });
  }
  return { contract: "agentx.orbit-live/v1", generatedAt: value.generatedAt, expiresAt: value.expiresAt, satellites };
}

/** Newest-wins state with expiry, as the contract asks: older answers are ignored, an expired view greys. */
export function createOrbitLiveState() {
  let last: OrbitLivePayload | null = null;
  let available = false;
  let enabled = false;
  return {
    set(value: unknown): boolean {
      if (value === null) { enabled = true; available = false; return true; }
      const next = parseOrbitLive(value);
      if (!next) return false;
      if (last && Date.parse(next.generatedAt) < Date.parse(last.generatedAt)) return false;
      last = next; available = true; enabled = true;
      return true;
    },
    view(now = Date.now()): { status: "none" | "available" | "stale" | "unavailable"; satellites: OrbitSatellite[] } {
      if (!enabled) return { status: "none", satellites: [] };
      if (!last) return { status: "unavailable", satellites: [] };
      const status = !available ? "unavailable" : now >= Date.parse(last.expiresAt) ? "stale" : "available";
      return { status, satellites: last.satellites };
    },
  };
}

const LOG_MIN = Math.log(60);          // A job every minute: the tightest orbit.
const LOG_MAX = Math.log(7 * 86_400);  // A weekly job: the widest.
/** 0 for the most frequent jobs, 1 for weekly or slower; 0.5 when the cadence is unknown. */
export function cadenceRank(cadenceSeconds: number | null): number {
  if (cadenceSeconds === null) return 0.5;
  return Math.min(1, Math.max(0, (Math.log(cadenceSeconds) - LOG_MIN) / (LOG_MAX - LOG_MIN)));
}
/**
 * The clock's rings (sixth headset test): one per frequency, around the whole station, in model
 * units. The solar wings reach 0.88 from the centre, so the first ring starts just beyond them.
 * A job whose cadence is unknown goes on the outer "?" ring.
 */
export const CLOCK_RINGS: readonly { id: string; label: string; upTo: number; radius: number }[] = [
  { id: "1m", label: "1 min", upTo: 90, radius: 0.97 },
  { id: "5m", label: "5 min", upTo: 450, radius: 1.08 },
  { id: "15m", label: "15 min", upTo: 1_800, radius: 1.19 },
  { id: "1h", label: "1 h", upTo: 5_400, radius: 1.3 },
  { id: "3h", label: "3 h", upTo: 21_600, radius: 1.41 },
  { id: "1d", label: "1 jour", upTo: 172_800, radius: 1.52 },
  { id: "1w", label: "1 sem.", upTo: Number.POSITIVE_INFINITY, radius: 1.63 },
  { id: "unknown", label: "?", upTo: Number.NaN, radius: 1.74 },
];
/** The index of the ring a cadence belongs to. */
export function clockRing(cadenceSeconds: number | null): number {
  if (cadenceSeconds === null || !(cadenceSeconds > 0)) return CLOCK_RINGS.length - 1;
  const index = CLOCK_RINGS.findIndex((ring) => cadenceSeconds <= ring.upTo);
  return index < 0 ? CLOCK_RINGS.length - 2 : index;
}
export function ringRadius(index: number): number {
  return CLOCK_RINGS[Math.min(CLOCK_RINGS.length - 1, Math.max(0, index))].radius;
}
/**
 * Where a job stands on its turn of the clock: 0 at the hand (it just ran), 1 back at the hand
 * (it is due). From its last run, or failing that from its next one. Late past a tenth of its
 * cadence (one minute at least): it waits on the hand. Null when it has neither date.
 */
export function clockFraction(satellite: Pick<OrbitSatellite, "cadenceSeconds" | "lastRunAt" | "nextRunAt">, nowMs: number): { fraction: number; late: boolean } | null {
  const cadence = satellite.cadenceSeconds;
  if (!cadence || cadence <= 0) return null;
  const period = cadence * 1000;
  const last = satellite.lastRunAt ? Date.parse(satellite.lastRunAt) : Number.NaN;
  const next = satellite.nextRunAt ? Date.parse(satellite.nextRunAt) : Number.NaN;
  const due = Number.isFinite(next) ? next : Number.isFinite(last) ? last + period : Number.NaN;
  if (!Number.isFinite(due)) return null;
  const grace = Math.max(60_000, period * 0.1);
  if (nowMs > due + grace) return { fraction: 1, late: true };
  const remaining = Math.min(period, Math.max(0, due - nowMs));
  return { fraction: 1 - remaining / period, late: false };
}
/** Ring radius, in model units: every job sits on the ring of its frequency (the clock). */
export function orbitRadius(satellite: Pick<OrbitSatellite, "scope" | "cadenceSeconds">): number {
  return ringRadius(clockRing(satellite.cadenceSeconds));
}
/**
 * Ring colours (third design pass, "Saturn's rings"): the ring says whose job it is, the
 * satellite's own colour says how its last run went.
 */
export const RING_COLOURS: Readonly<Record<string, string>> = {
  ugfrank: "#4fb3ff",
  ugalien: "#b48cff",
  ugbrutal: "#ffa24f",
  devx: "#7cf0c8",
  fleet: "#f3e6b0",
};
export function ringColour(satellite: Pick<OrbitSatellite, "scope" | "hostId">): string {
  if (satellite.scope === "fleet" || !satellite.hostId) return RING_COLOURS.fleet;
  return RING_COLOURS[satellite.hostId] ?? "#9aa8be";
}

/** Visual period in seconds: frequent jobs circle fast and close, rare ones slow and far. */
export function orbitPeriod(satellite: Pick<OrbitSatellite, "cadenceSeconds">): number {
  return 18 + cadenceRank(satellite.cadenceSeconds) * 160;
}
/** A stable 0..1 number per id (orbit tilt and phase), so a satellite keeps its path across reads. */
export function idHash(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  return (hash >>> 0) / 4294967296;
}

/**
 * The catalogue the station checks Core's live view against. Core names every node of the
 * ecosystem (41 on 20 December), the station draws a handful: any well-formed id is accepted so
 * one node the station does not know never voids the whole reading. Only the station's own
 * modules are painted from it.
 */
export const stationLiveCatalog: EcosystemCatalog = {
  ...DEFAULT_ECOSYSTEM_CATALOG,
  ecoNode: (id: string) => DEFAULT_ECOSYSTEM_CATALOG.ecoNode(id)
    ?? (/^[a-z0-9][a-z0-9._:-]{0,63}$/.test(id) ? ({ id, name: id, subtitle: "", kind: "service", status: "installed" } as EcoNode) : null),
};

/**
 * A machine's shape (seventh headset test: "no link between the job and its host"): a job's
 * satellite, its moon and its machine's emblem all wear it. Hosts without a shape of their own,
 * and fleet-wide jobs, share the sphere.
 */
export const MACHINE_SHAPES = ["ugfrank", "ugalien", "ugbrutal", "devx"] as const;
export function machineShape(satellite: Pick<OrbitSatellite, "scope" | "hostId">): string {
  if (satellite.scope === "fleet" || !satellite.hostId) return "fleet";
  return (MACHINE_SHAPES as readonly string[]).includes(satellite.hostId) ? satellite.hostId : "fleet";
}

/**
 * How long a job keeps its last known reading when Core briefly loses sight of it. Core drops a
 * job's observation whenever its source is a little late (two minutes) and drops a next run as soon
 * as its time has passed; read raw, satellites jumped back and forth every refresh and turned to
 * grey wireframes (seventh headset test, "it comes back thirty seconds at a time").
 */
export const ORBIT_HOLD_MS = 180_000;
/** A run stays lit this long after the scene first sees it (D1: "within the minute"). */
export const RUN_GLOW_MS = 60_000;
/** How long a job that is due waits at the hand for Core to list its run. */
export const RECEIPT_WAIT_MS = 120_000;

/**
 * Merge a new reading over the last one for the same job. A reading never takes a job backward in
 * time: a dropped observation keeps the last one for ORBIT_HOLD_MS, and a dropped next run keeps the
 * last known one until a newer run comes in. A real change (a newer run, a new next time) wins.
 */
export function holdReading(previous: OrbitSatellite | null, reading: OrbitSatellite, nowMs: number, observedSeenMs: number | null): OrbitSatellite {
  if (!previous || previous.id !== reading.id) return reading;
  let merged = reading;
  if (!reading.observed && previous.observed && observedSeenMs !== null && nowMs - observedSeenMs < ORBIT_HOLD_MS) {
    merged = { ...merged, observed: true, lastRunAt: previous.lastRunAt, lastResult: previous.lastResult };
  }
  const time = (value: string | null) => (value ? Date.parse(value) : Number.NaN);
  const newerRun = time(merged.lastRunAt) > time(previous.lastRunAt);
  if (!merged.nextRunAt && previous.nextRunAt && !newerRun) merged = { ...merged, nextRunAt: previous.nextRunAt };
  // Core moves a job's next run forward up to a minute before it lists the run itself (measured
  // 22 Dec: Empreintes des médias ran 03:31:53, next run moved at once, the run listed ~03:32:50).
  // Read raw, the satellite jumped on without lighting, then lit far from the hand. While its due
  // time is fresh (RECEIPT_WAIT_MS) and no newer run has come in, it keeps waiting at the hand.
  const due = time(previous.nextRunAt);
  if (!newerRun && Number.isFinite(due) && due <= nowMs && nowMs - due < RECEIPT_WAIT_MS && time(merged.nextRunAt) > due) {
    merged = { ...merged, nextRunAt: previous.nextRunAt };
  }
  return merged;
}
