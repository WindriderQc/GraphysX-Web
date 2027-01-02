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
/** A pot's bowl at its widest, for slime of radius 1: what two pots need between their middles not to touch (world.ts). */
export const POT_GIRTH = 0.188 / POT_RADIUS;
/**
 * The game's third pot, cyan, earned by playing the first night through (traits.ts): a smaller one
 * that grows between the two others, a little nearer, within reach of either hand. It is clear of
 * the slingshot's ball at rest and of its two handles. The lab has none.
 */
export const THIRD_POT = { x: 0, z: -0.3, color: 2, radius: 0.095 } as const;

/**
 * The slingshot stands between the pots, a little further: a big one, drawn with both hands.
 * Heights are relative to the pots' slime. `pouch` is where the loaded pouch hangs, from the
 * middle of the fork; `ball` is the radius of what it throws; `grip` is how far each of its two
 * handles is from its middle: on the sides of the ball, half sunk in its slime, so that two hands
 * on the handles hold the ball itself. It stays low, at the height of the belly: the ball at rest
 * must not hide the burrow straight ahead.
 */
export const FORK = { x: 0, z: -0.7, rise: 0.2, halfWidth: 0.24, pouch: [0, -0.04, 0.08], grip: 0.095, ball: 0.08 } as const;
/** The bench stands this far under the player's eyes, within these heights (metres). */
export const BENCH = { under: 0.6, lowest: 0.6, highest: 1.2 } as const;
export const benchHeight = (eye: number): number => Math.min(BENCH.highest, Math.max(BENCH.lowest, eye - BENCH.under));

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

/** The gong that starts a round: a disc like the others, low and close, to the player's right. */
export const GONG = { x: 1.5, z: -1.75, post: 0.95 } as const;

/**
 * Where marmots come out during a round. Three rows up the hill; a far one is worth more. The
 * discs and the gong go down into the hill for a round, so only the slab and the hill itself can
 * hide a burrow from the player: none is hidden (tested).
 */
export const BURROWS = [
  { x: -1.3, z: -2.6, points: 10 },
  { x: 0.05, z: -2.85, points: 10 },
  { x: 1.35, z: -2.7, points: 10 },
  { x: -2.6, z: -4.1, points: 20 },
  { x: 2.75, z: -4.1, points: 20 },
  { x: -4.0, z: -6.1, points: 30 },
  { x: 4.1, z: -6.3, points: 30 },
] as const;

/**
 * The game's seven moon stones, one a night of its season (season.ts): round flat stones standing
 * on their rim in a row, leaning back against the foot of the slab. `radius` is the face slime
 * lands on, `gap` the distance from the middle of one stone to the next, `thick` how thick a
 * stone is, `rest` the space left between its back and the slate, `sunk` how deep its rim is in
 * the ground. They slide down along the slab into the hill for a night. The lab has none.
 */
export const STONES = { count: 7, radius: 0.19, gap: 0.42, thick: 0.09, rest: 0.012, sunk: 0.03 } as const;

/** Stone `index` of the row, 0 on the left: the middle of its face, the way the face looks and its up axis, which are the slab's. */
export function stoneFrame(index: number): { centre: Vec3; normal: Vec3; up: Vec3 } {
  const { normal, up } = wallFrame();
  const x = WALL.x + (index - (STONES.count - 1) / 2) * STONES.gap;
  const out = STONES.rest + STONES.thick;
  // How far up the slate the ground is under the middle of this stone: the hill is not level along the slab.
  const ground = (groundHeight(x, WALL.z + normal[2] * (out - STONES.thick / 2)) - groundHeight(WALL.x, WALL.z)) / up[1];
  // From the foot of the slate up to the middle of the stone, then out to its face.
  const rise = ground - STONES.sunk + STONES.radius;
  return {
    centre: [x, groundHeight(WALL.x, WALL.z) + up[1] * rise + normal[1] * out, WALL.z + up[2] * rise + normal[2] * out],
    normal,
    up,
  };
}

/**
 * The game's lantern of knowledge, which opens the night class (lesson.ts): it hangs where the
 * gong would be in a mirror, to the player's left, at the gong's height. `radius` is the paper face
 * slime lands on, as big as a disc's. Like the gong it goes down into the hill for a night. The
 * lab has none.
 */
export const LANTERN = { x: -GONG.x, z: GONG.z, post: GONG.post, radius: TARGET_RADIUS } as const;

/**
 * The four lanterns of the class's subjects (lesson.ts, `SUBJECTS`), in their order from the left:
 * paper lanterns hanging from a line stretched between two poles, in front of the slab and above
 * its moon stones, so that slime that misses one paints the slate. `xs` is where each hangs along
 * the line, `rise` the height of the middle of a face above the ground under the middle of the
 * line, `radius` the paper face slime lands on, `poles` how far to either side the poles stand:
 * clear of the slab, of its stones and of the burrows. They are out of the hill only while a
 * subject is being chosen. The lab has none.
 */
export const GARLAND = { z: -3, xs: [-1.08, -0.36, 0.36, 1.08], rise: 0.88, radius: 0.25, poles: 1.66 } as const;

/** Lantern `index` of the line, hanging still: the middle of its face. */
export function garlandCentre(index: number): Vec3 {
  return [GARLAND.xs[index], groundHeight(0, GARLAND.z) + GARLAND.rise, GARLAND.z];
}

/**
 * The two mushrooms that ask the class's level, the first time only: a small one for the small
 * ones, a big one for the big ones, between the lantern and the slab, in the order one reads
 * them: the small one on the left. They are far enough for the pots on the bench not to hide
 * them from a tall player (test/slime-lab-classroom.test.mjs). `cap` is the radius of the cap and
 * `tall` the height of its top; `ball` is the radius of the ball a blob has to meet, whose middle
 * is the cap's. They are out of the ground only while the question is asked.
 */
export const SPROUTS = [
  { x: -1.0, z: -1.85, cap: 0.17, tall: 0.32, ball: 0.23 },
  { x: -0.42, z: -2.25, cap: 0.27, tall: 0.52, ball: 0.31 },
] as const;

/** Sprout `index` fully grown: the middle of the ball a blob has to meet. */
export function sproutCentre(index: number): Vec3 {
  const { x, z, cap, tall } = SPROUTS[index];
  return [x, groundHeight(x, z) + tall - cap * 0.5, z];
}

/**
 * A marmot that is fully out: the ball a blob has to meet, `rise` above the ground at its burrow,
 * a little wider than the animal so a near miss counts. `depth` is how far it sinks to disappear.
 */
export const MARMOT = { radius: 0.29, rise: 0.3, depth: 0.7 } as const;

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

/**
 * Share of the way from `from` to `to` at which a point first comes within `radius` of `centre`,
 * or null if it never does. 0 when it starts inside.
 */
export function sphereEntry(from: Vec3, to: Vec3, centre: Vec3, radius: number): number | null {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const ox = from[0] - centre[0];
  const oy = from[1] - centre[1];
  const oz = from[2] - centre[2];
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy + dz * dz;
  const b = ox * dx + oy * dy + oz * dz;
  // Moving away, or not moving: it can only get further.
  if (a < 1e-12 || b >= 0) return null;
  const root = b * b - a * c;
  if (root < 0) return null;
  const fraction = (-b - Math.sqrt(root)) / a;
  return fraction <= 1 ? fraction : null;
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
