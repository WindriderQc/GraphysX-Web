/**
 * Slime lab: what gravity does to slime that has already landed. On a steep surface the lower half
 * of a splat slides down a little, and now and then a drop swells under it, lets go and runs down,
 * leaving a thread that later drops follow. Nothing is simulated: it is all a formula of the
 * splat's seed and its age, so the shader draws it from what each splat already carries and a page
 * stepped by hand replays it exactly.
 *
 * Pure and import-free (Node tests load it directly). The same formulas are written in GLSL
 * (`SPLAT_FIELD`, `FLOW_SETUP` and `FLOW_FOLLOW` in shaders.ts), which take their numbers from
 * here: change both together.
 *
 * Lengths are in field units unless a name says metres: a splat's field runs from -2 to 2 across
 * its quad, so one unit is a quarter of the quad's width.
 */
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** How much a steep splat flows. Each pair is a least value and the span chance adds to it. */
export interface FlowLevel {
  /** Runs a splat may send down from its body. */
  readonly runs: 1 | 2;
  /** How far the lower half of the body slides, at most. */
  readonly sag: number;
  /** Share of the runs that ever let a drop go. */
  readonly chance: number;
  /** Seconds after landing before the drop starts to swell. */
  readonly wait: Vec2;
  /** How far the drop runs once it has left the body. */
  readonly reach: Vec2;
  /** Radius of the drop. */
  readonly bead: Vec2;
  /** Seconds between the moments a later drop may follow the thread. */
  readonly again: Vec2;
  /** Share of those moments that do send one. */
  readonly often: number;
}

/** None (slime stays as it landed), light, marked: the `coule` setting of the page. */
export const FLOW_LEVELS: readonly (FlowLevel | null)[] = [
  null,
  { runs: 1, sag: 0.1, chance: 0.5, wait: [4, 26], reach: [0.25, 0.4], bead: [0.055, 0.025], again: [45, 45], often: 0.45 },
  { runs: 2, sag: 0.2, chance: 0.8, wait: [1.5, 16], reach: [0.4, 0.55], bead: [0.06, 0.03], again: [22, 20], often: 0.7 },
];

export const FLOW = {
  /** A surface whose normal points up less than the first flows fully; more than the second, not at all. */
  steep: [0.6, 0.8],
  /** A run leaves the body this far below its middle, and is out of it this much further down. */
  root: 0.25,
  out: 0.3,
  /** Seconds a drop takes to swell before it lets go. */
  swell: 3,
  /** Share of the drop's radius the thread keeps once the drop is away. */
  neck: 0.42,
  /** The body starts to slide this long after landing, and is two thirds of the way after `sagTime` more. */
  sagAfter: 0.5,
  sagTime: 9,
  /** The splat that slides least slides this share of the level's `sag`. */
  sagLeast: 0.35,
  /** Seconds a drop takes to cover two thirds of its run. */
  pace: [5, 5],
  /** Nothing is drawn further than this from the middle: the quad ends at 1.9. */
  limit: 1.8,
  /** A drop stops this short of the edge of what the splat is on. */
  margin: 0.04,
  /** A later drop covers half its thread in this many seconds, plus this many for each metre of thread. */
  dropTime: [2.5, 12],
  /** On a run it adds this share of the first drop's radius to the thread. */
  dropSize: 0.6,
} as const;

const fract = (value: number): number => value - Math.floor(value);
const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Leaves gently, then slows for ever: 0 at 0, 1 far out. */
const ease = (x: number): number => 1 - Math.exp((-x * x) / (0.35 + x));

/** How wide a splat has spread at this age: `splatGrow` in shaders.ts. */
export function splatGrow(age: number): number {
  const k = Math.min(1, Math.max(0, age / 0.18));
  const grow = (0.3 + 0.7 * (1 - (1 - k) ** 3)) * (1 + 0.1 * Math.sin(k * 3.14159));
  return grow * (1 + 0.05 * (1 - Math.exp(-age * 0.8)));
}

/** Radius of a splat's body before its lobes and arms: `SPLAT_BODY` of shaders.ts, which reads it here, for a splat with arms. */
export const SPLAT_BODY = 0.56;

/** How far inside the body of a splat with arms a point of its field is: the lobed round of `splatField` in shaders.ts, arms left out. */
export function bodyField(x: number, y: number, seed: number): number {
  const a = Math.atan2(y, x);
  const lobes = 0.09 * Math.sin(a * 3 + seed * 6.1) + 0.06 * Math.sin(a * 5 + seed * 11.3) + 0.03 * Math.sin(a * 8 + seed * 3.7);
  return SPLAT_BODY + lobes - Math.hypot(x, y);
}

/**
 * Metres from a point of a splat, down the surface, to the edge of its body once it has spread:
 * where a drip that starts at that point comes out from under it. The arms are left out: a drip
 * that runs under one comes out further down. `from` is the point from the splat's middle and
 * `along` the unit way down, both in the quad's own axes and in metres; `width` and `height` are
 * the lengths of those axes. 0 from outside the body.
 */
export function bodyEdgeBelow(seed: number, from: Vec2, along: Vec2, width: number, height: number): number {
  // Metres for one field unit along each axis.
  const ux = 0.5 * splatGrow(Infinity) * width;
  const uy = 0.5 * splatGrow(Infinity) * height;
  const inside = (metres: number): number => bodyField((from[0] + along[0] * metres) / ux, (from[1] + along[1] * metres) / uy, seed);
  if (inside(0) <= 0) return 0;
  // Out in steps much shorter than a lobe, then halved down to a hundredth of a millimetre. The
  // body ends well within one field unit of its middle, whichever way `along` points.
  const step = 0.04 * Math.min(ux, uy);
  let low = 0;
  while (inside(low + step) > 0 && low < 2 * (ux + uy)) low += step;
  let high = low + step;
  while (high - low > 1e-5) {
    const middle = (low + high) / 2;
    if (inside(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/**
 * Metres the lower edge of a splat's body will have slid once its flow is done: 0 where nothing
 * flows. `height` is the length of the quad's y axis.
 */
export function bodySlide(level: FlowLevel | null, seed: number, kind: number, normalY: number, height: number): number {
  if (!level) return 0;
  return flowSag(level, seed, Infinity, flowSteep(kind, normalY)).end * 0.5 * splatGrow(Infinity) * height;
}

/**
 * 0 to 1: how freely slime flows on what it landed on. `kind` is one of the DECAL_ constants of
 * shaders.ts: only the slab (2) and the discs (3) count, never the ground, whatever its slope.
 */
export function flowSteep(kind: number, normalY: number): number {
  return kind > 1.5 ? 1 - smooth(FLOW.steep[0], FLOW.steep[1], normalY) : 0;
}

/** How far the lower half of the body has slid by now, and where it will end. */
export function flowSag(level: FlowLevel, seed: number, age: number, steep: number): { now: number; end: number } {
  const end = level.sag * steep * (FLOW.sagLeast + (1 - FLOW.sagLeast) * fract(seed * 7.77));
  return { end, now: end * (1 - Math.exp(-Math.max(age - FLOW.sagAfter, 0) / FLOW.sagTime)) };
}

/** Where a run leaves the body, across the fall line. */
export function flowSide(seed: number, index: number): number {
  return (fract(seed * (2.93 + index * 3.37)) - 0.5) * 0.7;
}

/**
 * A later drop on a thread that is already there: a run, or a drip left by the impact. `later` is
 * the seconds since the thread all but stopped growing, `metres` its length, `key` what tells this
 * thread from the others. `share` is how far down it the drop is, 0 to 1, and `swell` how full it
 * is, 0 to 1: it shows as it leaves the body and is gone into the drop at the tip before it gets
 * there, and it is never cut short by the next one.
 */
export function flowFollow(level: FlowLevel, key: number, later: number, metres: number): { share: number; swell: number } {
  if (later <= 0) return { share: 0, swell: 0 };
  const period = level.again[0] + level.again[1] * fract(key * 5.57);
  const turn = Math.floor(later / period);
  if (fract(key * 1.91 + (turn + 1) * 0.618034) >= level.often) return { share: 0, swell: 0 };
  const phase = later - turn * period;
  const share = ease(phase / (FLOW.dropTime[0] + FLOW.dropTime[1] * metres));
  return { share, swell: smooth(0, 0.2, share) * (1 - smooth(0.7, 0.97, share)) * (1 - smooth(0.85, 1, phase / period)) };
}

export interface FlowRun {
  /** How far the run has come down from its root, to the middle of its drop. */
  length: number;
  /** Radius of the drop at its tip; 0 while there is no run. */
  size: number;
  /** A later drop on its way down the thread: how far along it is, and how much it adds to the thread's radius. */
  drop: number;
  dropSize: number;
}

/**
 * One run at this age. `room` is how far the surface goes on below the middle of the splat, under
 * the run: it never comes closer to that edge than `FLOW.margin`, drop included. `unit` is the
 * metres in one field unit.
 */
export function flowRun(level: FlowLevel, index: number, seed: number, age: number, steep: number, room: number, unit: number): FlowRun {
  const none = { length: 0, size: 0, drop: 0, dropSize: 0 };
  if (index >= level.runs || steep <= 0 || fract(seed * (1.37 + index * 2.11)) >= level.chance) return none;
  const since = age - (level.wait[0] + level.wait[1] * fract(seed * (4.71 + index * 1.53)));
  if (since <= 0) return none;
  const bead = (level.bead[0] + level.bead[1] * fract(seed * (8.23 + index * 0.71))) * steep;
  const spare = Math.min(room - FLOW.margin, FLOW.limit) - (FLOW.root + flowSag(level, seed, age, steep).end + FLOW.out + bead);
  if (spare < 0) return none;
  const swell = smooth(0, FLOW.swell, since);
  const pace = FLOW.pace[0] + FLOW.pace[1] * fract(seed * (3.31 + index * 2.47));
  const reach = Math.min((level.reach[0] + level.reach[1] * fract(seed * (6.19 + index * 1.29))) * steep, spare);
  const length = FLOW.out * swell + reach * ease(Math.max(since - 0.8 * FLOW.swell, 0) / pace);
  // Once the first drop has all but arrived, others follow its thread now and then.
  const follow = flowFollow(level, seed + index * 2.39, since - FLOW.swell - 3 * pace, length * unit);
  return { length, size: bead * swell, drop: follow.share * length, dropSize: bead * FLOW.dropSize * follow.swell };
}

/** How far a line from `from` along the unit vector `along` goes before it leaves a disc; 0 from outside it. */
export function roomOnDisc(from: Vec2, along: Vec2, centre: Vec2, radius: number): number {
  const x = from[0] - centre[0];
  const y = from[1] - centre[1];
  const b = x * along[0] + y * along[1];
  const inside = b * b - (x * x + y * y) + radius * radius;
  return inside > 0 ? Math.sqrt(inside) - b : 0;
}

/** One splat as its pool holds it. `matrix` is column-major: the quad's x axis, y axis, normal, middle. */
export interface FlowPiece {
  matrix: ArrayLike<number>;
  seed: number;
  born: number;
  /** One of the DECAL_ constants. */
  kind: number;
  /** On a disc: its centre (x, y) and radius in the quad's own metres. */
  clip: Vec3;
}

export interface FlowState {
  steep: number;
  /** Metres for one field unit down the splat. */
  unit: number;
  /** Down the surface, in the world. */
  fall: Vec3;
  /** Metres the lower half of the body has slid. */
  sag: number;
  runs: {
    /** Metres from the middle of the splat down to the middle of the drop, and the drop's radius. */
    below: number;
    bead: number;
    /** Metres the surface goes on below the middle of the splat, under this run. */
    room: number;
    /** Middle of the drop, in the world. */
    tip: Vec3;
  }[];
}

/**
 * Everything the shader works out for one splat, in metres: the frame it flows in and where each
 * of its runs has got to. `wall` is the slab: its centre, its up axis and half its height.
 */
export function describeFlow(level: FlowLevel | null, piece: FlowPiece, time: number, wall: { centre: Vec3; up: Vec3; half: number }): FlowState {
  const m = piece.matrix;
  const width = Math.hypot(m[0], m[1], m[2]);
  const height = Math.hypot(m[4], m[5], m[6]);
  const depth = Math.hypot(m[8], m[9], m[10]);
  const normal: Vec3 = [m[8] / depth, m[9] / depth, m[10] / depth];
  const steep = level ? flowSteep(piece.kind, normal[1]) : 0;
  const age = time - piece.born;
  const unit = 0.5 * splatGrow(age) * height;
  if (!level || steep <= 0) return { steep: 0, unit, fall: [0, 0, 0], sag: 0, runs: [] };
  // Gravity along the surface, then in the quad's own axes.
  const fall: Vec3 = [normal[0] * normal[1], normal[1] * normal[1] - 1, normal[2] * normal[1]];
  const ex = (fall[0] * m[0] + fall[1] * m[1] + fall[2] * m[2]) / width;
  const ey = (fall[0] * m[4] + fall[1] * m[5] + fall[2] * m[6]) / height;
  const size = Math.hypot(ex, ey);
  const along: Vec2 = [ex / size, ey / size];
  const sag = flowSag(level, piece.seed, age, steep).now;
  const onWall = (m[12] - wall.centre[0]) * wall.up[0] + (m[13] - wall.centre[1]) * wall.up[1] + (m[14] - wall.centre[2]) * wall.up[2] + wall.half;
  const runs = [];
  for (let index = 0; index < level.runs; index++) {
    const side = flowSide(piece.seed, index);
    const from: Vec2 = [-along[1] * side * unit, along[0] * side * unit];
    const room = piece.kind > 2.5 ? roomOnDisc(from, along, [piece.clip[0], piece.clip[1]], piece.clip[2]) : onWall;
    const run = flowRun(level, index, piece.seed, age, steep, room / unit, unit);
    if (run.size <= 0) continue;
    const below = (FLOW.root + sag + run.length) * unit;
    const local: Vec2 = [from[0] + along[0] * below, from[1] + along[1] * below];
    runs.push({
      below,
      bead: run.size * unit,
      room,
      tip: [
        m[12] + (m[0] / width) * local[0] + (m[4] / height) * local[1],
        m[13] + (m[1] / width) * local[0] + (m[5] / height) * local[1],
        m[14] + (m[2] / width) * local[0] + (m[6] / height) * local[1],
      ] as Vec3,
    });
  }
  const length = Math.hypot(...fall);
  return { steep, unit, fall: [fall[0] / length, fall[1] / length, fall[2] / length], sag: sag * unit, runs };
}
