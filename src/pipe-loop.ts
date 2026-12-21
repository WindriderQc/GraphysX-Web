import type { Vec3Tuple } from "./race-definitions";

// web-prototype/src/race-definitions.ts, flightx-pipe. Radians, +Y up.
export const PIPE_START: Vec3Tuple = [23.3, 14, 8];
export const PIPE_RINGS: { position: Vec3Tuple; yaw: number; scale: number }[] = [
  { position: [23.3, 14, 1], yaw: Math.PI, scale: 1.35 },
  { position: [23.3, 14, -10], yaw: Math.PI, scale: 1.35 },
  { position: [20, 14, -20], yaw: -2.7, scale: 1.35 },
  { position: [12, 14, -26], yaw: -2.1, scale: 1.35 },
  { position: [1, 14, -27], yaw: -Math.PI / 2, scale: 1.35 },
  { position: [-11, 14, -26], yaw: -1.05, scale: 1.35 },
  { position: [-20, 14, -20], yaw: -0.45, scale: 1.35 },
  { position: [-24, 14, -10], yaw: 0, scale: 1.35 },
  { position: [-24, 14, 2], yaw: 0, scale: 1.35 },
  { position: [-21, 14, 13], yaw: 0.4, scale: 1.35 },
  { position: [-14, 14, 22], yaw: 0.9, scale: 1.35 },
  { position: [-3, 14, 26], yaw: Math.PI / 2, scale: 1.35 },
  { position: [9, 14, 25], yaw: 1.85, scale: 1.35 },
  { position: [19, 14, 20], yaw: 2.25, scale: 1.35 }
];
