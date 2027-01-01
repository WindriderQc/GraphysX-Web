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

/**
 * Seconds of trail a velocity is fitted over. The fit reads as the hand's velocity half of this
 * ago: at 72 Hz that is three frames, a throw has long since turned by then.
 */
export const FIT_WINDOW = 0.09;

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
  velocity(now: number, window = FIT_WINDOW): Vec3 | null {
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
  /** Where the hand was at `t`, between the two samples around it; null for an empty trail. */
  at(t: number): Vec3 | null {
    const samples = this.samples;
    if (!samples.length) return null;
    if (t <= samples[0].t) return samples[0].p;
    for (let index = 1; index < samples.length; index++) {
      const before = samples[index - 1];
      const after = samples[index];
      if (t > after.t) continue;
      const k = (t - before.t) / Math.max(after.t - before.t, 1e-9);
      return [before.p[0] + (after.p[0] - before.p[0]) * k, before.p[1] + (after.p[1] - before.p[1]) * k, before.p[2] + (after.p[2] - before.p[2]) * k];
    }
    return samples[samples.length - 1].p;
  }
}

export interface FlingTuning {
  /** Hand speed that arms the throw, m/s. */
  armSpeed: number;
  /** The blob leaves once the hand has slowed to this share of its fastest speed. */
  releaseRatio: number;
  /** Least share of the swing that must point where the player faces. Keeps back-swings in hand. */
  minForward: number;
  /**
   * The blob takes the direction the hand had this long before its fastest moment, seconds. An
   * empty hand is fastest late in its arc, already turning into the follow-through: with the
   * direction of that moment every throw lands short of where it was meant to go.
   */
  lead: number;
}
export const FLING: FlingTuning = { armSpeed: 1.5, releaseRatio: 0.85, minForward: 0.2, lead: 0.035 };

/**
 * Sticky slime leaves the hand by itself. Once the hand is fast enough the blob goes at the first
 * clear slow-down, as fast as the fastest moment of the swing and heading where the hand was
 * going a little before it: there is no release gesture to time, which is the part bare-hand
 * tracking does worst.
 */
export class FlingDetector {
  private peak: Vec3 | null = null;
  private peakSpeed = 0;
  private peakAt = 0;
  /** After a release the same swing is still slowing down: it must end before another can arm. */
  private spent = false;
  /** The last moments of the hand, oldest first, when the caller tells the time. */
  private readonly swing: { t: number; velocity: Vec3; ahead: boolean }[] = [];
  private readonly tuning: FlingTuning;
  /**
   * After a release: seconds since the moment its direction was read. The blob left then, as far
   * as its flight is concerned.
   */
  since = 0;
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
    this.swing.length = 0;
  }
  /**
   * The fastest velocity, turned to where the hand was heading `lead` seconds before it. Only
   * moments of this same forward swing count: a short flick keeps the direction of its peak.
   */
  private aimed(now: number | undefined): Vec3 {
    const peak = this.peak!;
    this.since = now === undefined ? 0 : Math.max(0, now - this.peakAt);
    if (now === undefined || this.tuning.lead <= 0) return peak;
    const wanted = this.peakAt - this.tuning.lead;
    let heading = peak;
    let at = this.peakAt;
    for (let index = this.swing.length - 1; index >= 0; index--) {
      const moment = this.swing[index];
      if (moment.t >= at) continue;
      if (!moment.ahead || length(moment.velocity) < this.peakSpeed * 0.5) break;
      if (moment.t <= wanted) {
        // Between two frames: the share of the way from the later one to this one.
        const k = (at - wanted) / Math.max(at - moment.t, 1e-9);
        heading = [heading[0] + (moment.velocity[0] - heading[0]) * k, heading[1] + (moment.velocity[1] - heading[1]) * k, heading[2] + (moment.velocity[2] - heading[2]) * k];
        at = wanted;
        break;
      }
      heading = moment.velocity;
      at = moment.t;
    }
    if (heading === peak) return peak;
    this.since = Math.max(0, now - at);
    return scale(unit(heading), this.peakSpeed);
  }
  private let(now?: number): Vec3 | null {
    const out = this.peak ? this.aimed(now) : null;
    this.peak = null;
    this.peakSpeed = 0;
    this.spent = out !== null;
    this.swing.length = 0;
    return out;
  }
  /**
   * `velocity` is null only when tracking was lost this frame. Returns the release velocity once.
   * A swing that outruns the cameras still throws: it was already past the arm speed, forward.
   * With `now`, the time of this frame in seconds, the release is aimed by `lead`; without it
   * the blob leaves with the velocity of the fastest moment.
   */
  update(velocity: Vec3 | null, forward: Vec3, now?: number): Vec3 | null {
    if (!velocity) return this.let(now);
    const speed = length(velocity);
    const ahead = speed > 1e-6 && dot(velocity, forward) / speed >= this.tuning.minForward;
    if (now !== undefined) {
      this.swing.push({ t: now, velocity, ahead });
      while (this.swing.length && this.swing[0].t < now - 0.4) this.swing.shift();
    }
    if (!this.peak) {
      if (speed < this.tuning.armSpeed) this.spent = false;
      else if (ahead && !this.spent) {
        this.peak = velocity;
        this.peakSpeed = speed;
        this.peakAt = now ?? 0;
      }
      return null;
    }
    if (ahead && speed > this.peakSpeed) {
      this.peak = velocity;
      this.peakSpeed = speed;
      this.peakAt = now ?? 0;
      return null;
    }
    return speed <= this.peakSpeed * this.tuning.releaseRatio ? this.let(now) : null;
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
   * Shorter pulls put the pouch back without a shot, metres from the fork. The pouch hangs 9 cm
   * behind the fork, so this must leave room for a grip that only twitches it.
   */
  minPull: number;
  /** As far as two hands can draw it. */
  maxPull: number;
  /** As far as one hand can: the bands are too stiff for more, and the shot is only a lob. */
  soloPull: number;
  /** Speed at the shortest pull that fires, m/s. */
  minSpeed: number;
  /** Speed gained per metre of pull beyond the shortest. */
  speedPerMetre: number;
}
export const SLING: SlingTuning = { minPull: 0.16, maxPull: 0.65, soloPull: 0.21, minSpeed: 3, speedPerMetre: 22 };

/**
 * Where the pouch is, from the hands on its two handles. `side` is -1 for the left handle and 1
 * for the right one, `half` the distance from the pouch's middle to a handle. Two hands carry it
 * between them and turn it; one hand carries it by its handle, the pouch level.
 */
export function pouchBetween(grips: readonly { side: number; at: Vec3 }[], half: number): { centre: Vec3; axis: Vec3 } | null {
  if (!grips.length) return null;
  if (grips.length === 1) {
    const { side, at } = grips[0];
    return { centre: [at[0] - side * half, at[1], at[2]], axis: [1, 0, 0] };
  }
  const left = grips[0].side < grips[1].side ? grips[0].at : grips[1].at;
  const right = grips[0].side < grips[1].side ? grips[1].at : grips[0].at;
  const across = sub(right, left);
  return {
    centre: [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2],
    // Hands on top of each other say nothing about the way the pouch lies.
    axis: length(across) > 0.02 ? unit(across) : [1, 0, 0],
  };
}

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
