/**
 * Slime et Marmottes: a lesson of the night class, where the colour is the answer. Each pot means
 * something ("Vert : pair · Rose : impair"); a young marmot comes out holding a placard, and the
 * answer is the colour of the slime it is given. One lesson is one rule and twelve placards. There
 * is no clock: a marmot waits, goes back down if nobody answers and brings its placard back a
 * little later. A wrong colour takes nothing away: the marmot shakes its head and waits again, and
 * after the second wrong colour the right pot is shown.
 *
 * This file holds the rules (those of maths are made by the code; those of sciences, English and
 * French are read from the lists of lists.ts), deals a lesson's placards, says which marmot is out
 * with which placard and what a colour thrown at it means, and keeps what the device remembers: the
 * level, and which rule comes next.
 *
 * Pure and import-free, like round.ts and night.ts (Node tests load it directly): no drawing, no
 * sound, no clock of its own, no storage. Every choice comes from one seeded generator, so a lesson
 * can be replayed exactly. placard.ts draws a placard; the page keeps the notebook on the device.
 */

/** 0: five to seven years old. 1: eight to ten. */
export type Level = 0 | 1;
export const LEVELS = [
  { name: "petit", ages: "5 à 7 ans" },
  { name: "grand", ages: "8 à 10 ans" },
] as const;

/** The four subjects of the night class, in the order their lanterns hang. `word` is how the banner names one. */
export type Subject = "maths" | "sciences" | "anglais" | "francais";
export const SUBJECTS: readonly { readonly key: Subject; readonly name: string; readonly word: string }[] = [
  { key: "maths", name: "Maths", word: "maths" },
  { key: "sciences", name: "Sciences", word: "sciences" },
  { key: "anglais", name: "Anglais", word: "anglais" },
  { key: "francais", name: "Français", word: "français" },
];

/** An answer is a pot: 0 the lime one on the left, 1 the magenta one on the right (field.ts, POTS). */
export type Answer = 0 | 1;
/** What the two pots' colours are called on the slate. */
export const POT_NAMES = ["Vert", "Rose"] as const;

/** What a placard shows. placard.ts draws each kind. */
export type Face =
  | { readonly kind: "number"; readonly value: number }
  /** Dots to count. */
  | { readonly kind: "dots"; readonly count: number }
  /** A sum or a product with the result it claims, right or wrong: "6 × 7 = 42". */
  | { readonly kind: "operation"; readonly a: number; readonly sign: "+" | "×"; readonly b: number; readonly shown: number }
  | { readonly kind: "fraction"; readonly top: number; readonly bottom: number }
  /** A word alone, on one line or cut in two. */
  | { readonly kind: "word"; readonly lines: readonly string[] }
  /** A picture, which is one emoji, with its word under it. */
  | { readonly kind: "picture"; readonly emoji: string; readonly lines: readonly string[] }
  /** Two words the placard says go together, right or wrong: "black" over "= noir". */
  | { readonly kind: "pair"; readonly top: string; readonly bottom: string };

export interface Card {
  readonly face: Face;
  /** The pot whose slime is the right answer. */
  readonly answer: Answer;
  /** The placard in plain words, for the page's state and for tests: "6 × 7 = 42", "3/4", "•••". */
  readonly text: string;
  /** What the placard is about, whatever it claims: "6 × 7". A lesson shows a stem once if it can. */
  readonly stem: string;
  /** What the sky and the parent's page know the placard by, within its rule: its text in maths, its list's key otherwise. */
  readonly key: string;
}

export interface Rule {
  readonly id: string;
  readonly subject: Subject;
  readonly level: Level;
  /** The question, as the slate asks it. */
  readonly title: string;
  /** What each pot means, in the pots' order: the sign above each pot says it. */
  readonly meaning: readonly [string, string];
  /** Every placard the rule can show, by the pot that answers it. */
  readonly cards: readonly [readonly Card[], readonly Card[]];
}

// ---------------------------------------------------------------- the rules of maths

const numberCard = (value: number, answer: Answer): Card => ({ face: { kind: "number", value }, answer, text: String(value), stem: String(value), key: String(value) });
const dotsCard = (count: number, answer: Answer): Card => ({ face: { kind: "dots", count }, answer, text: "•".repeat(count), stem: `${count} points`, key: "•".repeat(count) });
const fractionCard = (top: number, bottom: number, answer: Answer): Card => ({ face: { kind: "fraction", top, bottom }, answer, text: `${top}/${bottom}`, stem: `${top}/${bottom}`, key: `${top}/${bottom}` });
function operationCard(a: number, sign: "+" | "×", b: number, shown: number): Card {
  const right = sign === "+" ? a + b : a * b;
  const text = `${a} ${sign} ${b} = ${shown}`;
  return { face: { kind: "operation", a, sign, b, shown }, answer: shown === right ? 0 : 1, text, stem: `${a} ${sign} ${b}`, key: text };
}
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const sides = (cards: readonly Card[]): [Card[], Card[]] => [cards.filter((card) => card.answer === 0), cards.filter((card) => card.answer === 1)];

/**
 * Sums up to 10, each with the right result and with wrong ones a child could believe: one or two
 * off, never above 10, never as small as one of the two numbers added.
 */
function additions(): Card[] {
  const cards: Card[] = [];
  for (let a = 1; a <= 9; a++) {
    for (let b = 1; a + b <= 10; b++) {
      const sum = a + b;
      cards.push(operationCard(a, "+", b, sum));
      for (const shown of [sum - 2, sum - 1, sum + 1, sum + 2]) if (shown > Math.max(a, b) && shown <= 10) cards.push(operationCard(a, "+", b, shown));
    }
  }
  return cards;
}

/**
 * The tables from 2 to 9, each product with the right result and with believable wrong ones: the
 * result of a neighbour in either table (6 × 7 = 48), one off, or ten off for the bigger products
 * (6 × 7 = 52). Never a result as small as one of the two numbers multiplied.
 */
function multiplications(): Card[] {
  const cards: Card[] = [];
  for (let a = 2; a <= 9; a++) {
    for (let b = 2; b <= 9; b++) {
      const product = a * b;
      cards.push(operationCard(a, "×", b, product));
      const wrong = [a * (b - 1), a * (b + 1), (a - 1) * b, (a + 1) * b, product - 1, product + 1, ...(product >= 20 ? [product - 10, product + 10] : [])];
      for (const shown of new Set(wrong)) if (shown !== product && shown > Math.max(a, b)) cards.push(operationCard(a, "×", b, shown));
    }
  }
  return cards;
}

/** Fractions with everyday bottoms, below 1 and never worth a half. */
function fractions(): Card[] {
  const cards: Card[] = [];
  for (const bottom of [3, 4, 5, 6, 8, 10]) {
    for (let top = 1; top < bottom; top++) if (top * 2 !== bottom) cards.push(fractionCard(top, bottom, top * 2 < bottom ? 0 : 1));
  }
  return cards;
}

/**
 * The first rules of maths (docs/SLIME_GAME_DESIGN.md, "Premières règles"), in the order lessons
 * play them at each level. No placard has two answers: 5 itself is never shown against 5, nor a
 * fraction worth a half against a half. Green is "smaller", "true", "even", "yes".
 */
export const MATHS: readonly Rule[] = [
  {
    id: "points-5", subject: "maths", level: 0, title: "Plus petit ou plus grand que 5 ?", meaning: ["plus petit que 5", "plus grand que 5"],
    cards: [range(1, 4).map((count) => dotsCard(count, 0)), range(6, 9).map((count) => dotsCard(count, 1))],
  },
  {
    id: "chiffres-5", subject: "maths", level: 0, title: "Plus petit ou plus grand que 5 ?", meaning: ["plus petit que 5", "plus grand que 5"],
    cards: [range(0, 4).map((value) => numberCard(value, 0)), range(6, 10).map((value) => numberCard(value, 1))],
  },
  { id: "addition-10", subject: "maths", level: 0, title: "Vrai ou faux ?", meaning: ["vrai", "faux"], cards: sides(additions()) },
  {
    id: "pair-impair", subject: "maths", level: 1, title: "Pair ou impair ?", meaning: ["pair", "impair"],
    cards: sides(range(1, 100).map((value) => numberCard(value, value % 2 === 0 ? 0 : 1))),
  },
  { id: "multiplication", subject: "maths", level: 1, title: "Vrai ou faux ?", meaning: ["vrai", "faux"], cards: sides(multiplications()) },
  {
    id: "multiple-3", subject: "maths", level: 1, title: "Multiple de 3 ?", meaning: ["oui", "non"],
    cards: sides(range(3, 60).map((value) => numberCard(value, value % 3 === 0 ? 0 : 1))),
  },
  { id: "demi", subject: "maths", level: 1, title: "Plus petit ou plus grand que ½ ?", meaning: ["plus petit que ½", "plus grand que ½"], cards: sides(fractions()) },
];

// ---------------------------------------------------------------- the rules read from lists

/** A placard of a list, as lists.ts writes it down. */
export interface ListItem {
  readonly key: string;
  readonly answer: Answer;
  readonly emoji?: string;
  readonly word: string;
  readonly second?: string;
}

/** A rule written down as a list (lists.ts). This file imports nothing: the page hands the lists over. */
export interface ListSource {
  readonly key: string;
  readonly subject: string;
  readonly level: Level;
  readonly title: string;
  readonly meaning: readonly [string, string];
  /** What its placards show: a picture and its word, a word alone, or two words. */
  readonly show: "image" | "word" | "pair";
  readonly entries: readonly [readonly ListItem[], readonly ListItem[]];
}

/**
 * The rules of the lists, as lessons play them: one rule a list, in the lists' order, each placard
 * with its face and its plain words ("🐱 chat", "chien", "black = noir"). `lines` cuts a word that
 * is too long for one line of a placard (lists.ts, `listLines`). A list of a subject the class does
 * not teach is left out. A word is a placard's stem: a lesson shows a word once if it can, whatever
 * picture or translation it is set against.
 */
export function listRules(lists: readonly ListSource[], lines: (word: string) => readonly string[] = (word) => [word]): Rule[] {
  const card = (list: ListSource, item: ListItem): Card => {
    const face: Face =
      list.show === "pair"
        ? { kind: "pair", top: item.word, bottom: item.second ?? "" }
        : list.show === "image"
          ? { kind: "picture", emoji: item.emoji ?? "", lines: lines(item.word) }
          : { kind: "word", lines: lines(item.word) };
    const text = list.show === "pair" ? `${item.word} = ${item.second ?? ""}` : list.show === "image" ? `${item.emoji ?? ""} ${item.word}` : item.word;
    return { face, answer: item.answer, text, stem: item.word, key: item.key };
  };
  return lists.flatMap((list): Rule[] => {
    const subject = SUBJECTS.find((one) => one.key === list.subject)?.key;
    if (!subject) return [];
    return [{
      id: list.key, subject, level: list.level, title: list.title, meaning: list.meaning,
      cards: [list.entries[0].map((item) => card(list, item)), list.entries[1].map((item) => card(list, item))],
    }];
  });
}

/** The rules of one subject, in the order lessons play them. */
export const subjectRules = (subject: Subject, rules: readonly Rule[]): Rule[] => rules.filter((rule) => rule.subject === subject);

/** The rules of one level, in the order lessons play them. */
export const rulesFor = (level: Level, rules: readonly Rule[] = MATHS): Rule[] => rules.filter((rule) => rule.level === level);

/** The line that says what each pot means: "Vert : pair · Rose : impair". */
export const potsLine = (rule: Rule): string => `${POT_NAMES[0]} : ${rule.meaning[0]} · ${POT_NAMES[1]} : ${rule.meaning[1]}`;

// ---------------------------------------------------------------- dealing a lesson

/** Small seeded generator (mulberry32), as in round.ts: the same seed gives the same lesson. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const mixed = [...items];
  for (let index = mixed.length - 1; index > 0; index--) {
    const other = Math.min(index, Math.floor(random() * (index + 1)));
    [mixed[index], mixed[other]] = [mixed[other], mixed[index]];
  }
  return mixed;
}

/** Never the same pot more than three times running, nor the same placard twice in a row. */
function fair(order: readonly Card[]): boolean {
  for (let index = 1; index < order.length; index++) {
    if (order[index].text === order[index - 1].text) return false;
    if (index >= 3 && order.slice(index - 3, index + 1).every((card) => card.answer === order[index].answer)) return false;
  }
  return true;
}

function deal(rule: Rule, random: () => number, count: number): Card[] {
  const picked: Card[] = [];
  const shown = new Map<string, number>();
  for (const answer of [0, 1] as const) {
    // Half the placards for each pot; an odd lesson gives the extra one to the first.
    const wanted = answer === 0 ? Math.ceil(count / 2) : Math.floor(count / 2);
    let pool = shuffled(rule.cards[answer], random);
    for (let taken = 0; taken < wanted && pool.length; taken++) {
      // What this lesson has shown least: a small rule comes round again only once it has all been seen.
      let best = 0;
      for (let index = 1; index < pool.length; index++) if ((shown.get(pool[index].stem) ?? 0) < (shown.get(pool[best].stem) ?? 0)) best = index;
      const [card] = pool.splice(best, 1);
      picked.push(card);
      shown.set(card.stem, (shown.get(card.stem) ?? 0) + 1);
      if (!pool.length) pool = shuffled(rule.cards[answer], random);
    }
  }
  let order = shuffled(picked, random);
  for (let attempt = 0; attempt < 400 && !fair(order); attempt++) order = shuffled(picked, random);
  return order;
}

/**
 * The placards of one lesson, in the order they come: `count` of them, half for each pot, mixed so
 * that throwing one colour all the time is wrong half the time and never right four times running.
 */
export function dealLesson(rule: Rule, seed?: number, count: number = LESSON[rule.level].cards): Card[] {
  return deal(rule, seed === undefined ? Math.random : seeded(seed), count);
}

// ---------------------------------------------------------------- where a lesson is played

/**
 * The burrows a lesson uses: the near ones and the side ones, where a placard can be read (2.6 m
 * to 4.9 m on the lab's hill), never the far row. Rows are read from what a burrow is worth, as
 * night.ts reads its rounds: the two cheapest rows.
 */
export function classBurrows(burrows: readonly { readonly points: number }[]): number[] {
  const rows = [...new Set(burrows.map((burrow) => burrow.points))].sort((a, b) => a - b).slice(0, 2);
  return burrows.flatMap((burrow, index) => (rows.includes(burrow.points) ? [index] : []));
}

/**
 * Pairs of burrows that stand too close together in the player's sight for two placards: within
 * `degrees` of each other, seen from where the player stands. Two marmots never wait at such a pair
 * at the same time, so a near placard never hides a side one.
 */
export function sightPairs(burrows: readonly { readonly x: number; readonly z: number }[], open: readonly number[], degrees = 12): [number, number][] {
  const bearing = (burrow: number): number => (Math.atan2(burrows[burrow].x, -burrows[burrow].z) * 180) / Math.PI;
  const pairs: [number, number][] = [];
  for (const one of open) for (const other of open) if (one < other && Math.abs(bearing(one) - bearing(other)) < degrees) pairs.push([one, other]);
  return pairs;
}

// ---------------------------------------------------------------- a lesson

export interface LessonTuning {
  /** Placards in a lesson. */
  cards: number;
  /** Seconds before the first marmot comes out: the rule is read first. */
  intro: number;
  /** Seconds a marmot waits, fully out, for its answer. A wrong colour starts the wait again. */
  wait: number;
  /** Seconds to come out and to go back down. */
  rise: number;
  sink: number;
  /** Seconds it shakes its head after a wrong colour, and celebrates after the right one. */
  no: number;
  cheer: number;
  /** Pause before the next marmot, seconds. */
  gap: number;
  /** Placards answered after which two marmots may wait together; one at a time before that. */
  pair: number;
  /** Wrong colours on a placard after which the right pot is shown. */
  hint: number;
  /** Placards that pass before one that was missed, or left unanswered, comes back. */
  back: number;
  /** A lesson this long without a single throw ends where it is, seconds. */
  quiet: number;
}

const SHARED = { cards: 12, intro: 3, rise: 0.3, sink: 0.35, no: 0.9, cheer: 1.5, gap: 1.1, hint: 2, back: 2, quiet: 60 };
/**
 * By level. The waits are the design's (about 6 s for the small ones, 4 s for the big ones); how
 * soon two marmots wait together is a proposal. All of it is to settle in the headset.
 */
export const LESSON: readonly [LessonTuning, LessonTuning] = [
  { ...SHARED, wait: 6, pair: 6 },
  { ...SHARED, wait: 4, pair: 4 },
];

/** What one lesson may change: the burrows it uses, the pairs it keeps apart, any of the settings. */
export interface LessonSetup {
  /** Burrows marmots come out of, by index; all of them when absent (`classBurrows` gives the lab's). */
  readonly open?: readonly number[];
  /** Pairs of burrows that never hold two placards at the same time (`sightPairs`). */
  readonly apart?: readonly (readonly [number, number])[];
  readonly tuning?: Partial<LessonTuning>;
}

export type LessonPhase = "idle" | "playing" | "over";
/** The words of round.ts, so that marmots.ts draws a pupil as it draws any marmot. "stunned" is the moment after the right answer. */
export type PupilPhase = "hidden" | "rising" | "out" | "sinking" | "stunned";

/** A young marmot of the class, at its burrow. */
export interface Pupil {
  phase: PupilPhase;
  /** How far out of its burrow, 0 to 1. */
  out: number;
  /** Seconds left to wait for an answer, or left celebrating. */
  timer: number;
  /** Never golden: la Doyenne does not sit in her own class. Kept so a pupil draws as a marmot does. */
  golden: boolean;
  /** The placard it holds, or null when it is in its burrow. */
  card: Card | null;
  /** Wrong colours it has been given since it came out. */
  wrong: number;
  /** Seconds left of its head shake. */
  no: number;
}

/** A placard that has been answered. */
export interface Outcome {
  readonly card: Card;
  /** Wrong colours it was given before the right one, over every time it came out. */
  readonly wrong: number;
  /** True for a placard that came back because it had been missed earlier in the lesson. */
  readonly again: boolean;
}

/** What a colour thrown at a marmot meant. */
export interface Reply {
  readonly right: boolean;
  readonly card: Card;
  /** Wrong colours this placard has been given since its marmot came out, this one included. */
  readonly wrong: number;
  /** The pot to show after too many wrong colours, or null. */
  readonly hint: Answer | null;
}

export type LessonEvent =
  | { type: "pop"; burrow: number; card: Card }
  /** A marmot went back down with nobody answering: its placard comes back a little later. */
  | { type: "leave"; burrow: number; card: Card }
  /** Twelve placards answered, or, `short`, a lesson that was left before that. */
  | { type: "end"; short: boolean };

/** How a lesson went, without a mark: what was sorted, and how readily. */
export interface Summary {
  readonly rule: Rule;
  /** Placards answered, and how many the lesson has. */
  readonly answered: number;
  readonly cards: number;
  /** Answered with the right colour at once, at the second throw, and only after the pot was shown. */
  readonly first: number;
  readonly second: number;
  readonly helped: number;
  /** True for a lesson left before its last placard. */
  readonly short: boolean;
  /** The placards answered, sorted by pot: the rule, as the child's own throws wrote it. */
  readonly sorted: readonly [readonly Card[], readonly Card[]];
}

interface Entry {
  readonly card: Card;
  readonly again: boolean;
  wrong: number;
}

export class Lesson {
  phase: LessonPhase = "idle";
  /** The rule being taught, or the last one taught. */
  rule: Rule | null = null;
  tuning: LessonTuning = LESSON[0];
  /** Burrows marmots come out of in this lesson, by index. */
  open: readonly number[];
  readonly marmots: Pupil[];
  /** Placards answered so far, in order. */
  readonly done: Outcome[] = [];
  /** Times a marmot went back down with its placard unanswered. */
  unanswered = 0;
  /** Seconds gone by since the last throw. */
  quiet = 0;
  /** True for a lesson left before its last placard. */
  short = false;
  private queue: Entry[] = [];
  private readonly held: (Entry | null)[];
  private apart: readonly (readonly [number, number])[] = [];
  private random: () => number = Math.random;
  private wait = 0;
  private last = -1;
  private leaving = false;

  /** `burrows` is how many the hill has; a lesson's setup says which of them it uses. */
  constructor(burrows: number) {
    this.open = range(0, burrows - 1);
    this.marmots = this.open.map(() => ({ phase: "hidden" as PupilPhase, out: 0, timer: 0, golden: false, card: null, wrong: 0, no: 0 }));
    this.held = this.open.map(() => null);
  }

  /** Begin a lesson on this rule. Refused while one is being played. The settings are the rule's level's. */
  start(rule: Rule, seed?: number, setup: LessonSetup = {}): boolean {
    if (this.phase === "playing") return false;
    this.random = seed === undefined ? Math.random : seeded(seed);
    this.rule = rule;
    this.tuning = { ...LESSON[rule.level], ...setup.tuning };
    const asked = setup.open;
    this.open = this.marmots.flatMap((_, burrow) => (!asked || asked.includes(burrow) ? [burrow] : []));
    this.apart = setup.apart ?? [];
    this.queue = deal(rule, this.random, this.tuning.cards).map((card) => ({ card, again: false, wrong: 0 }));
    this.done.length = 0;
    this.unanswered = this.quiet = 0;
    this.short = this.leaving = false;
    this.wait = this.tuning.intro;
    this.last = -1;
    this.marmots.forEach((pupil, burrow) => {
      pupil.phase = "hidden";
      pupil.out = pupil.timer = pupil.wrong = pupil.no = 0;
      pupil.card = this.held[burrow] = null;
    });
    this.phase = "playing";
    return true;
  }

  /** Placards not yet shown, in the order they will come: for tests and for reading a lesson back. */
  get ahead(): readonly Card[] {
    return this.queue.map((entry) => entry.card);
  }

  /** Share of the lesson already answered, 0 to 1. */
  get progress(): number {
    return this.tuning.cards > 0 ? Math.min(1, this.done.length / this.tuning.cards) : 0;
  }

  /** Marmots out of their burrow, whatever they are doing there. */
  get out(): number {
    return this.marmots.reduce((count, pupil) => count + Number(pupil.phase !== "hidden"), 0);
  }

  /** The pots to show: true for a pot that answers a placard given too many wrong colours. */
  get pulse(): [boolean, boolean] {
    const pots: [boolean, boolean] = [false, false];
    if (this.phase !== "playing") return pots;
    for (const pupil of this.marmots) {
      if (pupil.card && pupil.phase !== "hidden" && pupil.phase !== "stunned" && pupil.wrong >= this.tuning.hint) pots[pupil.card.answer] = true;
    }
    return pots;
  }

  /** A blob can only answer a marmot that holds a placard and is at least half out. */
  hittable(burrow: number): boolean {
    const pupil = this.marmots[burrow];
    if (this.phase !== "playing" || !pupil?.card) return false;
    return pupil.phase === "out" || ((pupil.phase === "rising" || pupil.phase === "sinking") && pupil.out >= 0.5);
  }

  /**
   * Slime of this colour (an index in the palette) met this marmot. The right pot's: its placard is
   * answered. The other pot's: nothing is lost, it shakes its head and waits again, as long as it
   * did the first time. Null when there is nothing to answer, or for slime that comes from neither
   * pot: that colour means nothing here.
   */
  answer(burrow: number, color: number): Reply | null {
    if (!this.hittable(burrow) || (color !== 0 && color !== 1)) return null;
    const pupil = this.marmots[burrow];
    const entry = this.held[burrow]!;
    const card = entry.card;
    this.quiet = 0;
    if (color !== card.answer) {
      pupil.wrong++;
      entry.wrong++;
      pupil.no = this.tuning.no;
      pupil.timer = this.tuning.wait;
      // One that was on its way down comes back up for the second try.
      if (pupil.phase === "sinking") pupil.phase = "rising";
      return { right: false, card, wrong: pupil.wrong, hint: pupil.wrong >= this.tuning.hint ? card.answer : null };
    }
    pupil.phase = "stunned";
    pupil.timer = this.tuning.cheer;
    pupil.no = 0;
    this.held[burrow] = null;
    this.done.push({ card, wrong: entry.wrong, again: entry.again });
    // A placard that was missed comes back sooner, once, in the place of one not shown yet: the
    // lesson stays twelve placards long. Too late in the lesson for that, it does not come back.
    if (entry.wrong > 0 && !entry.again) {
      let spare = -1;
      this.queue.forEach((waiting, index) => {
        if (!waiting.again) spare = index;
      });
      if (spare >= 0) {
        this.queue.splice(spare, 1);
        this.queue.splice(Math.min(this.tuning.back, this.queue.length), 0, { card, again: true, wrong: 0 });
      }
    }
    return { right: true, card, wrong: pupil.wrong, hint: null };
  }

  /** A blob was thrown, at anything: the player is still there. */
  threw(): void {
    this.quiet = 0;
  }

  /** Leave the lesson where it is: the marmots go back down, and the next update says it has ended. */
  leave(): boolean {
    if (this.phase !== "playing") return false;
    this.leaving = true;
    return true;
  }

  update(dt: number): LessonEvent[] {
    const events: LessonEvent[] = [];
    if (this.phase === "idle" || dt <= 0) return events;
    if (this.phase === "over") {
      // The lesson is over: whoever is still out finishes going back down.
      this.move(dt, events, false);
      return events;
    }
    this.quiet += dt;
    if (this.leaving || this.quiet >= this.tuning.quiet) {
      this.phase = "over";
      this.short = true;
      for (const pupil of this.marmots) if (pupil.phase !== "hidden" && pupil.phase !== "stunned") pupil.phase = "sinking";
      events.push({ type: "end", short: true });
      return events;
    }
    this.move(dt, events, true);
    if (this.done.length >= this.tuning.cards && this.out === 0) {
      this.phase = "over";
      events.push({ type: "end", short: false });
      return events;
    }
    this.send(dt, events);
    return events;
  }

  private move(dt: number, events: LessonEvent[], playing: boolean): void {
    const { rise, sink, gap, back } = this.tuning;
    this.marmots.forEach((pupil, burrow) => {
      if (pupil.phase === "hidden") return;
      pupil.no = Math.max(0, pupil.no - dt);
      if (pupil.phase === "rising") {
        pupil.out = Math.min(1, pupil.out + dt / rise);
        if (pupil.out >= 1) pupil.phase = "out";
      } else if (pupil.phase === "out") {
        pupil.timer -= dt;
        if (pupil.timer <= 0) pupil.phase = "sinking";
      } else if (pupil.phase === "sinking") {
        pupil.out = Math.max(0, pupil.out - dt / sink);
      } else {
        // Glad where it was answered, then it drops faster than it would have left.
        pupil.timer -= dt;
        if (pupil.timer <= 0) pupil.out = Math.max(0, pupil.out - dt / (sink * 0.6));
      }
      if (pupil.out > 0 || pupil.phase === "rising") return;
      pupil.phase = "hidden";
      pupil.wrong = pupil.no = 0;
      const entry = this.held[burrow];
      const card = pupil.card;
      pupil.card = this.held[burrow] = null;
      if (!playing) return;
      // The next one does not come the instant this one is gone.
      this.wait = Math.max(this.wait, gap);
      if (!entry || !card) return;
      // Nobody answered: nothing is lost, the placard comes back after a few others.
      this.unanswered++;
      this.queue.splice(Math.min(back, this.queue.length), 0, entry);
      events.push({ type: "leave", burrow, card });
    });
  }

  private send(dt: number, events: LessonEvent[]): void {
    const { pair, gap, wait, rise } = this.tuning;
    this.wait -= dt;
    const wanted = this.done.length >= pair ? 2 : 1;
    if (this.wait > 0 || this.out >= wanted || !this.queue.length) return;
    const waiting = this.marmots.flatMap((pupil, burrow) => (pupil.phase === "hidden" ? [] : [burrow]));
    // Not the same placard as the one already out, if another is to come.
    const shown = waiting.map((burrow) => this.marmots[burrow].card?.text);
    let next = this.queue.findIndex((entry) => !shown.includes(entry.card.text));
    if (next < 0) {
      if (waiting.length) return;
      next = 0;
    }
    // Not straight back out of the burrow just used, unless it is the only one; and never beside a
    // marmot whose placard it would hide, or be hidden by.
    const alone = this.open.length === 1;
    const free = this.open.filter((burrow) => {
      if (this.marmots[burrow].phase !== "hidden" || (!alone && burrow === this.last)) return false;
      return !this.apart.some(([one, other]) => (one === burrow && waiting.includes(other)) || (other === burrow && waiting.includes(one)));
    });
    if (!free.length) return;
    const burrow = free[Math.min(free.length - 1, Math.floor(this.random() * free.length))];
    const [entry] = this.queue.splice(next, 1);
    const pupil = this.marmots[burrow];
    pupil.phase = "rising";
    pupil.out = 0;
    pupil.timer = wait * (0.92 + 0.16 * this.random());
    pupil.card = entry.card;
    pupil.wrong = pupil.no = 0;
    this.held[burrow] = entry;
    this.last = burrow;
    this.wait = Math.max(gap, rise);
    events.push({ type: "pop", burrow, card: entry.card });
  }

  /** How the lesson went so far. No mark: what was sorted into each pot, and how readily. */
  get summary(): Summary | null {
    if (!this.rule) return null;
    const { hint } = this.tuning;
    const count = (test: (outcome: Outcome) => boolean): number => this.done.reduce((sum, outcome) => sum + Number(test(outcome)), 0);
    return {
      rule: this.rule,
      answered: this.done.length,
      cards: this.tuning.cards,
      first: count((outcome) => outcome.wrong === 0),
      second: count((outcome) => outcome.wrong > 0 && outcome.wrong < hint),
      helped: count((outcome) => outcome.wrong >= hint),
      short: this.short,
      sorted: sides(this.done.map((outcome) => outcome.card)),
    };
  }
}

// ---------------------------------------------------------------- what the device remembers

/** The format written to the device. A notebook of another version is not read. */
export const NOTEBOOK_VERSION = 1;

/**
 * When the level moves by itself. A proposal, to confirm: a lesson is strong when at most one
 * placard needed a second throw, weak when fewer than half were right at once. Three strong lessons
 * in a row take a small one up; two weak lessons in a row bring a big one back down. Only lessons
 * played to their last placard count.
 */
export const ADJUST = { strong: 11 / 12, weak: 0.5, up: 3, down: 2 } as const;

const whole = (value: unknown, most = Number.MAX_SAFE_INTEGER): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? Math.min(value, most) : 0);

/**
 * A notebook of the class, one per subject and per device (the rules it is given are its
 * subject's): the level chosen the first time, how many lessons were finished at each level (which
 * says the rule that comes next), and how the last ones went.
 */
export class Notebook {
  /** Null until it has been chosen: the page then asks, once. */
  level: Level | null = null;
  /** Lessons played to the end, at each level. */
  readonly finished: [number, number] = [0, 0];
  /** Strong lessons in a row, and weak ones in a row. */
  strong = 0;
  weak = 0;
  private readonly rules: readonly Rule[];

  constructor(rules: readonly Rule[] = MATHS) {
    this.rules = rules;
  }

  /** The level is chosen, or chosen again: what was learnt of the old one's ease is forgotten. */
  choose(level: Level): void {
    this.level = level;
    this.strong = this.weak = 0;
  }

  /** The rule of the next lesson: each level goes through its rules in order, again and again. Null until a level is chosen. */
  get next(): Rule | null {
    if (this.level === null) return null;
    const rules = rulesFor(this.level, this.rules);
    return rules.length ? rules[this.finished[this.level] % rules.length] : null;
  }

  /**
   * A lesson is over. One played to its last placard moves on to the next rule, and may move the
   * level (`ADJUST`): returns 1 when the level went up, -1 when it came down, 0 otherwise. A lesson
   * left before its end changes nothing.
   */
  finish(summary: Summary): -1 | 0 | 1 {
    const level = summary.rule.level;
    if (summary.short || summary.answered < summary.cards || this.level !== level) return 0;
    this.finished[level]++;
    const share = summary.cards > 0 ? summary.first / summary.cards : 0;
    this.strong = share >= ADJUST.strong ? this.strong + 1 : 0;
    this.weak = share < ADJUST.weak ? this.weak + 1 : 0;
    const moved = level === 0 && this.strong >= ADJUST.up ? 1 : level === 1 && this.weak >= ADJUST.down ? -1 : 0;
    if (moved) this.choose((level + moved) as Level);
    return moved;
  }

  /** The notebook as it is kept on the device: a version, the level, and the counts. */
  write(): string {
    return JSON.stringify({ v: NOTEBOOK_VERSION, level: this.level, finished: this.finished, strong: this.strong, weak: this.weak });
  }

  /**
   * Read a stored notebook back. Whatever the device holds, this gives one that can be used:
   * nothing stored, another version or something that is not a notebook is a new notebook, which
   * asks for the level again; a damaged one keeps what can still be read.
   */
  static read(text: string | null | undefined, rules: readonly Rule[] = MATHS): Notebook {
    const notebook = new Notebook(rules);
    if (typeof text !== "string") return notebook;
    let stored: unknown;
    try {
      stored = JSON.parse(text);
    } catch {
      return notebook;
    }
    if (typeof stored !== "object" || stored === null) return notebook;
    const { v, level, finished, strong, weak } = stored as { v?: unknown; level?: unknown; finished?: unknown; strong?: unknown; weak?: unknown };
    if (v !== NOTEBOOK_VERSION) return notebook;
    if (level === 0 || level === 1) notebook.level = level;
    if (Array.isArray(finished)) {
      for (const index of [0, 1] as const) notebook.finished[index] = whole(finished[index]);
    }
    notebook.strong = whole(strong, ADJUST.up - 1);
    notebook.weak = whole(weak, ADJUST.down - 1);
    return notebook;
  }
}
