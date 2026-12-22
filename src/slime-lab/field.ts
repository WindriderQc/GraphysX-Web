/**
 * Slime lab: where things stand, and the shape of the hill. Metres, +y up, the player at the
 * origin facing -z. Pure and import-free (Node tests load it directly). The hill formula is
 * repeated in GLSL (`GROUND_GLSL` in shaders.ts) so splats hug the ground: change both together.
 */
export type Vec3 = readonly [number, number, number];

/** Lighter than Earth's: slime that hangs in the air a little longer reads better and lands softer. */
export const GRAVITY = 7.2;

/** Two pots within reach, one per hand. `color` indexes the palette. */
export const POTS = [
  { x: -0.3, z: -0.42, color: 0 },
  { x: 0.3, z: -0.42, color: 1 },
] as const;
export const POT_RADIUS = 0.15;

/**
 * The slingshot stands between the pots, a little further. Heights are relative to the pots' slime.
 * `pouch` is where the loaded pouch hangs, from the middle of the fork.
 */
export const FORK = { x: 0, z: -0.58, rise: 0.3, halfWidth: 0.09, pouch: [0, -0.02, 0.05] } as const;

/** A slate slab to paint, leaning back. `x`, `z` are the foot of its front face. */
export const WALL = { x: 0, z: -3.3, width: 2.8, height: 1.9, tilt: 0.14 } as const;

/** Wobbling discs on posts. `post` is the height of the disc centre above the ground. */
export const TARGETS = [
  { x: -2.2, z: -2.7, post: 1.25 },
  { x: 2.2, z: -2.7, post: 1.25 },
  { x: -3.0, z: -4.9, post: 1.45 },
  { x: 3.0, z: -4.9, post: 1.45 },
  { x: 0, z: -7.2, post: 1.75 },
] as const;
export const TARGET_RADIUS = 0.3;

/**
 * Flat where the player stands, then a hill rising away and to the sides: a canvas tilted to face
 * them. It levels off near eye height, so the far ground stays under the sky instead of walling it.
 */
export function groundHeight(x: number, z: number): number {
  const d = Math.max(0, -z - 1.4);
  const ramp = 1.9 * (1 - Math.exp(-(Math.sqrt(d * d + 0.64) - 0.8) / 5));
  const bumps = 0.07 * Math.sin(x * 0.9 + 1.3) * Math.sin(z * 0.7 + 0.4) * Math.min(1, d * 0.5);
  const bowl = 0.9 * (1 - Math.exp((-x * x) / 40)) * Math.min(1, d / 3);
  return ramp + bumps + bowl;
}

export function groundNormal(x: number, z: number): Vec3 {
  const e = 0.02;
  const nx = groundHeight(x - e, z) - groundHeight(x + e, z);
  const nz = groundHeight(x, z - e) - groundHeight(x, z + e);
  const size = Math.hypot(nx, 2 * e, nz);
  return [nx / size, (2 * e) / size, nz / size];
}

/** Centre of the wall's front face, its outward normal, and its up axis. */
export function wallFrame(): { centre: Vec3; normal: Vec3; up: Vec3 } {
  const up: Vec3 = [0, Math.cos(WALL.tilt), -Math.sin(WALL.tilt)];
  const foot = groundHeight(WALL.x, WALL.z);
  return {
    centre: [WALL.x, foot + (up[1] * WALL.height) / 2, WALL.z + (up[2] * WALL.height) / 2],
    normal: [0, Math.sin(WALL.tilt), Math.cos(WALL.tilt)],
    up,
  };
}
