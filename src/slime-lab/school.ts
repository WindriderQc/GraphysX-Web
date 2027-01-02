/**
 * Slime et Marmottes: the night class, which is the game's Learning mode. The colour is the answer
 * (lesson.ts): each pot means something, a young marmot comes out holding a placard, and the
 * answer is the slime it is given. Nothing here is a menu.
 *
 * - Slime on the lantern of knowledge opens the class. The first time only, two mushrooms come
 *   out, a small one and a big one, and slime on one says the level.
 * - A lesson clears the field as a round does: the discs, the gong and the moon stones go down,
 *   and the slab becomes the blackboard. The lantern stays lit: slime on it leaves the lesson, and
 *   so does a minute without a throw.
 * - After the last placard the slab shows them sorted into their two pots, with no mark, and the
 *   clearing comes back.
 *
 * This file says when each thing of the class shows (classroom.ts draws them) and what the slab
 * and the banner say, and it is the only one to touch the browser's storage for the class's
 * notebook. main.ts says what slime landed on and lets time pass. The lab has no class.
 */
import type { Color, Group, Scene, Vector3 } from "three";
import { Lantern, Placards, PotSigns, Sprouts } from "./classroom";
import type { Blackboard } from "./clearing";
import { BURROWS } from "./field";
import { LEVELS, Lesson, MATHS, Notebook, POT_NAMES, classBurrows, potsLine, sightPairs, type Card, type LessonEvent, type Level, type Reply, type Rule, type Summary } from "./lesson";
import type { SlateLine } from "./writing";

const LIME = "#b6ff3d";
const MAGENTA = "#ff4fd8";
const CYAN = "#3df5e0";
const SOFT = "#b9c4ee";
const MOONLIT = "#eef2ff";
/** The two pots' colours, in the pots' order: what a placard answered by each is rimmed with. */
const POT_COLORS = [LIME, MAGENTA] as const;
/** What the class is called, on the slab and on the banner. */
export const CLASS_NAME = "La classe de la nuit";
/** What is written over each mushroom of the level: the ages it stands for, as numbers a child knows. */
const AGES = ["5 6 7", "8 9 10"] as const;
/** Seconds of a lesson during which slime on the lantern does not leave it: the blob that opened it is not the one that closes it. */
const SETTLE = 1.5;
/** Seconds the lantern waits, after a first slime during a lesson, for the second one that closes the class. */
const ASKED_TWICE = 6;
/** Seconds the mushroom that was chosen stays out, in the colour of the slime that chose it. */
const CHOSEN = 1.2;

export type ClassPhase = "closed" | "asking" | "lesson" | "summary";

/** How a lesson ended, as the slab shows it: lesson.ts's summary, and whether the level moved by itself. */
export type Ended = Summary & { readonly moved: -1 | 0 | 1 };

const plural = (count: number, word: string): string => `${count} ${word}${count > 1 ? "s" : ""}`;

export class School {
  readonly notebook: Notebook;
  readonly lesson = new Lesson(BURROWS.length);
  readonly lantern = new Lantern();
  readonly sprouts = new Sprouts(AGES);
  readonly placards = new Placards();
  readonly signs = new PotSigns();
  /** Closed; asking the level; a lesson being played; its end shown on the slab. */
  phase: ClassPhase = "closed";
  /** How the last lesson ended, until another one starts. */
  ended: Ended | null = null;
  /** The burrows the class sits at, and the pairs of them that never hold two placards together. */
  readonly open: readonly number[];
  private readonly apart: readonly (readonly [number, number])[];
  private readonly key: string;
  /** A rule asked for in the address, for trials: it is played whatever the notebook says, and nothing is kept of it. */
  private readonly trial: Rule | null;
  /** The last placard given the right colour, and the colour of each placard answered so far. */
  private right: { card: Card; color: string } | null = null;
  private lit: string[] = [];
  /** Seconds since the lesson began, and seconds left to the mushroom that was chosen. */
  private age = 0;
  private chosen = 0;
  /** Seconds the lantern still waits for the second slime that closes a lesson: see `strike`. */
  private leaving = 0;

  /**
   * `station` is the bench, which the pots' signs follow; `key` is where the notebook is kept on
   * this device. The address can set the level as a mushroom would (`niveau=petit`, `niveau=grand`)
   * and ask for a trial lesson on one rule (`lecon=` and the rule's name: `lecon=demi`).
   */
  constructor(scene: Scene, station: Group, key: string, params: URLSearchParams) {
    this.key = key;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(key);
    } catch {
      // A browser that keeps nothing still teaches: the notebook lasts as long as the page.
    }
    this.notebook = Notebook.read(stored);
    const asked = LEVELS.findIndex((level) => level.name === params.get("niveau"));
    if (asked >= 0 && asked !== this.notebook.level) {
      this.notebook.choose(asked as Level);
      this.keep();
    }
    this.trial = MATHS.find((rule) => rule.id === params.get("lecon")) ?? null;
    this.open = classBurrows(BURROWS);
    this.apart = sightPairs(BURROWS, this.open);
    scene.add(this.lantern.root, this.sprouts.group, this.placards.group);
    station.add(this.signs.group);
  }

  private keep(): void {
    try {
      window.localStorage.setItem(this.key, this.notebook.write());
    } catch {
      // Not kept: the notebook lasts as long as the page.
    }
  }

  /** True while a lesson is being played: the field is cleared for it, and no night starts. */
  get playing(): boolean {
    return this.phase === "lesson";
  }

  /** The class's marmots while any of them shows, for whoever draws marmots; null otherwise. */
  get pupils(): Lesson | null {
    return this.lesson.phase !== "idle" && (this.playing || this.lesson.out > 0) ? this.lesson : null;
  }

  /** True while slime on the lantern would open the class, or ask the level. */
  get opens(): boolean {
    return this.lantern.standing && (this.phase === "closed" || this.phase === "summary");
  }

  /** Where a throw may be helped toward: the lantern while it opens the class, the two mushrooms while they ask. */
  aims(): Vector3[] {
    if (this.sprouts.asking && this.phase === "asking") return [0, 1].map((index) => this.sprouts.ball(index).centre);
    return this.opens ? [this.lantern.face.centre] : [];
  }

  /**
   * Slime landed on the lantern. Closed, the class opens: the level is asked the first time, then
   * a lesson starts (with `seed`, the same one every time). During a lesson it takes two, one
   * after the other, to leave: a blob meant for the marmot of the left side burrow passes within a
   * few degrees of the lantern, and a child who misses must not close the class. The first sets
   * the lantern's light beating again and is told on the banner; an answer to a placard, or a few
   * seconds, forgets it.
   * True if something happened.
   */
  strike(seed?: number): boolean {
    if (this.phase === "lesson") {
      if (this.age < SETTLE) return false;
      if (this.leaving <= 0) {
        this.leaving = ASKED_TWICE;
        return true;
      }
      this.leaving = 0;
      return this.lesson.leave();
    }
    if (this.phase === "asking") return false;
    if (!this.trial && this.notebook.level === null) {
      this.phase = "asking";
      this.sprouts.ask();
      return true;
    }
    return this.begin(seed);
  }

  /** Slime of this colour landed on a mushroom of the level: the level is chosen and kept, and the first lesson starts. */
  pick(index: number, color: Color, seed?: number): boolean {
    if (this.phase !== "asking" || !this.sprouts.asking || (index !== 0 && index !== 1)) return false;
    this.sprouts.pick(index, color);
    this.chosen = CHOSEN;
    this.notebook.choose(index);
    this.keep();
    return this.begin(seed);
  }

  private begin(seed?: number): boolean {
    const rule = this.trial ?? this.notebook.next;
    if (!rule || !this.lesson.start(rule, seed, { open: this.open, apart: this.apart })) return false;
    this.signs.show(rule.meaning);
    this.right = this.ended = null;
    this.lit = [];
    this.age = this.leaving = 0;
    this.phase = "lesson";
    return true;
  }

  /** A blob can answer the marmot of this burrow. */
  hittable(burrow: number): boolean {
    return this.playing && this.lesson.hittable(burrow);
  }

  /**
   * Slime of this colour (an index in the palette) met the marmot of this burrow. The right one:
   * its placard takes the colour on its rim and goes up on the slab. Null when it answers nothing.
   */
  answer(burrow: number, color: number): Reply | null {
    if (!this.playing) return null;
    const reply = this.lesson.answer(burrow, color);
    if (reply) this.leaving = 0;
    if (reply?.right) {
      const rim = POT_COLORS[reply.card.answer];
      this.right = { card: reply.card, color: rim };
      this.lit.push(rim);
      this.placards.show(burrow, reply.card.face, reply.card.text, rim);
    }
    return reply;
  }

  /** A blob was thrown, at anything. */
  threw(): void {
    if (this.playing) this.lesson.threw();
  }

  /** A night starts: the question or the end of a lesson that the slab was showing gives way to it. */
  close(): void {
    if (!this.playing) this.phase = "closed";
  }

  /** Time passing for the lesson's rules. Returns what happened, for whoever makes the sounds. */
  update(dt: number): LessonEvent[] {
    this.age += dt;
    this.chosen = Math.max(0, this.chosen - dt);
    this.leaving = Math.max(0, this.leaving - dt);
    const events = this.lesson.update(dt);
    for (const event of events) {
      if (event.type === "pop") this.placards.show(event.burrow, event.card.face, event.card.text);
      else if (event.type === "end") this.finish();
    }
    return events;
  }

  private finish(): void {
    const summary = this.lesson.summary;
    if (!summary) return;
    // A trial lesson leaves the notebook as it was.
    const moved = this.trial ? 0 : this.notebook.finish(summary);
    if (!this.trial) this.keep();
    this.ended = { ...summary, moved };
    // A lesson left before its first answer has nothing to show.
    this.phase = summary.answered > 0 ? "summary" : "closed";
  }

  /**
   * Time passing for what is seen, once the marmots have moved. `away` is true for the whole of a
   * night: the lantern goes down with the stones. `feet` gives the height of a marmot's feet now.
   */
  draw(dt: number, away: boolean, feet: (burrow: number) => number): void {
    this.lantern.update(dt, away, away ? 0 : (this.phase === "lesson" && this.leaving <= 0) || this.phase === "asking" ? 2 : 1);
    this.sprouts.update(dt, this.phase === "asking" || this.chosen > 0);
    this.signs.update(dt, this.playing, this.lesson.pulse);
    this.placards.update(this.pupils?.marmots ?? null, feet);
  }

  /** What each pot means, as the slab writes it. */
  private pots(rule: Rule, size: number): SlateLine {
    return { pots: rule.meaning, names: POT_NAMES, colors: POT_COLORS, size };
  }

  /** The slab while the class has it, or null: the clearing then writes what it has to say. */
  board(): Blackboard | null {
    const rule = this.lesson.rule;
    if (this.phase === "asking") {
      return {
        down: false,
        lines: [
          { text: CLASS_NAME, size: 124, color: LIME, hand: "title" },
          { text: "La Doyenne fait l’école", size: 70, color: MOONLIT, hand: "season" },
          { rule: true },
          { text: "Quel âge as-tu ?", size: 84, color: CYAN },
          { text: `Lance sur le petit champignon : ${LEVELS[0].ages}`, size: 50, color: SOFT },
          { text: `Lance sur le grand champignon : ${LEVELS[1].ages}`, size: 50, color: SOFT },
        ],
      };
    }
    if (this.phase === "lesson" && rule) {
      const { right } = this;
      return {
        down: true,
        // Everything keeps to the top of the slab: the placard of the burrow straight ahead stands in front of its foot.
        lines: [
          this.pots(rule, 72),
          { rule: true },
          right
            ? { placard: { face: right.card.face, text: right.card.text }, caption: rule.meaning[right.card.answer], color: right.color, height: 160 }
            : { text: "Lance la bonne couleur sur la pancarte", size: 50, color: SOFT },
          { lights: this.lesson.tuning.cards, lit: this.lit, size: 46 },
          { space: 700 },
        ],
      };
    }
    if (this.phase === "summary" && this.ended) {
      const { ended } = this;
      const shown = (cards: readonly Card[]) => cards.map((card) => ({ face: card.face, text: card.text }));
      return {
        down: false,
        lines: [
          { text: ended.rule.title, size: 88, color: MOONLIT, hand: "title" },
          this.pots(ended.rule, 54),
          { heaps: [shown(ended.sorted[0]), shown(ended.sorted[1])], colors: POT_COLORS, height: 244 },
          { text: `${plural(ended.answered, "pancarte")} ${ended.answered > 1 ? "rangées" : "rangée"}`, size: 56, color: LIME },
          // Going up is told. Coming back down is not: the next lesson is simply gentler.
          ...(ended.moved > 0 ? [{ text: "Tu passes chez les grands !", size: 52, color: CYAN }] : []),
        ],
      };
    }
    return null;
  }

  /** The banner while the class has it, as [text, size, colour] lines, or undefined. */
  banner(): [string, number, string][] | undefined {
    if (this.phase === "asking") return [[CLASS_NAME, 84, LIME], ["Petit ou grand ? Lance sur un champignon", 54, CYAN]];
    if (this.phase === "lesson" && this.lesson.rule) {
      const { rule } = this.lesson;
      if (this.leaving > 0) return [["Fermer la classe ?", 84, LIME], ["Encore une slime sur la lanterne", 54, CYAN]];
      return [[`${CLASS_NAME} · maths · ${LEVELS[rule.level].ages}`, 44, SOFT], [rule.title, 104, LIME]];
    }
    if (this.phase === "summary" && this.ended) {
      return [[this.ended.short ? "La classe s’arrête là" : "Bravo ! La leçon est finie", 84, LIME], ["La lanterne rouvre la classe · le gong ouvre la nuit", 46, SOFT]];
    }
    return undefined;
  }

  /** For tests and for reading a session back. */
  state() {
    const { lesson, notebook, lantern, sprouts, signs, ended } = this;
    const rule = this.phase === "lesson" || this.phase === "summary" ? lesson.rule : null;
    return {
      phase: this.phase,
      /** The level kept on this device (0 the small ones, 1 the big ones, null before it is chosen), the notebook as it is kept, and the rule of the next lesson. */
      level: notebook.level,
      kept: notebook.write(),
      next: (this.trial ?? notebook.next)?.id ?? null,
      /** The rule being taught or just taught: its name, its question, what each pot means. */
      rule: rule?.id ?? null,
      title: rule?.title ?? "",
      pots: rule ? potsLine(rule) : "",
      /** Placards in the lesson, answered so far, still to come; times one went back down unanswered; seconds since the last throw. */
      cards: lesson.tuning.cards,
      answered: lesson.done.length,
      ahead: lesson.ahead.map((card) => card.text),
      unanswered: lesson.unanswered,
      quiet: lesson.quiet,
      /** Seconds the lantern still waits for the second slime that closes the lesson; 0 when it was not asked. */
      leaving: this.leaving,
      /** The burrows the class sits at, and the marmots out of theirs, by burrow. `answer` is the pot that answers the placard. */
      open: [...this.open],
      pupils: lesson.marmots.flatMap((pupil, burrow) =>
        pupil.phase === "hidden"
          ? []
          : [{ burrow, phase: pupil.phase, card: pupil.card?.text ?? null, answer: pupil.card?.answer ?? null, wrong: pupil.wrong, no: pupil.no > 0, hittable: this.hittable(burrow) }],
      ),
      /** The pots that are shown, after too many wrong colours. */
      pulse: lesson.pulse,
      lantern: { standing: lantern.standing, tucked: lantern.tucked, lit: lantern.lit, opens: this.opens, centre: lantern.face.centre.toArray() },
      /** The two mushrooms of the level: how far out, whether slime on one is an answer, the one chosen, and the middle of each. */
      sprouts: { grown: sprouts.grown, asking: sprouts.asking && this.phase === "asking", picked: sprouts.picked, centres: [0, 1].map((index) => sprouts.ball(index).centre.toArray()) },
      /** The signs behind the pots: how far up, what they say, and the pots whose light beats. */
      signs: { raised: signs.raised, words: signs.words, beating: signs.beating },
      /** The placards that show on the hill. */
      placards: this.placards.state(),
      /** How the last lesson ended: no mark, what was sorted into each pot and how readily. */
      ended: ended && {
        rule: ended.rule.id,
        answered: ended.answered,
        cards: ended.cards,
        first: ended.first,
        second: ended.second,
        helped: ended.helped,
        short: ended.short,
        moved: ended.moved,
        sorted: ended.sorted.map((heap) => heap.map((card) => card.text)),
      },
    };
  }
}
