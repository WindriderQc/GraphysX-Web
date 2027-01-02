/**
 * Slime et Marmottes: what each of the season's seven nights has of its own. A night is still three
 * rounds up the hill (night.ts); its trait changes how its marmots come out, or what the hill does
 * to the slime, and nothing else: no penalty, nothing ever taken away, and the moons still count the
 * share of marmots hit.
 *
 * 1. The first night: its first marmot waits to be hit (season.ts, the tutorial).
 * 2. The twins: marmots come out two at a time, and hitting both is worth more.
 * 3. The mist: it lies over the far burrows, and every marmot hit there thins it.
 * 4. The wind: gusts push slime sideways in flight, then drop.
 * 5. The shy ones: each peeks over the edge of its burrow before it comes out.
 * 6. The colours: most marmots ask for a colour; the colour asked for is worth more, any other is
 *    still a gift.
 * 7. The night of the Doyenne: the golden marmot comes often, alone, and at the end of the night
 *    she climbs the hill and waits at each row to be given slime.
 *
 * This file says what each night changes in a round's settings (round.ts plays them), how the mist
 * clears and how the wind blows. Pure and import-free, like round.ts and season.ts (Node tests load
 * it directly): weather.ts draws the mist and the wind, clearing.ts and main.ts apply the rest.
 */
export type TraitKind = "first" | "twins" | "mist" | "wind" | "shy" | "wish" | "elder";

export interface Trait {
  readonly kind: TraitKind;
  /** Its name on the slab, and what happens in it, in a few words for who can read. */
  readonly name: string;
  readonly note: string;
}

/** The seven nights of La Veillée, in order. */
export const TRAITS: readonly Trait[] = [
  { kind: "first", name: "La première nuit", note: "la première marmotte t’attend" },
  { kind: "twins", name: "Les jumelles", note: "elles sortent à deux" },
  { kind: "mist", name: "La brume", note: "ta lumière la chasse" },
  { kind: "wind", name: "Le vent", note: "il pousse la slime" },
  { kind: "shy", name: "Les timides", note: "elles regardent avant de sortir" },
  { kind: "wish", name: "Les couleurs", note: "chacune réclame la sienne" },
  { kind: "elder", name: "La nuit de la Doyenne", note: "elle t’attend à la fin" },
];

/** The trait of a night of the season, 0 being the first; a night that is not of the season plays the first one's. */
export function traitOf(night: number): Trait {
  return TRAITS[night] ?? TRAITS[0];
}

/**
 * The colour a player earns by playing the first night through: cyan, a third pot on the bench
 * (field.ts, THIRD_POT). It is not kept apart on the device: it is there as soon as the season says
 * the first night was played.
 */
export const THIRD_COLOR = 2;

export interface TraitTuning {
  readonly twins: {
    /** Share of the marmots sent that bring a twin, when two burrows are free. */
    readonly share: number;
    /** What hitting both twins is worth on top, glows. */
    readonly points: number;
    /** A pair stays this much longer than a marmot alone, and the next one waits this much longer: two to hit, the same number of marmots in the night. */
    readonly dwell: number;
    readonly gap: number;
    /** For each round, the shares of it after which a second pair may come while a twin is still out. */
    readonly crowd: readonly (readonly [number, number])[];
  };
  readonly mist: {
    /** Rows of burrows, from the nearest, that the mist leaves clear. */
    readonly clear: number;
    /** Marmots hit at a burrow for the mist to be gone from it. */
    readonly hits: number;
    /** How thick it is where nothing was hit, 0 to 1 (what is drawn). */
    readonly density: number;
    /** Marmots stay this much longer in the rounds that open misted burrows. */
    readonly dwell: number;
  };
  readonly wind: {
    /** Sideways push on slime in flight at the height of a gust, m/s², for each round. */
    readonly strength: readonly number[];
    /** Seconds a gust lasts, and seconds of calm between two: shortest, longest. */
    readonly blow: readonly [number, number];
    readonly lull: readonly [number, number];
    /** Seconds a gust takes to rise and to drop. */
    readonly ease: number;
    /** Marmots stay this much longer: one that comes out in a gust is still there when it drops. */
    readonly dwell: number;
  };
  readonly shy: {
    /** Seconds a marmot peeks before it comes out, and how far out it is meanwhile (round.ts, `peek`). */
    readonly peek: number;
    readonly out: number;
    /** Once out it stays this share of a plain stay: it was seen coming. */
    readonly dwell: number;
  };
  readonly wish: {
    /** Share of the marmots that ask for a colour, and the colours asked for: the three pots'. */
    readonly share: number;
    readonly colors: readonly number[];
    /** What the colour asked for is worth on top, glows. */
    readonly points: number;
    /** Marmots stay this much longer: time to dip a hand in the right pot. */
    readonly dwell: number;
  };
  readonly elder: {
    /** The golden marmot comes this many times as often as in a plain night, and never more often than `most`. */
    readonly golden: number;
    readonly most: number;
    /** Times she comes and waits at the end of the last round, a row further up each time. */
    readonly bows: number;
  };
}

/** Proposals to settle in the headset, like every number of the night (docs/SLIME_GAME.md). */
export const NIGHTS: TraitTuning = {
  twins: { share: 1, points: 10, dwell: 1.3, gap: 1.7, crowd: [[1, 1], [0.55, 1], [0.45, 1]] },
  mist: { clear: 1, hits: 3, density: 0.7, dwell: 1.2 },
  wind: { strength: [1.3, 1.8, 2.3], blow: [2.2, 3.2], lull: [2.6, 3.6], ease: 0.45, dwell: 1.3 },
  shy: { peek: 1.1, out: 0.42, dwell: 0.8 },
  wish: { share: 0.7, colors: [0, 1, 2], points: 10, dwell: 1.15 },
  elder: { golden: 2.5, most: 0.45, bows: 3 },
};

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * The nights' settings with what the page's address changes in them, for trials in the headset. One
 * number a night, its main one; `read` gives the number asked under a name, or null:
 * `jumelles` the share of marmots that bring a twin (0 to 1), `brume` how thick the mist is (0 to
 * 1), `vent` the push of a gust in the last round, m/s² (0 to 6; the other rounds follow),
 * `timides` the seconds a shy one peeks (0 to 3), `couleurs` the share of marmots that ask for a
 * colour (0 to 1), `doyenne` the times the Doyenne waits at the end (0 to 5).
 */
export function tunedNights(read: (name: string) => number | null, base: TraitTuning = NIGHTS): TraitTuning {
  const asked = (name: string, fallback: number, min: number, max: number): number => {
    const value = read(name);
    return value === null || !Number.isFinite(value) ? fallback : clamp(value, min, max);
  };
  const last = base.wind.strength[base.wind.strength.length - 1] || 1;
  const gust = asked("vent", last, 0, 6);
  return {
    twins: { ...base.twins, share: asked("jumelles", base.twins.share, 0, 1) },
    mist: { ...base.mist, density: asked("brume", base.mist.density, 0, 1) },
    wind: { ...base.wind, strength: base.wind.strength.map((strength) => (strength * gust) / last) },
    shy: { ...base.shy, peek: asked("timides", base.shy.peek, 0, 3) },
    wish: { ...base.wish, share: asked("couleurs", base.wish.share, 0, 1) },
    elder: { ...base.elder, bows: Math.round(asked("doyenne", base.elder.bows, 0, 5)) },
  };
}

/** The parts of a round's setup a trait reads: the plain night's stay, pause and golden chance (night.ts, Stage). */
interface PlainSetup {
  readonly tuning: {
    readonly dwell: readonly [number, number];
    readonly gap: readonly [number, number];
    readonly goldenChance: number;
  };
}

const scaled = (pair: readonly [number, number], by: number): [number, number] => [pair[0] * by, pair[1] * by];

/**
 * What a night's trait changes in one of its rounds, given as that round's setup (round.ts,
 * RoundSetup). `plain` is the round before it (the plain night's, with what the first night adds:
 * season.ts, nightSetup), `stage` its place in the night, 0 being the first, out of `stages`. The
 * first night, and a night that is not of the season, are given back as they came.
 */
export function traitSetup<Plain extends PlainSetup>(night: number, stage: number, stages: number, plain: Plain, tuning: TraitTuning = NIGHTS): Plain {
  const { dwell, gap, goldenChance } = plain.tuning;
  const kind = TRAITS[night]?.kind;
  const add = (more: object): Plain => ({ ...plain, tuning: { ...plain.tuning, ...more } });
  if (kind === "twins") {
    const { share, points, crowd } = tuning.twins;
    if (share <= 0) return plain;
    return add({ twins: share, twinPoints: points, dwell: scaled(dwell, tuning.twins.dwell), gap: scaled(gap, tuning.twins.gap), crowd: crowd[Math.min(stage, crowd.length - 1)] });
  }
  // The mist lies beyond the rows it leaves clear: the rounds that open them give more time.
  if (kind === "mist") return stage >= tuning.mist.clear ? add({ dwell: scaled(dwell, tuning.mist.dwell) }) : plain;
  if (kind === "wind") return windStrength(stage, tuning) > 0 ? add({ dwell: scaled(dwell, tuning.wind.dwell) }) : plain;
  if (kind === "shy") return tuning.shy.peek > 0 ? add({ peek: tuning.shy.peek, peekOut: tuning.shy.out, dwell: scaled(dwell, tuning.shy.dwell) }) : plain;
  if (kind === "wish") {
    const { share, colors, points } = tuning.wish;
    return share > 0 ? add({ wishes: share, wishColors: colors, wishPoints: points, dwell: scaled(dwell, tuning.wish.dwell) }) : plain;
  }
  if (kind === "elder") {
    const { golden, most, bows } = tuning.elder;
    return add({ goldenChance: Math.max(goldenChance, Math.min(most, goldenChance * golden)), goldenAlone: true, farewell: stage === stages - 1 ? bows : 0 });
  }
  return plain;
}

// ---------------------------------------------------------------- the mist

/**
 * The burrows the mist lies over: every row of the hill beyond the ones it leaves clear, rows being
 * read from what a burrow is worth, as night.ts reads its rounds.
 */
export function mistBurrows(burrows: readonly { readonly points: number }[], tuning: TraitTuning = NIGHTS): number[] {
  const rows = [...new Set(burrows.map((burrow) => burrow.points))].sort((a, b) => a - b);
  const clear = new Set(rows.slice(0, Math.max(0, tuning.mist.clear)));
  return burrows.flatMap((burrow, index) => (clear.has(burrow.points) ? [] : [index]));
}

/**
 * The mist of one night. It lies over the far burrows when the night begins, and each marmot hit at
 * one of them thins it there: after `hits` of them it is gone from that burrow. It does not come
 * back before the night is over.
 */
export class Mist {
  /** The burrows it lies over, by index. */
  readonly over: readonly number[];
  private readonly hits: number[];
  private readonly needed: number;

  constructor(burrows: readonly { readonly points: number }[], tuning: TraitTuning = NIGHTS) {
    this.over = mistBurrows(burrows, tuning);
    this.hits = burrows.map(() => 0);
    this.needed = Math.max(1, tuning.mist.hits);
  }

  /** The night begins: the mist is whole again. */
  reset(): void {
    this.hits.fill(0);
  }

  /** A marmot was hit at this burrow. Returns how thick the mist still is there. */
  touch(burrow: number): number {
    if (this.over.includes(burrow)) this.hits[burrow]++;
    return this.veil(burrow);
  }

  /** How thick it is over this burrow, 1 to 0; 0 over a burrow it never lay on. */
  veil(burrow: number): number {
    return this.over.includes(burrow) ? Math.max(0, 1 - this.hits[burrow] / this.needed) : 0;
  }

  /** How much of it is left on the whole hill, 1 to 0. */
  get left(): number {
    return this.over.length ? this.over.reduce((sum, burrow) => sum + this.veil(burrow), 0) / this.over.length : 0;
  }
}

// ---------------------------------------------------------------- the wind

/** The push of a gust in round `stage` of the windy night, m/s². */
export function windStrength(stage: number, tuning: TraitTuning = NIGHTS): number {
  const { strength } = tuning.wind;
  return strength.length ? Math.max(0, strength[Math.min(Math.max(0, stage), strength.length - 1)]) : 0;
}

/** How far a push that holds moves slime sideways in `seconds` of flight, metres. */
export function windDrift(push: number, seconds: number): number {
  return 0.5 * push * seconds * seconds;
}

/** Small seeded generator (mulberry32), as in round.ts: the same seed gives the same gusts. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The wind of one round. It blows in gusts: a calm, then a gust from one side, a calm, a gust from
 * the other, and so on. A round begins with a calm, so that its first throws fly straight. `push`
 * is what it does to slime in flight right now; it rises and drops over a moment, never at once.
 */
export class Wind {
  /** Sideways push on slime in flight, m/s²: above 0 toward the player's right. */
  push = 0;
  /** The side the next gust blows to, or the one blowing: -1 to the left, 1 to the right. */
  side = 1;
  /** True while a gust blows, false in a calm. */
  gusting = false;
  /** The push of a gust at its height in this round, m/s². */
  strength = 0;
  private readonly tuning: TraitTuning["wind"];
  private random: () => number = Math.random;
  /** Seconds left of the gust, or of the calm. */
  private left = 0;

  constructor(tuning: TraitTuning = NIGHTS) {
    this.tuning = tuning.wind;
  }

  private span(range: readonly [number, number]): number {
    return range[0] + (range[1] - range[0]) * this.random();
  }

  /** A round begins, with gusts of this strength; 0 for a round without wind. */
  start(strength: number, seed?: number): void {
    this.random = seed === undefined ? Math.random : seeded(seed);
    this.strength = Math.max(0, strength);
    this.gusting = false;
    this.side = this.random() < 0.5 ? -1 : 1;
    this.left = this.span(this.tuning.lull);
  }

  /**
   * Time passing. `blowing` is false while nothing is being played (a countdown, a pause, a marmot
   * that waits): the wind drops, and its gusts wait too.
   */
  update(dt: number, blowing: boolean): void {
    if (dt <= 0) return;
    if (blowing && this.strength > 0) {
      this.left -= dt;
      if (this.left <= 0) {
        // A gust ends: the next one comes from the other side.
        if (this.gusting) this.side = -this.side;
        this.gusting = !this.gusting;
        this.left = this.span(this.gusting ? this.tuning.blow : this.tuning.lull);
      }
    }
    const wanted = blowing && this.gusting ? this.side * this.strength : 0;
    this.push += (wanted - this.push) * (1 - Math.exp(-dt / Math.max(0.01, this.tuning.ease)));
    if (Math.abs(this.push) < 1e-4 && wanted === 0) this.push = 0;
  }
}

// ---------------------------------------------------------------- a trial night

/**
 * `nuit` in the page's address asks for one night of the season as a trial: 1 to 7. Returns its
 * place in the season, 0 being the first, or null when nothing of the kind is asked. A trial night
 * is played on a season, a hill and a record that exist only while the page is open (clearing.ts).
 */
export function trialNight(asked: string | null | undefined, nights: number = TRAITS.length): number | null {
  if (typeof asked !== "string" || !/^\s*\d+\s*$/.test(asked)) return null;
  const night = Number(asked);
  return night >= 1 && night <= nights ? night - 1 : null;
}
