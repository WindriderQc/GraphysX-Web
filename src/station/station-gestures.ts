import { Vector3 } from "three";

/**
 * Gesture math for the station (lot NVR-C6). Pure: vectors in, numbers out, so the Node tests
 * can check every rule without a headset.
 *
 * - One hand pinching on empty space, moved sideways: the world turns around the observer.
 * - Two hands pinching, moved apart or together: zoom (Earth closer on the Moon; the station
 *   bigger once dived into it).
 * - Aim and pinch: the candidate closest to the ray within a generous cone wins (large targets,
 *   a magnet toward the nearest), so a slightly off pinch still lands.
 */

/** Signed yaw change, in radians, of a hand moving around the observer's vertical axis. */
export function yawDelta(previous: Vector3, next: Vector3, centre: Vector3 = new Vector3()): number {
  const a = Math.atan2(previous.x - centre.x, previous.z - centre.z);
  const b = Math.atan2(next.x - centre.x, next.z - centre.z);
  let delta = b - a;
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  // A hand closer than 15 cm to the axis turns too fast to be intentional.
  const reach = Math.min(Math.hypot(previous.x - centre.x, previous.z - centre.z), Math.hypot(next.x - centre.x, next.z - centre.z));
  return reach < 0.15 ? 0 : delta;
}

/** How much two hands spread since the pinch began: above 1 zooms in, below 1 zooms out. */
export function pinchScale(startDistance: number, distance: number): number {
  if (!(startDistance > 0.02) || !(distance > 0)) return 1;
  return distance / startDistance;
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
 * Both hands pinching, from one frame to the next (left hand `a`, right hand `b`, positions in
 * the rig's tracking space): how much they spread (zoom), how much the pair turned about the
 * vertical (yaw, like turning a wheel lying flat) and how much its midpoint rose (metres).
 * One gesture carries all three, so zoom and rotation combine.
 */
export function twoHandStep(previousA: Vector3, previousB: Vector3, a: Vector3, b: Vector3): { scale: number; yaw: number; rise: number } {
  const before = Math.hypot(previousB.x - previousA.x, previousB.z - previousA.z, previousB.y - previousA.y);
  const after = Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y);
  const scale = before > 0.02 && after > 0 ? after / before : 1;
  const flatBefore = Math.hypot(previousB.x - previousA.x, previousB.z - previousA.z);
  const flatAfter = Math.hypot(b.x - a.x, b.z - a.z);
  let yaw = 0;
  if (flatBefore > 0.08 && flatAfter > 0.08) {
    yaw = Math.atan2(b.x - a.x, b.z - a.z) - Math.atan2(previousB.x - previousA.x, previousB.z - previousA.z);
    if (yaw > Math.PI) yaw -= Math.PI * 2;
    if (yaw < -Math.PI) yaw += Math.PI * 2;
  }
  const rise = (a.y + b.y - previousA.y - previousB.y) / 2;
  return { scale, yaw, rise };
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
  | { kind: "close" | "back" | "home" | "legend" | "dive" };

/** Controller face buttons: A and B on the right, X and Y on the left (gamepad buttons 4 and 5). */
export function faceButton(handedness: string, index: number): "hide-dashboard" | "back" | "legend" | "home" | null {
  if (index !== 4 && index !== 5) return null;
  if (handedness === "right") return index === 4 ? "hide-dashboard" : "back";
  if (handedness === "left") return index === 4 ? "legend" : "home";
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
    case "l": case "L": return { kind: "legend" };
    case "Enter": return { kind: "dive" };
    default: return null;
  }
}

/**
 * One hand: is it pulling or pushing (zoom), or moving across or up (turn)? Tenth headset test:
 * "pushing things away, stepping back, is not easy". A pushing arm also rises a little, and the
 * old rule (a pull twice the sideways travel) locked most pushes into a turn. The larger
 * movement now wins, by a small margin; until then nothing is locked.
 */
export const ONE_HAND_ZOOM_METRES = 0.035;
export function oneHandLock(pull: number, side: number, rampMetres: number): "zoom" | "turn" | null {
  const along = Math.abs(pull);
  if (along >= ONE_HAND_ZOOM_METRES && along >= side * 1.2) return "zoom";
  if (side >= rampMetres && side > along * 1.2) return "turn";
  return null;
}
