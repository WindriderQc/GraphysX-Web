/**
 * Slime et Marmottes: the clearing, which is what the game's page adds to the lab's hill. Nothing
 * here is a menu: everything that can be chosen is a thing slime is thrown at. The slab carries
 * the game's name and its season, then what to do or how the night went (writing.ts); seven moon
 * stones at its foot show the season's nights and the moons each has earned, and slime on one
 * plays its night again (stones.ts); the gong starts the next night. Which night that is, which
 * stones answer and what a night leaves are the season's rules (season.ts).
 *
 * The season is read from this device when the page opens and written back at every dawn: this
 * file is the only one to touch the browser's storage for it. main.ts says when a night starts and
 * ends and lets time pass.
 */
import type { Scene, Vector3 } from "three";
import type { Night } from "./night";
import type { MarmotRound } from "./round";
import type { Welcome } from "./scoreboard";
import { SEASON_NAME, Season, TITLE, nightSetup } from "./season";
import { Stones, type StoneFace } from "./stones";
import { SlateWriting, type SlateLine } from "./writing";

const LIME = "#b6ff3d";
const CYAN = "#3df5e0";
const SOFT = "#b9c4ee";
const MOONLIT = "#eef2ff";

const plural = (count: number, word: string): string => `${count} ${word}${count > 1 ? "s" : ""}`;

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
  /** How the last night played since the page opened ended, until another one starts. */
  private ended: { moons: number; first: boolean; better: boolean } | null = null;
  private readonly key: string;

  /** `key` is where the season is kept on this device. */
  constructor(scene: Scene, key: string) {
    this.key = key;
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(key);
    } catch {
      // A browser that keeps nothing still plays: the season lasts as long as the page.
    }
    this.season = Season.read(stored);
    this.stones.show(this.season);
    scene.add(this.stones.group, this.writing.mesh);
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

  /** The setup of round `stage` of the night being played: the plain night's, and what this night adds. */
  setup<Plain extends { readonly tuning: object }>(stage: number, plain: Plain): Plain {
    return nightSetup(this.night, stage, plain);
  }

  /** The night being played reached its dawn with this many moons: its stone keeps its best, and the device the season. */
  dawn(moons: number): void {
    if (this.night < 0) return;
    this.ended = { moons, ...this.season.finish(this.night, moons) };
    this.stones.show(this.season);
    try {
      window.localStorage.setItem(this.key, this.season.write());
    } catch {
      // Not kept: the season lasts as long as the page.
    }
  }

  /** What the banner needs of the game (scoreboard.ts). */
  welcome(round: MarmotRound): Welcome {
    return { title: TITLE, night: this.night + 1, next: this.season.next + 1, again: this.season.played(this.season.next), waiting: round.waiting };
  }

  /** What the slab says at this moment of the night. */
  private lines(night: Night): SlateLine[] {
    const { season } = this;
    const nights = season.best.length;
    const head: SlateLine[] = [{ text: TITLE, size: 136, color: LIME, hand: "title" }, { text: SEASON_NAME, size: 86, color: MOONLIT, hand: "season" }, { rule: true }];
    const gong = `Le gong ${season.played(season.next) ? "rejoue" : "ouvre"} la nuit ${season.next + 1}`;
    if (night.phase === "pause") {
      return [
        ...head,
        { text: `Nuit ${this.night + 1} sur ${nights} · manche ${night.stage + 2} sur ${night.stages.length} : ${night.next?.name}`, size: 60, color: CYAN },
        { text: "Lance sur le gong pour continuer", size: 48, color: SOFT },
      ];
    }
    if (night.phase === "dawn" && this.ended) {
      const { moons, first, better } = this.ended;
      const kept = season.best[this.night];
      const told = better ? " · mieux qu’avant !" : !first && kept > moons ? ` · sa pierre garde ${plural(kept, "lune")}` : "";
      return [
        ...head,
        { moons, size: 112 },
        { text: `Nuit ${this.night + 1} : ${plural(moons, "lune")} sur ${season.tuning.moons}${told}`, size: 64, color: LIME },
        { text: `${plural(night.glows, "lueur")} · ${plural(night.hits, "marmotte")} sur ${night.out}`, size: 46, color: SOFT },
        { text: season.complete ? `Les sept nuits sont veillées · ${gong.toLowerCase()}` : `${gong} · une pierre de lune rejoue sa nuit`, size: 46, color: CYAN },
      ];
    }
    if (season.complete) {
      return [
        ...head,
        { text: `Les sept nuits sont veillées : ${plural(season.moons, "lune")} sur ${season.room}`, size: 58, color: CYAN },
        { text: `${gong} · une pierre de lune rejoue la sienne`, size: 46, color: SOFT },
      ];
    }
    if (season.count === 0) {
      return [
        ...head,
        { text: "Lance de la slime sur le gong doré", size: 62, color: CYAN },
        { text: `La première des ${nights} nuits commence`, size: 48, color: SOFT },
      ];
    }
    return [
      ...head,
      { text: `Lance sur le gong : nuit ${season.next + 1} sur ${nights}`, size: 62, color: CYAN },
      { text: `${plural(season.moons, "lune")} sur ${season.room} · une pierre de lune rejoue sa nuit`, size: 46, color: SOFT },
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
