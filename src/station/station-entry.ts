import { Vector3 } from "three";
import { ease } from "./station-gestures";
import { yawToward, type EntryFlight } from "./station-nav";

/**
 * The arrival (24 Dec, live headset test): "a very beautiful view of the Earth, the Milky Way behind,
 * the Moon a little, the platform beside it; then the camera moves to the station, to the console".
 *
 * The eye starts beyond the Earth, on its night side: cities below, the Sun coming out from behind
 * the limb, the real Milky Way past it (its brightest part in winter, when the Sun is in front of
 * it), and the Moon with the fleet beside it on the left. It holds there, then flies round the Earth,
 * past the fleet, and comes in from behind the seat, so it sits down looking ahead.
 *
 * Pure geometry: the Node tests check the framing, the clearances and how fast the view turns.
 */
export const ENTRY_HOLD_SECONDS = 5;
export const ENTRY_FLIGHT_SECONDS = 9;
export const ENTRY_SECONDS = ENTRY_HOLD_SECONDS + ENTRY_FLIGHT_SECONDS;

/** Where the eye stands around the Earth: distance in Earth radii, heading and height (degrees). */
const VISTA = { radii: 2.7, headingDeg: 126, heightDeg: 4 };
/** How far the gaze sits from the Earth's centre toward the Moon (0 to 1). */
const VISTA_AIM = 0.25;

export interface EntryScene {
  earth: Vector3;
  earthRadius: number;
  moon: Vector3;
  seat: Vector3;
}

export function createEntry(scene: EntryScene): EntryFlight & { vista: Vector3; gaze(progress: number, out?: Vector3): Vector3 } {
  const heading = (VISTA.headingDeg * Math.PI) / 180;
  const height = (VISTA.heightDeg * Math.PI) / 180;
  const vista = new Vector3(Math.sin(heading) * Math.cos(height), Math.sin(height), Math.cos(heading) * Math.cos(height))
    .multiplyScalar(scene.earthRadius * VISTA.radii).add(scene.earth);
  // Wide round the Earth and the fleet, then straight ahead (−z) into the seat, from a little above.
  const points = [vista, new Vector3(120, 20, 30), new Vector3(10, 5, 50), scene.seat.clone()];
  const toEarth = scene.earth.clone().sub(vista).normalize();
  const toMoon = scene.moon.clone().sub(vista).normalize();
  const aim = toEarth.lerp(toMoon, VISTA_AIM).normalize();
  const firstYaw = yawToward(new Vector3(), aim);
  const firstPitch = Math.asin(aim.y);
  /**
   * The view turns 130 degrees in all. Spread over the whole flight it stays under 25 degrees a
   * second (following the fleet exactly, it whipped round at 62), and the fleet stays near its centre.
   */
  const yawAt = (progress: number) => firstYaw * (1 - ease((progress - 0.05) / 0.95));
  const flight = {
    vista,
    hold: ENTRY_HOLD_SECONDS,
    seconds: ENTRY_FLIGHT_SECONDS,
    position(progress: number, out: Vector3): Vector3 {
      const p = ease(progress), q = 1 - p;
      return out.set(0, 0, 0)
        .addScaledVector(points[0], q * q * q).addScaledVector(points[1], 3 * q * q * p)
        .addScaledVector(points[2], 3 * q * p * p).addScaledVector(points[3], p * p * p);
    },
    yaw: yawAt,
    /** Which way a screen's camera looks (a head in the headset chooses its own height). */
    gaze(progress: number, out = new Vector3()): Vector3 {
      const yaw = yawAt(progress), pitch = firstPitch * (1 - ease(progress));
      return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    },
  };
  return flight;
}

/** The point on the sky sphere (radius `far`, centred on the scene) seen right behind the Earth from `eye`. */
export function behindEarth(eye: Vector3, earth: Vector3, far: number): Vector3 {
  const direction = earth.clone().sub(eye).normalize();
  const along = eye.dot(direction);
  const reach = -along + Math.sqrt(along * along - eye.lengthSq() + far * far);
  return eye.clone().addScaledVector(direction, reach).normalize();
}
