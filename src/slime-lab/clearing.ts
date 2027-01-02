/**
 * Slime et Marmottes: the clearing, which is what the game's page adds to the lab's hill. Nothing
 * here is a menu: everything that can be chosen is a thing slime is thrown at. The slab carries
 * the game's name and its season, then what to do or how the night went (writing.ts); seven moon
 * stones at its foot show the season's nights and the moons each has earned, and slime on one
 * plays its night again (stones.ts); the gong starts the next night. Which night that is, which
 * stones answer and what a night leaves are the season's rules (season.ts). What each night has of
 * its own is its trait (traits.ts): the slab names the one of the night that comes, each stone
 * carries its emblem, and each round of a night is set up with it.
 *
 * The season is read from this device when the page opens and written back at every dawn: this
 * file is the only one to touch the browser's storage for it. main.ts says when a night starts and
 * ends and lets time pass. A trial night (`?nuit=3` in the address) is played on a season that
 * lasts as long as the page: nothing is read from the device and nothing is written to it.
 */
import type { Scene, Vector3 } from "three";
import type { Night } from "./night";
import type { MarmotRound } from "./round";
import type { Welcome } from "./scoreboard";
import { SEASON_NAME, Season, TITLE, nightSetup } from "./season";
import { Stones, type StoneFace } from "./stones";
import { NIGHTS, traitOf, traitSetup, type Trait, type TraitTuning } from "./traits";
import { SlateWriting, type SlateLine } from "./writing";

const LIME = "#b6ff3d";
const CYAN = "#3df5e0";
const SOFT = "#b9c4ee";
const MOONLIT = "#eef2ff";

const plural = (count: number, word: string): string => `${count} ${word}${count > 1 ? "s" : ""}`;
/** A night's name as it follows other words: "Les jumelles" after a colon is "les jumelles". */
const inLine = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);
/** What a night has of its own, as a line of the slab: its emblem, its name, and what happens in it. */
const told = (trait: Trait, size: number): SlateLine => ({ emblem: trait.kind, text: `${trait.name} : ${trait.note}`, size, color: MOONLIT });

/** The slab as the night class uses it: what it writes there, and whether the stones go down for it. */
export interface Blackboard {
  readonly lines: readonly SlateLine[];
  readonly down: boolean;
}

/**
 * `partie=neuve` in the address puts away everything the game keeps on this device under `prefix`
 * (its season, its hill, its records), once: the setting is then taken off the address and off
 * `params`, so that a reload does not do it again. For trials; never offered on the page. True if
 * it was asked.
 */
export function startAfresh(params: URLSearchParams, prefix: string): boolean {
  if (params.get("partie") !== "neuve") return false;
  try {
    const store = window.localStorage;
    const kept = Array.from({ length: store.length }, (_, index) => store.key(index)).filter((key): key is string => !!key && key.startsWith(`${prefix}.`));
    for (const key of kept) store.removeItem(key);
  } catch {
    // Nothing was kept, so there is nothing to put away.
  }
  params.delete("partie");
  const rest = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
  return true;
}

export class Clearing {
  readonly season: Season;
  readonly stones = new Stones();
  readonly writing = new SlateWriting();
  /** The night of the season being played, or the last one played since the page opened; -1 before any. */
  night = -1;
  /**
   * The night asked for as a trial, 0 being the first, or null for the device's own season. A trial
   * season has every night before that one played, without a moon, so that the gong leads to it;
   * the device's season is neither read nor written.
   */
  readonly trial: number | null;
  /** The nights' settings: the season's, with what the address changed in them. */
  readonly nights: TraitTuning;
  /** How the last night played since the page opened ended, until another one starts. `gift`: it earned the third pot. */
  private ended: { moons: number; first: boolean; better: boolean; gift: boolean } | null = null;
  private readonly key: string;

  /** `key` is where the season is kept on this device; `trial` the night asked for as a trial, if any. */
  constructor(scene: Scene, key: string, trial: number | null = null, nights: TraitTuning = NIGHTS) {
    this.key = key;
    this.trial = trial;
    this.nights = nights;
    if (trial === null) {
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem(key);
      } catch {
        // A browser that keeps nothing still plays: the season lasts as long as the page.
      }
      this.season = Season.read(stored);
    } else {
      this.season = new Season();
      for (let night = 0; night < trial; night++) this.season.finish(night, 0);
    }
    this.stones.show(this.season);
    scene.add(this.stones.group, this.writing.mesh);
  }

  /**
   * True once the first night has been played through: the third pot, cyan, is on the bench
   * (traits.ts, THIRD_COLOR). Nothing more is kept for it than the season itself.
   */
  get third(): boolean {
    return this.season.played(0);
  }

  /** True from the dawn that earned the third pot until another night starts: the pot grows then, and the slab says so. */
  get gifted(): boolean {
    return !!this.ended?.gift;
  }

  /** What the night being played, or last played, has of its own; null before any. */
  get trait(): Trait | null {
    return this.night >= 0 ? traitOf(this.night) : null;
  }

  /** The stones as slime meets them, while they stand. */
  get faces(): readonly StoneFace[] {
    return this.stones.faces;
  }

  /** True if slime on this stone starts its night now: the stones are up, and this one is awake. */
  answers(stone: number): boolean {
    return this.stones.standing && this.season.playable(stone);
  }

  /** Where a throw may be helped toward: the stones that would answer. */
  aims(): Vector3[] {
    return this.stones.standing ? this.stones.faces.filter((_, stone) => this.season.playable(stone)).map((stone) => stone.centre) : [];
  }

  /**
   * A night starts: the one whose stone was struck, or the one the gong leads to. Returns its
   * place in the season.
   */
  begin(chosen?: number): number {
    this.night = chosen !== undefined && this.season.playable(chosen) ? chosen : this.season.next;
    this.ended = null;
    return this.night;
  }

  /**
   * The setup of round `stage` of the night being played, out of `stages`: the plain night's, what
   * the first night adds to its first round (season.ts), and what this night has of its own
   * (traits.ts).
   */
  setup<Plain extends Parameters<typeof traitSetup>[3]>(stage: number, stages: number, plain: Plain): Plain {
    return traitSetup(this.night, stage, stages, nightSetup(this.night, stage, plain), this.nights);
  }

  /**
   * The night being played reached its dawn with this many moons: its stone keeps its best, and the
   * device the season. A trial night is kept nowhere.
   */
  dawn(moons: number): void {
    if (this.night < 0) return;
    const had = this.third;
    this.ended = { moons, ...this.season.finish(this.night, moons), gift: false };
    this.ended.gift = !had && this.third;
    this.stones.show(this.season);
    if (this.trial !== null) return;
    try {
      window.localStorage.setItem(this.key, this.season.write());
    } catch {
      // Not kept: the season lasts as long as the page.
    }
  }

  /** What the banner needs of the game (scoreboard.ts). */
  welcome(round: MarmotRound): Welcome {
    return {
      title: TITLE, night: this.night + 1, next: this.season.next + 1, again: this.season.played(this.season.next), waiting: round.waiting,
      // The one that waits at the end of the seventh night is the Doyenne, and the banner calls her so.
      doyenne: round.waiting && round.marmots.some((marmot) => marmot.bow > 0 && marmot.phase !== "hidden"),
    };
  }

  /** What the slab says at this moment of the night. */
  private lines(night: Night): SlateLine[] {
    const { season } = this;
    const nights = season.best.length;
    const head: SlateLine[] = [{ text: TITLE, size: 136, color: LIME, hand: "title" }, { text: SEASON_NAME, size: 86, color: MOONLIT, hand: "season" }, { rule: true }];
    const gong = `e gong ${season.played(season.next) ? "rejoue" : "ouvre"} la nuit ${season.next + 1}`;
    // The night the gong leads to, and the one being played: each has something of its own.
    const comes = traitOf(season.next);
    const trial = "Nuit d’essai : rien n’est gardé sur cet appareil";
    if (night.phase === "pause") {
      return [
        ...head,
        { text: `Nuit ${this.night + 1} sur ${nights} · manche ${night.stage + 2} sur ${night.stages.length} : ${night.next?.name}`, size: 60, color: CYAN },
        // The first night's own is its first marmot, which has been hit by now: nothing to recall.
        ...(this.night > 0 ? [told(traitOf(this.night), 50)] : []),
        { text: "Lance sur le gong pour continuer", size: 48, color: SOFT },
      ];
    }
    if (night.phase === "dawn" && this.ended) {
      const { moons, first, better, gift } = this.ended;
      const kept = season.best[this.night];
      const said = better ? " · mieux qu’avant !" : !first && kept > moons ? ` · sa pierre garde ${plural(kept, "lune")}` : "";
      const result = `Nuit ${this.night + 1} : ${plural(moons, "lune")} sur ${season.tuning.moons}${said}`;
      const tally = `${plural(night.glows, "lueur")} · ${plural(night.hits, "marmotte")} sur ${night.out}`;
      const next = `${gong} : ${inLine(comes.name)}`;
      // The dawn of the first night played through: the third pot grows on the bench. One line more, each a little smaller.
      if (gift) {
        return [
          ...head,
          { moons, size: 88 },
          { text: result, size: 56, color: LIME },
          { text: tally, size: 42, color: SOFT },
          { text: "Un pot de plus s’allume : la slime bleue !", size: 46, color: CYAN },
          { text: `L${next}`, size: 42, color: CYAN },
        ];
      }
      return [
        ...head,
        { moons, size: 112 },
        { text: result, size: 64, color: LIME },
        { text: tally, size: 46, color: SOFT },
        // The night the gong leads to, with its emblem: what comes next can be seen without reading.
        season.complete ? { text: `Les sept nuits sont veillées · l${gong}`, size: 46, color: CYAN } : { emblem: comes.kind, text: `L${next}`, size: 42, color: CYAN },
      ];
    }
    if (season.complete) {
      return [
        ...head,
        { text: `Les sept nuits sont veillées : ${plural(season.moons, "lune")} sur ${season.room}`, size: 58, color: CYAN },
        told(comes, 50),
        { text: `L${gong} · une pierre de lune rejoue la sienne`, size: 46, color: SOFT },
      ];
    }
    if (season.count === 0) {
      return [
        ...head,
        { text: "Lance de la slime sur le gong doré", size: 62, color: CYAN },
        { text: this.trial === null ? `La première des ${nights} nuits commence` : trial, size: 48, color: SOFT },
      ];
    }
    return [
      ...head,
      { text: `Lance sur le gong : nuit ${season.next + 1} sur ${nights}`, size: 62, color: CYAN },
      told(comes, 52),
      { text: this.trial === null ? `${plural(season.moons, "lune")} sur ${season.room} · une pierre de lune rejoue sa nuit` : trial, size: 46, color: SOFT },
    ];
  }

  /**
   * Time passing. The stones are down in the hill for the whole of a night, its pauses included:
   * a night is not left for another by a stray blob. The writing fades for a round only.
   *
   * `board` is the night class's, while it has the slab (school.ts): its lines are written in the
   * place of the clearing's, and the stones go down for a lesson as they do for a night.
   */
  update(dt: number, night: Night, round: MarmotRound, board?: Blackboard | null): void {
    const clear = round.phase === "countdown" || round.phase === "playing";
    this.stones.update(dt, night.phase === "round" || night.phase === "pause" || !!board?.down);
    // What is written changes while it cannot be read: as a round starts, and once it is over.
    if (!clear) this.writing.show(board ? board.lines : this.lines(night));
    this.writing.update(dt, clear);
  }

  /** For tests and for reading a session back. */
  state() {
    const { season, stones } = this;
    return {
      title: TITLE,
      name: SEASON_NAME,
      /** The best moons of each night; -1 for a night never played. As the device keeps it: `kept`. */
      nights: [...season.best],
      kept: season.write(),
      played: season.count,
      moons: season.moons,
      room: season.room,
      complete: season.complete,
      /** The night the gong starts, and the one being played or last played since the page opened (-1 for none): places in the season, 0 being the first night. */
      next: season.next,
      night: this.night,
      /** What the night being played or last played has of its own, and the night the gong starts: "twins", "mist"… (traits.ts); null before any night. */
      trait: this.trait?.kind ?? null,
      coming: traitOf(season.next).kind,
      /** True once the first night has been played: the third pot is earned. `gifted`: by the dawn the slab still shows. */
      third: this.third,
      gifted: this.gifted,
      /** The night asked for as a trial, 0 being the first, or null: a trial keeps nothing on the device. */
      trial: this.trial,
      /** The stones slime would start a night from, by place; false for all of them while they are down. */
      answers: season.best.map((_, stone) => this.answers(stone)),
      stones: {
        standing: stones.standing,
        tucked: stones.tucked,
        /** The middle of each stone's face, in the world. */
        centres: stones.faces.map((stone) => stone.centre.toArray()),
        /** What the faces show, as last drawn: the next night, then each stone's sign and moons. */
        signs: stones.signs,
      },
      /** What is written on the slab, and how much of it shows, 0 to 1. */
      slate: this.writing.text,
      slateShown: this.writing.shown,
    };
  }
}
