import { Quaternion, Vector3 } from "three";
export { validateMotionBehavior } from "../server/motion-behaviors.mjs";

export type KeyframeTrackBehavior = {
  id?: string; type: "keyframes"; durationSeconds: number; startSeconds?: number; loop?: boolean;
  /** Seconds within the clip, followed by a local position or quaternion. */
  positions?: [number, number, number, number][];
  rotations?: [number, number, number, number, number][];
  /** Give a kinematic collider surface velocity when the track advances. */
  carryContacts?: boolean;
  scales?: [number, number, number, number][];
  /** Discrete, local visibility. At a key's exact time its value takes effect. */
  visibility?: [number, boolean][];
};
export type FlightBehavior = {
  id?: string; type: "flight"; speed?: number; rollRateDegrees?: number; yawRateDegrees?: number; pitchUpDegrees?: number; pitchDownDegrees?: number;
  /** Existing documents retain +X; native TV3D forward is reflected to -Z. */
  forwardAxis?: "x" | "-z";
};
export type FlightInput = { roll?: number; pitch?: number; thrust?: number; airbrake?: boolean; reset?: boolean };
export type FlightPose = { position: Vector3; rotation: Quaternion; input: Required<Omit<FlightInput, "reset">> };

export function sampleKeyframeTrack(behavior: KeyframeTrackBehavior, seconds: number, position: Vector3, rotation: Quaternion, object?: { visible: boolean; scale?: Vector3 }): void {
  const elapsed = Math.max(0, seconds - (behavior.startSeconds ?? 0));
  const time = behavior.loop ? elapsed % behavior.durationSeconds : Math.min(elapsed, behavior.durationSeconds);
  const sample = (keys: number[][], apply: (a: number[], b: number[], alpha: number) => void): void => {
    const next = keys.findIndex((key) => key[0] > time);
    const a = keys[Math.max(0, next < 0 ? keys.length - 1 : next - 1)];
    const b = next < 0 ? a : keys[next];
    apply(a, b, a === b ? 0 : Math.max(0, (time - a[0]) / (b[0] - a[0])));
  };
  if (behavior.positions?.length) sample(behavior.positions, (a, b, alpha) => {
    position.set(a[1] + (b[1] - a[1]) * alpha, a[2] + (b[2] - a[2]) * alpha, a[3] + (b[3] - a[3]) * alpha);
  });
  if (behavior.rotations?.length) sample(behavior.rotations, (a, b, alpha) => {
    rotation.set(a[1], a[2], a[3], a[4]).normalize().slerp(new Quaternion(b[1], b[2], b[3], b[4]).normalize(), alpha);
  });
  if (object?.scale && behavior.scales?.length) sample(behavior.scales, (a, b, alpha) => {
    object.scale!.set(a[1] + (b[1] - a[1]) * alpha, a[2] + (b[2] - a[2]) * alpha, a[3] + (b[3] - a[3]) * alpha);
  });
  if (object && behavior.visibility?.length) {
    const keys = behavior.visibility;
    const next = keys.findIndex((key) => key[0] > time);
    object.visible = keys[Math.max(0, next < 0 ? keys.length - 1 : next - 1)][1];
  }
}

export function validatedFlightInput(input: FlightInput): FlightInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Flight input must be an object");
  const result: FlightInput = {};
  for (const [field, value] of Object.entries(input)) {
    if (field === "airbrake" || field === "reset") {
      if (typeof value !== "boolean") throw new Error(`Flight ${field} must be boolean`);
      result[field] = value;
    } else if (field === "roll" || field === "pitch" || field === "thrust") {
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Flight ${field} must be finite`);
      result[field] = Math.max(-1, Math.min(1, value));
    } else throw new Error(`Unsupported flight input: ${field}`);
  }
  return result;
}

const axisY = new Vector3(0, 1, 0), axisX = new Vector3(1, 0, 0), axisZ = new Vector3(0, 0, 1);
const scratchRotation = new Quaternion(), forward = new Vector3();
/** Kinematic flight with explicit model forward; old +X documents keep their existing motion. */
export function stepFlight(pose: FlightPose, behavior: FlightBehavior, seconds: number, tv3dAxes = false): void {
  const degrees = Math.PI / 180;
  const { roll, pitch, thrust, airbrake } = pose.input;
  // Optional level turns on the roll input. Omitted in the native flight profiles.
  if (roll && behavior.yawRateDegrees) {
    pose.rotation.premultiply(scratchRotation.setFromAxisAngle(axisY, roll * behavior.yawRateDegrees * degrees * seconds)).normalize();
  }
  // ManagePlaneInput samples both axes before rolling. TVQuaternionMultiply
  // then applies the world-space pitch last, equivalent to local X then Z.
  const bank = roll * (behavior.rollRateDegrees ?? (0.9 / degrees)) * degrees * seconds;
  if (roll && !tv3dAxes) pose.rotation.multiply(scratchRotation.setFromAxisAngle(axisZ, bank)).normalize();
  if (pitch) {
    const extra = airbrake ? (tv3dAxes ? .1 * degrees * 1000 : .1 / degrees) : 0;
    const rate = pitch > 0 ? behavior.pitchUpDegrees ?? (0.4 / degrees) : (behavior.pitchDownDegrees ?? (0.5 / degrees)) + extra;
    // Reflect the native left-handed local-X pitch into the shared right-handed world.
    pose.rotation.multiply(scratchRotation.setFromAxisAngle(axisX, -pitch * rate * degrees * seconds)).normalize();
  }
  if (roll && tv3dAxes) pose.rotation.multiply(scratchRotation.setFromAxisAngle(axisZ, bank)).normalize();
  forward.set(behavior.forwardAxis === "-z" ? 0 : 1, 0, behavior.forwardAxis === "-z" ? -1 : 0).applyQuaternion(pose.rotation);
  pose.position.addScaledVector(forward, thrust * (behavior.speed ?? 18) * seconds);
}
