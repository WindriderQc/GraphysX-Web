/**
 * Slime lab: gesture and flight maths. Metres, seconds, +y up, -z forward.
 * Pure and import-free, so Node loads this file directly in test/slime-lab.test.mjs.
 */
export type Vec3 = readonly [number, number, number];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => {
  const size = length(a);
  return size > 1e-9 ? scale(a, 1 / size) : [0, 0, 0];
};

/** Recent positions of one hand, oldest first. */
export class PoseTrail {
  private readonly samples: { t: number; p: Vec3 }[] = [];
  private readonly keep: number;
  constructor(keep = 0.3) {
    this.keep = keep;
  }
  push(t: number, p: Vec3): void {
    this.samples.push({ t, p });
    while (this.samples.length && this.samples[0].t < t - this.keep) this.samples.shift();
  }
  /** Call on every tracking loss: a fit across the gap would read the jump as a throw. */
  clear(): void {
    this.samples.length = 0;
  }
  /**
   * Least-squares velocity over the last `window` seconds. A fit over several frames, never the
   * last two: hand tracking jitters by millimetres, and one frame pair turns that into metres
   * per second.
   */
  velocity(now: number, window = 0.09): Vec3 | null {
    const recent = this.samples.filter((sample) => sample.t >= now - window);
    if (recent.length < 3 || recent[recent.length - 1].t - recent[0].t < 0.025) return null;
    let meanT = 0;
    const mean = [0, 0, 0];
    for (const { t, p } of recent) {
      meanT += t;
      for (let axis = 0; axis < 3; axis++) mean[axis] += p[axis];
    }
    meanT /= recent.length;
    for (let axis = 0; axis < 3; axis++) mean[axis] /= recent.length;
    let spread = 0;
    const slope = [0, 0, 0];
    for (const { t, p } of recent) {
      spread += (t - meanT) * (t - meanT);
      for (let axis = 0; axis < 3; axis++) slope[axis] += (t - meanT) * (p[axis] - mean[axis]);
    }
    return [slope[0] / spread, slope[1] / spread, slope[2] / spread];
  }
}

export interface FlingTuning {
  /** Hand speed that arms the throw, m/s. */
  armSpeed: number;
  /** The blob leaves once the hand has slowed to this share of its fastest speed. */
  releaseRatio: number;
  /** Least share of the swing that must point where the player faces. Keeps back-swings in hand. */
  minForward: number;
}
export const FLING: FlingTuning = { armSpeed: 1.5, releaseRatio: 0.85, minForward: 0.2 };

/**
 * Sticky slime leaves the hand by itself. Once the hand is fast enough the blob goes at the first
 * clear slow-down, with the fastest velocity of the swing: there is no release gesture to time,
 * which is the part bare-hand tracking does worst.
 */
export class FlingDetector {
  private peak: Vec3 | null = null;
  private peakSpeed = 0;
  /** After a release the same swing is still slowing down: it must end before another can arm. */
  private spent = false;
  private readonly tuning: FlingTuning;
  constructor(tuning: FlingTuning = FLING) {
    this.tuning = tuning;
  }
  get armed(): boolean {
    return this.peak !== null;
  }
  /** Start over, as when the hand takes a new blob. */
  reset(): void {
    this.peak = null;
    this.peakSpeed = 0;
    this.spent = false;
  }
  private let(): Vec3 | null {
    const out = this.peak;
    this.peak = null;
    this.peakSpeed = 0;
    this.spent = out !== null;
    return out;
  }
  /**
   * `velocity` is null only when tracking was lost this frame. Returns the release velocity once.
   * A swing that outruns the cameras still throws: it was already past the arm speed, forward.
   */
  update(velocity: Vec3 | null, forward: Vec3): Vec3 | null {
    if (!velocity) return this.let();
    const speed = length(velocity);
    const ahead = speed > 1e-6 && dot(velocity, forward) / speed >= this.tuning.minForward;
    if (!this.peak) {
      if (speed < this.tuning.armSpeed) this.spent = false;
      else if (ahead && !this.spent) {
        this.peak = velocity;
        this.peakSpeed = speed;
      }
      return null;
    }
    if (ahead && speed > this.peakSpeed) {
      this.peak = velocity;
      this.peakSpeed = speed;
      return null;
    }
    return speed <= this.peakSpeed * this.tuning.releaseRatio ? this.let() : null;
  }
}

/** Low-arc launch direction that reaches `to` at `speed`, or null when it is out of range. */
export function aimDirection(from: Vec3, to: Vec3, speed: number, gravity: number): Vec3 | null {
  const [dx, dy, dz] = sub(to, from);
  const range = Math.hypot(dx, dz);
  if (range < 1e-6 || speed <= 0) return null;
  const s2 = speed * speed;
  const root = s2 * s2 - gravity * (gravity * range * range + 2 * dy * s2);
  if (root < 0) return null;
  const tangent = (s2 - Math.sqrt(root)) / (gravity * range);
  const cos = 1 / Math.hypot(1, tangent);
  return [(dx / range) * cos, tangent * cos, (dz / range) * cos];
}

/**
 * Bend a throw toward the nearest target it almost hits. Speed is kept: the assist forgives aim,
 * never strength. A throw outside every cone, or too weak to reach, leaves unchanged.
 */
export function assistAim(
  from: Vec3,
  velocity: Vec3,
  targets: readonly Vec3[],
  gravity: number,
  coneDegrees: number,
  strength: number,
): Vec3 {
  const speed = length(velocity);
  if (speed < 1e-6 || strength <= 0 || coneDegrees <= 0) return velocity;
  const heading = unit(velocity);
  let best: Vec3 | null = null;
  let bestCos = Math.cos((coneDegrees * Math.PI) / 180);
  for (const target of targets) {
    const need = aimDirection(from, target, speed, gravity);
    if (!need) continue;
    const cos = dot(need, heading);
    if (cos >= bestCos) {
      bestCos = cos;
      best = need;
    }
  }
  if (!best) return velocity;
  const k = Math.min(1, strength);
  return scale(unit([
    heading[0] + (best[0] - heading[0]) * k,
    heading[1] + (best[1] - heading[1]) * k,
    heading[2] + (best[2] - heading[2]) * k,
  ]), speed);
}

export interface SlingTuning {
  /**
   * Shorter pulls put the pouch back without a shot, metres from the fork. The pouch hangs 5 cm
   * behind the fork, so this must leave room for a pinch that only twitches it.
   */
  minPull: number;
  maxPull: number;
  /** Speed at the shortest pull that fires, m/s. */
  minSpeed: number;
  /** Speed gained per metre of pull beyond the shortest. */
  speedPerMetre: number;
}
export const SLING: SlingTuning = { minPull: 0.12, maxPull: 0.5, minSpeed: 2.5, speedPerMetre: 28 };

/** Keep a pulled pouch within the band's reach of the fork. */
export function clampPull(point: Vec3, fork: Vec3, maxPull: number): Vec3 {
  const offset = sub(point, fork);
  const pull = length(offset);
  return pull <= maxPull ? point : [
    fork[0] + (offset[0] * maxPull) / pull,
    fork[1] + (offset[1] * maxPull) / pull,
    fork[2] + (offset[2] * maxPull) / pull,
  ];
}

/** The shot goes from the pouch through the fork; a longer pull is a faster shot. */
export function slingshotLaunch(pouch: Vec3, fork: Vec3, tuning: SlingTuning = SLING): { velocity: Vec3; pull: number } | null {
  const offset = sub(fork, pouch);
  const pull = Math.min(length(offset), tuning.maxPull);
  if (pull < tuning.minPull) return null;
  const speed = tuning.minSpeed + tuning.speedPerMetre * (pull - tuning.minPull);
  return { velocity: scale(unit(offset), speed), pull };
}

/** Position after `t` seconds of free flight. */
export function flightPoint(from: Vec3, velocity: Vec3, gravity: number, t: number): Vec3 {
  return [from[0] + velocity[0] * t, from[1] + velocity[1] * t - 0.5 * gravity * t * t, from[2] + velocity[2] * t];
}
