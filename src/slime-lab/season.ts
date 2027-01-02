/**
 * Slime et Marmottes: a season. Seven nights, and for each the best moons it has earned. This file
 * says which night the gong starts, which moon stones can be thrown at to play their night again,
 * what a night that ends leaves on its stone, what happens once the seventh night has been played,
 * what the first night asks of its first round, and how the whole is written to the device and
 * read back.
 *
 * Pure and import-free, like night.ts and hill.ts (Node tests load it directly): no drawing, no
 * storage of its own. clearing.ts draws what it decides and keeps it.
 */

/** The game, and its first season: the hill went dark, and the Watcher lights it again. */
export const TITLE = "Slime et Marmottes";
export const SEASON_NAME = "La Veillée";

export interface SeasonTuning {
  /** Nights in a season. */
  readonly nights: number;
  /** The most moons one night can earn (night.ts gives zero to three). */
  readonly moons: number;
  /** Marmots that wait to be hit at the start of the first night: the tutorial, with nothing to read. */
  readonly patient: number;
}

export const SEASON: SeasonTuning = { nights: 7, moons: 3, patient: 1 };

/** The format written to the device. A stored season of another version is not read. */
export const SEASON_VERSION = 1;
/** A night that has never reached its dawn, as it is kept in `best` and written to the device. */
const NEVER = -1;
const NEVER_SIGN = "-";

export class Season {
  /** The best moons of each night, in order; -1 for a night that has never reached its dawn. */
  readonly best: number[];
  readonly tuning: SeasonTuning;

  constructor(tuning: SeasonTuning = SEASON) {
    this.tuning = tuning;
    this.best = Array.from({ length: tuning.nights }, () => NEVER);
  }

  /** True for a night that has reached its dawn at least once. */
  played(night: number): boolean {
    return (this.best[night] ?? NEVER) >= 0;
  }

  /** Nights that have been played, out of the season's seven. */
  get count(): number {
    return this.best.reduce((sum, moons) => sum + Number(moons >= 0), 0);
  }

  /** True once every night of the season has been played. */
  get complete(): boolean {
    return this.count === this.best.length;
  }

  /** Moons earned over the season: each night's best, added up. */
  get moons(): number {
    return this.best.reduce((sum, moons) => sum + Math.max(0, moons), 0);
  }

  /** Moons the season holds: three a night. */
  get room(): number {
    return this.best.length * this.tuning.moons;
  }

  /**
   * The night the gong starts: the first that has never been played. Once the seven have been, the
   * season is not over: the gong offers the night with the fewest moons, the earliest of them, so
   * that it leads to the moons still to earn.
   */
  get next(): number {
    const first = this.best.indexOf(NEVER);
    return first >= 0 ? first : this.best.indexOf(Math.min(...this.best));
  }

  /**
   * True if slime on this night's stone starts it: a night that has been played can be played
   * again, and the next one can be started from its stone as from the gong. The nights beyond are
   * asleep.
   */
  playable(night: number): boolean {
    return Number.isInteger(night) && night >= 0 && night < this.best.length && (this.played(night) || night === this.next);
  }

  /**
   * A night reached its dawn with this many moons. Its stone keeps the best it has had: a lesser
   * night takes nothing away. Says whether it was the first time this night was played, and whether
   * it did better than before; a night that is not of the season changes nothing.
   */
  finish(night: number, moons: number): { first: boolean; better: boolean } {
    if (!Number.isInteger(night) || night < 0 || night >= this.best.length || !Number.isFinite(moons)) return { first: false, better: false };
    const earned = Math.min(this.tuning.moons, Math.max(0, Math.floor(moons)));
    const before = this.best[night];
    const first = before < 0;
    const better = earned > before;
    if (better) this.best[night] = earned;
    return { first, better: better && !first };
  }

  /**
   * The season as it is kept on the device: a version, and one character a night, in order. A digit
   * is the night's best moons; a dash is a night that has never been played.
   */
  write(): string {
    return JSON.stringify({ v: SEASON_VERSION, nights: this.best.map((moons) => (moons < 0 ? NEVER_SIGN : String(moons))).join("") });
  }

  /**
   * Read a stored season back. Whatever the device holds, this gives a season that can be played:
   * nothing stored, a season of another version or something that is not a season at all is a new
   * season; a damaged one keeps every night that can still be read. A night with more moons than a
   * night can earn, and nights beyond the seventh, are left out.
   */
  static read(text: string | null | undefined, tuning: SeasonTuning = SEASON): Season {
    const season = new Season(tuning);
    if (typeof text !== "string") return season;
    let stored: unknown;
    try {
      stored = JSON.parse(text);
    } catch {
      return season;
    }
    if (typeof stored !== "object" || stored === null) return season;
    const { v, nights } = stored as { v?: unknown; nights?: unknown };
    if (v !== SEASON_VERSION || typeof nights !== "string") return season;
    for (let night = 0; night < season.best.length && night < nights.length; night++) {
      const moons = nights.charCodeAt(night) - 48;
      if (moons >= 0 && moons <= tuning.moons) season.best[night] = moons;
    }
    return season;
  }
}

/**
 * What a night of the season changes in one of its rounds, given as that round's setup (round.ts,
 * RoundSetup): `plain` is the round as the plain night plays it (night.ts), `stage` its place in the
 * night, 0 being the first. The first night is the tutorial: the first marmot of its first round
 * waits to be hit. What each of the six others has of its own is traits.ts's to say, from the
 * setup this gives back.
 */
export function nightSetup<Plain extends { readonly tuning: object }>(night: number, stage: number, plain: Plain, tuning: SeasonTuning = SEASON): Plain {
  if (night !== 0 || stage !== 0 || tuning.patient <= 0) return plain;
  return { ...plain, tuning: { ...plain.tuning, patient: tuning.patient } };
}
