/**
 * Slime et Marmottes: the night class, which is the game's Learning mode. The colour is the answer
 * (lesson.ts): each pot means something, a young marmot comes out holding a placard, and the
 * answer is the slime it is given. Nothing here is a menu.
 *
 * - Slime on the lantern of knowledge opens the class: four lanterns come out of the hill on a
 *   line in front of the slab, one a subject (maths, sciences, English, French), and slime on one
 *   chooses it. The first time only, two mushrooms then come out, a small one and a big one, and
 *   slime on one says the level.
 * - A lesson clears the field as a round does: the discs, the gong and the moon stones go down,
 *   and the slab becomes the blackboard. The lantern stays lit: slime on it leaves the lesson, and
 *   so does a minute without a throw.
 * - After the last placard the slab shows them sorted into their two pots, with no mark, and the
 *   clearing comes back.
 * - A placard given the right colour at the first throw, twice running, lights a star of its
 *   rule's constellation (constellations.ts; starsky.ts draws the sky). The sky shows what is
 *   known, the hill shows what was played.
 *
 * This file says when each thing of the class shows (classroom.ts draws them) and what the slab
 * and the banner say, and it is the only one to touch the browser's storage for the class: a
 * notebook a subject, and the sky. main.ts says what slime landed on and lets time pass. The lab
 * has no class.
 */
import type { Color, Group, Scene, Vector3 } from "three";
import { Garland, Lantern, PictureBoard, Placards, PotSigns, Sprouts } from "./classroom";
import type { Blackboard } from "./clearing";
import { Constellations, figureFor, type NewStar } from "./constellations";
import { BURROWS } from "./field";
import {
  LEVELS, Lesson, MATHS, Notebook, POT_NAMES, SUBJECTS, classBurrows, listRules, potsLine, sightPairs, subjectRules,
  type Card, type LessonEvent, type Level, type Reply, type Rule, type Subject, type Summary,
} from "./lesson";
import { LISTS, listLines } from "./lists";
import { parentRecap, type ParentRecap } from "./recap";
import { StarSky } from "./starsky";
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
/** Seconds during which slime on the lantern does not undo what slime on it has just done: the blob that opened is not the one that closes. */
const SETTLE = 1.5;
/** Seconds the lantern waits, after a first slime during a lesson, for the second one that closes the class. */
const ASKED_TWICE = 6;
/** Seconds the mushroom that was chosen stays out, in the colour of the slime that chose it. */
const CHOSEN = 1.2;

/** Every rule of the class: those of maths, then those of the lists, by subject and in the order lessons play them. */
export const RULES: readonly Rule[] = [...MATHS, ...listRules(LISTS, listLines)];

/** Closed; the four lanterns asking the subject; the mushrooms asking the level; a lesson being played; its end shown on the slab. */
export type ClassPhase = "closed" | "choosing" | "asking" | "lesson" | "summary";

/** How a lesson ended, as the slab shows it: lesson.ts's summary, whether the level moved by itself, and the stars it lit. */
export type Ended = Summary & { readonly moved: -1 | 0 | 1; readonly stars: number };

/** Where the class is kept on this device: the notebook of maths (each other subject keeps its own beside it), and the sky. */
export interface ClassKeys {
  readonly lesson: string;
  readonly stars: string;
}

const plural = (count: number, word: string): string => `${count} ${word}${count > 1 ? "s" : ""}`;

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // A browser that keeps nothing still teaches: what is learnt lasts as long as the page.
    return null;
  }
}

function store(key: string, text: string): void {
  try {
    window.localStorage.setItem(key, text);
  } catch {
    // Not kept: it lasts as long as the page.
  }
}

export class School {
  readonly lesson = new Lesson(BURROWS.length);
  readonly lantern = new Lantern();
  /** The four lanterns of the subjects, on their line. */
  readonly garland = new Garland(SUBJECTS);
  readonly sprouts = new Sprouts(AGES);
  readonly placards = new Placards();
  readonly signs = new PotSigns();
  /** What is known, a constellation a rule, and the sky that shows it. */
  readonly stars: Constellations;
  readonly sky: StarSky;
  /** False for a trial sky (`ciel=plein`, `ciel=essai`): nothing of it is read from the device nor written to it. */
  readonly skyKept: boolean;
  /** The trial board of every picture the lists use (`planche=images`), or null: no game shows it. */
  readonly pictures: PictureBoard | null;
  phase: ClassPhase = "closed";
  /** The subject last chosen: maths until another is. */
  subject: Subject = "maths";
  /** How the last lesson ended, until another one starts. */
  ended: Ended | null = null;
  /** The star the last answer lit, or null: for whoever makes the sounds. */
  star: NewStar | null = null;
  /** The burrows the class sits at, and the pairs of them that never hold two placards together. */
  readonly open: readonly number[];
  private readonly apart: readonly (readonly [number, number])[];
  private readonly keys: ClassKeys;
  private readonly notebooks: Record<Subject, Notebook>;
  /** A rule asked for in the address, for trials: it is played whatever the notebooks say, and nothing is kept of it. */
  private readonly trial: Rule | null;
  /** The last placard given the right colour, and the colour of each placard answered so far. */
  private right: { card: Card; color: string } | null = null;
  private lit: string[] = [];
  /** Stars lit since the lesson began. */
  private starred = 0;
  /** Seconds since the phase began, and seconds left to the mushroom that was chosen. */
  private age = 0;
  private chosen = 0;
  /** Seconds the lantern still waits for the second slime that closes a lesson: see `strike`. */
  private leaving = 0;

  /**
   * `station` is the bench, which the pots' signs follow; `keys` is where the class is kept on
   * this device. The address can set the level as a mushroom would (`niveau=petit`,
   * `niveau=grand`), ask for a trial lesson on one rule of any subject (`lecon=` and the rule's
   * name: `lecon=demi`, `lecon=vivant`), show a trial sky that is not kept (`ciel=plein` with
   * every star on, `ciel=essai` with constellations under way), and stand a board of every picture
   * of the lists in front of the slab (`planche=images`), for the headset to say how it draws them.
   */
  constructor(scene: Scene, station: Group, keys: ClassKeys, params: URLSearchParams) {
    this.keys = keys;
    this.notebooks = Object.fromEntries(SUBJECTS.map(({ key }) => [key, Notebook.read(stored(this.bookKey(key)), subjectRules(key, RULES))])) as Record<Subject, Notebook>;
    const asked = LEVELS.findIndex((level) => level.name === params.get("niveau"));
    if (asked >= 0) {
      for (const { key } of SUBJECTS) {
        const notebook = this.notebooks[key];
        // Maths at once, and every subject that has a level of its own. One that has none yet takes it the day it is first opened.
        if (notebook.level === asked || (key !== "maths" && notebook.level === null)) continue;
        notebook.choose(asked as Level);
        this.keep(key);
      }
    }
    this.trial = RULES.find((rule) => rule.id === params.get("lecon")) ?? null;
    this.open = classBurrows(BURROWS);
    this.apart = sightPairs(BURROWS, this.open);
    const figures = RULES.map((rule) => figureFor(rule.id, rule.cards[0].length + rule.cards[1].length));
    const wish = params.get("ciel");
    this.skyKept = wish !== "plein" && wish !== "essai";
    this.stars = Constellations.read(this.skyKept ? stored(keys.stars) : null, figures);
    if (!this.skyKept) this.fill(wish === "plein");
    this.sky = new StarSky(figures);
    this.showSky();
    scene.add(this.lantern.root, this.garland.group, this.sprouts.group, this.placards.group, this.sky.group);
    const drawn = new Map<string, string>();
    for (const list of LISTS) for (const side of list.entries) for (const entry of side) if (entry.emoji && !drawn.has(entry.emoji)) drawn.set(entry.emoji, entry.word);
    this.pictures = params.get("planche") === "images" ? new PictureBoard([...drawn].map(([emoji, word]) => ({ emoji, lines: listLines(word) }))) : null;
    if (this.pictures) scene.add(this.pictures.mesh);
    station.add(this.signs.group);
  }

  /** Where a subject's notebook is kept: maths where the class first kept its own, the others beside it. */
  private bookKey(subject: Subject): string {
    return subject === "maths" ? this.keys.lesson : `${this.keys.lesson}.${subject}`;
  }

  private keep(subject: Subject = this.subject): void {
    store(this.bookKey(subject), this.notebooks[subject].write());
  }

  private keepSky(): void {
    if (this.skyKept) store(this.keys.stars, this.stars.write());
  }

  /**
   * A trial sky, the same each time: every star on, or constellations under way, some barely begun
   * and some nearly whole, with here and there a placard to go over.
   */
  private fill(whole: boolean): void {
    RULES.forEach((rule, index) => {
      const cards = [...rule.cards[0], ...rule.cards[1]];
      const room = this.stars.room(rule.id);
      const wanted = whole ? room : (index * 5 + 3) % (room + 1);
      for (const card of cards.slice(0, wanted)) for (let turn = 0; turn < this.stars.tuning.run; turn++) this.stars.answer(rule.id, card.key, true);
      for (let lesson = 0; lesson < (whole ? 4 : wanted % 3); lesson++) this.stars.finish(rule.id);
      if (whole || index % 3) return;
      for (const card of cards.slice(wanted, wanted + 2)) for (let turn = 0; turn < this.stars.tuning.missed; turn++) this.stars.answer(rule.id, card.key, false);
    });
  }

  /** The sky is drawn again from what is known: a rule that was played shows its whole constellation, lit or not yet. */
  private showSky(): void {
    const begun = new Set(this.stars.recap().map((one) => one.rule));
    this.sky.show((rule) => ({ lit: this.stars.lit(rule), begun: begun.has(rule) }));
  }

  /** The notebook of the subject last chosen. */
  get notebook(): Notebook {
    return this.notebooks[this.subject];
  }

  /** True while a lesson is being played: the field is cleared for it, and no night starts. */
  get playing(): boolean {
    return this.phase === "lesson";
  }

  /** The class's marmots while any of them shows, for whoever draws marmots; null otherwise. */
  get pupils(): Lesson | null {
    return this.lesson.phase !== "idle" && (this.playing || this.lesson.out > 0) ? this.lesson : null;
  }

  /** True while slime on the lantern would open the class. */
  get opens(): boolean {
    return this.lantern.standing && (this.phase === "closed" || this.phase === "summary");
  }

  /** True while slime on one of the four lanterns chooses its subject. */
  get choosing(): boolean {
    return this.phase === "choosing" && this.garland.asking;
  }

  /** Where a throw may be helped toward: the lantern while it opens the class, the four lanterns while they ask the subject, the two mushrooms while they ask the level. */
  aims(): Vector3[] {
    if (this.choosing) return this.garland.lanterns.map((lantern) => lantern.face.centre);
    if (this.sprouts.asking && this.phase === "asking") return [0, 1].map((index) => this.sprouts.ball(index).centre);
    return this.opens ? [this.lantern.face.centre] : [];
  }

  private enter(phase: ClassPhase): void {
    this.phase = phase;
    this.age = 0;
  }

  /**
   * Slime landed on the lantern of knowledge. Closed, the class opens: the four lanterns of the
   * subjects come out, and slime on it again sends them back. A rule asked for in the address
   * starts at once, with `seed`. During a lesson it takes two, one after the other, to leave: a
   * blob meant for the marmot of the left side burrow passes within a few degrees of the lantern,
   * and a child who misses must not close the class. The first sets the lantern's light beating
   * again and is told on the banner; an answer to a placard, or a few seconds, forgets it.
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
    if (this.phase === "choosing") {
      if (this.age < SETTLE) return false;
      this.enter("closed");
      return true;
    }
    if (this.trial) return this.begin(seed);
    this.garland.ask();
    this.enter("choosing");
    return true;
  }

  /**
   * Slime landed on the lantern of this subject (an index in `SUBJECTS`): its next lesson starts,
   * with `seed`. The first time only, the level is asked before that; a subject opened for the
   * first time starts at the level another one already has.
   */
  choose(index: number, seed?: number): boolean {
    const subject = SUBJECTS[index]?.key;
    if (!this.choosing || !subject) return false;
    this.garland.pick(index);
    this.subject = subject;
    if (this.notebook.level === null) {
      const known = SUBJECTS.map(({ key }) => this.notebooks[key].level).find((level) => level !== null);
      if (known === undefined || known === null) {
        this.sprouts.ask();
        this.enter("asking");
        return true;
      }
      this.notebook.choose(known);
      this.keep();
    }
    return this.begin(seed);
  }

  /**
   * Slime of this colour landed on a mushroom of the level: the level is chosen and kept, for the
   * subject that was chosen and for every subject that has none yet, and the lesson starts.
   */
  pick(index: number, color: Color, seed?: number): boolean {
    if (this.phase !== "asking" || !this.sprouts.asking || (index !== 0 && index !== 1)) return false;
    this.sprouts.pick(index, color);
    this.chosen = CHOSEN;
    for (const { key } of SUBJECTS) {
      if (key !== this.subject && this.notebooks[key].level !== null) continue;
      this.notebooks[key].choose(index);
      this.keep(key);
    }
    return this.begin(seed);
  }

  private begin(seed?: number): boolean {
    const rule = this.trial ?? this.notebook.next;
    if (!rule || !this.lesson.start(rule, seed, { open: this.open, apart: this.apart })) return false;
    this.subject = rule.subject;
    this.signs.show(rule.meaning);
    this.right = this.ended = this.star = null;
    this.lit = [];
    this.starred = this.leaving = 0;
    this.enter("lesson");
    return true;
  }

  /** A blob can answer the marmot of this burrow. */
  hittable(burrow: number): boolean {
    return this.playing && this.lesson.hittable(burrow);
  }

  /**
   * Slime of this colour (an index in the palette) met the marmot of this burrow. The right one:
   * its placard takes the colour on its rim and goes up on the slab, and the sky remembers whether
   * it took one throw or more: `star` is the star that lit, if one did. Null when it answers nothing.
   */
  answer(burrow: number, color: number): Reply | null {
    if (!this.playing) return null;
    const reply = this.lesson.answer(burrow, color);
    if (reply) this.leaving = 0;
    this.star = null;
    if (reply?.right) {
      const rim = POT_COLORS[reply.card.answer];
      this.right = { card: reply.card, color: rim };
      this.lit.push(rim);
      this.placards.show(burrow, reply.card.face, reply.card.text, rim);
      const rule = this.lesson.rule;
      const outcome = this.lesson.done[this.lesson.done.length - 1];
      // A trial lesson leaves the sky as it was.
      if (rule && outcome && !this.trial) {
        this.star = this.stars.answer(rule.id, reply.card.key, outcome.wrong === 0);
        this.keepSky();
        this.showSky();
        if (this.star) {
          this.starred++;
          this.sky.light(this.star.rule, this.star.unit);
        }
      }
    }
    return reply;
  }

  /** A blob was thrown, at anything. */
  threw(): void {
    if (this.playing) this.lesson.threw();
  }

  /** A night starts: the question or the end of a lesson that the slab was showing gives way to it. */
  close(): void {
    if (!this.playing) this.enter("closed");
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
    // A trial lesson leaves the notebook and the sky as they were.
    const moved = this.trial ? 0 : this.notebooks[summary.rule.subject].finish(summary);
    if (!this.trial) {
      this.keep(summary.rule.subject);
      if (!summary.short && summary.answered >= summary.cards) {
        this.stars.finish(summary.rule.id);
        this.keepSky();
      }
    }
    this.ended = { ...summary, moved, stars: this.starred };
    // A lesson left before its first answer has nothing to show.
    this.enter(summary.answered > 0 ? "summary" : "closed");
  }

  /**
   * Time passing for what is seen, once the marmots have moved. `away` is true for the whole of a
   * night: the lantern goes down with the stones. `feet` gives the height of a marmot's feet now.
   * `dawn` is how far the dawn has come, 0 to 1: the sky of what is known pales with it.
   */
  draw(dt: number, away: boolean, feet: (burrow: number) => number, dawn = 0): void {
    const held = (this.phase === "lesson" && this.leaving <= 0) || this.phase === "asking" || this.phase === "choosing";
    this.lantern.update(dt, away, away ? 0 : held ? 2 : 1);
    this.garland.update(dt, this.phase === "choosing" && !away);
    this.sprouts.update(dt, this.phase === "asking" || this.chosen > 0);
    this.signs.update(dt, this.playing, this.lesson.pulse);
    this.placards.update(this.pupils?.marmots ?? null, feet);
    this.sky.update(dt, dawn);
  }

  /** What each pot means, as the slab writes it. */
  private pots(rule: Rule, size: number): SlateLine {
    return { pots: rule.meaning, names: POT_NAMES, colors: POT_COLORS, size };
  }

  /** The slab while the class has it, or null: the clearing then writes what it has to say. */
  board(): Blackboard | null {
    const rule = this.lesson.rule;
    if (this.phase === "choosing") {
      return {
        down: false,
        // Two lines at the top of the slab: the four lanterns hang in front of the rest of it.
        lines: [
          { text: CLASS_NAME, size: 124, color: LIME, hand: "title" },
          { text: "Lance sur une lanterne", size: 70, color: CYAN },
          { space: 418 },
        ],
      };
    }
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
    if (this.phase === "choosing") return [[CLASS_NAME, 84, LIME], ["Quelle matière ? Lance sur une lanterne", 54, CYAN]];
    if (this.phase === "asking") return [[CLASS_NAME, 84, LIME], ["Petit ou grand ? Lance sur un champignon", 54, CYAN]];
    if (this.phase === "lesson" && this.lesson.rule) {
      const { rule } = this.lesson;
      if (this.leaving > 0) return [["Fermer la classe ?", 84, LIME], ["Encore une slime sur la lanterne", 54, CYAN]];
      const subject = SUBJECTS.find((one) => one.key === rule.subject)?.word ?? rule.subject;
      return [[`${CLASS_NAME} · ${subject} · ${LEVELS[rule.level].ages}`, 44, SOFT], [rule.title, 104, LIME]];
    }
    if (this.phase === "summary" && this.ended) {
      return [[this.ended.short ? "La classe s’arrête là" : "Bravo ! La leçon est finie", 84, LIME], ["La lanterne rouvre la classe · le gong ouvre la nuit", 46, SOFT]];
    }
    return undefined;
  }

  /** What the page tells a parent, out of the headset (recap.ts). */
  recap(): ParentRecap {
    return parentRecap(SUBJECTS, RULES, this.stars.recap());
  }

  /** For tests and for reading a session back. */
  state() {
    const { lesson, notebook, lantern, garland, sprouts, signs, ended } = this;
    const rule = this.phase === "lesson" || this.phase === "summary" ? lesson.rule : null;
    return {
      phase: this.phase,
      /** The subject last chosen (maths until another is), then what its notebook says: the level kept on this device (0 the small ones, 1 the big ones, null before it is chosen), the notebook as it is kept, and the rule of the next lesson. */
      subject: this.subject,
      level: notebook.level,
      kept: notebook.write(),
      next: (this.trial ?? notebook.next)?.id ?? null,
      /** The same for each subject, whatever was chosen last. */
      subjects: Object.fromEntries(SUBJECTS.map(({ key }) => [key, { level: this.notebooks[key].level, next: this.notebooks[key].next?.id ?? null, kept: this.notebooks[key].write() }])),
      /** The rule being taught or just taught: its name, its subject, its question, what each pot means. */
      rule: rule?.id ?? null,
      taught: rule?.subject ?? null,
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
      /** The four lanterns of the subjects: how far out of the hill, whether slime on one is an answer, the one chosen, their subjects from the left and the middle of each face. */
      garland: {
        out: garland.out,
        asking: this.choosing,
        picked: garland.picked,
        subjects: SUBJECTS.map((subject) => subject.key),
        centres: garland.lanterns.map((one) => one.face.centre.toArray()),
        radius: garland.lanterns[0].radius,
      },
      /** The two mushrooms of the level: how far out, whether slime on one is an answer, the one chosen, and the middle of each. */
      sprouts: { grown: sprouts.grown, asking: sprouts.asking && this.phase === "asking", picked: sprouts.picked, centres: [0, 1].map((index) => sprouts.ball(index).centre.toArray()) },
      /** The signs behind the pots: how far up, what they say, and the pots whose light beats. */
      signs: { raised: signs.raised, words: signs.words, beating: signs.beating },
      /** The placards that show on the hill. */
      placards: this.placards.state(),
      /** The sky of what is known: stars on and stars in all, whether it is kept on this device, the star the last answer lit, and what is drawn of it. */
      sky: { lit: this.stars.lit(), room: this.stars.room(), kept: this.skyKept, star: this.star, drawn: this.sky.state() },
      /** The trial board of the pictures, when the address asks for it: how many it shows, in how many rows. */
      pictures: this.pictures && { shown: this.pictures.shown, rows: this.pictures.rows },
      /** How the last lesson ended: no mark, what was sorted into each pot and how readily, and the stars it lit. */
      ended: ended && {
        rule: ended.rule.id,
        answered: ended.answered,
        cards: ended.cards,
        first: ended.first,
        second: ended.second,
        helped: ended.helped,
        short: ended.short,
        moved: ended.moved,
        stars: ended.stars,
        sorted: ended.sorted.map((heap) => heap.map((card) => card.text)),
      },
    };
  }
}
