import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { ease } from "./station-gestures";

/**
 * Where the observer stands (lots NVR-C6/C7). The observer orbits what they look at: a focus
 * (the Earth or the station), a distance, and two angles around it. Dragging orbits, spreading
 * two hands changes the distance, picking an object makes it the focus. The start is the seat on
 * the Moon, an orbit position around the Earth like any other.
 *
 * Comfort rules: the horizon never rolls; it stays level until the eye is well above or below its
 * subject (TILT_FROM), then the rig tips just enough to keep the subject ahead, so the view can go
 * over the poles without bending the head; the focus is always straight ahead; short transitions last
 * two eased seconds with the edges of the view darkened, long or turning ones go through black
 * (BLINK), and the eye never enters the Moon.
 *
 * Pure state: the page gives it the station's live centre and applies the pose to the rig, so the
 * Node tests can walk every transition without a renderer.
 */

/** `system` is the Earth and the Moon together, at their true distance (earth-moon.ts). */
export type NavFocus = "earth" | "station" | "iss" | "home" | "system";

export const DIVE_SECONDS = 2;
/**
 * A long jump, or one that turns the view, goes through black. 1 January 2027, in the headset: the
 * dive to home "can be hard to take", and after three of them "the effect on the body is quite strong":
 * it crossed 75 m and turned the view upright, both at once, in two seconds.
 *
 * The view closes where the eye stands, opens again where it is going, already turned, a little
 * further out (`back`, a share of the viewing distance), and comes in straight. Nothing ever turns
 * while the eyes see it.
 */
export const BLINK = { close: 0.25, hold: 0.1, open: 0.4, glide: 1.4, back: 0.25, metres: 8, radians: 0.6 };
export const BLINK_SECONDS = BLINK.close + BLINK.hold + BLINK.glide;
export const PITCH_MIN = -0.6;
export const PITCH_MAX = 0.75;
/**
 * How far a hand may climb or drop around any subject: nearly over the poles. 24 Dec headset test:
 * "turn on every axis; today it is one plane only" (around the Earth and the ISS the eye stopped at
 * PITCH_MIN and PITCH_MAX, which now only bound where a jump arrives).
 */
export const ORBIT_PITCH_LIMIT = 1.45;
/** Radians beside the Moon, seen from the fleet, over which the way round comes closer. */
const MOON_BERTH = 0.7;
/** Above this elevation (radians) the rig tips instead of asking the head to look further down. */
export const TILT_FROM = 0.75;
/** The eye never comes closer to the Earth's centre than this many radii: never inside it. */
const EARTH_SURFACE = 1.04;
/** How far to the side of a machine's name the eye may arrive, and how far above or below it. */
const FACE_ASIDE = 0.35;
/** Its GPUs and its lit side are in front: it is seen from behind only by an eye well behind it. */
const FACE_BEHIND = 2.1;
const APPROACH_PITCH = 0.9;
/** Viewing distances around the station, in metres, for a station of span 1 m (scaled by `stationSpan`). */
// Sixth headset test: the clock's rings reach 1.74 model units (3.5 m); the dive stops far enough
// to see the whole face.
// Ninth headset test: with the fleet the span doubled and the eye could no longer come close.
// The eye may now come right up to (and through) any part of the fleet; a pick only frames it.
// Tenth headset test: stepping back stopped at 1.6 times the start distance; now four times.
// 24 Dec, in the headset: "the station still takes too little of the view" on arrival: a third closer.
export const STATION_DISTANCE = { min: 0.02, max: 6, start: 0.7 };
/** The ISS keeps its own arrival distance, in the same unit (its model's size). */
export const ISS_START = 1.05;
/**
 * The resting view of the fleet: face on (23 Dec: "the Earth and the Moon must not be right behind
 * the fleet, they hide its information"). The fleet itself is turned toward open sky (clearFacing),
 * so face on is the clean view; a touch above, so the clock reads from slightly over.
 */
// 24 Dec, in the headset: 22 degrees "plunges too much": 8 degrees. The rest of the plunge was the
// fleet itself, leaning 28 degrees back toward open sky; it now stands almost upright (FLEET_LEAN).
export const STATION_VIEW = { yaw: 0, lift: 0.14 };

/**
 * Which way the fleet should face so that, seen face on, the sky right behind it is empty: the
 * direction whose opposite stays furthest from the Earth's and the Moon's discs, among directions
 * at most `maxOffSeat` radians from the seat (so the seat still sees its face, obliquely) and at most
 * `maxPitch` from level (so the eye that faces it does not have to look down, or up).
 * Returns the unit direction from the fleet toward the eye, and the clear angle (radians) between
 * the view's centre and the nearest disc's edge.
 */
export function clearFacing(options: {
  station: Vector3;
  seat: Vector3;
  bodies: { centre: Vector3; radius: number }[];
  maxOffSeat: number;
  maxPitch: number;
}): { face: Vector3; clearance: number } {
  const toSeat = options.seat.clone().sub(options.station).normalize();
  const bodies = options.bodies.map((body) => {
    const offset = body.centre.clone().sub(options.station);
    return { direction: offset.clone().normalize(), angular: Math.asin(clamp(body.radius / offset.length(), 0, 1)) };
  });
  const candidate = new Vector3();
  let best = { face: toSeat.clone(), clearance: -Infinity };
  for (let yawStep = 0; yawStep < 180; yawStep += 1) {
    const yaw = (yawStep / 180) * Math.PI * 2 - Math.PI;
    for (let pitchStep = -30; pitchStep <= 30; pitchStep += 1) {
      const pitch = (pitchStep / 30) * options.maxPitch;
      candidate.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      if (candidate.angleTo(toSeat) > options.maxOffSeat) continue;
      // The sky behind the fleet, seen face on, is the opposite of where the eye stands.
      let clearance = Infinity;
      for (const body of bodies) clearance = Math.min(clearance, Math.acos(clamp(-candidate.dot(body.direction), -1, 1)) - body.angular);
      if (clearance > best.clearance) best = { face: candidate.clone(), clearance };
    }
  }
  return best;
}

export interface NavPose {
  position: Vector3;
  yaw: number;
  /** Rotation about the rig's own left-right axis, applied after the yaw; 0 = level horizon. */
  tilt: number;
  /** The rig's whole orientation: yaw and tilt, or any, roll included, once a hand turns freely. */
  turn: Quaternion;
  /** 0 = clear, 1 = black: the edge darkening of a transition. */
  fade: number;
  /** 0 = clear, 1 = the whole view black: a long jump between its two places. */
  black: number;
  /** The view is closing where the eye stood: what it looks at is still the former subject. */
  leaving: boolean;
  focus: NavFocus;
  home: boolean;
  moving: boolean;
  /** The arrival's flight, 0 to 1, while it plays; null otherwise. */
  entry: number | null;
}

/** The arrival's flight to the seat (station-entry.ts): a pause, then a path with its own headings. */
export interface EntryFlight {
  hold: number;
  seconds: number;
  /** `progress` runs 0 to 1 over the flight; the path does its own easing. */
  position(progress: number, out: Vector3): Vector3;
  yaw(progress: number): number;
}

export interface NavInputs {
  /** The station's centre, in world space. */
  stationCentre: Vector3;
  /** The real ISS, in world space, when it is drawn. */
  issCentre?: Vector3 | null;
  /** Home (Québec City's light on the globe), in world space. */
  homeCentre?: Vector3 | null;
  /** The Earth and Moon pair: the point half way, the way it is best seen from, and its width. */
  system?: { centre: Vector3; side: Vector3; gap: number } | null;
  /** How far the left hand has moved the view from the Earth, the ISS or home (the station's centre carries its own). */
  offset?: Vector3 | null;
  /** Which way the observer sits in the rig (radians, level): a jump brings its subject there. */
  chairYaw?: number;
}

export function yawToward(from: Vector3, to: Vector3): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

function lerpAngle(a: number, b: number, t: number): number {
  let delta = b - a;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return a + delta * t;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The orbit angles of an eye around a focus. */
function anglesOf(eye: Vector3, focus: Vector3): { yaw: number; pitch: number; distance: number } {
  const offset = eye.clone().sub(focus);
  const distance = offset.length();
  return { yaw: Math.atan2(offset.x, offset.z), pitch: Math.asin(clamp(offset.y / Math.max(distance, 1e-6), -1, 1)), distance };
}

export function createNavigator(options: {
  earthCentre: Vector3;
  earthRadius: number;
  homeEye?: Vector3;
  /** The orbit angle the station is first seen from (its sunlit side). */
  stationYaw?: number;
  /** The station's size in metres: its viewing distances scale with it. */
  stationSpan?: number;
  /** A ball the eye stays out of (the Moon): centre and the smallest distance to it. */
  keepOut?: { centre: Vector3; distance: number };
  /** The ISS model's size in metres: its viewing distances scale with it. */
  issSpan?: number;
  /** The way the fleet faces (from it toward the eye, world space): « Station » looks at it face on. */
  stationFace?: Vector3;
}) {
  const earthCentre = options.earthCentre.clone();
  const homeEye = (options.homeEye ?? new Vector3()).clone();
  const home = anglesOf(homeEye, earthCentre);
  const earthDistance = { min: options.earthRadius * 1.25, max: Math.max(40, home.distance * 3) };
  /** Where « Terre » brings the eye: about half the seat's distance to the Earth. */
  const earthView = home.distance * 0.55;
  const stationYaw = options.stationYaw ?? 0;
  const span = options.stationSpan ?? 1;
  const stationDistance = { min: STATION_DISTANCE.min * span, max: STATION_DISTANCE.max * span, start: STATION_DISTANCE.start * span };
  const stationFace = options.stationFace ? options.stationFace.clone().normalize() : null;
  const issSpan = options.issSpan ?? 1.3;
  const issDistance = { min: STATION_DISTANCE.min * issSpan, max: STATION_DISTANCE.max * issSpan * 1.5, start: ISS_START * issSpan };
  const homeDistance = { min: 1.5, max: 14, start: 6 };
  const keepOut = options.keepOut ? { centre: options.keepOut.centre.clone(), distance: options.keepOut.distance } : null;

  let system: NavInputs["system"] = null;
  let focus: NavFocus = "earth";
  let atHome = true;
  let yaw = home.yaw;
  let pitch = home.pitch;
  let distance = home.distance;
  let transition: { from: Vector3; fromTurn: Quaternion; elapsed: number; entry?: EntryFlight; approach?: boolean; started?: boolean; blink?: boolean; /** Something solid stands in the way: through black, however short. */ cut?: boolean } | null = null;
  /** Up close to one thing of the fleet (approach), not at the overview. */
  let approached = false;
  /**
   * The rig's heading leaves room for the chair's: turned 60 degrees from the headset's front, « Station »
   * used to bring the fleet 60 degrees off the eyes (24 Dec, review). Zero at the seat, which never turns.
   */
  let facing = 0;
  const pose: NavPose = { position: homeEye.clone(), yaw: 0, tilt: 0, turn: new Quaternion(), fade: 0, black: 0, leaving: false, focus, home: true, moving: false, entry: null };
  const eye = new Vector3();
  /**
   * After turnAbout: the eye's side of the subject (`out`, from it to the eye) and the rig's whole
   * orientation, turned together from then on. The rig's heading stays what it was: the head was
   * already looking at the subject, turning the rig too would swing the world round.
   *
   * 24 December, live test: "with one hand I should navigate the Earth as if I were a station in orbit
   * and could control my complete direction". No level horizon and no pole here: the subject stays
   * where it is seen while the eye goes round it, over the top and on. A jump levels the view again.
   */
  let free: { out: Vector3; turn: Quaternion; reach: number; outside: boolean } | null = null;
  /**
   * A jump that lands upright on the ground it goes to, not on the scene's horizon: home leans with the
   * Earth, by another angle at every hour. It becomes a free view as it arrives.
   */
  let stance: { out: Vector3; turn: Quaternion } | null = null;
  /** Where the view turned about on the last update. */
  const lastPoint = new Vector3();
  const level = new Euler(0, 0, 0, "YXZ");
  const upAxis = new Vector3();
  const further = new Vector3();
  const sideAxis = new Vector3();
  const step = new Quaternion();
  const over = new Quaternion();
  const tiltFor = (elevation: number) => elevation > TILT_FROM ? TILT_FROM - elevation : elevation < -TILT_FROM ? -TILT_FROM - elevation : 0;

  const chairTurn = new Quaternion();
  const chairEuler = new Euler(0, 0, 0, "YXZ");
  const framedTurn = new Quaternion();
  /** The rig as the chair wants it: what the observer faces is turned back by this much. */
  const chair = (heading: number) => chairTurn.setFromEuler(chairEuler.set(0, -heading, 0));
  /** The rig's orientation for eyes that face the chair's way: heading and tilt are theirs. */
  function framed(tilt: number, heading: number): Quaternion {
    framedTurn.setFromEuler(chairEuler.set(tilt, heading, 0));
    return framedTurn.multiply(chair(facing));
  }

  function limitsNow(): { min: number; max: number } {
    if (focus === "system") { const gap = system?.gap ?? 1; return { min: gap * 0.45, max: gap * 0.9 }; }
    const limits = focus === "earth" ? earthDistance : focus === "iss" ? issDistance : focus === "home" ? homeDistance : stationDistance;
    return { min: limits.min, max: limits.max };
  }

  type Saved = { focus: NavFocus; atHome: boolean; yaw: number; pitch: number; distance: number };
  const history: Saved[] = [];
  function begin(remember = true): void {
    if (remember) {
      history.push({ focus, atHome, yaw, pitch, distance });
      if (history.length > 20) history.shift();
    }
    transition = { from: pose.position.clone(), fromTurn: pose.turn.clone(), elapsed: 0 };
    free = null;
    stance = null;
    approached = false;
  }
  /** Seen from beyond the subject, away from the Earth: the Earth stays in the frame behind it. */
  function framedWithEarth(subject: Vector3): { yaw: number; pitch: number } {
    const outward = subject.clone().sub(earthCentre);
    const angles = anglesOf(subject.clone().add(outward), subject);
    return { yaw: angles.yaw, pitch: clamp(angles.pitch * 0.6, PITCH_MIN, PITCH_MAX) };
  }

  /** The side « Station » shows the fleet from. */
  function overviewAngles(stationCentre?: Vector3): { yaw: number; pitch: number } {
    const facingFleet = stationFace
      ? { yaw: Math.atan2(stationFace.x, stationFace.z), pitch: Math.asin(clamp(stationFace.y, -1, 1)) }
      : stationCentre ? framedWithEarth(stationCentre) : { yaw: stationYaw, pitch: 0.12 };
    return { yaw: facingFleet.yaw + STATION_VIEW.yaw, pitch: clamp(facingFleet.pitch + STATION_VIEW.lift, -ORBIT_PITCH_LIMIT, ORBIT_PITCH_LIMIT) };
  }

  /** From the ISS or home, out to the whole Earth, from the side the eye is on. */
  function stepBack(): void {
    begin();
    const angles = anglesOf(pose.position, earthCentre);
    focus = "earth";
    atHome = false;
    yaw = angles.yaw;
    pitch = clamp(angles.pitch, PITCH_MIN, PITCH_MAX);
    distance = clamp(Math.max(angles.distance, earthView), earthDistance.min, earthDistance.max);
  }

  /** Far enough back to see the Earth and the Moon at their true distance. */
  function wholeSystem(): boolean {
    if (!system || focus === "system") return false;
    begin();
    focus = "system";
    atHome = false;
    yaw = Math.atan2(system.side.x, system.side.z);
    pitch = 0.18;
    distance = system.gap * 0.8;
    return true;
  }

  /**
   * How far the eye may stand from this point of the fleet, on this side of it. The Moon is right
   * behind the fleet: going round from further away ran into it, and being pushed out of it threw the
   * fleet off the middle of the view. The way round now passes between the two instead: closer, the
   * fleet still where it was. `edge` is where the Moon's ball starts on that side, Infinity elsewhere.
   */
  function roomAround(point: Vector3, out: Vector3): { reach: number; edge: number } {
    if (focus !== "station" || !keepOut) return { reach: distance, edge: Infinity };
    const toBall = keepOut.centre.clone().sub(point);
    const gap = toBall.length();
    const near = gap - keepOut.distance;
    if (near < 0.3) return { reach: distance, edge: Infinity };
    const angle = out.angleTo(toBall);
    const rim = Math.asin(keepOut.distance / gap);
    const edge = angle < rim ? gap * Math.cos(angle) - Math.sqrt(Math.max(0, keepOut.distance ** 2 - (gap * Math.sin(angle)) ** 2)) : Infinity;
    const reach = distance <= near ? distance : near + (distance - near) * ease(clamp((angle - rim) / MOON_BERTH, 0, 1));
    return { reach, edge };
  }

  function place(focusPoint: Vector3): void {
    lastPoint.copy(focusPoint);
    if (stance) { eye.copy(stance.out).multiplyScalar(distance).add(focusPoint); return; }
    if (free) { eye.copy(free.out).multiplyScalar(free.reach).add(focusPoint); return; }
    eye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(focusPoint);
  }

  function settledEye(focusPoint: Vector3): Vector3 {
    if (focus === "earth" && atHome) return eye.copy(homeEye);
    place(focusPoint);
    return clearOf(eye);
  }
  const ground = options.earthRadius * EARTH_SURFACE;
  /** Never inside the Earth nor the Moon: pushed out to the surface, plus a seated head's height. */
  function clearOf(point: Vector3): Vector3 {
    const balls = [{ centre: earthCentre, distance: ground }, ...(keepOut ? [keepOut] : [])];
    for (const ball of balls) {
      const away = point.clone().sub(ball.centre);
      const length = away.length();
      if (length < ball.distance) point.copy(ball.centre).addScaledVector(length > 1e-6 ? away.divideScalar(length) : new Vector3(0, 1, 0), ball.distance);
    }
    return point;
  }

  return {
    focus: () => focus,
    home: () => focus === "earth" && atHome,
    moving: () => transition !== null,
    /** Make the station the focus, with the Earth behind it (or from its sunlit side). */
    dive(stationCentre?: Vector3): boolean {
      if (focus === "station" && !free && !approached) return false;
      begin();
      focus = "station";
      atHome = false;
      ({ yaw, pitch } = overviewAngles(stationCentre));
      distance = stationDistance.start;
      return true;
    },
    /** The arrival: from its first view to the seat. Any jump asked meanwhile starts from where the eye is. */
    enter(entry: EntryFlight): void {
      focus = "earth";
      atHome = true;
      yaw = home.yaw;
      pitch = home.pitch;
      distance = home.distance;
      history.length = 0;
      free = null;
      approached = false;
      facing = 0;
      transition = { from: entry.position(0, new Vector3()), fromTurn: new Quaternion(), elapsed: 0, entry };
    },
    entering: () => !!transition?.entry,
    /** Cut the arrival short: straight to the seat, in a jump's time. */
    skipEntry(): void { if (transition?.entry) begin(false); },
    /** Back to the seat on the Moon. */
    surface(): boolean {
      if (focus === "earth" && atHome) return false;
      begin();
      focus = "earth";
      atHome = true;
      yaw = home.yaw;
      pitch = home.pitch;
      distance = home.distance;
      return true;
    },
    /** Make the real ISS the focus, seen from where the eye is now, level with it. */
    focusIss(currentEye: Vector3, issCentre: Vector3): boolean {
      if (focus === "iss" && !free) return false;
      begin();
      void currentEye;
      const framed = framedWithEarth(issCentre);
      focus = "iss";
      atHome = false;
      yaw = framed.yaw;
      pitch = framed.pitch;
      distance = issDistance.start;
      return true;
    },
    /** Fly down to home: above it, along the ground's upward direction as far as pitch allows. */
    focusHome(homeCentre: Vector3, view?: { from: Vector3; up: Vector3; metres: number } | null): boolean {
      if (focus === "home" && !free) return false;
      begin();
      // Straight above it, or from the side its house is best seen from.
      const angles = anglesOf(view ? homeCentre.clone().add(view.from) : homeCentre.clone().multiplyScalar(2).sub(earthCentre), homeCentre);
      focus = "home";
      atHome = false;
      yaw = angles.yaw;
      pitch = clamp(angles.pitch, PITCH_MIN, PITCH_MAX);
      if (view) {
        const out = view.from.clone().normalize();
        const right = new Vector3().crossVectors(view.up, out).normalize();
        stance = { out, turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(out, right), out)) };
      }
      distance = view ? clamp(view.metres, homeDistance.min, homeDistance.max) : homeDistance.start;
      return true;
    },
    /** Back to where the observer was before the last jump. */
    back(): boolean {
      const previous = history.pop();
      if (!previous) return false;
      begin(false);
      ({ focus, atHome, yaw, pitch, distance } = previous);
      return true;
    },
    focusSystem: wholeSystem,
    canGoBack: () => history.length > 0,
    /** Make the Earth the focus, seen from the side of `facing` (a place on it), else from the side the eye is on. */
    focusEarth(currentEye: Vector3, facing?: Vector3 | null): boolean {
      // Fifth headset test: from the seat the Earth is already the focus, and « Terre » did nothing.
      // There it now leaves the seat and comes about halfway closer.
      if (focus === "earth" && !atHome && !free) return false;
      begin();
      const angles = anglesOf(facing ?? currentEye, earthCentre);
      focus = "earth";
      atHome = false;
      yaw = angles.yaw;
      pitch = clamp(angles.pitch, PITCH_MIN, PITCH_MAX);
      // Sixth test: from the station, « Terre » turned toward the Earth without coming closer.
      // It now always comes to the Earth's viewing distance, about half the seat's. 24 Dec, review:
      // from home or the ISS too, where it stayed against the globe and nothing seemed to happen.
      distance = clamp(earthView, earthDistance.min, earthDistance.max);
      return true;
    },
    /**
     * Fly up to one thing of the fleet, from the side the eye is on, or turned toward its face when it
     * has one. A move of its own, like a jump: the eye used to be there in one frame, as the pinch
     * landed (24 Dec, review). From the overview, or another subject, it leaves a way back.
     */
    approach(currentEye: Vector3, point: Vector3, metres: number, face?: Vector3 | null, cut = false): boolean {
      if (transition?.entry) return false;
      const angles = anglesOf(currentEye, point);
      let from = angles.yaw;
      if (face && Math.hypot(face.x, face.z) > 1e-3) {
        // Its name is written in front and behind: from its side there is nothing to read.
        const front = Math.atan2(face.x, face.z);
        const turned = lerpAngle(front, from, 1) - front;
        const back = Math.abs(turned) > FACE_BEHIND;
        const aside = back ? turned - Math.sign(turned) * Math.PI : turned;
        from = front + (back ? Math.PI : 0) + clamp(aside, -FACE_ASIDE, FACE_ASIDE);
      }
      begin(focus !== "station" || !(free || approached));
      focus = "station";
      atHome = false;
      yaw = from;
      pitch = clamp(angles.pitch, -APPROACH_PITCH, APPROACH_PITCH);
      distance = clamp(metres, stationDistance.min, stationDistance.max);
      approached = true;
      if (transition) { transition.approach = true; transition.cut = cut; }
      return true;
    },
    /** Where « Station » puts the eye for a fleet centred here. */
    overviewEye(centre: Vector3): Vector3 {
      const side = overviewAngles(centre);
      return new Vector3(Math.sin(side.yaw) * Math.cos(side.pitch), Math.sin(side.pitch), Math.cos(side.yaw) * Math.cos(side.pitch)).multiplyScalar(stationDistance.start).add(centre);
    },
    /** On its way to one thing of the fleet: the view already turns about it, not about the fleet. */
    approaching: () => !!transition?.approach,
    /** The whole fleet, as « Station » shows it. */
    overview: () => focus === "station" && !free && !approached,
    /** The nearest place an eye can stand: outside the Earth and the Moon. */
    keepClear: (point: Vector3) => clearOf(point),
    /**
     * From here on, turn about this point, seen from where the eye is: nothing moves, neither the eye
     * nor its heading (24 Dec, live test: "the two-hand rotation is not on what we are looking at").
     * From the seat, the first one leaves a way back to it.
     */
    turnAbout(kind: Exclude<NavFocus, "system">, point: Vector3): boolean {
      if (transition) return false;
      const angles = anglesOf(pose.position, point);
      if (angles.distance < 0.05) return false;
      if (atHome || focus !== kind) {
        history.push({ focus, atHome, yaw, pitch, distance });
        if (history.length > 20) history.shift();
      }
      focus = kind;
      atHome = false;
      ({ yaw, pitch, distance } = angles);
      free = { out: pose.position.clone().sub(point).normalize(), turn: pose.turn.clone(), reach: distance, outside: false };
      const { edge } = roomAround(point, free.out);
      const gap = keepOut ? keepOut.centre.distanceTo(point) + keepOut.distance : Infinity;
      free.outside = distance > edge + 0.01 || distance >= gap;
      lastPoint.copy(point);
      return true;
    },
    /** Turning freely about a point, rather than framing the subject itself, level. */
    looking: () => free !== null,
    /** Orbit the focus (radians): round it and up over it. Free, both follow the observer's own up. */
    orbit(deltaYaw: number, deltaPitch = 0) {
      if (transition || !Number.isFinite(deltaYaw) || !Number.isFinite(deltaPitch)) return;
      if (deltaYaw === 0 && deltaPitch === 0) return;
      atHome = false;
      if (free) {
        upAxis.set(0, 1, 0).applyQuaternion(free.turn);
        sideAxis.crossVectors(upAxis, free.out);
        if (sideAxis.lengthSq() < 1e-6) sideAxis.set(1, 0, 0).applyQuaternion(free.turn);
        step.setFromAxisAngle(upAxis, deltaYaw).multiply(over.setFromAxisAngle(sideAxis.normalize(), -deltaPitch));
        free.out.applyQuaternion(step).normalize();
        free.turn.premultiply(step).normalize();
        const room = roomAround(lastPoint, free.out);
        // Between the subject and the Moon, it stays there; from beyond the Moon it goes round on that
        // side. (Held to the near side wherever it was, a pull past the Moon threw the eye 22 m back.)
        if (!free.outside) {
          // Follows the turn itself, so that a hand that only grabs moves nothing.
          free.reach += (room.reach - free.reach) * (1 - Math.exp(-Math.hypot(deltaYaw, deltaPitch) / 0.12));
          free.reach = Math.min(free.reach, room.edge);
        }
        yaw = Math.atan2(free.out.x, free.out.z);
        pitch = Math.asin(clamp(free.out.y, -1, 1));
        return;
      }
      yaw += deltaYaw;
      pitch = clamp(pitch + deltaPitch, -ORBIT_PITCH_LIMIT, ORBIT_PITCH_LIMIT);
    },
    /**
     * Lean about the line of sight to what the view turns about: it stays where it is seen, as far, and
     * everything else turns round it. Above zero, the scene goes clockwise. Only a free view leans.
     */
    roll(angle: number): boolean {
      if (transition || !free || !Number.isFinite(angle)) return false;
      if (angle !== 0) free.turn.premultiply(step.setFromAxisAngle(free.out, angle)).normalize();
      return true;
    },
    /** How far from upright the view leans (radians), about that same line; what `roll` must undo. */
    lean(): number {
      if (!free) return 0;
      upAxis.set(0, 1, 0).applyQuaternion(free.turn);
      const along = upAxis.dot(free.out) * free.out.y;
      const upright = upAxis.y - along;
      const aside = sideAxis.crossVectors(free.out, upAxis).y;
      return Math.hypot(upright, aside) < 1e-6 ? 0 : -Math.atan2(aside, upright) + 0;
    },
    /** The seat's view becomes a free one, without moving (the left hand is about to move it). */
    leaveSeat() { if (!transition) atHome = false; },
    /** Above 1 brings the focus closer, below 1 steps back; capped both ways. */
    zoom(factor: number) {
      if (transition || !(factor > 0) || !Number.isFinite(factor) || factor === 1) return;
      atHome = false;
      const limits = limitsNow();
      if (free) {
        // A gaze chose this centre from anywhere: never jump to a subject's own limits, only stop at the
        // closest one; backing off goes on, out past the whole Earth, then on to it and the Moon.
        if (factor < 1 && focus === "earth" && distance >= earthDistance.max * 0.999 && wholeSystem()) return;
        const from = distance;
        distance = clamp(distance / factor, Math.min(limits.min, distance), Math.max(earthDistance.max, distance));
        free.reach *= distance / from;
        return;
      }
      // 24 Dec: stuck against the Earth. The ISS and home only let the eye back off a few metres,
      // with the globe filling the view: pushing further now steps back to the whole Earth.
      if (factor < 1 && (focus === "iss" || focus === "home") && distance >= limits.max * 0.999) { stepBack(); return; }
      // Past the Earth's own limit, on to the Earth and the Moon together; and back in the same way.
      if (factor < 1 && focus === "earth" && distance >= limits.max * 0.999 && wholeSystem()) return;
      if (factor > 1 && focus === "system" && distance <= limits.min * 1.001) {
        begin();
        const angles = anglesOf(pose.position, earthCentre);
        focus = "earth";
        yaw = angles.yaw;
        pitch = clamp(angles.pitch, PITCH_MIN, PITCH_MAX);
        distance = earthDistance.max * 0.8;
        return;
      }
      distance = clamp(distance / factor, limits.min, limits.max);
    },
    snapshot: () => ({
      focus, home: focus === "earth" && atHome, yaw, pitch, distance, moving: transition !== null, entering: !!transition?.entry,
      limits: limitsNow(),
    }),
    distanceLimits: () => limitsNow(),
    /** Skip the transition in progress (a page opened directly at the station). */
    settle() { transition = null; },
    /** Forget the way back (the entry scene's own jumps are not the viewer's). */
    forget() { history.length = 0; },
    /** Advance and return the pose to apply this frame. */
    update(seconds: number, inputs: NavInputs): NavPose {
      system = inputs.system ?? null;
      if (focus === "iss" && !inputs.issCentre) {
        // The ISS is gone (no elements): back to orbiting the Earth from here.
        const angles = anglesOf(pose.position, earthCentre);
        begin();
        focus = "earth";
        yaw = angles.yaw;
        pitch = clamp(angles.pitch, PITCH_MIN, PITCH_MAX);
        distance = clamp(angles.distance, earthDistance.min, earthDistance.max);
      }
      const subject = focus === "earth" ? earthCentre : focus === "iss" && inputs.issCentre ? inputs.issCentre
        : focus === "home" && inputs.homeCentre ? inputs.homeCentre
          : focus === "system" ? inputs.system?.centre ?? earthCentre : inputs.stationCentre;
      const focusPoint = focus !== "station" && inputs.offset ? subject.clone().add(inputs.offset) : subject;
      const target = settledEye(focusPoint);
      const seated = focus === "earth" && atHome;
      const targetYaw = seated ? 0 : yawToward(target, focusPoint);
      const elevation = seated ? 0 : anglesOf(target, focusPoint).pitch;
      const targetTilt = tiltFor(elevation);
      pose.entry = null;
      pose.black = 0;
      pose.leaving = false;
      if (transition?.entry) {
        const { entry } = transition;
        transition.elapsed += seconds;
        const t = clamp((transition.elapsed - entry.hold) / entry.seconds, 0, 1);
        entry.position(t, pose.position);
        pose.yaw = entry.yaw(t);
        pose.tilt = 0;
        pose.turn.setFromEuler(level.set(0, pose.yaw, 0));
        pose.fade = t >= 1 ? 0 : Math.sin(Math.PI * t) * 0.6;
        pose.entry = t;
        if (t >= 1) transition = null;
      } else if (transition) {
        if (!transition.started) {
          transition.started = true;
          facing = seated ? 0 : inputs.chairYaw ?? 0;
          const landing = stance ? framedTurn.copy(stance.turn).multiply(chair(facing)) : framed(targetTilt, targetYaw);
          // A machine picked from close by keeps its flight: a few metres, toward what the eyes are on.
          transition.blink = !!transition.cut || transition.from.distanceTo(target) > BLINK.metres || (!transition.approach && transition.fromTurn.angleTo(landing) > BLINK.radians);
        }
        transition.elapsed += seconds;
        if (transition.blink) {
          const { elapsed } = transition;
          pose.fade = 0;
          if (elapsed < BLINK.close) {
            pose.position.copy(transition.from);
            pose.turn.copy(transition.fromTurn);
            pose.black = ease(elapsed / BLINK.close);
            pose.leaving = true;
          } else {
            const since = elapsed - BLINK.close - BLINK.hold;
            const left = 1 - ease(since / BLINK.glide);
            // The seat has no subject to come closer to: the eye is simply there.
            pose.position.copy(target);
            if (!seated) clearOf(pose.position.addScaledVector(further.copy(target).sub(focusPoint), BLINK.back * left));
            pose.turn.copy(stance ? framedTurn.copy(stance.turn).multiply(chair(facing)) : framed(targetTilt, targetYaw));
            pose.black = 1 - ease(since / BLINK.open);
            if (since >= BLINK.glide) { transition = null; pose.black = 0; }
          }
          level.setFromQuaternion(pose.turn);
          pose.yaw = level.y + 0; // Never -0.
          pose.tilt = level.x + 0;
          pose.focus = focus;
          pose.home = seated;
          pose.moving = transition !== null;
          return pose;
        }
        const t = Math.min(1, transition.elapsed / DIVE_SECONDS);
        const p = ease(t);
        pose.position.copy(transition.from).lerp(target, p);
        // A straight path may cross the Earth: slide over it instead.
        const fromEarth = pose.position.clone().sub(earthCentre);
        // Leaving from the ground, or landing near it, it goes from there: no jump of three metres.
        const clearance = Math.max(ground, Math.min(earthDistance.min * 0.95, transition.from.distanceTo(earthCentre), target.distanceTo(earthCentre)));
        if (fromEarth.length() < clearance) pose.position.copy(earthCentre).addScaledVector(fromEarth.normalize(), clearance);
        // The way the chair faces, at the start and on the way, not the rig's own front.
        level.setFromQuaternion(over.copy(transition.fromTurn).multiply(chair(facing).invert()));
        if (stance || Math.abs(level.z) > 1e-3) {
          // Left upside down or leaning, or landing so: straight from one orientation to the other.
          const landing = stance ? framedTurn.copy(stance.turn).multiply(chair(facing)) : framed(targetTilt, targetYaw);
          pose.turn.copy(step.copy(transition.fromTurn).slerp(landing, p));
        } else pose.turn.copy(framed(level.x + (targetTilt - level.x) * p, lerpAngle(level.y, targetYaw, p)));
        level.setFromQuaternion(pose.turn);
        pose.yaw = level.y + 0; // Never -0.
        pose.tilt = level.x + 0;
        pose.fade = t >= 1 ? 0 : Math.sin(Math.PI * t) * 0.6;
        if (t >= 1) transition = null;
      } else {
        pose.position.copy(target);
        if (seated) facing = 0;
        if (stance) {
          free = { out: stance.out, turn: stance.turn.clone().multiply(chair(facing)), reach: distance, outside: false };
          stance = null;
        }
        pose.turn.copy(free ? free.turn : framed(targetTilt, targetYaw));
        level.setFromQuaternion(pose.turn);
        pose.yaw = level.y + 0; // Never -0.
        pose.tilt = level.x + 0;
        pose.fade = 0;
      }
      pose.focus = focus;
      pose.home = focus === "earth" && atHome;
      pose.moving = transition !== null;
      return pose;
    },
  };
}

export type StationNavigator = ReturnType<typeof createNavigator>;
