/**
 * Slime lab: what the night says to the player. A banner above the slab (how to start, which round
 * is being played with its countdown, its time and the glows so far, how a round went and what the
 * gong starts next, the night's result) and the points that float up from a hit marmot. Drawn on
 * canvases, redrawn only when the words change. On the game's page it also says the game's name,
 * which night of the season is played and which one the gong starts (`Welcome`).
 */
import { CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from "three";
import type { Night } from "./night";
import type { MarmotRound } from "./round";

const WIDTH = 1024;
const HEIGHT = 256;
const FONT = 'system-ui, "Segoe UI", sans-serif';
const LIME = "#b6ff3d";
const CYAN = "#3df5e0";
const SOFT = "#b9c4ee";
const GOLD = "#ffd76a";
const WHITE = new Color("#ffffff");
/** Seconds a "+20" stays in the air. */
const POP_LIFE = 1.1;

interface Pop {
  readonly sprite: Sprite;
  readonly from: Vector3;
  age: number;
}

/** What the game's page adds to the banner (clearing.ts). The lab's banner has none of it. */
export interface Welcome {
  /** The game's name. */
  readonly title: string;
  /** The night of the season being played or just played, and the one the gong starts: 1 for the first night, 0 for none yet. */
  readonly night: number;
  readonly next: number;
  /** True when the night the gong starts has been played before. */
  readonly again: boolean;
  /** True while a marmot waits to be hit, the round's time standing still: the first night's tutorial. */
  readonly waiting: boolean;
  /** True when the one that waits is the Doyenne, at the end of her night (round.ts, `farewell`). */
  readonly doyenne?: boolean;
  /**
   * The banner's lines while the night class has it (school.ts), as [text, size, colour]: they are
   * said in the place of everything else. Absent outside the class.
   */
  readonly said?: readonly (readonly [string, number, string])[];
}

const plural = (count: number, word: string): string => `${count} ${word}${count > 1 ? "s" : ""}`;
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export class Scoreboard {
  readonly group = new Group();
  private readonly canvas = document.createElement("canvas");
  private readonly texture: CanvasTexture;
  private readonly pops: Pop[] = [];
  private readonly labels = new Map<number, CanvasTexture>();
  private said = "";
  private next = 0;
  /** The banner's words, one line per line: for tests and for reading a session back. */
  text = "";

  /** `centre` is the middle of the banner, turned toward `eye`. */
  constructor(centre: Vector3, eye: Vector3) {
    this.group.name = "Scoreboard";
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    const banner = new Mesh(new PlaneGeometry(2.6, 0.65), new MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    banner.position.copy(centre);
    banner.lookAt(eye);
    this.group.add(banner);
    for (let index = 0; index < 6; index++) {
      const sprite = new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false }));
      sprite.visible = false;
      sprite.renderOrder = 5;
      this.group.add(sprite);
      this.pops.push({ sprite, from: new Vector3(), age: POP_LIFE });
    }
  }

  /**
   * What the banner says for this moment of the night, as a list of [text, size, colour] lines.
   * `record` is the best night on this device, in glows; `fresh` says this night has just beaten it.
   * `welcome` is given by the game's page only.
   */
  static words(round: MarmotRound, night: Night, record: number, fresh: boolean, welcome?: Welcome): [string, number, string][] {
    const rounds = night.stages.length;
    if (welcome?.said) return welcome.said.map(([text, size, color]) => [text, size, color]);
    if (night.phase === "round") {
      const stage: [string, number, string] = [`${welcome ? `Nuit ${welcome.night} · manche` : "Manche"} ${night.stage + 1} sur ${rounds} · ${night.current.name}`, 50, SOFT];
      if (round.phase === "countdown") return [stage, [String(Math.max(1, Math.ceil(round.left))), 150, LIME]];
      // The first marmot of the first night waits: the clock is not running, so it is not shown.
      if (welcome?.waiting) return [stage, [welcome.doyenne ? "Lance de la slime sur la Doyenne" : "Lance de la slime sur la marmotte", 96, welcome.doyenne ? GOLD : LIME]];
      const left = Math.ceil(round.left);
      const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      // The glows of the night so far, this round's included.
      return [stage, [`${clock}   ·   ${plural(night.glows + round.score, "lueur")}`, 120, left <= 5 ? "#ffb13d" : CYAN]];
    }
    if (night.phase === "pause") {
      const last = night.played[night.played.length - 1];
      const sum = night.played.length > 1 ? ` · ${plural(night.glows, "lueur")} cette nuit` : "";
      return [
        [`${capital(night.current.name)} : ${plural(last.score, "lueur")}`, 76, LIME],
        [`${plural(last.hits, "marmotte")} sur ${last.hits + last.escaped}${sum}`, 46, SOFT],
        [`Lance sur le gong : manche ${night.stage + 2}, ${night.next?.name}`, 46, CYAN],
      ];
    }
    if (night.phase === "dawn") {
      const gong = welcome && `le gong ${welcome.again ? "rejoue" : "ouvre"} la nuit ${welcome.next}`;
      return [
        [`${night.short ? "La nuit s’achève :" : "L’aube !"} ${plural(night.glows, "lueur")}`, 80, LIME],
        [`${plural(night.moons, "lune")} sur ${night.tuning.moons.length} · ${plural(night.hits, "marmotte")} sur ${night.out}`, 48, CYAN],
        gong
          ? [fresh ? `Nouveau record ! ${capital(gong)}` : `${record > 0 ? `Record ${plural(record, "lueur")} · ${gong}` : capital(gong)}`, 46, SOFT]
          : [fresh ? "Nouveau record ! Encore une nuit ?" : `${record > 0 ? `Record ${plural(record, "lueur")} · encore` : "Encore"} une nuit ?`, 46, SOFT],
      ];
    }
    // The game's page says its name, and sends the player to the gong: nothing else is asked.
    if (welcome) return [[welcome.title, 84, LIME], ["Lance sur le gong pour veiller", 54, CYAN]];
    return [
      ["Lance de la slime sur le gong doré", 64, LIME],
      [`Une nuit : ${rounds} manches de ${night.stages[0].tuning.seconds} s${record > 0 ? ` · record ${plural(record, "lueur")}` : ""}`, 50, SOFT],
    ];
  }

  /** Redraw the banner if what it says has changed. */
  show(round: MarmotRound, night: Night, record: number, fresh: boolean, welcome?: Welcome): void {
    const lines = Scoreboard.words(round, night, record, fresh, welcome);
    const said = lines.map(([text, , color]) => text + color).join("\n");
    if (said === this.said) return;
    this.said = said;
    this.text = lines.map(([text]) => text).join("\n");
    const context = this.canvas.getContext("2d")!;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "rgba(8, 12, 34, 0.74)";
    context.beginPath();
    context.roundRect(0, 0, WIDTH, HEIGHT, 44);
    context.fill();
    context.textAlign = "center";
    context.textBaseline = "middle";
    const total = lines.reduce((sum, [, size]) => sum + size * 1.12, 0);
    let top = (HEIGHT - total) / 2;
    for (const [text, size, color] of lines) {
      let fitted = size;
      // A long line shrinks rather than running off the banner.
      do context.font = `700 ${fitted}px ${FONT}`;
      while (context.measureText(text).width > WIDTH - 90 && (fitted -= 4) > 20);
      context.fillStyle = color;
      context.fillText(text, WIDTH / 2, top + size * 0.58);
      top += size * 1.12;
    }
    this.texture.needsUpdate = true;
  }

  private label(points: number): CanvasTexture {
    let texture = this.labels.get(points);
    if (!texture) {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 128;
      const context = canvas.getContext("2d")!;
      context.font = `800 100px ${FONT}`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.lineWidth = 12;
      context.lineJoin = "round";
      context.strokeStyle = "rgba(4, 6, 20, 0.85)";
      context.strokeText(`+${points}`, 128, 68);
      context.fillStyle = "#ffffff";
      context.fillText(`+${points}`, 128, 68);
      texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      this.labels.set(points, texture);
    }
    return texture;
  }

  /** Points rising from where a marmot was hit, in the colour of the slime. */
  pop(point: Vector3, points: number, color: Color): void {
    const pop = this.pops[this.next];
    this.next = (this.next + 1) % this.pops.length;
    pop.from.copy(point);
    pop.age = 0;
    pop.sprite.material.map = this.label(points);
    pop.sprite.material.color.copy(color).lerp(WHITE, 0.35);
    pop.sprite.material.needsUpdate = true;
    pop.sprite.visible = true;
  }

  update(dt: number): void {
    for (const pop of this.pops) {
      if (!pop.sprite.visible) continue;
      pop.age += dt;
      const share = pop.age / POP_LIFE;
      if (share >= 1) {
        pop.sprite.visible = false;
        continue;
      }
      const size = 0.62 * Math.min(1, 0.5 + share * 5);
      pop.sprite.position.copy(pop.from);
      pop.sprite.position.y += 0.35 + 0.65 * (1 - (1 - share) ** 2);
      pop.sprite.scale.set(size, size / 2, 1);
      pop.sprite.material.opacity = 1 - share ** 3;
    }
  }

  /** Points in the air right now: for tests. */
  get floating(): number {
    return this.pops.reduce((count, pop) => count + Number(pop.sprite.visible), 0);
  }
}
