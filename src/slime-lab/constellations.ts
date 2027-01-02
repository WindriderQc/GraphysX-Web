/**
 * Slime et Marmottes: the sky of what is known. Each rule of the night class has its
 * constellation. A placard answered with the right colour at the first throw, twice running, lights
 * a star of its rule's constellation, and that star stays on: nothing in this sky ever goes out.
 * The sky shows what is known, the hill shows what was played.
 *
 * This file says what an answer adds and what is lit, keeps what the parent's page tells (the
 * rules played, the stars lit, the placards that keep being missed), writes the whole to the device
 * and reads it back, and says where each star stands in the sky.
 *
 * Pure and import-free, like hill.ts and sky.ts (Node tests load it directly): no drawing, no
 * storage of its own, no chance. Rules and placards are named by plain keys; the page joins them to
 * the lesson's rules and cards, draws the stars and keeps the text this file writes.
 */
export type Vec3 = readonly [number, number, number];

export interface StarTuning {
  /** First throws right in a row that light a placard's star. */
  readonly run: number;
  /** Stars a constellation holds at most. */
  readonly most: number;
  /** For the parent's page: first throws missed that make a placard worth going over, and how many placards a rule names. */
  readonly missed: number;
  readonly named: number;
}

/** Twice running is the design's; twelve stars, like the twelve placards of a lesson, is a proposal. */
export const STARS: StarTuning = { run: 2, most: 12, missed: 2, named: 5 };

/** A rule's constellation: the rule's key, and the stars it holds. */
export interface Figure {
  readonly key: string;
  readonly stars: number;
}

/** The constellation of a rule that has this many placards: one star a placard, up to `most`. */
export const figureFor = (key: string, placards: number, tuning: StarTuning = STARS): Figure => ({ key, stars: Math.max(1, Math.min(tuning.most, Math.floor(placards))) });

/** What is remembered of one placard. */
export interface Mark {
  /** Times it was answered. */
  seen: number;
  /** Times the first colour thrown at it was the wrong one. */
  missed: number;
  /** First throws right in a row, up to the run that lights a star. */
  run: number;
}

/** A star that has just come on: `unit` is its place in its constellation, 0 being the first lit. */
export interface NewStar {
  readonly rule: string;
  readonly unit: number;
  readonly placard: string;
}

/** What the parent's page tells of one rule. Nothing here is a mark or a rank. */
export interface RuleRecap {
  readonly rule: string;
  /** Lessons played to their last placard, and placards answered in all. */
  readonly lessons: number;
  readonly answered: number;
  /** Stars on in the constellation, and the stars it holds. */
  readonly stars: number;
  readonly room: number;
  /** Placards that have earned their star, whether or not the constellation had room left for it. */
  readonly known: number;
  /** Placards to go over together: missed at the first throw more than once, and not answered right twice running since. Most missed first. */
  readonly review: readonly { readonly placard: string; readonly missed: number; readonly seen: number }[];
}

/** The format written to the device. A stored sky of another version is not read. */
export const STARS_VERSION = 1;
/** Letters a key may have, and placards remembered for one rule: what is read back stays of a sane size. */
const KEY = 64;
const PLACARDS = 2000;

const named = (key: unknown): key is string => typeof key === "string" && key.length > 0 && key.length <= KEY;
const whole = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : -1);

interface Page {
  lessons: number;
  /** Placards that have earned their star, in the order they did: the first ones are the constellation's stars. */
  known: string[];
  marks: Map<string, Mark>;
}

export class Constellations {
  /** The constellations of this sky, in the order the sky sets them out. */
  readonly figures: readonly Figure[];
  readonly tuning: StarTuning;
  private readonly pages = new Map<string, Page>();

  constructor(figures: readonly Figure[], tuning: StarTuning = STARS) {
    this.tuning = tuning;
    const kept: Figure[] = [];
    for (const figure of figures) {
      if (!named(figure.key) || this.pages.has(figure.key)) continue;
      kept.push({ key: figure.key, stars: Math.max(0, Math.floor(figure.stars)) });
      this.pages.set(figure.key, { lessons: 0, known: [], marks: new Map() });
    }
    this.figures = kept;
  }

  /**
   * A placard of this rule was answered: `first` says whether the first colour thrown at it was the
   * right one. Right at the first throw as many times running as the tuning asks, it earns its
   * star: returned when one comes on in the constellation, null otherwise (not yet, already
   * earned, or a constellation with no room left). A colour that was wrong ends the run and is
   * remembered, and takes nothing away. A rule or a placard that does not exist changes nothing.
   */
  answer(rule: string, placard: string, first: boolean): NewStar | null {
    const page = this.pages.get(rule);
    if (!page || !named(placard) || typeof first !== "boolean") return null;
    let mark = page.marks.get(placard);
    if (!mark) {
      if (page.marks.size >= PLACARDS) return null;
      mark = { seen: 0, missed: 0, run: 0 };
      page.marks.set(placard, mark);
    }
    mark.seen++;
    if (!first) {
      mark.missed++;
      mark.run = 0;
      return null;
    }
    mark.run = Math.min(this.tuning.run, mark.run + 1);
    if (mark.run < this.tuning.run || page.known.includes(placard)) return null;
    page.known.push(placard);
    return page.known.length <= this.room(rule) ? { rule, unit: page.known.length - 1, placard } : null;
  }

  /** A lesson of this rule was played to its last placard. */
  finish(rule: string): void {
    const page = this.pages.get(rule);
    if (page) page.lessons++;
  }

  /** Stars a constellation holds, or the whole sky. */
  room(rule?: string): number {
    if (rule === undefined) return this.figures.reduce((sum, figure) => sum + figure.stars, 0);
    return this.figures.find((figure) => figure.key === rule)?.stars ?? 0;
  }

  /** Stars on in one constellation, or in the whole sky. */
  lit(rule?: string): number {
    if (rule === undefined) return this.figures.reduce((sum, figure) => sum + this.lit(figure.key), 0);
    return Math.min(this.room(rule), this.pages.get(rule)?.known.length ?? 0);
  }

  /** The placards of a rule that have earned their star, in the order they did. */
  known(rule: string): readonly string[] {
    return this.pages.get(rule)?.known ?? [];
  }

  /** What is remembered of one placard: all zeros for one never answered. */
  mark(rule: string, placard: string): Mark {
    return { ...(this.pages.get(rule)?.marks.get(placard) ?? { seen: 0, missed: 0, run: 0 }) };
  }

  /**
   * What the parent's page tells: the rules that were played, in the sky's order, each with its
   * lessons, its stars and the few placards worth going over together.
   */
  recap(): RuleRecap[] {
    const rules: RuleRecap[] = [];
    for (const figure of this.figures) {
      const page = this.pages.get(figure.key);
      if (!page || (!page.lessons && !page.marks.size && !page.known.length)) continue;
      let answered = 0;
      const review: { placard: string; missed: number; seen: number }[] = [];
      for (const [placard, mark] of page.marks) {
        answered += mark.seen;
        if (mark.missed >= this.tuning.missed && mark.run < this.tuning.run) review.push({ placard, missed: mark.missed, seen: mark.seen });
      }
      review.sort((one, other) => other.missed - one.missed || one.seen - other.seen || (one.placard < other.placard ? -1 : 1));
      rules.push({ rule: figure.key, lessons: page.lessons, answered, stars: this.lit(figure.key), room: figure.stars, known: page.known.length, review: review.slice(0, this.tuning.named) });
    }
    return rules;
  }

  /**
   * The sky as it is kept on the device: a version, and for each rule that was played its lessons,
   * the placards that earned a star in their order, and each placard's three counts (answered,
   * missed at the first throw, first throws right in a row).
   */
  write(): string {
    const rules: Record<string, { lessons: number; known: string[]; marks: Record<string, [number, number, number]> }> = {};
    for (const [key, page] of this.pages) {
      if (!page.lessons && !page.marks.size && !page.known.length) continue;
      const marks = [...page.marks].map(([placard, mark]): [string, [number, number, number]] => [placard, [mark.seen, mark.missed, mark.run]]);
      // Own keys whatever they are called: a placard named like a part of every object is still a placard.
      Object.defineProperty(rules, key, { value: { lessons: page.lessons, known: [...page.known], marks: Object.fromEntries(marks) }, enumerable: true });
    }
    return JSON.stringify({ v: STARS_VERSION, rules });
  }

  /**
   * Read a stored sky back. Whatever the device holds, this gives a sky that can be played: nothing
   * stored, a sky of another version or something that is not a sky at all is a dark sky; a damaged
   * one keeps every star and every count that can still be read. Rules that are not among the
   * `figures` are left out; a star whose placard is no longer in the lists stays on.
   */
  static read(text: string | null | undefined, figures: readonly Figure[], tuning: StarTuning = STARS): Constellations {
    const sky = new Constellations(figures, tuning);
    if (typeof text !== "string") return sky;
    let stored: unknown;
    try {
      stored = JSON.parse(text);
    } catch {
      return sky;
    }
    if (typeof stored !== "object" || stored === null) return sky;
    const { v, rules } = stored as { v?: unknown; rules?: unknown };
    if (v !== STARS_VERSION || typeof rules !== "object" || rules === null || Array.isArray(rules)) return sky;
    for (const [key, page] of sky.pages) {
      if (!Object.hasOwn(rules, key)) continue;
      const kept: unknown = (rules as Record<string, unknown>)[key];
      if (typeof kept !== "object" || kept === null) continue;
      const { lessons, known, marks } = kept as { lessons?: unknown; known?: unknown; marks?: unknown };
      page.lessons = Math.max(0, whole(lessons));
      if (Array.isArray(known)) {
        for (const placard of known) {
          if (page.known.length >= PLACARDS) break;
          if (named(placard) && !page.known.includes(placard)) page.known.push(placard);
        }
      }
      if (typeof marks === "object" && marks !== null && !Array.isArray(marks)) {
        for (const [placard, counts] of Object.entries(marks)) {
          if (page.marks.size >= PLACARDS) break;
          if (!named(placard) || !Array.isArray(counts)) continue;
          const [seen, missed, run] = [whole(counts[0]), whole(counts[1]), whole(counts[2])];
          if (seen < 0 || missed < 0 || run < 0) continue;
          page.marks.set(placard, { seen, missed: Math.min(missed, seen), run: Math.min(run, tuning.run) });
        }
      }
    }
    return sky;
  }
}

// ---------------------------------------------------------------- where each star stands

/** The part of the moon's way the stars keep clear of: sky.ts's `SKY` has exactly these. */
export interface MoonWay {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
}

/** The moon's way on the lab's hill (sky.ts, `SKY`; a test holds the two together). */
export const MOON_WAY: MoonWay = { from: -46, to: 46, low: 7, high: 36 };

export interface StarSkyTuning {
  /** A constellation's radius, and the least gap between two of them, degrees. */
  readonly radius: number;
  readonly gap: number;
  /** How far every star keeps from the middle of the moon, wherever the moon is on its way, degrees. */
  readonly clear: number;
  /** The lowest and the highest the middle of a constellation stands, and how far round to either side, degrees. */
  readonly floor: number;
  readonly ceiling: number;
  readonly reach: number;
  /** The least distance between two stars of a constellation, in shares of its radius. */
  readonly apart: number;
}

/**
 * Proposals to settle in the headset. Constellations stand above the moon's way and to either side
 * of it, never on it; the ceiling keeps them where a seated child sees them by looking up a little.
 */
export const STAR_SKY: StarSkyTuning = { radius: 5.5, gap: 2.5, clear: 4.5, floor: 17, ceiling: 56, reach: 80, apart: 0.38 };

/** One star of a constellation. */
export interface SkyStar {
  /** Toward the star: a unit vector, +y up and -z straight ahead, as sky.ts gives the moon. */
  readonly direction: Vec3;
  /** The earlier star it is joined to by a line, -1 for the first: lit in order, a constellation is always in one piece. */
  readonly from: number;
  /** How big it is drawn, 0.6 to 1. */
  readonly size: number;
}

/** A constellation in the sky: where its middle is, degrees (0 is straight ahead, + to the right; up from the horizon), and its stars in the order they light. */
export interface SkyFigure {
  readonly key: string;
  readonly turn: number;
  readonly rise: number;
  /** Its radius, degrees: the tuning's, or smaller in a sky too full for it. */
  readonly radius: number;
  readonly centre: Vec3;
  readonly stars: readonly SkyStar[];
}

const RAD = Math.PI / 180;

/** Toward a place in the sky given in degrees: the same frame as sky.ts's `moonDirection`. */
export function skyDirection(turn: number, rise: number): [number, number, number] {
  return [Math.sin(turn * RAD) * Math.cos(rise * RAD), Math.sin(rise * RAD), -Math.cos(turn * RAD) * Math.cos(rise * RAD)];
}

/** Degrees between two directions. */
export function skyAngle(one: Vec3, other: Vec3): number {
  const dot = one[0] * other[0] + one[1] * other[1] + one[2] * other[2];
  const cross = Math.hypot(one[1] * other[2] - one[2] * other[1], one[2] * other[0] - one[0] * other[2], one[0] * other[1] - one[1] * other[0]);
  // Not the arc cosine of the dot alone: it cannot tell two directions a thousandth of a degree apart.
  return Math.atan2(cross, dot) / RAD;
}

/** The moon's way, as places the moon's middle passes through while it is up. */
function wayPoints(way: MoonWay): Vec3[] {
  const points: Vec3[] = [];
  for (let step = 0; step <= 92; step++) {
    const clock = step / 92;
    points.push(skyDirection(way.from + (way.to - way.from) * clock, way.low + (way.high - way.low) * Math.sin(Math.PI * clock)));
  }
  return points;
}

/** Small seeded generator (mulberry32), as in hill.ts: the same sky every time. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from a key (FNV-1a): a rule's constellation keeps its shape whatever the other rules are. */
function keyed(key: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < key.length; index++) hash = Math.imul(hash ^ key.charCodeAt(index), 0x01000193);
  return hash >>> 0;
}

/** True if the two segments cross anywhere but at an end they share. */
function crosses(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number]): boolean {
  const side = (p: readonly [number, number], q: readonly [number, number], r: readonly [number, number]): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const shared = (p: readonly [number, number], q: readonly [number, number]): boolean => p[0] === q[0] && p[1] === q[1];
  if (shared(a, c) || shared(a, d) || shared(b, c) || shared(b, d)) return false;
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/**
 * The shape of a constellation, flat: its stars in a disc of radius 1, in the order they light,
 * each joined to the nearest of those before it. Stars keep `apart` from one another and no two
 * lines cross. Seeded by the rule's key.
 */
export function figureShape(key: string, stars: number, apart: number = STAR_SKY.apart, seed = 2027): { x: number; y: number; from: number; size: number }[] {
  const count = Math.max(0, Math.floor(stars));
  let best: { x: number; y: number; from: number; size: number }[] = [];
  for (let attempt = 0; attempt < 60; attempt++) {
    const random = seeded(keyed(key) ^ Math.imul(seed + attempt, 0x9e3779b1));
    const shape: { x: number; y: number; from: number; size: number }[] = [];
    // A star that finds no room after many tries is given a closer fit rather than left out.
    for (let star = 0, tries = 0; star < count; tries++) {
      const reach = Math.sqrt(random()) * 0.94;
      const angle = random() * Math.PI * 2;
      const x = Math.cos(angle) * reach;
      const y = Math.sin(angle) * reach;
      const room = apart * (tries > 1500 ? 0.5 : 1);
      if (tries <= 4000 && shape.some((other) => Math.hypot(x - other.x, y - other.y) < room)) continue;
      let from = -1;
      shape.forEach((other, index) => {
        if (from < 0 || Math.hypot(x - other.x, y - other.y) < Math.hypot(x - shape[from].x, y - shape[from].y)) from = index;
      });
      shape.push({ x, y, from, size: star === 0 ? 1 : 0.6 + 0.4 * random() });
      star++;
      tries = 0;
    }
    const crossed = shape.some((one, first) => shape.some((other, second) => second > first && one.from >= 0 && other.from >= 0
      && crosses([one.x, one.y], [shape[one.from].x, shape[one.from].y], [other.x, other.y], [shape[other.from].x, shape[other.from].y])));
    if (!attempt) best = shape;
    if (!crossed) return shape;
  }
  return best;
}

/**
 * Where the middles of the constellations may stand: rows that follow the moon's way from above,
 * the first as low as the moon lets it, the next ones a constellation higher each, from one side of
 * the sky to the other. Middles are apart enough for two constellations never to touch.
 */
function skySlots(tuning: StarSkyTuning, way: MoonWay): { turn: number; rise: number }[] {
  const moon = wayPoints(way);
  const pitch = tuning.radius * 2 + tuning.gap;
  const keep = tuning.clear + tuning.radius;
  /** The lowest a middle may stand at this turn: above the floor, above the moon's way (under it are the hill and the banner), and clear of it. */
  const lift = (turn: number): number => {
    const along = (turn - way.from) / (way.to - way.from);
    let rise = Math.max(tuning.floor, along >= 0 && along <= 1 ? way.low + (way.high - way.low) * Math.sin(Math.PI * along) : -90);
    while (rise < 89 && moon.some((point) => skyAngle(point, skyDirection(turn, rise)) < keep)) rise += 0.25;
    return rise;
  };
  const lifts: number[] = [];
  for (let turn = 0; turn <= tuning.reach; turn += 0.5) lifts.push(lift(turn));
  const slots: { turn: number; rise: number; toward: Vec3 }[] = [];
  const free = (toward: Vec3): boolean => slots.every((slot) => skyAngle(slot.toward, toward) >= pitch);
  for (let row = 0; tuning.floor + row * pitch <= tuning.ceiling; row++) {
    // From straight ahead outward, the same on both sides.
    lifts.forEach((low, step) => {
      const turn = step * 0.5;
      const rise = low + row * pitch;
      if (rise > tuning.ceiling) return;
      const right = skyDirection(turn, rise);
      const left = skyDirection(-turn, rise);
      // Apart from every other, and the two of a pair from each other.
      if (!free(right) || !free(left) || (turn > 0 && skyAngle(right, left) < pitch)) return;
      slots.push({ turn, rise, toward: right });
      if (turn > 0) slots.push({ turn: -turn, rise, toward: left });
    });
  }
  return slots.map(({ turn, rise }) => ({ turn, rise }));
}

/** The highest the sky is used when there are more constellations than it has room for below its ceiling, degrees. */
const HIGHEST = 70;

/**
 * Where every star of the sky stands: one constellation a figure, in the figures' order from the
 * left of the sky to the right, so that the rules of one subject stand together. The places nearest
 * to straight ahead are used first. Every star keeps clear of the moon's way; no two constellations
 * touch. With more figures than the sky has room for, the sky is used higher, then every
 * constellation is made smaller, rather than one be left out. Seeded: the same figures give the
 * same sky, on every device and at every visit.
 */
export function starLayout(figures: readonly Figure[], tuning: StarSkyTuning = STAR_SKY, way: MoonWay = MOON_WAY, seed = 2027): SkyFigure[] {
  if (!figures.length) return [];
  let fit = tuning;
  let slots = skySlots(fit, way);
  for (let attempt = 0; attempt < 40 && slots.length < figures.length; attempt++) {
    const higher = fit.ceiling + fit.radius + fit.gap / 2;
    fit = higher <= HIGHEST ? { ...fit, ceiling: higher } : { ...fit, radius: fit.radius * 0.92, gap: fit.gap * 0.92 };
    slots = skySlots(fit, way);
  }
  slots = slots
    .sort((one, other) => Math.abs(one.turn) - Math.abs(other.turn) || one.rise - other.rise || one.turn - other.turn)
    .slice(0, figures.length)
    .sort((one, other) => one.turn - other.turn || one.rise - other.rise);
  return figures.map((figure, index) => {
    const slot = slots[Math.min(index, slots.length - 1)];
    const centre = skyDirection(slot.turn, slot.rise);
    const east: Vec3 = [Math.cos(slot.turn * RAD), 0, Math.sin(slot.turn * RAD)];
    const north: Vec3 = [-Math.sin(slot.turn * RAD) * Math.sin(slot.rise * RAD), Math.cos(slot.rise * RAD), Math.cos(slot.turn * RAD) * Math.sin(slot.rise * RAD)];
    const stars = figureShape(figure.key, figure.stars, tuning.apart, seed).map((star): SkyStar => {
      const away = Math.hypot(star.x, star.y) * fit.radius * RAD;
      const angle = Math.atan2(star.y, star.x);
      const direction = [0, 1, 2].map((axis) => centre[axis] * Math.cos(away) + (east[axis] * Math.cos(angle) + north[axis] * Math.sin(angle)) * Math.sin(away)) as [number, number, number];
      return { direction, from: star.from, size: star.size };
    });
    return { key: figure.key, turn: slot.turn, rise: slot.rise, radius: fit.radius, centre, stars };
  });
}
