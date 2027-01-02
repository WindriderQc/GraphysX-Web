/**
 * Slime et Marmottes: what is written on the slab. The game's name and its season, then what to do
 * next, or how the night went. Drawn on a canvas, redrawn only when the words change, and laid a
 * hair in front of the slate, under the slime: the slab stays a thing to paint, and what is thrown
 * at it covers the words. It fades while a round is played, so that nothing is read behind the
 * marmots. Unlit, like everything that glows here: no light is added to the scene.
 */
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { WALL, wallFrame } from "./field";
import { drawSocket } from "./stones";

/** One line of the slab, from the top: words, a night's three moons with so many lit, or a thin rule. */
export type SlateLine =
  | { readonly text: string; readonly size: number; readonly color: string; readonly hand?: "title" | "season" }
  | { readonly moons: number; readonly size: number }
  | { readonly rule: true };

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

const tall = (line: SlateLine): number => ("rule" in line ? 34 : "moons" in line ? line.size * 1.3 : line.size * 1.24);

export class SlateWriting {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** The words as they are written, one line per line; a row of moons reads "[2 lunes sur 3]". For tests and for reading a session back. */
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
    this.text = lines.flatMap((line) => ("rule" in line ? [] : ["moons" in line ? `[${line.moons} lune${line.moons > 1 ? "s" : ""} sur ${MOONS}]` : line.text])).join("\n");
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
      let fitted = line.size;
      const font = (size: number): string => (line.hand === "season" ? `italic 600 ${size}px ${SERIF}` : `${line.hand === "title" ? 800 : 650} ${size}px ${FONT}`);
      // A long line shrinks rather than running off the slab.
      do context.font = font(fitted);
      while (context.measureText(line.text).width > WIDTH - 150 && (fitted -= 4) > 24);
      // Written in light: a halo of its own colour, then the letters themselves, crisp.
      context.fillStyle = line.color;
      context.shadowColor = line.color;
      context.shadowBlur = line.hand === "title" ? 30 : 16;
      context.globalAlpha = 0.55;
      context.fillText(line.text, WIDTH / 2, middle);
      context.shadowBlur = 0;
      context.globalAlpha = 1;
      context.fillText(line.text, WIDTH / 2, middle);
    }
    this.texture.needsUpdate = true;
  }

  /** Time passing: the writing fades out while `hidden`, and comes back after. */
  update(dt: number, hidden: boolean): void {
    this.shown = Math.min(1, Math.max(0, this.shown + (hidden ? -dt : dt) / FADE));
    this.mesh.material.opacity = this.shown * this.shown * (3 - 2 * this.shown);
    this.mesh.visible = this.shown > 0.001;
  }
}
