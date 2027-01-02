/**
 * Slime lab: the marmot round. Who is out of which burrow, for how long, and what a hit is worth.
 * Pure and import-free (Node tests load it directly): no drawing, no sound, no clock of its own.
 * Every choice comes from one seeded generator, so a round can be replayed exactly. A round can
 * open only some of the burrows and take settings of its own (`RoundSetup`): night.ts says which,
 * and season.ts what a night of the game adds.
 */
export interface Burrow {
  /** What a marmot hit here is worth. */
  readonly points: number;
}

export interface RoundTuning {
  /** Length of a round, seconds. */
  seconds: number;
  /** Beats before it starts. */
  countdown: number;
  /** How long the final score stays up before the gong can be read as "idle" again. */
  results: number;
  /** Seconds to come out, to go back down, and to stay out, dizzy, after a hit. */
  rise: number;
  sink: number;
  stun: number;
  /** Seconds a marmot stays fully out: at the start of the round, at its end. */
  dwell: readonly [number, number];
  /** Pause before a free place sends the next marmot: at the start, at the end. */
  gap: readonly [number, number];
  /** Shares of the round after which two, then three marmots may be out together. */
  crowd: readonly [number, number];
  /** Marmots out together at most, whatever the share of the round. */
  most: number;
  /** A golden marmot: how often, what it is worth, and the share of a normal stay it gets. */
  goldenChance: number;
  goldenPoints: number;
  goldenDwell: number;
  /**
   * Marmots at the start of the round that wait to be hit. Such a marmot never goes back down by
   * itself, and while it is out the round's time stands still and nobody else comes out: a
   * tutorial (season.ts). None in any other round.
   */
  patient: number;
  /**
   * What follows is what a night of the game's season may add to its rounds (traits.ts). As `ROUND`
   * sets them, none of it happens, and a round draws its chances exactly as it always did.
   *
   * Twins: the share of the marmots sent that bring a twin out of another burrow at the same
   * moment, when there is room for two, and what hitting both of them is worth on top.
   */
  twins: number;
  twinPoints: number;
  /**
   * Shy ones: seconds a marmot peeks over the edge of its burrow before it comes out, and how far
   * out it is while it peeks: under half, so that it cannot be hit yet. 0 seconds: nobody peeks.
   */
  peek: number;
  peekOut: number;
  /**
   * Wishes: the share of the marmots that ask for a colour, the colours they may ask for (indices
   * in the palette), and what the colour asked for is worth on top. Slime of any other colour is a
   * hit like every other: a wish is never a demand.
   */
  wishes: number;
  wishColors: readonly number[];
  wishPoints: number;
  /** True for a round in which the golden marmot is one animal: never two of them out together. */
  goldenAlone: boolean;
  /**
   * The Doyenne's farewell: golden marmots that come once the round's time is up, one after the
   * other, each a row further up the hill, each waiting to be hit as long as it takes.
   */
  farewell: number;
}

/** What one round may change: the burrows marmots come out of, and any of the settings. */
export interface RoundSetup {
  /** Open burrows, by index; all of them when absent. An index that is not on the hill is ignored. */
  readonly open?: readonly number[];
  readonly tuning?: Partial<RoundTuning>;
}

export const ROUND: RoundTuning = {
  seconds: 60,
  countdown: 3,
  results: 10,
  rise: 0.22,
  sink: 0.28,
  stun: 0.55,
  dwell: [3, 1.7],
  gap: [0.7, 0.3],
  crowd: [1 / 3, 3 / 4],
  most: 3,
  goldenChance: 0.12,
  goldenPoints: 50,
  goldenDwell: 0.6,
  patient: 0,
  twins: 0,
  twinPoints: 10,
  peek: 0,
  peekOut: 0.42,
  wishes: 0,
  wishColors: [0, 1, 2],
  wishPoints: 10,
  goldenAlone: false,
  farewell: 0,
};

export type RoundPhase = "idle" | "countdown" | "playing" | "results";
export type MarmotPhase = "hidden" | "rising" | "out" | "sinking" | "stunned";

export interface Marmot {
  phase: MarmotPhase;
  /** How far out of its burrow, 0 to 1. */
  out: number;
  /** Seconds left fully out, or left dizzy. */
  timer: number;
  golden: boolean;
  /** It waits to be hit: it does not go back down by itself. */
  patient: boolean;
  /** The burrow its twin came out of at the same moment, or -1. */
  twin: number;
  /** Its twin has been hit: hitting this one too makes the pair. */
  half: boolean;
  /** Seconds it still peeks over the edge of its burrow before coming out; 0 for one that does not peek, or has done. */
  peek: number;
  /** The colour it asks for, an index in the palette, or -1 for none. */
  wish: number;
  /** It was given the colour it asked for. */
  granted: boolean;
  /** The colour of the slime that hit it, or -1: not hit, or hit by slime whose colour was not said. */
  dyed: number;
  /** Which of the Doyenne's farewells it is, 1 for the first; 0 for any other marmot. */
  bow: number;
  /** Sent home when the round's time was up: it is nobody's miss. */
  spared: boolean;
}

/** The last hit of the round, and what it earned on top of its points. */
export interface Struck {
  readonly burrow: number;
  /** What the hit was worth, what it earned on top included. */
  readonly points: number;
  readonly golden: boolean;
  /** The burrow of its twin, when that one had been hit too: the pair is made. -1 otherwise. */
  readonly twin: number;
  /** It was given the colour it asked for. */
  readonly granted: boolean;
  /** Which of the Doyenne's farewells it was, 0 for none, and whether it was her last. */
  readonly bow: number;
  readonly last: boolean;
}

export type RoundEvent =
  | { type: "count"; left: number }
  | { type: "go" }
  /** A marmot starts out of its burrow. `twin`: the burrow of the twin that comes with it. `shy`: it peeks first. `wish`: the colour it asks for. `bow`: which of the Doyenne's farewells it is. */
  | { type: "pop"; burrow: number; golden: boolean; twin?: number; shy?: boolean; wish?: number; bow?: number }
  /** A shy marmot has peeked long enough: it comes out. */
  | { type: "leap"; burrow: number }
  | { type: "escape"; burrow: number }
  | { type: "hurry"; left: number }
  | { type: "end"; score: number };

/** Small seeded generator (mulberry32): the same seed gives the same round. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (from: number, to: number, share: number): number => from + (to - from) * share;

export class MarmotRound {
  phase: RoundPhase = "idle";
  /** Seconds left in the countdown, the round or the results. */
  left = 0;
  score = 0;
  hits = 0;
  /** Marmots that went back down untouched. */
  escaped = 0;
  readonly marmots: Marmot[];
  /** The settings of the round being played: the ones it was built with, and what its setup changed. */
  tuning: RoundTuning;
  /** Burrows marmots come out of in this round, by index, in the hill's order. */
  open: readonly number[];
  private readonly burrows: readonly Burrow[];
  private readonly base: RoundTuning;
  private random: () => number = Math.random;
  private wait = 0;
  private last = -1;
  private beat = 0;
  /** Marmots sent so far in this round. */
  private sent = 0;
  /** The last hit of this round, or null before any. */
  struck: Struck | null = null;
  /** The Doyenne's farewells sent so far in this round, and whether its time is up and they have begun. */
  bows = 0;
  private parting = false;

  constructor(burrows: readonly Burrow[], tuning: RoundTuning = ROUND) {
    this.burrows = burrows;
    this.base = this.tuning = tuning;
    this.open = burrows.map((_, burrow) => burrow);
    this.marmots = burrows.map(() => ({
      phase: "hidden" as MarmotPhase, out: 0, timer: 0, golden: false, patient: false,
      twin: -1, half: false, peek: 0, wish: -1, granted: false, dyed: -1, bow: 0, spared: false,
    }));
  }

  /**
   * Begin the countdown. Refused while a round is counting down or being played. A `setup` holds
   * for this round only: the next one starts from every burrow and the first settings again.
   */
  start(seed?: number, setup: RoundSetup = {}): boolean {
    if (this.phase === "countdown" || this.phase === "playing") return false;
    this.random = seed === undefined ? Math.random : seeded(seed);
    this.tuning = setup.tuning ? { ...this.base, ...setup.tuning } : this.base;
    const asked = setup.open;
    this.open = this.burrows.flatMap((_, burrow) => (!asked || asked.includes(burrow) ? [burrow] : []));
    this.phase = "countdown";
    this.left = this.tuning.countdown;
    this.score = this.hits = this.escaped = 0;
    this.wait = 0.4;
    this.last = -1;
    this.beat = 0;
    this.sent = 0;
    this.struck = null;
    this.bows = 0;
    this.parting = false;
    for (const marmot of this.marmots) {
      marmot.phase = "hidden";
      marmot.out = 0;
      MarmotRound.fresh(marmot);
    }
    return true;
  }

  /** A marmot as it is before it is sent: nothing golden, nothing asked, nobody's twin. */
  private static fresh(marmot: Marmot): void {
    marmot.golden = marmot.patient = marmot.half = marmot.granted = marmot.spared = false;
    marmot.twin = marmot.wish = marmot.dyed = -1;
    marmot.peek = marmot.bow = 0;
  }

  /** Share of the round already played, 0 to 1. */
  get progress(): number {
    return this.phase === "playing" ? 1 - this.left / this.tuning.seconds : this.phase === "results" ? 1 : 0;
  }

  /** Marmots out of their burrow, whatever they are doing there. */
  get out(): number {
    return this.marmots.reduce((count, marmot) => count + Number(marmot.phase !== "hidden"), 0);
  }

  /** True while a patient marmot is out and has not been hit: the round's time stands still for it. */
  get waiting(): boolean {
    return this.phase === "playing" && this.marmots.some((marmot) => marmot.patient && (marmot.phase === "rising" || marmot.phase === "out"));
  }

  /** A blob can only hit a marmot that is at least half out, during the round, and once. */
  hittable(burrow: number): boolean {
    const marmot = this.marmots[burrow];
    if (this.phase !== "playing" || !marmot) return false;
    return marmot.phase === "out" || ((marmot.phase === "rising" || marmot.phase === "sinking") && marmot.out >= 0.5);
  }

  /**
   * Points for a blob meeting this marmot now; 0 when there is nothing to hit. `color` is the
   * slime's, an index in the palette, when it is known: a marmot that asked for that colour gives
   * more. So does the second of two twins. `struck` then says what the hit earned.
   */
  hit(burrow: number, color = -1): number {
    if (!this.hittable(burrow)) return 0;
    const marmot = this.marmots[burrow];
    let points = marmot.golden ? this.tuning.goldenPoints : this.burrows[burrow].points;
    // Twins: the first one hit tells its sister, the second one makes the pair.
    const sister = this.marmots[marmot.twin];
    const paired = marmot.half;
    if (paired) points += this.tuning.twinPoints;
    else if (sister && sister.twin === burrow) sister.half = true;
    const granted = marmot.wish >= 0 && color === marmot.wish;
    if (granted) points += this.tuning.wishPoints;
    marmot.granted = granted;
    marmot.dyed = color;
    marmot.phase = "stunned";
    marmot.timer = this.tuning.stun;
    this.score += points;
    this.hits++;
    this.struck = { burrow, points, golden: marmot.golden, twin: paired ? marmot.twin : -1, granted, bow: marmot.bow, last: marmot.bow > 0 && marmot.bow >= this.tuning.farewell };
    return points;
  }

  update(dt: number): RoundEvent[] {
    const events: RoundEvent[] = [];
    if (this.phase === "idle" || dt <= 0) return events;
    if (this.phase === "countdown") {
      const beat = Math.ceil(this.left - 1e-9);
      if (beat !== this.beat && beat > 0) {
        this.beat = beat;
        events.push({ type: "count", left: beat });
      }
      this.left -= dt;
      if (this.left <= 0) {
        this.phase = "playing";
        this.left = this.tuning.seconds;
        events.push({ type: "go" });
      }
      return events;
    }
    const playing = this.phase === "playing";
    // A marmot that waits to be hit holds the round where it is: no clock, nobody else.
    const waiting = this.waiting;
    const before = this.left;
    if (!waiting) this.left = Math.max(0, this.left - dt);
    this.move(dt, playing, events);
    if (!playing) {
      if (this.left <= 0) this.phase = "idle";
      return events;
    }
    if (waiting) return events;
    if (this.left <= 0 && this.tuning.farewell > 0 && (this.bows < this.tuning.farewell || this.out > 0)) {
      // Time is up, and the round is not over: the Doyenne comes to say goodbye.
      this.bow(dt, events);
      return events;
    }
    if (this.left <= 0) {
      // Time is up: whoever is out goes back down, and that is nobody's miss.
      this.phase = "results";
      this.left = this.tuning.results;
      for (const marmot of this.marmots) if (marmot.phase !== "hidden" && marmot.phase !== "stunned") marmot.phase = "sinking";
      events.push({ type: "end", score: this.score });
      return events;
    }
    if (this.left <= 5 && Math.ceil(this.left) < Math.ceil(before)) events.push({ type: "hurry", left: Math.ceil(this.left) });
    this.send(dt, events);
    return events;
  }

  private move(dt: number, counting: boolean, events: RoundEvent[]): void {
    const { rise, sink, peekOut } = this.tuning;
    this.marmots.forEach((marmot, burrow) => {
      if (marmot.phase === "rising" && marmot.peek > 0) {
        // A shy one: it comes up to the edge and no further, looks, and only then comes out.
        if (marmot.out < peekOut) marmot.out = Math.min(peekOut, marmot.out + dt / rise);
        else {
          marmot.peek -= dt;
          if (marmot.peek <= 0) {
            marmot.peek = 0;
            events.push({ type: "leap", burrow });
          }
        }
      } else if (marmot.phase === "rising") {
        marmot.out = Math.min(1, marmot.out + dt / rise);
        if (marmot.out >= 1) marmot.phase = "out";
      } else if (marmot.phase === "out") {
        // A patient one stays until it is hit.
        if (!marmot.patient) marmot.timer -= dt;
        if (marmot.timer <= 0) marmot.phase = "sinking";
      } else if (marmot.phase === "sinking") {
        marmot.out = Math.max(0, marmot.out - dt / sink);
        if (marmot.out <= 0) {
          marmot.phase = "hidden";
          if (counting && !marmot.spared) {
            this.escaped++;
            events.push({ type: "escape", burrow });
          }
        }
      } else if (marmot.phase === "stunned") {
        // Dizzy where it was hit, then it drops faster than it would have left.
        marmot.timer -= dt;
        if (marmot.timer <= 0) marmot.out = Math.max(0, marmot.out - dt / (sink * 0.6));
        if (marmot.out <= 0) marmot.phase = "hidden";
      }
    });
  }

  private send(dt: number, events: RoundEvent[]): void {
    const { crowd, dwell, gap, goldenAlone, goldenChance, goldenDwell, most, patient, peek, rise, twins, wishColors, wishes } = this.tuning;
    const progress = this.progress;
    this.wait -= dt;
    const wanted = Math.min(most, progress < crowd[0] ? 1 : progress < crowd[1] ? 2 : 3);
    // No marmot is sent so late that it could not even finish coming out.
    if (this.wait > 0 || this.out >= wanted || this.left < rise + peek + 0.6) return;
    // Not straight back out of the burrow it just used, unless that is the only one open.
    const alone = this.open.length === 1;
    const free = this.open.filter((burrow) => this.marmots[burrow].phase === "hidden" && (alone || burrow !== this.last));
    if (!free.length) return;
    const burrow = free[Math.min(free.length - 1, Math.floor(this.random() * free.length))];
    const marmot = this.marmots[burrow];
    MarmotRound.fresh(marmot);
    marmot.golden = progress > 0.1 && this.random() < goldenChance;
    // Where the golden marmot is one animal, a second one is a marmot like the others.
    if (goldenAlone && this.marmots.some((other) => other !== marmot && other.golden && other.phase !== "hidden")) marmot.golden = false;
    marmot.patient = this.sent++ < patient;
    marmot.phase = "rising";
    marmot.out = 0;
    marmot.timer = lerp(dwell[0], dwell[1], progress) * (marmot.golden ? goldenDwell : 1) * (0.85 + 0.3 * this.random());
    this.last = burrow;
    this.wait = lerp(gap[0], gap[1], progress) * (0.6 + 0.8 * this.random());
    // What a night of the season adds. Each draws its chances only in the rounds that have it, and
    // after the round's own: a round without any is dealt as it always was.
    const plain = !marmot.golden && !marmot.patient;
    if (peek > 0 && plain) marmot.peek = peek * (0.8 + 0.4 * this.random());
    if (wishes > 0 && plain && wishColors.length) this.wish(marmot);
    const event: RoundEvent = { type: "pop", burrow, golden: marmot.golden };
    if (marmot.peek > 0) event.shy = true;
    if (marmot.wish >= 0) event.wish = marmot.wish;
    events.push(event);
    const others = free.filter((other) => other !== burrow);
    if (twins <= 0 || !plain || !others.length || this.out >= Math.max(2, most) || this.random() >= twins) return;
    // Its twin: out of another burrow at the same moment, for as long, and home at the same moment.
    const second = others[Math.min(others.length - 1, Math.floor(this.random() * others.length))];
    const twin = this.marmots[second];
    MarmotRound.fresh(twin);
    this.sent++;
    twin.phase = "rising";
    twin.out = 0;
    twin.timer = marmot.timer;
    twin.peek = marmot.peek;
    if (wishes > 0 && wishColors.length) this.wish(twin);
    marmot.twin = second;
    twin.twin = burrow;
    event.twin = second;
    const sister: RoundEvent = { type: "pop", burrow: second, golden: false, twin: burrow };
    if (twin.peek > 0) sister.shy = true;
    if (twin.wish >= 0) sister.wish = twin.wish;
    events.push(sister);
  }

  /** Some marmots ask for a colour. */
  private wish(marmot: Marmot): void {
    const { wishColors, wishes } = this.tuning;
    if (this.random() >= wishes) return;
    marmot.wish = wishColors[Math.min(wishColors.length - 1, Math.floor(this.random() * wishColors.length))];
  }

  /**
   * The Doyenne's farewell. The round's time is up: whoever is out goes home, which is nobody's
   * miss. Then she comes out, golden, a row further up the hill each time, and waits to be hit: the
   * round ends when the last of her farewells has been hit and she has gone back down.
   */
  private bow(dt: number, events: RoundEvent[]): void {
    if (!this.parting) {
      this.parting = true;
      this.wait = 0.9;
      for (const marmot of this.marmots) {
        if (marmot.phase !== "rising" && marmot.phase !== "out" && marmot.phase !== "sinking") continue;
        marmot.phase = "sinking";
        marmot.spared = true;
      }
    }
    this.wait -= dt;
    if (this.wait > 0 || this.out > 0 || this.bows >= this.tuning.farewell) return;
    const rows = [...new Set(this.open.map((burrow) => this.burrows[burrow].points))].sort((a, b) => a - b);
    const row = rows[Math.min(this.bows, rows.length - 1)];
    const homes = this.open.filter((burrow) => this.burrows[burrow].points === row);
    if (!homes.length) {
      // No burrow is open: she has nowhere to come out of, and the round ends.
      this.bows = this.tuning.farewell;
      return;
    }
    const burrow = homes[Math.min(homes.length - 1, Math.floor(this.random() * homes.length))];
    const marmot = this.marmots[burrow];
    MarmotRound.fresh(marmot);
    marmot.golden = marmot.patient = true;
    marmot.bow = ++this.bows;
    marmot.phase = "rising";
    marmot.out = 0;
    marmot.timer = this.tuning.dwell[1];
    this.sent++;
    this.last = burrow;
    this.wait = 0.9;
    events.push({ type: "pop", burrow, golden: true, bow: marmot.bow });
  }
}
