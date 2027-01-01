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

/** One frame of a swing: the hand's fitted velocity, and whether it points where the player faces. */
interface Moment {
  t: number;
  velocity: Vec3;
  ahead: boolean;
}

/**
 * `peak`, the velocity read at `peakAt`, turned to where the hand was heading `lead` seconds before
 * it, and the time that heading was read. Only earlier moments of the same forward swing count: a
 * short flick keeps the direction of its peak.
 */
function aimedBefore(swing: readonly Moment[], peak: Vec3, peakAt: number, lead: number): { velocity: Vec3; at: number } {
  if (lead <= 0) return { velocity: peak, at: peakAt };
  const peakSpeed = length(peak);
  const wanted = peakAt - lead;
  let heading = peak;
  let at = peakAt;
  for (let index = swing.length - 1; index >= 0; index--) {
    const moment = swing[index];
    if (moment.t >= at) continue;
    if (!moment.ahead || length(moment.velocity) < peakSpeed * 0.5) break;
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
  return heading === peak ? { velocity: peak, at: peakAt } : { velocity: scale(unit(heading), peakSpeed), at };
}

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
  private readonly swing: Moment[] = [];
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
    this.since = 0;
    if (now === undefined) return peak;
    const aim = aimedBefore(this.swing, peak, this.peakAt, this.tuning.lead);
    this.since = Math.max(0, now - aim.at);
    return aim.velocity;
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

/**
 * How open a hand is, from three joints a finger: the wrist, the knuckle at the root of the finger
 * and its tip. Each finger gives how far its tip is from the wrist, counted in wrist-to-knuckle
 * lengths; the answer is the mean over the fingers given. A fist reads under 1 (the tips are tucked
 * back behind the knuckles), a hand closed round a tennis ball about 1.3, a hand half open 1.6, a
 * hand hanging relaxed 1.8 and a flat one nearly 2. A ratio of lengths of the same hand: it asks for no hand
 * size and no joint rotation, and a finger the headset does not give is left out. Null when there
 * is nothing to measure.
 */
export function handOpenness(wrist: Vec3, fingers: readonly { knuckle: Vec3; tip: Vec3 }[]): number | null {
  let sum = 0;
  let count = 0;
  for (const { knuckle, tip } of fingers) {
    const palm = length(sub(knuckle, wrist));
    if (palm < 1e-6) continue;
    sum += length(sub(tip, wrist)) / palm;
    count++;
  }
  return count ? sum / count : null;
}

export interface GripTuning {
  /** The hand is closed at or under this openness (see `handOpenness`)... */
  closed: number;
  /** ...and open at or above this one. Between the two it stays as it was. */
  open: number;
  /**
   * How long a change has to be read before it counts, seconds: one bad frame of tracking neither
   * takes a blob nor drops one.
   */
  settle: number;
  /**
   * At release, how far back the fastest moment of the forward swing still counts, seconds. The
   * headset reads fingers late, more so on a fast hand: by the time it says "open" the hand is
   * already slowing down.
   */
  memory: number;
  /**
   * A hand that opens slower than this lets nothing go, m/s: slime is sticky, and a blob that
   * would only fall at the player's feet is better kept. It also means a hand misread as open
   * while it carries a blob costs nothing.
   */
  minSpeed: number;
}
export const GRIP: GripTuning = { closed: 1.35, open: 1.5, settle: 0.025, memory: 0.2, minSpeed: 0.6 };

/**
 * Whether a hand is closed, from one openness reading a frame. Two thresholds, so a hand between
 * them does not flicker, and a change counts only once it has been read for `settle`.
 */
export class HandGrip {
  /** What the hand is taken to be doing. */
  closed = false;
  /** After a change: seconds since the first reading that announced it. The hand moved then. */
  since = 0;
  /** Seconds the readings have disagreed with `closed`, or -1 while they agree. */
  private against = -1;
  private readonly tuning: GripTuning;
  constructor(tuning: GripTuning = GRIP) {
    this.tuning = tuning;
  }
  /**
   * `openness` is null when the hand cannot be read this frame: nothing changes, and a change that
   * was settling starts over. Returns "closed" or "opened" once, on the frame the change counts.
   */
  update(openness: number | null, dt: number): "closed" | "opened" | null {
    const reads = openness === null ? this.closed : openness <= this.tuning.closed ? true : openness >= this.tuning.open ? false : this.closed;
    if (reads === this.closed) {
      this.against = -1;
      return null;
    }
    this.against = this.against < 0 ? 0 : this.against + dt;
    if (this.against < this.tuning.settle) return null;
    this.closed = reads;
    this.since = this.against;
    this.against = -1;
    return reads ? "closed" : "opened";
  }
}

/**
 * The throw of a hand that holds its blob and opens to let it go. The blob leaves with the hand's
 * own velocity at the moment it opened. One correction, for what tracking does to a real throw: if
 * the hand was faster, forward, within `memory` before the opening was read, the blob takes that
 * fastest moment instead, aimed like a fling (`lead`). A back-swing, a drop of the arm or a
 * sideways sweep are never looked back to. A hand that opens without moving keeps its blob.
 */
export class GripThrow {
  private readonly swing: Moment[] = [];
  private readonly tuning: FlingTuning;
  private readonly grip: GripTuning;
  /**
   * After a release: seconds since the moment the blob left the hand, as far as its flight is
   * concerned.
   */
  since = 0;
  constructor(tuning: FlingTuning = FLING, grip: GripTuning = GRIP) {
    this.tuning = tuning;
    this.grip = grip;
  }
  /** Start over, as when the hand takes a new blob or was lost from view. */
  reset(): void {
    this.swing.length = 0;
  }
  /** Every frame the hand is seen holding a blob: its fitted velocity, and the time in seconds. */
  track(velocity: Vec3, forward: Vec3, now: number): void {
    const speed = length(velocity);
    this.swing.push({ t: now, velocity, ahead: speed > 1e-6 && dot(velocity, forward) / speed >= this.tuning.minForward });
    while (this.swing.length && this.swing[0].t < now - 0.4) this.swing.shift();
  }
  /**
   * The fastest forward moment within `memory` before `at`, if it beats `floor` m/s. Walking back
   * from `at`, an earlier moment has to be clearly faster to be preferred: of a steady swing it is
   * the latest moment that counts, whatever tracking jitter says.
   */
  private fastest(at: number, floor: number): Moment | null {
    let best: Moment | null = null;
    let bestSpeed = floor;
    for (let index = this.swing.length - 1; index >= 0; index--) {
      const moment = this.swing[index];
      if (moment.t > at + 1e-9 || !moment.ahead) continue;
      if (moment.t < at - this.grip.memory - 1e-9) break;
      const speed = length(moment.velocity);
      if (speed > bestSpeed * 1.01) {
        best = moment;
        bestSpeed = speed;
      }
    }
    return best;
  }
  private aimed(moment: Moment, now: number): Vec3 {
    const aim = aimedBefore(this.swing, moment.velocity, moment.t, this.tuning.lead);
    this.since = Math.max(0, now - aim.at);
    this.swing.length = 0;
    return aim.velocity;
  }
  /**
   * The hand opened `ago` seconds before `now` (`HandGrip.since`): the velocity the blob leaves
   * with, or null when the hand was too slow to let it go (`minSpeed`) or has not been seen long
   * enough to have a velocity. The blob then stays on the open hand, for the next time it closes.
   *
   * `unseen`: the hand opened while it was out of view, and is read open as it comes back. Only a
   * throw counts then, forward and past the arm speed, as for a hand that is lost: an arm that
   * relaxed at the player's side and comes back up drops nothing.
   */
  open(now: number, ago = 0, unseen = false): Vec3 | null {
    const at = now - ago;
    // The hand's velocity as it opened. A hand just back in view has none that early: its first.
    let then: Moment | null = this.swing[0] ?? null;
    for (const moment of this.swing) {
      if (moment.t <= at + 1e-9) then = moment;
    }
    const best = this.fastest(at, then ? length(then.velocity) : 0) ?? then;
    if (!best || length(best.velocity) < (unseen ? this.tuning.armSpeed : this.grip.minSpeed) || (unseen && !best.ahead)) return null;
    if (best.ahead) return this.aimed(best, now);
    this.since = Math.max(0, now - best.t);
    this.swing.length = 0;
    return best.velocity;
  }
  /**
   * The closed hand was lost from view. A swing that was outrunning the cameras, forward and past
   * the arm speed on its last frame, still throws, with the fastest moment it was seen at. A hand
   * lost at rest, or on its way back, keeps its blob: null.
   */
  lost(now: number): Vec3 | null {
    const last = this.swing[this.swing.length - 1];
    if (!last?.ahead || length(last.velocity) < this.tuning.armSpeed) {
      this.swing.length = 0;
      return null;
    }
    return this.aimed(this.fastest(last.t, length(last.velocity)) ?? last, now);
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
