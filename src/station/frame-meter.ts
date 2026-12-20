/**
 * Frames per second over a sliding window, plus the slowest frame in that window.
 * DOM-free so the Node tests can drive it with synthetic timestamps. The station shows
 * these numbers in the headset: the V1 rule is 90 frames per second, measured on the Quest.
 */
export interface FrameMeterReading {
  /** Frames counted in the window, scaled to one second. Null until two frames exist. */
  fps: number | null;
  /** Longest gap between two consecutive frames in the window, in milliseconds. */
  worstMs: number | null;
  /** Frames recorded since creation or the last reset. */
  frames: number;
}

export class FrameMeter {
  private readonly windowMs: number;
  private readonly stamps: number[] = [];
  private total = 0;

  constructor(windowMs = 1000) {
    if (!(windowMs > 0)) throw new Error("FrameMeter window must be positive");
    this.windowMs = windowMs;
  }

  /** Record one rendered frame at `nowMs` (performance.now or the XR frame time). */
  tick(nowMs: number): void {
    if (!Number.isFinite(nowMs)) return;
    const last = this.stamps.at(-1);
    if (last !== undefined && nowMs < last) this.stamps.length = 0; // Clock restarted (new session).
    this.stamps.push(nowMs);
    this.total += 1;
    const oldest = nowMs - this.windowMs;
    while (this.stamps.length > 2 && this.stamps[0] < oldest) this.stamps.shift();
  }

  reading(): FrameMeterReading {
    const count = this.stamps.length;
    if (count < 2) return { fps: null, worstMs: null, frames: this.total };
    const first = this.stamps[0];
    const last = this.stamps[count - 1];
    const span = last - first;
    let worst = 0;
    for (let index = 1; index < count; index += 1) worst = Math.max(worst, this.stamps[index] - this.stamps[index - 1]);
    return {
      fps: span > 0 ? Math.round(((count - 1) * 1000) / span) : null,
      worstMs: Math.round(worst * 10) / 10,
      frames: this.total,
    };
  }

  reset(): void {
    this.stamps.length = 0;
    this.total = 0;
  }
}
