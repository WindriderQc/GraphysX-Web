import { Vector3 } from "three";
import { ease } from "./station-gestures";
import { yawToward, type EntryFlight } from "./station-nav";

/**
 * The arrival (24 Dec, live headset test): "a very beautiful view of the Earth, the Milky Way behind,
 * the Moon a little, the platform beside it; then the camera moves to the station, to the console".
 *
 * 1 January 2027, in the headset: "we see a little too much only the Earth; it would be fun to see the
 * camera more on the whole of the Moon, our station". It used to start beyond the Earth, where the Moon
 * and the fleet were two specks. It now starts to the left of the seat: the Moon in the middle, the
 * fleet beside it on the right, each its own disc on the sky, and the Earth behind, up on the left, the
 * Sun coming out from behind it. It holds there, then goes round and sits down from behind the seat.
 *
 * Pure geometry: the Node tests check the framing, the clearances and how fast the view turns.
 */
export const ENTRY_HOLD_SECONDS = 5;
export const ENTRY_FLIGHT_SECONDS = 9;
export const ENTRY_SECONDS = ENTRY_HOLD_SECONDS + ENTRY_FLIGHT_SECONDS;

/** Where the eye starts, from the seat (metres): the one side where the three stand clear of each other. */
const VISTA = new Vector3(-25, 0, 10);
/** The flight's two middle points: round, then straight ahead into the seat from a little above. */
const WAY = [new Vector3(-22, 4, 26), new Vector3(0, 2, 18)];

export interface EntryScene {
  earth: Vector3;
  earthRadius: number;
  moon: Vector3;
  /** The fleet, beside the Moon. */
  station: Vector3;
  seat: Vector3;
}

export function createEntry(scene: EntryScene): EntryFlight & { vista: Vector3; gaze(progress: number, out?: Vector3): Vector3 } {
  const vista = VISTA.clone().add(scene.seat);
  const points = [vista, ...WAY.map((point) => point.clone().add(scene.seat)), scene.seat.clone()];
  // Between the three, so nearest to the Moon.
  const way = (to: Vector3) => to.clone().sub(vista).normalize();
  const aim = way(scene.earth).add(way(scene.moon)).add(way(scene.station)).normalize();
  const firstYaw = yawToward(new Vector3(), aim);
  const firstPitch = Math.asin(aim.y);
  /** The view turns about 30 degrees in all, spread over the whole flight. */
  const yawAt = (progress: number) => firstYaw * (1 - ease((progress - 0.05) / 0.95)) + 0; // Never -0.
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
