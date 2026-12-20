import { Vector3 } from "three";
import { ease } from "./station-gestures";

/**
 * Where the observer stands (lot NVR-C6/C7). Two places, no others: seated on the Moon, or beside
 * the station. Pure state: the page gives it the station's live eye point and applies the result
 * to the rig, so the Node tests can walk every transition without a renderer.
 *
 * Comfort rules: the horizon never rolls (yaw only), the dive takes two seconds with an eased
 * start and stop, and the view darkens at the edges while moving.
 */

export type NavLevel = "moon" | "station";

export const DIVE_SECONDS = 2;
/** Moon: how far toward the Earth a zoom may carry the observer, in metres. */
export const MOON_DOLLY_MAX = 5;
/** Station: the viewing distance as a share of the default framing. */
export const STATION_SCALE_MIN = 0.45;
export const STATION_SCALE_MAX = 2.2;

export interface NavPose {
  position: Vector3;
  yaw: number;
  /** 0 = clear, 1 = black: the edge darkening of a transition. */
  fade: number;
  level: NavLevel;
  moving: boolean;
}

export interface NavInputs {
  /** The eye point beside the station for a framing scale (1 = default), in world space. */
  stationEye(scale: number): Vector3;
  /** The station's centre, in world space. */
  stationCentre: Vector3;
}

function yawToward(from: Vector3, to: Vector3): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

function lerpAngle(a: number, b: number, t: number): number {
  let delta = b - a;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return a + delta * t;
}

export function createNavigator(options: { moonEye?: Vector3; earthCentre: Vector3 }) {
  const moonEye = (options.moonEye ?? new Vector3()).clone();
  const towardEarth = options.earthCentre.clone().sub(moonEye).setY(0).normalize();
  let level: NavLevel = "moon";
  let userYaw = 0;
  let dolly = 0;
  let stationScale = 1;
  let transition: { from: Vector3; fromYaw: number; elapsed: number } | null = null;
  const pose: NavPose = { position: moonEye.clone(), yaw: 0, fade: 0, level, moving: false };

  function settledEye(inputs: NavInputs): Vector3 {
    return level === "moon" ? moonEye.clone().addScaledVector(towardEarth, dolly) : inputs.stationEye(stationScale);
  }
  function settledYaw(eye: Vector3, inputs: NavInputs): number {
    return (level === "moon" ? 0 : yawToward(eye, inputs.stationCentre)) + userYaw;
  }
  function go(next: NavLevel): boolean {
    if (next === level) return false; // Already there, or already on the way.
    transition = { from: pose.position.clone(), fromYaw: pose.yaw, elapsed: 0 };
    level = next;
    userYaw = 0;
    return true;
  }

  return {
    level: () => level,
    moving: () => transition !== null,
    dive: () => go("station"),
    /** Skip the transition in progress (a page opened directly at the station). */
    settle() { transition = null; },
    surface: () => go("moon"),
    /** Turn the observer by an angle (radians, positive = to the left). */
    turn(radians: number) { userYaw += radians; },
    /** Above 1 brings the subject closer, below 1 steps back; capped both ways. */
    zoom(factor: number) {
      if (!(factor > 0)) return;
      if (level === "moon") dolly = Math.min(MOON_DOLLY_MAX, Math.max(0, dolly + Math.log(factor) * 3));
      else stationScale = Math.min(STATION_SCALE_MAX, Math.max(STATION_SCALE_MIN, stationScale / factor));
    },
    snapshot: () => ({ level, userYaw, dolly, stationScale, moving: transition !== null }),
    /** Advance and return the pose to apply this frame. */
    update(seconds: number, inputs: NavInputs): NavPose {
      const eye = settledEye(inputs);
      const yaw = settledYaw(eye, inputs);
      if (transition) {
        transition.elapsed += seconds;
        const t = Math.min(1, transition.elapsed / DIVE_SECONDS);
        const p = ease(t);
        pose.position.copy(transition.from).lerp(eye, p);
        pose.yaw = lerpAngle(transition.fromYaw, yaw, p);
        pose.fade = t >= 1 ? 0 : Math.sin(Math.PI * t) * 0.6;
        if (t >= 1) transition = null;
      } else {
        pose.position.copy(eye);
        pose.yaw = yaw;
        pose.fade = 0;
      }
      pose.level = level;
      pose.moving = transition !== null;
      return pose;
    },
  };
}

export type StationNavigator = ReturnType<typeof createNavigator>;
