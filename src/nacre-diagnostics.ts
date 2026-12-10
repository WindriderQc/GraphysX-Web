import type { QuestProfile } from "./xr/quest-profile";

export type NacreZone = "cell" | "reactor" | "belvedere";

const BINS_PER_MS = 4;
const OVERFLOW_MS = 1000;
const OVERFLOW = OVERFLOW_MS * BINS_PER_MS + 1;

// A fixed histogram keeps every measured frame in the session, including stalls, without
// allocating a sample per frame. Values up to one second are reported to the nearest 0.25 ms.
class FrameTimes {
  private readonly bins = new Uint32Array(OVERFLOW + 1);
  private count = 0;
  private totalMs = 0;
  private longestMs = 0;

  add(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    const bucket = ms > OVERFLOW_MS ? OVERFLOW : Math.round(ms * BINS_PER_MS);
    this.bins[bucket] = this.bins[bucket]! + 1;
    this.count++;
    this.totalMs += ms;
    this.longestMs = Math.max(this.longestMs, ms);
  }

  summary() {
    const percentile = (p: number) => {
      if (!this.count) return null;
      let remaining = Math.ceil(p * this.count);
      for (let i = 0; i < OVERFLOW; i++) {
        remaining -= this.bins[i]!;
        if (remaining <= 0) return i / BINS_PER_MS;
      }
      return null;
    };
    return {
      samples: this.count,
      totalMs: Math.round(this.totalMs),
      p50: percentile(.50),
      p95: percentile(.95),
      p99: percentile(.99),
      max: this.count ? Math.round(this.longestMs * 100) / 100 : null,
      overOneSecond: this.bins[OVERFLOW]!,
    };
  }
}

type SessionDetails = {
  revision: string | null;
  profile: QuestProfile;
  requestedHz: number | null;
  refreshRateError: string | null;
};

export class NacreQuestDiagnostics {
  private readonly session: SessionDetails;
  private readonly startedAt = new Date().toISOString();
  private readonly zones = new Map<NacreZone, {
    activeHz: Set<number>;
    frameIntervals: FrameTimes;
    cpuSubmission: FrameTimes;
  }>();
  private previousZone: NacreZone | null = null;

  constructor(session: SessionDetails) { this.session = session; }

  interrupt(): void { this.previousZone = null; }

  record(zone: NacreZone, activeHz: number | undefined, intervalMs: number, cpuMs: number): void {
    let samples = this.zones.get(zone);
    if (!samples) {
      samples = { activeHz: new Set(), frameIntervals: new FrameTimes(), cpuSubmission: new FrameTimes() };
      this.zones.set(zone, samples);
    }
    if (activeHz !== undefined && Number.isFinite(activeHz) && activeHz > 0) samples.activeHz.add(activeHz);
    samples.cpuSubmission.add(cpuMs);
    // The first interval after a zone change or XR pause spans two contexts. Its CPU sample
    // still belongs to the newly rendered zone, so entry work remains visible in that zone.
    if (zone === this.previousZone && intervalMs > 0) samples.frameIntervals.add(intervalMs);
    this.previousZone = zone;
  }

  report() {
    if (!this.zones.size) return null;
    return {
      schema: "graphysx.nacre.quest-diagnostics/v1",
      ...this.session,
      startedAt: this.startedAt,
      endedAt: new Date().toISOString(),
      measurement: "Observed frame intervals and CPU submission in visible XR. Intervals across zone changes and visibility gaps are excluded. Percentiles use 0.25 ms buckets; percentiles over one second are null. GPU time and compositor drops are unavailable.",
      zones: Array.from(this.zones, ([zone, samples]) => ({
        zone,
        activeHz: [...samples.activeHz],
        frameIntervalMs: samples.frameIntervals.summary(),
        cpuSubmissionMs: samples.cpuSubmission.summary(),
      })),
    };
  }
}
