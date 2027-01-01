/**
 * Slime lab: a night. Three short rounds that climb the hill (its foot, its side, its ridge), a
 * pause between two rounds that a blob on the gong ends, and what the night comes to: glows
 * ("lueurs", the rounds' points added up) and zero to three moons. Pure and import-free, like
 * round.ts (Node tests load it directly): it says which round comes next and with which burrows
 * and settings; round.ts plays that round, and tells it how the round went.
 */
export interface NightTuning {
  /** Length of each round, seconds. */
  seconds: number;
  /** A pause this long without a single throw ends the night where it is, seconds. */
  quiet: number;
  /** Shares of the marmots that came out that must be hit for one, two and three moons. */
  moons: readonly [number, number, number];
}

/** Proposals to settle in the headset, like every number here (docs/SLIME_GAME_DESIGN.md). */
export const NIGHT: NightTuning = { seconds: 45, quiet: 60, moons: [0.4, 0.6, 0.8] };

/** One round of the night. Given to `MarmotRound.start` as it is: `open` and `tuning` are its setup. */
export interface Stage {
  /** Its name on the banner, written to follow "manche 2, ". */
  readonly name: string;
  /** Open burrows, by index in the hill's list. */
  readonly open: readonly number[];
  /** What this round changes in the round's settings. */
  readonly tuning: {
    readonly seconds: number;
    /** Marmots out together at most, and the shares of the round after which two, then three may be. */
    readonly most: number;
    readonly crowd: readonly [number, number];
    /** Seconds a marmot stays fully out: at the start of the round, at its end. */
    readonly dwell: readonly [number, number];
    /** Pause before a free place sends the next marmot: at the start, at the end. */
    readonly gap: readonly [number, number];
    readonly goldenChance: number;
  };
}

/**
 * The climb. Each round opens one more row of burrows, sends more marmots at once, sooner, and
 * lets them stay a little less; the golden one comes more often as the night goes on.
 *
 * Moons count the share of marmots hit, so what matters is how many come out against how fast
 * slime can be thrown. These numbers are calmer than the lab's single round (longer stays, longer
 * pauses): left alone, the three rounds send about 17, 23 and 31 marmots. They were set against a
 * crude player made of arithmetic (docs/SLIME_LAB.md), not against real arms.
 */
const CLIMB = [
  { name: "le pied", most: 2, crowd: [0.5, 1], dwell: [3.8, 3.2], gap: [1.8, 1.2], goldenChance: 0.06 },
  { name: "le flanc", most: 3, crowd: [0.4, 0.9], dwell: [3.4, 2.6], gap: [1.4, 0.9], goldenChance: 0.12 },
  { name: "la crête", most: 3, crowd: [1 / 3, 0.75], dwell: [3, 2], gap: [1, 0.6], goldenChance: 0.2 },
] as const;

/**
 * The three rounds of a night on this hill. Rows are read from what a burrow is worth: the first
 * round opens the cheapest row (the near burrows), the second adds the next row, the last opens
 * every burrow.
 */
export function nightStages(burrows: readonly { readonly points: number }[], seconds: number = NIGHT.seconds): Stage[] {
  const rows = [...new Set(burrows.map((burrow) => burrow.points))].sort((a, b) => a - b);
  return CLIMB.map(({ name, ...tuning }, index) => {
    const reach = index === CLIMB.length - 1 ? Infinity : rows[Math.min(index, rows.length - 1)];
    return {
      name,
      open: burrows.flatMap((burrow, at) => (burrow.points <= reach ? [at] : [])),
      tuning: { seconds, ...tuning },
    };
  });
}

/** Moons for a night: 0 to 3, from the share of marmots hit among those that came out. */
export function moonsFor(hits: number, out: number, steps: readonly number[] = NIGHT.moons): number {
  if (out <= 0) return 0;
  const share = hits / out;
  return steps.reduce((moons, step) => moons + Number(share >= step), 0);
}

/** How a round went: `MarmotRound` itself has this shape once its time is up. */
export interface Tally {
  readonly score: number;
  readonly hits: number;
  /** Marmots that went back down untouched. */
  readonly escaped: number;
}

/**
 * `idle` before the first night, `round` while a round counts down or is played, `pause` between
 * two rounds, `dawn` once the night is over: its result stays until the gong starts another one.
 */
export type NightPhase = "idle" | "round" | "pause" | "dawn";

export class Night {
  phase: NightPhase = "idle";
  /** Index of the round being played, or of the last one played. */
  stage = 0;
  /** How each round played this night went, in order. */
  readonly played: Tally[] = [];
  /** Seconds of the pause gone by since the last throw. */
  quiet = 0;
  /** True for a night that ended in a pause, before its last round. */
  short = false;
  readonly stages: readonly Stage[];
  readonly tuning: NightTuning;

  constructor(stages: readonly Stage[], tuning: NightTuning = NIGHT) {
    this.stages = stages;
    this.tuning = tuning;
  }

  /** The round being played or just played. */
  get current(): Stage {
    return this.stages[this.stage];
  }

  /** The round a blob on the gong would start now, or null while one is being played. */
  get next(): Stage | null {
    if (this.phase === "round") return null;
    return this.stages[this.phase === "pause" ? this.stage + 1 : 0];
  }

  /**
   * The gong was struck. In a pause the next round begins; before a night or after one, a new
   * night does. Returns the round to play, or null while one is being played: nothing changes.
   */
  strike(): Stage | null {
    const next = this.next;
    if (!next) return null;
    if (this.phase === "pause") this.stage++;
    else {
      this.stage = 0;
      this.played.length = 0;
      this.short = false;
    }
    this.phase = "round";
    this.quiet = 0;
    return next;
  }

  /** The round being played is over. True when it was the last one: the night ends with it. */
  finish(tally: Tally): boolean {
    if (this.phase !== "round") return false;
    this.played.push({ score: tally.score, hits: tally.hits, escaped: tally.escaped });
    this.quiet = 0;
    this.phase = this.stage + 1 < this.stages.length ? "pause" : "dawn";
    return this.phase === "dawn";
  }

  /** A blob was thrown, at anything: the player is still there. */
  threw(): void {
    this.quiet = 0;
  }

  /**
   * Time passing. True on the frame a pause has lasted `quiet` seconds without a throw: the night
   * ends there, and keeps what its rounds earned.
   */
  update(dt: number): boolean {
    if (this.phase !== "pause" || dt <= 0) return false;
    this.quiet += dt;
    if (this.quiet < this.tuning.quiet) return false;
    this.phase = "dawn";
    this.short = true;
    return true;
  }

  /** Glows earned this night: the points of every round played. */
  get glows(): number {
    return this.played.reduce((sum, round) => sum + round.score, 0);
  }

  get hits(): number {
    return this.played.reduce((sum, round) => sum + round.hits, 0);
  }

  /** Marmots that came out this night and went back down, hit or not. */
  get out(): number {
    return this.played.reduce((sum, round) => sum + round.hits + round.escaped, 0);
  }

  /** Moons of the night so far, from the rounds played. */
  get moons(): number {
    return moonsFor(this.hits, this.out, this.tuning.moons);
  }
}
