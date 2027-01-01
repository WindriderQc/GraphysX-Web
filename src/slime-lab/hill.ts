/**
 * Slime lab: the hill that lights up. A marmot that is hit carries the light down into its
 * galleries: a mushroom and the stretch of gallery that leads to it come on around its burrow, in
 * the colour of the slime it received, and stay on, through the night and from one night to the
 * next. Nothing is ever taken away. This file says what is lit, what a touch adds, where each
 * light stands on the hill, and how the whole is written to the device and read back.
 *
 * Pure and import-free, like round.ts and night.ts (Node tests load it directly): no drawing, no
 * storage of its own, no chance. glow.ts draws what it decides and hillside.ts keeps it.
 */
export type Vec3 = readonly [number, number, number];

export interface HillTuning {
  /** Galleries that leave each burrow, and lights along each of them. */
  readonly paths: number;
  readonly steps: number;
  /** Lights a touched marmot brings down, and the golden one ("la Doyenne"). */
  readonly touch: number;
  readonly elder: number;
}

/** Proposals to settle in the headset (docs/SLIME_LAB.md): 24 lights a burrow, 168 on this hill. */
export const HILL: HillTuning = { paths: 4, steps: 6, touch: 1, elder: 3 };

/** One light: the colour of the slime that lit it (an index in the palette), and whether the golden marmot brought it. */
export interface Light {
  readonly color: number;
  readonly elder: boolean;
}

/** A light that has just come on: `unit` is its place around its burrow, 0 being the first lit. */
export interface Lit extends Light {
  readonly burrow: number;
  readonly unit: number;
}

/** The format written to the device. A stored hill of another version is not read. */
export const HILL_VERSION = 1;
/** Colours a stored light may have: one character each, so ten at most. */
const COLORS = 10;

const plain = (color: unknown): color is number => typeof color === "number" && Number.isInteger(color) && color >= 0 && color < COLORS;

export class Hill {
  /** What is lit around each burrow, in the order it came on. */
  readonly lit: Light[][];
  /** Lights a burrow can hold. */
  readonly capacity: number;
  readonly tuning: HillTuning;

  constructor(burrows: number, tuning: HillTuning = HILL) {
    this.tuning = tuning;
    this.capacity = tuning.paths * tuning.steps;
    this.lit = Array.from({ length: burrows }, () => []);
  }

  /**
   * A marmot was hit at this burrow by slime of this colour: the next lights around it come on,
   * one for a marmot, more for the golden one. Returns them; none once the burrow is fully lit,
   * and none for a burrow or a colour that does not exist. Nothing already lit ever changes.
   */
  touch(burrow: number, color: number, golden = false): Lit[] {
    const around = this.lit[burrow];
    if (!around || !plain(color)) return [];
    const came: Lit[] = [];
    for (let more = golden ? this.tuning.elder : this.tuning.touch; more > 0 && around.length < this.capacity; more--) {
      came.push({ burrow, unit: around.length, color, elder: golden });
      around.push({ color, elder: golden });
    }
    return came;
  }

  /** Lights on around one burrow, or on the whole hill. */
  count(burrow?: number): number {
    if (burrow !== undefined) return this.lit[burrow]?.length ?? 0;
    return this.lit.reduce((sum, around) => sum + around.length, 0);
  }

  /** Lights the whole hill can hold. */
  get room(): number {
    return this.capacity * this.lit.length;
  }

  /** Share of these burrows' lights that are on, 0 to 1: a zone of the hill, or all of it. */
  share(burrows: readonly number[] = this.lit.map((_, burrow) => burrow)): number {
    const held = burrows.filter((burrow) => this.lit[burrow]);
    if (!held.length) return 0;
    return held.reduce((sum, burrow) => sum + this.lit[burrow].length, 0) / (held.length * this.capacity);
  }

  /** Lights on around a burrow, counted by colour: `[3, 1]` is three of colour 0 and one of colour 1. */
  colors(burrow: number): number[] {
    const counts: number[] = [];
    for (const light of this.lit[burrow] ?? []) counts[light.color] = (counts[light.color] ?? 0) + 1;
    return Array.from(counts, (count) => count ?? 0);
  }

  /**
   * The hill as it is kept on the device: a version, and one string a burrow, one character a
   * light in the order it came on. A digit is its colour; a letter (a for 0, b for 1…) is the same
   * colour brought by the golden marmot.
   */
  write(): string {
    const lit = this.lit.map((around) => around.map((light) => (light.elder ? String.fromCharCode(97 + light.color) : String(light.color))).join(""));
    return JSON.stringify({ v: HILL_VERSION, lit });
  }

  /**
   * Read a stored hill back. Whatever the device holds, this gives a hill that can be played:
   * nothing stored, a hill of another version or something that is not a hill at all is a dark
   * hill; a damaged one keeps every light that can still be read. Lights of a colour that is not
   * among the `colors` known here, and lights beyond what a burrow holds, are left out.
   */
  static read(text: string | null | undefined, burrows: number, tuning: HillTuning = HILL, colors: number = COLORS): Hill {
    const hill = new Hill(burrows, tuning);
    if (typeof text !== "string") return hill;
    let stored: unknown;
    try {
      stored = JSON.parse(text);
    } catch {
      return hill;
    }
    if (typeof stored !== "object" || stored === null) return hill;
    const { v, lit } = stored as { v?: unknown; lit?: unknown };
    if (v !== HILL_VERSION || !Array.isArray(lit)) return hill;
    hill.lit.forEach((around, burrow) => {
      const line: unknown = lit[burrow];
      if (typeof line !== "string") return;
      for (const sign of line) {
        if (around.length >= hill.capacity) break;
        const code = sign.charCodeAt(0);
        const elder = code >= 97 && code < 97 + COLORS;
        const color = elder ? code - 97 : code >= 48 && code < 48 + COLORS ? code - 48 : -1;
        if (color >= 0 && color < colors) around.push({ color, elder });
      }
    });
    return hill;
  }
}

/**
 * The hill's zones, each a list of burrows: its foot, its side, its ridge. Read from what a burrow
 * is worth, as night.ts reads its rounds: the round that opens a row of burrows lights that zone.
 */
export function hillZones(burrows: readonly { readonly points: number }[]): number[][] {
  const rows = [...new Set(burrows.map((burrow) => burrow.points))].sort((a, b) => a - b);
  return rows.map((points) => burrows.flatMap((burrow, index) => (burrow.points === points ? [index] : [])));
}

// ---------------------------------------------------------------- where each light stands

/**
 * A mushroom, in cap radii: its stem, how far its cap rises above the stem's top, and how much
 * bigger the golden marmot's are. glow.ts builds its model from these; the sight check below too.
 */
export const MUSHROOM = { stem: 1.2, cap: 0.78, elder: 1.4 } as const;
/** Where a gallery comes out of a burrow's mound, and how far from a burrow's middle nothing grows, metres. */
const MOUTH = 0.37;
const CLEAR = 0.5;

/** What has to be known of the place to stand lights on it. `hillSite` builds it from field.ts. */
export interface HillSite {
  readonly burrows: readonly { readonly x: number; readonly z: number }[];
  /** A marmot that is fully out: the ball a blob has to meet, and the tip of its ears above the ground. */
  readonly marmot: { readonly radius: number; readonly rise: number; readonly height: number };
  readonly ground: (x: number, z: number) => number;
  /** Nothing grows within `radius` of these: the posts of the discs, the gong. */
  readonly keepOut: readonly { readonly x: number; readonly z: number; readonly radius: number }[];
  /** The slab from above: the foot of its front face, half its width, its depth. Nothing grows under it, nor behind it where the player never sees. */
  readonly slab: { readonly x: number; readonly z: number; readonly halfWidth: number; readonly depth: number };
  /** Where lights may stand: the hill, not the clearing the player stands in. */
  readonly bounds: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
  /** Eyes that keep a clear view of every marmot: no mushroom stands between one of them and a burrow. */
  readonly eyes: readonly Vec3[];
}

/** The parts of field.ts a site is made of. */
interface Field {
  readonly BURROWS: readonly { readonly x: number; readonly z: number }[];
  readonly MARMOT: { readonly radius: number; readonly rise: number };
  readonly TARGETS: readonly { readonly x: number; readonly z: number }[];
  readonly TARGET_RADIUS: number;
  readonly GONG: { readonly x: number; readonly z: number };
  readonly WALL: { readonly x: number; readonly z: number; readonly width: number };
  readonly groundHeight: (x: number, z: number) => number;
}

/** The lab's hill as `hillLayout` needs it: `hillSite(field)` with field.ts as a whole. */
export function hillSite(field: Field): HillSite {
  // A disc goes down into the hill for a round, and comes back: nothing stands where it passes.
  const post = field.TARGET_RADIUS + 0.1;
  return {
    burrows: field.BURROWS,
    // 62 cm to the tip of the ears (marmots.ts).
    marmot: { ...field.MARMOT, height: 0.62 },
    ground: field.groundHeight,
    keepOut: [...field.TARGETS, field.GONG].map(({ x, z }) => ({ x, z, radius: post })),
    slab: { x: field.WALL.x, z: field.WALL.z, halfWidth: field.WALL.width / 2, depth: 0.45 },
    bounds: { minX: -7.2, maxX: 7.2, minZ: -9.6, maxZ: -1.6 },
    // A small child and a tall adult standing at the origin, a head leaning to either side, and
    // the desktop camera.
    eyes: [[0, 1.25, 0], [0, 1.85, 0], [-0.2, 1.55, 0], [0.2, 1.55, 0], [0, 1.66, 0.75]],
  };
}

/** Where one light stands, and the stretch of gallery that brings it its light. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  /** Radius of its mushroom's cap, metres: bigger up the hill, to be seen from the bench. */
  readonly size: number;
  /** The gallery of its burrow it is on, and how far along it: 0 is the first from the burrow. */
  readonly path: number;
  readonly step: number;
  /** Where its stretch of gallery starts: the spot before it on its gallery, or the burrow's mound. */
  readonly from: readonly [number, number];
  /** Metres of gallery from the burrow's mound to here. */
  readonly reach: number;
}

/** Small seeded generator (mulberry32), as in round.ts: the same hill every time. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** How close the straight line from `from` to `to` comes to a point. */
function passes(from: Vec3, to: Vec3, point: Vec3): number {
  const along = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = along[0] * along[0] + along[1] * along[1] + along[2] * along[2];
  const share = length < 1e-12 ? 0 : Math.min(1, Math.max(0, ((point[0] - from[0]) * along[0] + (point[1] - from[1]) * along[1] + (point[2] - from[2]) * along[2]) / length));
  return Math.hypot(from[0] + along[0] * share - point[0], from[1] + along[1] * share - point[1], from[2] + along[2] * share - point[2]);
}

/**
 * True if a mushroom of this cap radius standing here would come between one of the site's eyes
 * and a marmot that is out: its middle, either side, its feet or its ears. The mushroom is taken
 * at the golden marmot's size, as a ball around its stem and cap.
 */
export function hidesMarmot(site: HillSite, x: number, z: number, size: number): boolean {
  const big = size * MUSHROOM.elder;
  const tall = (MUSHROOM.stem + MUSHROOM.cap) * big;
  const ball: Vec3 = [x, site.ground(x, z) + tall / 2, z];
  const radius = Math.max(tall / 2, big) * 1.15;
  for (const burrow of site.burrows) {
    const foot = site.ground(burrow.x, burrow.z);
    const away = Math.hypot(burrow.x, burrow.z) || 1;
    const side = [(-burrow.z / away) * site.marmot.radius, (burrow.x / away) * site.marmot.radius];
    const aims: Vec3[] = [
      [burrow.x, foot + site.marmot.rise, burrow.z],
      [burrow.x + side[0], foot + site.marmot.rise, burrow.z + side[1]],
      [burrow.x - side[0], foot + site.marmot.rise, burrow.z - side[1]],
      [burrow.x, foot + 0.03, burrow.z],
      [burrow.x, foot + site.marmot.height, burrow.z],
    ];
    for (const eye of site.eyes) for (const aim of aims) if (passes(eye, aim, ball) < radius) return true;
  }
  return false;
}

/** True where the slab stands, from above. */
function underSlab(site: HillSite, x: number, z: number, margin: number): boolean {
  const { slab } = site;
  return Math.abs(x - slab.x) < slab.halfWidth + margin && z < slab.z + margin && z > slab.z - slab.depth - margin;
}

/** True where a mushroom of this size may stand. */
function stands(site: HillSite, x: number, z: number, size: number): boolean {
  const { bounds, slab } = site;
  if (x - size < bounds.minX || x + size > bounds.maxX || z - size < bounds.minZ || z + size > bounds.maxZ) return false;
  if (site.keepOut.some((place) => Math.hypot(x - place.x, z - place.z) < place.radius + size)) return false;
  if (site.burrows.some((burrow) => Math.hypot(x - burrow.x, z - burrow.z) < CLEAR + size)) return false;
  if (underSlab(site, x, z, 0.18 + size)) return false;
  // Behind the slab, between the two lines that run from the player past its edges: never seen.
  if (z < slab.z && slab.z < 0 && Math.abs(x - slab.x) < slab.halfWidth * (z / slab.z) - 0.05) return false;
  return !hidesMarmot(site, x, z, size);
}

/** True if a gallery drawn straight between two places would run through a burrow, a post or the slab. */
function cuts(site: HillSite, from: readonly [number, number], x: number, z: number): boolean {
  for (const share of [0.25, 0.5, 0.75]) {
    const px = from[0] + (x - from[0]) * share;
    const pz = from[1] + (z - from[1]) * share;
    if (underSlab(site, px, pz, 0.06)) return true;
    if (site.burrows.some((burrow) => Math.hypot(px - burrow.x, pz - burrow.z) < MOUTH - 0.03)) return true;
    if (site.keepOut.some((place) => Math.hypot(px - place.x, pz - place.z) < place.radius * 0.5)) return true;
  }
  return false;
}

/**
 * Where every light of the hill stands: for each burrow, its spots in the order they come on.
 * Galleries leave the burrow's mound in every direction and wander; each step of a gallery ends
 * under a mushroom. Light spreads outward: the first spots of a burrow are the first step of each
 * of its galleries, then the second steps, and so on. Strides and mushrooms grow with the distance
 * from the bench, so a far burrow's lights are seen as well as a near one's. No mushroom stands
 * where something else does, behind the slab, or in the way of a marmot (`hidesMarmot`). Seeded:
 * the same site gives the same hill, on every device and at every visit.
 */
export function hillLayout(site: HillSite, tuning: HillTuning = HILL, seed = 2027): Spot[][] {
  const random = seeded(seed);
  const spots: Spot[][] = site.burrows.map(() => []);
  const placed: { x: number; z: number; size: number }[] = [];
  const heads = site.burrows.map((burrow) => {
    const turn = random() * Math.PI * 2;
    return Array.from({ length: tuning.paths }, (_, path) => {
      const heading = turn + (path / tuning.paths) * Math.PI * 2 + (random() - 0.5) * 0.5;
      return { x: burrow.x, z: burrow.z, heading, reach: 0 };
    });
  });
  for (let step = 0; step < tuning.steps; step++) {
    site.burrows.forEach((burrow, index) => {
      const stride = 0.2 + 0.075 * Math.hypot(burrow.x, burrow.z);
      heads[index].forEach((head, path) => {
        // A gallery's first step leaves the mound straight out; after that it wanders.
        const wander = step ? (random() - 0.5) * 1.3 : 0;
        const first = random() < 0.5 ? 1 : -1;
        const length = stride * (0.85 + 0.35 * random());
        const girth = 0.8 + 0.45 * random();
        // The way it was going, then wider and wider to either side; a shorter stride, a longer
        // one to step out of a crowd, then a tighter fit, before giving up.
        let found: { x: number; z: number; size: number; heading: number; from: [number, number] } | null = null;
        for (const [shrink, room] of [[1, 0.62], [0.65, 0.5], [1.5, 0.5], [1, 0.34], [0.65, 0.3], [1.5, 0.3], [2.2, 0.3]] as const) {
          for (let turn = 0; turn <= 16 && !found; turn++) {
            const heading = head.heading + wander + first * (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * 0.38;
            const from: [number, number] = step ? [head.x, head.z] : [burrow.x + Math.sin(heading) * MOUTH, burrow.z + Math.cos(heading) * MOUTH];
            const x = from[0] + Math.sin(heading) * length * shrink;
            const z = from[1] + Math.cos(heading) * length * shrink;
            const size = (0.022 + 0.0105 * Math.hypot(x, z)) * girth;
            if (!stands(site, x, z, size) || cuts(site, from, x, z)) continue;
            // Apart enough to read as two lights, and never cap in cap, even at the golden marmot's size.
            if (placed.some((other) => Math.hypot(x - other.x, z - other.z) < Math.max(room * stride, (size + other.size) * MUSHROOM.elder + 0.02))) continue;
            found = { x, z, size, heading, from };
          }
          if (found) break;
        }
        // Nowhere to go: the light stays where its gallery stopped. Never on the lab's hill (tested).
        const spot = found ?? { x: head.x, z: head.z, size: (0.022 + 0.0105 * Math.hypot(head.x, head.z)) * girth, heading: head.heading, from: [head.x, head.z] as [number, number] };
        head.reach += Math.hypot(spot.x - spot.from[0], spot.z - spot.from[1]);
        head.x = spot.x;
        head.z = spot.z;
        head.heading = spot.heading;
        placed.push({ x: spot.x, z: spot.z, size: spot.size });
        spots[index].push({ x: spot.x, z: spot.z, size: spot.size, path, step, from: spot.from, reach: head.reach });
      });
    });
  }
  return spots;
}
