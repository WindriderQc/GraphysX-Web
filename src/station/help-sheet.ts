import { fitLines } from "./text-fit";

/**
 * The one help sheet. 1 January 2027, in the headset: "legend and help should be combined". On the left
 * what the place shows, each line led by the thing itself; on the right what the hands do, drawn.
 */

/** A legend's sign: the thing itself, in its colour. */
export type CardMark = { shape: "dot" | "glow" | "ring" | "dashes" | "line" | "arc" | "box" | "sign"; colour: string; sign?: string };
export type HandSign = "pick" | "turn" | "step" | "fly" | "shift" | "pivot";
export type HelpSheet = { signs: [CardMark, string][]; hands: [HandSign, string][] };
/** Twice the small card's canvas, same shape: its sheet of glass only grows. */
export const SHEET = { width: 1280, height: 800 };
export const SHEET_ROWS = 6;

/** What held pinches do, in the order they are learned. */
export const HANDS: HelpSheet["hands"] = [
  ["pick", "Pincer sans bouger : choisir, et voir la fiche"],
  ["turn", "Une main, objet encadré : tourner autour"],
  ["step", "Une main, rien de choisi : avancer à petits pas"],
  ["fly", "Deux mains vers toi : avancer. Les écarter : approcher"],
  ["shift", "Deux mains ensemble : monter, descendre, de côté"],
  ["pivot", "Deux mains comme un volant : pivoter"],
];

const FONT = "Inter, system-ui, sans-serif";

function paintMark(at: CanvasRenderingContext2D, mark: CardMark): void {
  at.fillStyle = at.strokeStyle = mark.colour;
  at.lineWidth = 5;
  at.beginPath();
  if (mark.shape === "glow") {
    const light = at.createRadialGradient(0, 0, 4, 0, 0, 19);
    light.addColorStop(0, mark.colour);
    light.addColorStop(1, "rgba(0, 0, 0, 0)");
    at.fillStyle = light;
    at.arc(0, 0, 19, 0, Math.PI * 2);
    at.fill();
    at.fillStyle = mark.colour;
    at.beginPath();
  }
  if (mark.shape === "dot" || mark.shape === "glow") { at.arc(0, 0, mark.shape === "dot" ? 11 : 9, 0, Math.PI * 2); at.fill(); }
  else if (mark.shape === "box") at.fillRect(-12, -10, 24, 20);
  else if (mark.shape === "sign") {
    at.font = `700 32px ${FONT}`;
    at.textAlign = "center";
    at.textBaseline = "middle";
    at.fillText(mark.sign ?? "?", 0, 1);
  } else {
    if (mark.shape === "dashes") at.setLineDash([6, 5]);
    if (mark.shape === "line") { at.moveTo(-15, 0); at.lineTo(15, 0); }
    else if (mark.shape === "arc") at.arc(0, 8, 15, Math.PI * 1.1, Math.PI * 1.9);
    else at.arc(0, 0, 11, 0, Math.PI * 2);
    at.stroke();
  }
}

/** A pinching hand seen from the side: the palm, the index and the thumb meeting on a lit point. */
function paintHand(at: CanvasRenderingContext2D, x: number, y: number, side: 1 | -1): void {
  at.save();
  at.translate(x, y);
  at.scale(side, 1);
  at.strokeStyle = at.fillStyle = "#dfe8f7";
  at.lineCap = "round";
  at.lineWidth = 7;
  at.beginPath();
  at.moveTo(20, -2);
  at.quadraticCurveTo(6, -20, -9, -3);
  at.moveTo(20, 10);
  at.quadraticCurveTo(4, 14, -9, 1);
  at.stroke();
  at.beginPath();
  at.ellipse(22, 4, 11, 12, 0, 0, Math.PI * 2);
  at.fill();
  at.lineWidth = 11;
  at.beginPath();
  at.moveTo(26, 8);
  at.lineTo(36, 15);
  at.stroke();
  at.fillStyle = "#3ff4ff";
  at.beginPath();
  at.arc(-11, -1, 6, 0, Math.PI * 2);
  at.fill();
  at.restore();
}
function paintArrow(at: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number): void {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  at.beginPath();
  at.moveTo(fromX, fromY);
  at.lineTo(toX, toY);
  for (const turn of [2.5, -2.5]) { at.moveTo(toX, toY); at.lineTo(toX + 10 * Math.cos(angle + turn), toY + 10 * Math.sin(angle + turn)); }
  at.stroke();
}
function paintCurve(at: CanvasRenderingContext2D, x: number, y: number, radius: number, from: number, to: number): void {
  at.beginPath();
  at.arc(x, y, radius, from, to, to < from);
  at.stroke();
  const way = to < from ? -1 : 1;
  const endX = x + radius * Math.cos(to), endY = y + radius * Math.sin(to), heading = to + way * Math.PI / 2;
  paintArrow(at, endX - Math.cos(heading), endY - Math.sin(heading), endX + 3 * Math.cos(heading), endY + 3 * Math.sin(heading));
}
/** In a box 130 wide and 80 high about the origin. */
function paintHands(at: CanvasRenderingContext2D, sign: HandSign): void {
  at.lineCap = "round";
  at.strokeStyle = "#ffd27a";
  at.lineWidth = 4;
  if (sign === "pick") {
    at.strokeRect(-46, -17, 32, 32);
    paintHand(at, 0, 0, 1);
  } else if (sign === "turn") {
    at.strokeRect(-46, -12, 24, 24);
    paintCurve(at, -34, 0, 27, Math.PI * 0.35, Math.PI * 1.6);
    paintHand(at, 20, 0, 1);
  } else if (sign === "step") {
    for (const [x, y] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) paintArrow(at, -32 + x * 7, y * 7, -32 + x * 25, y * 25);
    paintHand(at, 22, 0, 1);
  } else if (sign === "fly") {
    paintHand(at, 24, -8, 1);
    paintHand(at, -24, -8, -1);
    paintArrow(at, 0, -16, 0, 26);
    paintArrow(at, 24, 28, 48, 28);
    paintArrow(at, -24, 28, -48, 28);
  } else if (sign === "shift") {
    paintHand(at, 30, 0, 1);
    paintHand(at, -30, 0, -1);
    paintArrow(at, 0, -8, 0, -32);
    paintArrow(at, 0, 8, 0, 32);
  } else {
    paintHand(at, 30, 0, 1);
    paintHand(at, -30, 0, -1);
    paintCurve(at, 0, 2, 33, Math.PI * 1.25, Math.PI * 1.75);
    paintCurve(at, 0, -2, 33, Math.PI * 0.25, Math.PI * 0.75);
  }
}

/** The sheet, in a canvas of `SHEET`'s size that the caller has cleared. */
export function paintHelpSheet(at: CanvasRenderingContext2D, title: string, status: string, colour: string, sheet: HelpSheet): void {
  at.fillStyle = "rgba(6, 12, 24, 0.93)";
  at.beginPath();
  at.roundRect(4, 4, SHEET.width - 8, SHEET.height - 8, 30);
  at.fill();
  at.strokeStyle = colour;
  at.lineWidth = 5;
  at.stroke();
  at.fillStyle = "#eef3ff";
  at.font = `600 44px ${FONT}`;
  at.fillText(title, 44, 74);
  const column = (left: number, right: number, heading: string, indent: number, rows: [(x: number, y: number) => void, string][]) => {
    at.fillStyle = colour;
    at.font = `600 32px ${FONT}`;
    at.fillText(heading, left, 136);
    rows.slice(0, SHEET_ROWS).forEach(([draw, words], index) => {
      const middle = 206 + index * 100;
      at.save();
      draw(left + indent / 2 - 10, middle);
      at.restore();
      at.fillStyle = "#d3dcee";
      // The headset has other fonts than this screen: the type shrinks before a word is lost.
      let size = 27;
      let lines: string[];
      do {
        at.font = `${size}px ${FONT}`;
        lines = fitLines((text) => at.measureText(text).width, words, right - left - indent, 2);
      } while (lines.at(-1)?.endsWith("…") && --size >= 21);
      lines.forEach((line, row) => at.fillText(line, left + indent, middle + 9 + (row - (lines.length - 1) / 2) * 35));
    });
  };
  column(44, 620, status, 72, sheet.signs.map(([mark, words]) => [(x, y) => { at.translate(x, y); at.scale(1.35, 1.35); paintMark(at, mark); }, words]));
  column(668, SHEET.width - 40, "Tes mains", 176, sheet.hands.map(([sign, words]) => [(x, y) => { at.translate(x, y); at.scale(1.12, 1.12); paintHands(at, sign); }, words]));
  at.strokeStyle = "rgba(159, 194, 255, 0.3)";
  at.lineWidth = 2;
  at.beginPath();
  at.moveTo(643, 108);
  at.lineTo(643, SHEET.height - 44);
  at.stroke();
}
