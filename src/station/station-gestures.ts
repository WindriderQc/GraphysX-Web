import { type Quaternion, Vector3 } from "three";

/**
 * Gesture math for the station (lot NVR-C6). Pure: vectors in, numbers out, so the Node tests
 * can check every rule without a headset.
 *
 * - One role per hand (24 Dec headset test): the left hand moves the view, the right hand turns it
 *   around what is looked at; both hands together do everything: zoom, turn, tip and slide.
 * - Aim and pinch: the candidate closest to the ray within a generous cone wins (large targets,
 *   a magnet toward the nearest), so a slightly off pinch still lands.
 */

/** How much two hands spread since the pinch began: above 1 zooms in, below 1 zooms out. */
export function pinchScale(startDistance: number, distance: number): number {
  if (!(startDistance > 0.02) || !(distance > 0)) return 1;
  return distance / startDistance;
}

/**
 * What both hands do together along one axis: the smaller of their two steps when they go the same
 * way, else nothing. Spreading with one hand only, or turning the pair, moves its midpoint too; that
 * must not slide or tip the view.
 */
export function sharedStep(a: number, b: number): number {
  if (a * b <= 0) return 0;
  return Math.sign(a) * Math.min(Math.abs(a), Math.abs(b));
}

/** How much the pair of hands turned about the vertical (radians), like a wheel lying flat. */
export function pairTwist(previousA: Vector3, previousB: Vector3, a: Vector3, b: Vector3): number {
  // Hands almost one above the other have no heading to speak of.
  if (Math.hypot(previousB.x - previousA.x, previousB.z - previousA.z) < 0.08 || Math.hypot(b.x - a.x, b.z - a.z) < 0.08) return 0;
  const turn = Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(previousB.x - previousA.x, previousB.z - previousA.z);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

export type PairMotion = {
  /** Logarithm of how much the hands spread. */
  spread: number;
  /** Metres both came toward the head, rose, and went to the right. */
  pull: number; rise: number; side: number;
  /** Radians the pair turned about the vertical. */
  twist: number;
  /** Radians the pair turned like a steering wheel held up in front: clockwise as the observer sees it. */
  roll: number;
  /** The way « to the right » points, level. */
  right: Vector3;
};

/**
 * Everything two pinching hands did since the previous frame, in the frame of the pair itself: ahead
 * is from the head to the middle of the hands. Spreading them also takes each one further from the
 * head, so toward and away is measured along that one direction, never hand by hand.
 */
export function pairMotion(previousA: Vector3, previousB: Vector3, a: Vector3, b: Vector3, head: Vector3): PairMotion {
  const ahead = previousA.clone().add(previousB).multiplyScalar(0.5).sub(head).setY(0);
  if (ahead.length() < 0.05) ahead.set(0, 0, -1);
  ahead.normalize();
  const right = new Vector3(-ahead.z, 0, ahead.x);
  const stepA = a.clone().sub(previousA);
  const stepB = b.clone().sub(previousB);
  // A steering wheel: each hand goes round the other, in the upright plane before the observer. One hand
  // alone turns nothing.
  const across = previousB.clone().sub(previousA).dot(right), up = previousB.y - previousA.y;
  const wheel = Math.hypot(across, up);
  const around = (step: Vector3) => (step.dot(right) * up - step.y * across) / wheel;
  let roll = wheel < 0.08 ? 0 : (2 * sharedStep(around(stepB), -around(stepA))) / wheel;
  let spread = Math.log(pinchScale(previousA.distanceTo(previousB), a.distanceTo(b)));
  // Hands never follow the circle, nor part along a straight line: what they do most is what they mean.
  if (Math.abs(roll) > Math.abs(spread)) spread = 0; else roll = 0;
  return {
    spread,
    roll,
    pull: sharedStep(-stepA.dot(ahead), -stepB.dot(ahead)),
    rise: sharedStep(stepA.y, stepB.y),
    side: sharedStep(stepA.dot(right), stepB.dot(right)),
    twist: pairTwist(previousA, previousB, a, b),
    right,
  };
}

/**
 * How far both wrists tipped together since the previous frame, in radians, about the line that goes to
 * the right: a motorcycle's grips. Above zero, rolled back toward oneself. One wrist alone does nothing.
 */
export function wristsTip(previousA: Quaternion, previousB: Quaternion, a: Quaternion, b: Quaternion, right: Vector3): number {
  const about = (before: Quaternion, now: Quaternion) => {
    const turn = now.clone().multiply(before.clone().invert());
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    return 2 * Math.atan2(turn.x * right.x + turn.y * right.y + turn.z * right.z, turn.w);
  };
  return sharedStep(about(previousA, a), about(previousB, b));
}

/**
 * Do the wrists lead, or the arms? Raising the arms turns the wrists about 3 radians a metre, pulling them
 * in a little more; rolling a throttle, ten times that. Told from the last quarter of a second, not from how
 * the gesture began: fingers that close already part the hands a little, and must not rule the rest.
 */
export type WristLead = { turn: number; arm: number };
const WRIST_MEMORY = 0.25;
const WRIST_RADIANS_PER_METRE = 8;
/** Radians in that time: about 5 degrees a second, a careful roll. Below, a tremble. */
const WRIST_LEAST = 0.02;
export function wristsLead(lead: WristLead, turn: number, arm: number, seconds: number): boolean {
  const kept = Math.exp(-seconds / WRIST_MEMORY);
  lead.turn = lead.turn * kept + Math.abs(turn);
  lead.arm = lead.arm * kept + Math.abs(arm);
  return lead.turn > WRIST_LEAST && lead.turn > lead.arm * WRIST_RADIANS_PER_METRE;
}

/**
 * One hand moving the observer follows one direction at a time. 1 January 2027, in the headset: "with
 * one hand it is very, very sensitive; up, down, it is difficult". A hand never goes straight: what it
 * did besides its main direction is dropped. It may change direction: what it did a few centimetres
 * ago counts less and less, and the new direction takes over once it clearly leads.
 */
export type HandRail = { axis: "pull" | "rise" | "side" | null; travel: { pull: number; rise: number; side: number } };
const RAIL = { start: 0.015, memory: 0.06, lead: 1.6 };
export const createHandRail = (): HandRail => ({ axis: null, travel: { pull: 0, rise: 0, side: 0 } });
export function followRail(rail: HandRail, now: PairMotion): PairMotion {
  const axes = ["pull", "rise", "side"] as const;
  const kept = Math.exp(-Math.hypot(now.pull, now.rise, now.side) / RAIL.memory);
  for (const axis of axes) rail.travel[axis] = rail.travel[axis] * kept + now[axis];
  const led = (axis: (typeof axes)[number]) => Math.abs(rail.travel[axis]);
  const first = axes.reduce((best, axis) => (led(axis) > led(best) ? axis : best), axes[0]);
  if (led(first) >= RAIL.start && (!rail.axis || led(first) > led(rail.axis) * RAIL.lead)) rail.axis = first;
  const only = (axis: (typeof axes)[number]) => (rail.axis === axis ? now[axis] : 0);
  return { ...now, spread: 0, twist: 0, roll: 0, pull: only("pull"), rise: only("rise"), side: only("side") };
}

/**
 * How much of a hand's step the view takes, by the hand's speed (metres per second). Test after test
 * the same gains were "too short" for a wide move and "far too sensitive" for a small one: a slow
 * hand now places the view finely, a frank one crosses the scene.
 */
export const FINE_SHARE = 0.45;
const FINE_BELOW = 0.05;
const FULL_FROM = 0.3;
export function handPrecision(metresPerSecond: number): number {
  if (!Number.isFinite(metresPerSecond)) return 1;
  return FINE_SHARE + (1 - FINE_SHARE) * ease((metresPerSecond - FINE_BELOW) / (FULL_FROM - FINE_BELOW));
}

export type AimCandidate = { position: Vector3; maxAngle: number };

/**
 * The index of the candidate nearest the ray in angle, within each candidate's own cone
 * (radians), or -1. Candidates behind the hand never match.
 */
export function pickByAngle(origin: Vector3, direction: Vector3, candidates: readonly AimCandidate[]): number {
  let best = -1;
  let bestAngle = Infinity;
  const to = new Vector3();
  const dir = direction.clone().normalize();
  candidates.forEach((candidate, index) => {
    to.copy(candidate.position).sub(origin);
    const distance = to.length();
    if (distance < 1e-6) return;
    const cos = to.dot(dir) / distance;
    if (cos <= 0) return;
    const angle = Math.acos(Math.min(1, cos));
    if (angle <= candidate.maxAngle && angle < bestAngle) {
      best = index;
      bestAngle = angle;
    }
  });
  return best;
}

/** How far the surface of a ball the gaze falls on is, or null when the gaze passes beside it. */
export function gazeHitsBall(origin: Vector3, direction: Vector3, ball: { centre: Vector3; radius: number }): number | null {
  const to = ball.centre.clone().sub(origin);
  const distance = to.length();
  if (distance <= ball.radius) return null;
  return to.angleTo(direction) <= Math.asin(ball.radius / distance) ? distance - ball.radius : null;
}

/** Ease in and out (smoothstep), for the dive and the entry. */
export function ease(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** French relative time for the satellite screen: "il y a 12 min", "dans 3 h". */
export function relativeWords(iso: string | null, nowMs: number): string {
  if (!iso) return "inconnu";
  const delta = Date.parse(iso) - nowMs;
  const minutes = Math.round(Math.abs(delta) / 60_000);
  const words = minutes < 1 ? "moins d’une minute" : minutes < 60 ? `${minutes} min` : minutes < 48 * 60
    ? `${Math.round(minutes / 60)} h` : `${Math.round(minutes / 1440)} jours`;
  return delta < 0 ? `il y a ${words}` : `dans ${words}`;
}

/** French cadence words: "chaque heure", "toutes les 15 min", "chaque jour". */
export function cadenceWords(seconds: number | null): string {
  if (seconds === null) return "fréquence inconnue";
  if (seconds % 604800 === 0) return seconds === 604800 ? "chaque semaine" : `toutes les ${seconds / 604800} semaines`;
  if (seconds % 86400 === 0) return seconds === 86400 ? "chaque jour" : `tous les ${seconds / 86400} jours`;
  if (seconds % 3600 === 0) return seconds === 3600 ? "chaque heure" : `toutes les ${seconds / 3600} h`;
  if (seconds % 60 === 0) return seconds === 60 ? "chaque minute" : `toutes les ${seconds / 60} min`;
  return `toutes les ${seconds} s`;
}

/**
 * The Earth stays quiet under a pointing hand while it, or one of its children, is what the observer is
 * on: the ISS (24 December), home and everything in it (1 January 2027: "I have not chosen the Earth, I
 * have chosen one of its children, the house; I should not see it light up, it spoils the view").
 * A pinch on it still goes to it.
 */
export function earthQuiet(focus: string, chosen: string | null, card: string | null): boolean {
  const ofEarth = (kind: string | null) => kind === "earth" || kind === "iss" || kind === "home";
  return ofEarth(focus) || ofEarth(chosen) || card === "iss" || card === "house" || !!card?.startsWith("house:");
}

/**
 * How far one hand takes the observer, per metre of hand. 1 January 2027, in the headset: "any movement
 * with one hand, whatever the situation, would just be a finer movement: ahead, back, up, down, to the
 * sides. In translation." It never turns the view: both hands do that. Something chosen sets the pace by
 * how far it is, at less than half of what both hands do; with nothing chosen, as if what the hand
 * held were two metres ahead, whatever the sky holds behind.
 */
export function stepGain(away: number | null): { side: number; pull: number } {
  return away === null || !Number.isFinite(away) ? { side: 1.3, pull: 4.5 } : { side: Math.max(0.6, away * 0.26), pull: Math.max(1.2, away * 0.9) };
}

/**
 * Does this hand face the eyes? The Quest's system gesture (palm toward you, pinch: the Meta
 * menu) must stay the system's: a pinch made that way is never a navigation pinch.
 * Joint positions and the head share one space. The palm's normal comes from the wrist and the
 * index and little-finger metacarpals; its sign depends on the hand.
 */
export function palmFacesHead(handedness: XRHandedness, wrist: Vector3, indexBase: Vector3, littleBase: Vector3, head: Vector3, threshold = 0.45): boolean {
  const toIndex = indexBase.clone().sub(wrist);
  const toLittle = littleBase.clone().sub(wrist);
  const normal = handedness === "left" ? toLittle.cross(toIndex) : toIndex.cross(toLittle);
  if (normal.lengthSq() < 1e-10) return false;
  const centre = wrist.clone().add(indexBase).add(littleBase).divideScalar(3);
  const toHead = head.clone().sub(centre);
  if (toHead.lengthSq() < 1e-10) return false;
  return normal.normalize().dot(toHead.normalize()) > threshold;
}

// ---------------------------------------------------------------- sticks, face buttons, keys
// Gesture map (AgentX Home, nestor-vr/gestes.md) for what is not a pinch.
export const STICK_DEADZONE = 0.18;

/** A thumbstick axis after its dead zone, rescaled so the motion starts gently from zero. */
export function stickValue(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || Math.abs(value) < STICK_DEADZONE) return 0;
  return ((Math.min(1, Math.abs(value)) - STICK_DEADZONE) / (1 - STICK_DEADZONE)) * Math.sign(value);
}

export type StationKeyAction =
  | { kind: "orbit"; yaw: number; pitch: number }
  | { kind: "zoom"; factor: number }
  | { kind: "close" | "back" | "home" | "help" | "dive" };

/** Controller face buttons: A and B on the right, X and Y on the left (gamepad buttons 4 and 5). */
export function faceButton(handedness: string, index: number): "hide-dashboard" | "back" | "help" | "home" | null {
  if (index !== 4 && index !== 5) return null;
  if (handedness === "right") return index === 4 ? "hide-dashboard" : "back";
  if (handedness === "left") return index === 4 ? "help" : "home";
  return null;
}

/** What a key does on a screen; null leaves the key to the page. */
export function keyAction(key: string): StationKeyAction | null {
  switch (key) {
    case "ArrowLeft": return { kind: "orbit", yaw: 0.12, pitch: 0 };
    case "ArrowRight": return { kind: "orbit", yaw: -0.12, pitch: 0 };
    case "ArrowUp": return { kind: "orbit", yaw: 0, pitch: -0.08 };
    case "ArrowDown": return { kind: "orbit", yaw: 0, pitch: 0.08 };
    case "+": case "=": return { kind: "zoom", factor: 1.15 };
    case "-": case "_": return { kind: "zoom", factor: 1 / 1.15 };
    case "Escape": return { kind: "close" };
    case "Backspace": return { kind: "back" };
    case "Home": return { kind: "home" };
    case "l": case "L": return { kind: "help" };
    case "Enter": return { kind: "dive" };
    default: return null;
  }
}
