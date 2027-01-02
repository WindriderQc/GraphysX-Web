/**
 * Slime et Marmottes: what is written on the slab. The game's name and its season, then what to do
 * next, or how the night went. Drawn on a canvas, redrawn only when the words change, and laid a
 * hair in front of the slate, under the slime: the slab stays a thing to paint, and what is thrown
 * at it covers the words. It fades while a round is played, so that nothing is read behind the
 * marmots. Unlit, like everything that glows here: no light is added to the scene.
 *
 * In the night class the slab is the blackboard (school.ts): what each pot means, the placard
 * that was just answered, a light for each placard of the lesson, and at the end the placards
 * sorted into their two pots.
 */
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { drawEmblem } from "./emblems";
import { WALL, wallFrame } from "./field";
import { PLACARD_RATIO, paintPlacard, type PlacardFace } from "./placard";
import { drawSocket } from "./stones";
import type { TraitKind } from "./traits";

/** A placard as the slab shows it: what it carries, and the same in plain words. */
export interface Shown {
  readonly face: PlacardFace;
  readonly text: string;
}

/**
 * One line of the slab, from the top: words, a night's three moons with so many lit, or a thin
 * rule. The class adds: what the two pots mean, each in its pot's colour and on its pot's side,
 * the colour's name over it; a
 * placard with a word beside it, rimmed in a colour; a row of small lights, the first ones lit; the
 * placards of a lesson in two heaps, one a pot; and empty room, in the canvas's pixels, which
 * pushes what is written above it up the slab.
 */
export type SlateLine =
  | { readonly text: string; readonly size: number; readonly color: string; readonly hand?: "title" | "season" }
  | { readonly moons: number; readonly size: number }
  /** What a night of the season has of its own: its emblem (emblems.ts), then its words. */
  | { readonly emblem: TraitKind; readonly text: string; readonly size: number; readonly color: string }
  | { readonly rule: true }
  | { readonly pots: readonly [string, string]; readonly names: readonly [string, string]; readonly colors: readonly [string, string]; readonly size: number }
  | { readonly placard: Shown; readonly caption: string; readonly color: string; readonly height: number }
  | { readonly lights: number; readonly lit: readonly string[]; readonly size: number }
  | { readonly heaps: readonly [readonly Shown[], readonly Shown[]]; readonly colors: readonly [string, string]; readonly height: number }
  | { readonly space: number };

/** As wide as the headset draws the slab from the bench (about 46 degrees), and no wider. */
const WIDTH = 1408;
const HEIGHT = Math.round((WIDTH * WALL.height) / WALL.width);
/** The words keep to the top of the slab: the moon stones stand in front of its foot. */
const TOP = 0.05;
const BOTTOM = 0.74;
const FONT = 'system-ui, "Segoe UI", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
/** Seconds the writing takes to fade or to come back. */
const FADE = 0.6;
const MOONS = 3;
/** How big a pot's name is written over what the pot means, against it. */
const NAME = 0.62;
/** Placards across one heap of a lesson's end, and the room left between two of them, pixels. */
const HEAP = { across: 4, gap: 12, width: 620 } as const;

function tall(line: SlateLine): number {
  if ("rule" in line) return 34;
  if ("space" in line) return line.space;
  if ("moons" in line) return line.size * 1.3;
  if ("emblem" in line) return line.size * 1.6;
  if ("pots" in line) return line.size * (1 + NAME) * 1.2;
  if ("placard" in line) return line.height + 28;
  if ("lights" in line) return line.size * 1.4;
  if ("heaps" in line) return line.height + 16;
  return line.size * 1.24;
}

/** The line as the page's state gives it, or null for a line that says nothing. */
function told(line: SlateLine): string | null {
  if ("rule" in line || "space" in line) return null;
  if ("moons" in line) return `[${line.moons} lune${line.moons > 1 ? "s" : ""} sur ${MOONS}]`;
  if ("pots" in line) return line.pots.map((words, pot) => `${line.names[pot]} : ${words}`).join(" · ");
  if ("placard" in line) return `[${line.placard.text} : ${line.caption}]`;
  if ("lights" in line) return `[${line.lit.length} sur ${line.lights}]`;
  if ("heaps" in line) return `[${line.heaps.map((heap) => heap.map((shown) => shown.text).join(", ")).join(" | ")}]`;
  return line.text;
}

export class SlateWriting {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /**
   * The words as they are written, one line per line; a row of moons reads "[2 lunes sur 3]", a
   * placard "[42 : pair]", a row of lights "[7 sur 12]", two heaps "[2, 8 | 3, 7]". For tests and
   * for reading a session back.
   */
  text = "";
  /** How much of the writing shows, 0 to 1. */
  shown = 1;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: CanvasTexture;
  private said = "";

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    const frame = wallFrame();
    this.mesh = new Mesh(new PlaneGeometry(WALL.width, WALL.height), new MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    this.mesh.name = "SlateWriting";
    // In front of the slate by less than the slime is (6 mm), and drawn before it.
    this.mesh.position.set(frame.centre[0] + frame.normal[0] * 0.003, frame.centre[1] + frame.normal[1] * 0.003, frame.centre[2] + frame.normal[2] * 0.003);
    this.mesh.rotation.x = -WALL.tilt;
    this.mesh.renderOrder = 0.2;
  }

  /** Write these lines, if they are not the ones already there. */
  show(lines: readonly SlateLine[]): void {
    const said = JSON.stringify(lines);
    if (said === this.said) return;
    this.said = said;
    this.text = lines.flatMap((line) => told(line) ?? []).join("\n");
    const context = this.canvas.getContext("2d")!;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    context.textAlign = "center";
    context.textBaseline = "middle";
    const total = lines.reduce((sum, line) => sum + tall(line), 0);
    let top = HEIGHT * TOP + Math.max(0, (HEIGHT * (BOTTOM - TOP) - total) / 2);
    for (const line of lines) {
      const height = tall(line);
      const middle = top + height / 2;
      top += height;
      if ("space" in line) continue;
      if ("rule" in line) {
        // A thin line that fades at both ends, a small moon in its middle.
        const fade = context.createLinearGradient(WIDTH * 0.28, 0, WIDTH * 0.72, 0);
        fade.addColorStop(0, "rgba(185, 196, 238, 0)");
        fade.addColorStop(0.5, "rgba(185, 196, 238, 0.55)");
        fade.addColorStop(1, "rgba(185, 196, 238, 0)");
        context.fillStyle = fade;
        context.fillRect(WIDTH * 0.28, middle - 1.5, WIDTH * 0.44, 3);
        continue;
      }
      if ("moons" in line) {
        const radius = line.size * 0.42;
        for (let phase = 0; phase < MOONS; phase++) drawSocket(context, phase, WIDTH / 2 + (phase - 1) * line.size * 1.3, middle, radius, line.moons > phase);
        continue;
      }
      if ("emblem" in line) {
        // The night's emblem in a dark round, then its words: the two centred together.
        const round = line.size * 0.7;
        let fitted = line.size;
        do context.font = `650 ${fitted}px ${FONT}`;
        while (context.measureText(line.text).width > WIDTH - 190 - round * 2 && (fitted -= 4) > 24);
        const words = context.measureText(line.text).width;
        const left = (WIDTH - (round * 2 + 26 + words)) / 2;
        context.fillStyle = "rgba(5, 8, 26, 0.55)";
        context.beginPath();
        context.arc(left + round, middle, round, 0, Math.PI * 2);
        context.fill();
        drawEmblem(context, line.emblem, left + round, middle, round * 0.8);
        context.textAlign = "left";
        this.glow(context, line.text, left + round * 2 + 26, middle, line.color, 16);
        context.textAlign = "center";
        continue;
      }
      if ("pots" in line) {
        this.pots(context, line, middle);
        continue;
      }
      if ("placard" in line) {
        // The placard as its marmot held it, and beside it the word of the pot that answered it.
        const wide = line.height / PLACARD_RATIO;
        const size = line.height * 0.42;
        context.font = `800 ${size}px ${FONT}`;
        const words = context.measureText(line.caption).width;
        const left = (WIDTH - (wide + 44 + words)) / 2;
        this.board(context, line.placard.face, left, middle - line.height / 2, wide, line.color);
        context.textAlign = "left";
        this.glow(context, line.caption, left + wide + 44, middle, line.color, 18);
        context.textAlign = "center";
        continue;
      }
      if ("lights" in line) {
        const pitch = line.size * 1.25;
        for (let light = 0; light < line.lights; light++) {
          const x = WIDTH / 2 + (light - (line.lights - 1) / 2) * pitch;
          const color = line.lit[light];
          context.beginPath();
          context.arc(x, middle, line.size * (color ? 0.4 : 0.3), 0, Math.PI * 2);
          if (color) {
            context.fillStyle = color;
            context.shadowColor = color;
            context.shadowBlur = 18;
            context.fill();
            context.shadowBlur = 0;
          } else {
            context.strokeStyle = "rgba(185, 196, 238, 0.5)";
            context.lineWidth = 3;
            context.stroke();
          }
        }
        continue;
      }
      if ("heaps" in line) {
        this.heaps(context, line, middle - line.height / 2);
        continue;
      }
      let fitted = line.size;
      const font = (size: number): string => (line.hand === "season" ? `italic 600 ${size}px ${SERIF}` : `${line.hand === "title" ? 800 : 650} ${size}px ${FONT}`);
      // A long line shrinks rather than running off the slab.
      do context.font = font(fitted);
      while (context.measureText(line.text).width > WIDTH - 150 && (fitted -= 4) > 24);
      this.glow(context, line.text, WIDTH / 2, middle, line.color, line.hand === "title" ? 30 : 16);
    }
    this.texture.needsUpdate = true;
  }

  /** Written in light: a halo of its own colour, then the letters themselves, crisp. */
  private glow(context: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, blur: number): void {
    context.fillStyle = color;
    context.shadowColor = color;
    context.shadowBlur = blur;
    context.globalAlpha = 0.55;
    context.fillText(text, x, y);
    context.shadowBlur = 0;
    context.globalAlpha = 1;
    context.fillText(text, x, y);
  }

  /**
   * What each pot means: the left pot's words in the left half, the right pot's in the right half,
   * each in its pot's colour, the colour's name smaller over it.
   */
  private pots(context: CanvasRenderingContext2D, line: Extract<SlateLine, { pots: unknown }>, middle: number): void {
    const room = WIDTH / 2 - 120;
    let fitted = line.size;
    do context.font = `750 ${fitted}px ${FONT}`;
    while (Math.max(...line.pots.map((words) => context.measureText(words).width)) > room && (fitted -= 4) > 24);
    const high = line.size * (1 + NAME) * 1.2;
    const name = middle - high / 2 + line.size * NAME * 0.62;
    const words = middle + high / 2 - line.size * 0.6;
    line.pots.forEach((meaning, pot) => {
      const x = WIDTH * (pot ? 0.73 : 0.27);
      context.font = `650 ${Math.round(line.size * NAME)}px ${FONT}`;
      context.globalAlpha = 0.8;
      context.fillStyle = line.colors[pot];
      context.fillText(line.names[pot], x, name);
      context.globalAlpha = 1;
      context.font = `750 ${fitted}px ${FONT}`;
      this.glow(context, meaning, x, words, line.colors[pot], 16);
    });
    // A faint line between the two halves, as between the two pots.
    context.fillStyle = "rgba(185, 196, 238, 0.35)";
    context.fillRect(WIDTH / 2 - 1.5, middle - high * 0.36, 3, high * 0.72);
  }

  /** One placard, its top left corner at `left`, `top`. */
  private board(context: CanvasRenderingContext2D, face: PlacardFace, left: number, top: number, wide: number, edge: string): void {
    context.save();
    context.translate(left, top);
    paintPlacard(context, face, wide, edge);
    context.restore();
  }

  /** The placards of a lesson in two heaps, the left pot's on the left: the rule, as the throws sorted it. */
  private heaps(context: CanvasRenderingContext2D, line: Extract<SlateLine, { heaps: unknown }>, top: number): void {
    const rows = Math.max(1, ...line.heaps.map((heap) => Math.ceil(heap.length / HEAP.across)));
    const high = Math.min((line.height - (rows - 1) * HEAP.gap) / rows, ((HEAP.width - (HEAP.across - 1) * HEAP.gap) / HEAP.across) * PLACARD_RATIO);
    const wide = high / PLACARD_RATIO;
    line.heaps.forEach((heap, pot) => {
      const centre = WIDTH * (pot ? 0.74 : 0.26);
      heap.forEach((shown, index) => {
        const row = Math.floor(index / HEAP.across);
        const inRow = Math.min(HEAP.across, heap.length - row * HEAP.across);
        const left = centre + (index % HEAP.across - inRow / 2) * (wide + HEAP.gap) + HEAP.gap / 2;
        this.board(context, shown.face, left, top + row * (high + HEAP.gap), wide, line.colors[pot]);
      });
    });
  }

  /** Time passing: the writing fades out while `hidden`, and comes back after. */
  update(dt: number, hidden: boolean): void {
    this.shown = Math.min(1, Math.max(0, this.shown + (hidden ? -dt : dt) / FADE));
    this.mesh.material.opacity = this.shown * this.shown * (3 - 2 * this.shown);
    this.mesh.visible = this.shown > 0.001;
  }
}
