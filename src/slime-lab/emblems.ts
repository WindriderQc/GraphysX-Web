/**
 * Slime et Marmottes: the seven nights' emblems. One small drawing a night, for who cannot read its
 * name: a marmot and a drop of slime, two marmots, waves of mist, curls of wind, a marmot peeking
 * over the edge of its burrow, three drops of three colours, a crowned marmot. The moon stones
 * carry them (stones.ts) and the slab shows the one of the night that comes (writing.ts).
 *
 * Drawn by the page with a canvas pen, like the lanterns of the class: no emoji, so that nothing
 * depends on the headset's font.
 */
import type { TraitKind } from "./traits";

/** How an emblem is drawn: lit by the moon, faint on a stone that sleeps, or in the gong's gold. */
export type EmblemTone = "lit" | "faint" | "gold";

const INK: Record<EmblemTone, string> = { lit: "#eef2ff", faint: "rgba(122, 138, 205, 0.34)", gold: "#ffd76a" };
const DARK = "rgba(5, 8, 26, 0.9)";
/** The three pots' colours, as shaders.ts has them: the emblem of the night of colours is made of them. */
const DROPS = ["#b6ff3d", "#ff4fd8", "#3df5e0"] as const;

/** A marmot's head seen from the front: a round head, two ears, two eyes. `r` is the head's radius. */
function head(context: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string, eyes = true): void {
  context.fillStyle = ink;
  context.beginPath();
  context.arc(x, y, r, 0, Math.PI * 2);
  for (const side of [-1, 1]) {
    context.moveTo(x + side * r * 0.66 + r * 0.34, y - r * 0.78);
    context.arc(x + side * r * 0.66, y - r * 0.78, r * 0.34, 0, Math.PI * 2);
  }
  context.fill();
  if (!eyes) return;
  context.fillStyle = DARK;
  context.beginPath();
  for (const side of [-1, 1]) {
    context.moveTo(x + side * r * 0.36 + r * 0.15, y - r * 0.12);
    context.arc(x + side * r * 0.36, y - r * 0.12, r * 0.15, 0, Math.PI * 2);
  }
  context.fill();
}

/** A drop of slime, its point up. `r` is the radius of its round end. */
function drop(context: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string): void {
  context.fillStyle = ink;
  context.beginPath();
  context.moveTo(x, y - r * 2.1);
  context.bezierCurveTo(x + r * 0.5, y - r * 1.2, x + r, y - r * 0.6, x + r, y);
  context.arc(x, y, r, 0, Math.PI);
  context.bezierCurveTo(x - r, y - r * 0.6, x - r * 0.5, y - r * 1.2, x, y - r * 2.1);
  context.fill();
}

/**
 * The emblem of a night, in a circle of radius `r` round `x`, `y`. On a faint one the colours of
 * the night of colours are left out: a stone that sleeps shows no colour.
 */
export function drawEmblem(context: CanvasRenderingContext2D, kind: TraitKind, x: number, y: number, r: number, tone: EmblemTone = "lit"): void {
  const ink = INK[tone];
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = ink;
  context.lineWidth = Math.max(2, r * 0.17);
  if (kind === "first") {
    // The marmot that waits, and the slime coming to it.
    head(context, x - r * 0.18, y + r * 0.22, r * 0.58, ink);
    drop(context, x + r * 0.62, y - r * 0.34, r * 0.2, tone === "faint" ? ink : DROPS[0]);
  } else if (kind === "twins") {
    head(context, x - r * 0.47, y + r * 0.14, r * 0.43, ink);
    head(context, x + r * 0.47, y + r * 0.14, r * 0.43, ink);
  } else if (kind === "mist") {
    // Three waves, the middle one the longest.
    [[-0.5, 0.62], [0, 0.92], [0.5, 0.62]].forEach(([at, half], line) => {
      const wide = r * half;
      const top = y + r * at;
      context.beginPath();
      context.moveTo(x - wide, top);
      for (let step = 1; step <= 16; step++) context.lineTo(x - wide + (2 * wide * step) / 16, top + Math.sin((step / 16) * Math.PI * 3 + line) * r * 0.1);
      context.stroke();
    });
  } else if (kind === "wind") {
    // Two lines of air that end in a curl, one over the other.
    for (const [top, reach, turn] of [[-0.3, 0.38, -1], [0.34, 0.12, 1]] as const) {
      const curl = r * 0.24;
      const end = x + r * reach;
      const line = y + r * top;
      context.beginPath();
      context.moveTo(x - r * 0.88, line);
      context.lineTo(end, line);
      context.arc(end, line + turn * curl, curl, -turn * Math.PI * 0.5, turn * Math.PI * 0.85, turn < 0);
      context.stroke();
    }
  } else if (kind === "shy") {
    // The edge of a burrow, and the top of a head over it.
    const edge = y + r * 0.34;
    context.save();
    context.beginPath();
    context.rect(x - r, y - r, r * 2, edge - (y - r));
    context.clip();
    head(context, x, y + r * 0.42, r * 0.6, ink, false);
    context.fillStyle = DARK;
    context.beginPath();
    for (const side of [-1, 1]) {
      context.moveTo(x + side * r * 0.22 + r * 0.1, y + r * 0.1);
      context.arc(x + side * r * 0.22, y + r * 0.1, r * 0.1, 0, Math.PI * 2);
    }
    context.fill();
    context.restore();
    context.beginPath();
    context.moveTo(x - r * 0.9, edge);
    context.lineTo(x + r * 0.9, edge);
    context.stroke();
  } else if (kind === "wish") {
    const spots: readonly (readonly [number, number])[] = [[-0.52, 0.5], [0, -0.1], [0.52, 0.5]];
    spots.forEach(([dx, dy], pot) => drop(context, x + r * dx, y + r * dy, r * 0.27, tone === "faint" ? ink : DROPS[pot]));
  } else {
    // The Doyenne: a marmot under a crown of three points.
    head(context, x, y + r * 0.3, r * 0.52, ink);
    context.fillStyle = ink;
    context.beginPath();
    const base = y - r * 0.5;
    const tip = y - r * 0.98;
    context.moveTo(x - r * 0.42, base);
    context.lineTo(x - r * 0.46, tip + r * 0.1);
    context.lineTo(x - r * 0.2, base - r * 0.2);
    context.lineTo(x, tip);
    context.lineTo(x + r * 0.2, base - r * 0.2);
    context.lineTo(x + r * 0.46, tip + r * 0.1);
    context.lineTo(x + r * 0.42, base);
    context.closePath();
    context.fill();
  }
  context.restore();
}
