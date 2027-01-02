/**
 * The one help sheet. 1 January 2027, in the headset: "legend and help should be combined". On the left
 * what the place shows, each line led by the thing itself; on the right what the hands do, drawn.
 */

/** What is drawn before a line of the legend: the thing as it stands in the scene, in its colour. */
export type LegendSign = {
  draw: "orbits" | "satellite" | "skipped" | "reactor" | "lantern" | "day" | "lamp" | "crate" | "lift" | "ribbon" | "home" | "track" | "night" | "cloud" | "pile" | "star" | "capsule";
  colour: string;
  word?: string;
};
export type HandSign = "pick" | "step" | "fly" | "shift" | "pivot" | "wheel" | "grips";
/** A drawing, its name, and a few words. */
export type HelpRow<Sign> = [Sign, string, string];
export type HelpSheet = { signs: HelpRow<LegendSign>[]; hands: HelpRow<HandSign>[] };
/** Twice the small card's canvas, same shape: its sheet of glass only grows. */
export const SHEET = { width: 1280, height: 800 };
export const SHEET_ROWS = 7;

/** What held pinches do, in the order they are learned. */
export const HANDS: HelpSheet["hands"] = [
  ["pick", "Pincer", "choisir, voir la fiche"],
  ["step", "Une main", "avancer, monter, de côté : en finesse"],
  ["fly", "Deux mains vers toi", "avancer ; les écarter : approcher"],
  ["shift", "Deux mains ensemble", "monter, descendre, de côté"],
  ["pivot", "Comme un volant à plat", "tourner autour"],
  ["wheel", "Comme un volant", "incliner la vue"],
  ["grips", "Comme un guidon de moto", "tourne les poignets : de dessus, de dessous"],
];

const FONT = "Inter, system-ui, sans-serif";

function glow(at: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string): void {
  const light = at.createRadialGradient(x, y, 2, x, y, radius);
  light.addColorStop(0, colour);
  light.addColorStop(1, "rgba(0, 0, 0, 0)");
  at.globalAlpha = 0.75;
  at.fillStyle = light;
  at.beginPath();
  at.arc(x, y, radius, 0, Math.PI * 2);
  at.fill();
  at.globalAlpha = 1;
}
function disc(at: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string): void {
  at.fillStyle = colour;
  at.beginPath();
  at.arc(x, y, radius, 0, Math.PI * 2);
  at.fill();
}
function ring(at: CanvasRenderingContext2D, x: number, y: number, radius: number, from = 0, to = Math.PI * 2): void {
  at.beginPath();
  at.arc(x, y, radius, from, to);
  at.stroke();
}
function word(at: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string, size: number): void {
  at.fillStyle = colour;
  at.font = `700 ${size}px ${FONT}`;
  at.textAlign = "center";
  at.textBaseline = "middle";
  at.fillText(text, x, y);
}
function satellite(at: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string): void {
  at.fillStyle = "#4f78c8";
  at.fillRect(x - size * 2.3, y - size * 0.5, size * 1.2, size);
  at.fillRect(x + size * 1.1, y - size * 0.5, size * 1.2, size);
  at.fillStyle = colour;
  at.beginPath();
  at.moveTo(x, y - size);
  at.lineTo(x + size, y);
  at.lineTo(x, y + size);
  at.lineTo(x - size, y);
  at.closePath();
  at.fill();
}
function globe(at: CanvasRenderingContext2D): void {
  disc(at, 0, 0, 32, "#2a62a8");
  at.fillStyle = "#4f8f62";
  at.beginPath();
  at.ellipse(-9, -10, 13, 9, -0.5, 0, Math.PI * 2);
  at.ellipse(6, 13, 7, 12, 0.3, 0, Math.PI * 2);
  at.fill();
}
/** In a box 100 wide and 84 high about the origin. */
function paintSign(at: CanvasRenderingContext2D, { draw, colour, word: letter }: LegendSign): void {
  at.lineCap = "round";
  at.lineWidth = 3;
  at.strokeStyle = colour;
  if (draw === "orbits") {
    for (const radius of [13, 24, 35]) ring(at, 0, 3, radius);
    satellite(at, 0, -32, 6, "#35d6b0");
    disc(at, 0, 3, 4, "#eef3ff");
  } else if (draw === "satellite") {
    glow(at, 0, 0, 34, colour);
    satellite(at, 0, 0, 16, colour);
  } else if (draw === "skipped") {
    satellite(at, 0, 0, 12, colour);
    at.setLineDash([7, 8]);
    ring(at, 0, 0, 33);
  } else if (draw === "reactor") {
    glow(at, 0, 0, 40, colour);
    disc(at, 0, 0, 30, "#1b2436");
    at.fillStyle = "#c9d3e4";
    for (let blade = 0; blade < 7; blade += 1) {
      const angle = (blade / 7) * Math.PI * 2;
      at.beginPath();
      at.moveTo(5 * Math.cos(angle), 5 * Math.sin(angle));
      at.arc(0, 0, 24, angle, angle + 0.5);
      at.closePath();
      at.fill();
    }
    at.lineWidth = 6;
    ring(at, 0, 0, 30);
  } else if (draw === "lantern") {
    at.strokeStyle = "#8794ab";
    at.lineWidth = 5;
    at.beginPath();
    at.moveTo(0, 14);
    at.lineTo(0, 40);
    at.stroke();
    if (letter !== undefined && letter !== "?") glow(at, 0, -2, 40, colour); // Those at rest give no light.
    at.fillStyle = colour;
    at.beginPath();
    at.moveTo(-17, -10);
    at.lineTo(17, -10);
    at.lineTo(10, 16);
    at.lineTo(-10, 16);
    at.closePath();
    at.fill();
    at.fillStyle = "#56637c";
    at.beginPath();
    at.moveTo(-23, -10);
    at.lineTo(0, -30);
    at.lineTo(23, -10);
    at.closePath();
    at.fill();
    if (letter) word(at, letter, 0, 4, "#0b1220", 25);
  } else if (draw === "day") {
    at.strokeStyle = "#5c7099";
    at.lineWidth = 4;
    ring(at, 0, 11, 27);
    at.strokeStyle = colour;
    at.lineWidth = 10;
    ring(at, 0, 11, 27, Math.PI * 0.85, Math.PI * 1.15);
    ring(at, 0, 11, 27, Math.PI * 0.3, Math.PI * 0.5);
    at.fillStyle = "#ffffff";
    at.beginPath();
    at.moveTo(22, 11);
    at.lineTo(42, 2);
    at.lineTo(42, 20);
    at.closePath();
    at.fill();
    word(at, "0 h", 0, -29, "#dfe8f7", 19);
  } else if (draw === "lamp") {
    glow(at, -18, 0, 30, colour);
    disc(at, -18, 0, 11, colour);
    at.strokeStyle = "#9aa8be";
    at.lineWidth = 4;
    ring(at, 30, 0, 11);
  } else if (draw === "crate") {
    at.fillStyle = colour;
    at.fillRect(-29, -20, 58, 42);
    at.strokeStyle = "rgba(8, 14, 28, 0.65)";
    at.lineWidth = 4;
    at.strokeRect(-22, -13, 44, 28);
    if (letter) word(at, letter, 0, 2, "#0b1220", 24);
  } else if (draw === "lift") {
    at.fillStyle = "#33486f";
    at.beginPath();
    at.ellipse(-12, 26, 32, 9, 0, 0, Math.PI * 2);
    at.fill();
    at.fillStyle = "#dfe8f7";
    at.beginPath();
    at.moveTo(-32, -10);
    at.lineTo(-12, -28);
    at.lineTo(8, -10);
    at.lineTo(8, 8);
    at.lineTo(-32, 8);
    at.closePath();
    at.fill();
    at.strokeStyle = colour;
    at.lineWidth = 5;
    paintArrow(at, 32, 26, 32, -24);
  } else if (draw === "ribbon") {
    at.lineWidth = 5;
    ring(at, 0, 62, 78, Math.PI * 1.3, Math.PI * 1.7);
    for (const [x, y, lean] of [[-32, 10, -0.35], [0, 2, 0], [32, 10, 0.35]]) {
      at.save();
      at.translate(x, y);
      at.rotate(lean);
      at.fillStyle = "#1c2943";
      at.fillRect(-13, -2, 26, 26);
      at.fillStyle = "#ff667a";
      at.fillRect(-13, -2, 5, 26);
      at.restore();
    }
  } else if (draw === "pile") {
    at.fillStyle = colour;
    for (let level = 0; level < 3; level += 1) at.fillRect(-20, 14 - level * 17, 40, 14);
  } else if (draw === "star") {
    for (const [x, y, radius] of [[-26, 14, 2.5], [-14, -18, 3], [26, 18, 2.5], [-32, -6, 2]]) disc(at, x, y, radius, "#aebbd6");
    glow(at, 8, -2, 24, colour);
    disc(at, 8, -2, 5, "#ffffff");
  } else if (draw === "capsule") {
    at.fillStyle = colour;
    at.beginPath();
    at.roundRect(-34, -12, 68, 24, 12);
    at.fill();
    if (letter) word(at, letter, 0, 1, "#0b1220", 20);
  } else {
    globe(at);
    if (draw === "home") {
      glow(at, 9, -12, 20, colour);
      disc(at, 9, -12, 5, colour);
    } else if (draw === "track") {
      at.lineWidth = 5;
      at.beginPath();
      at.ellipse(0, 0, 46, 15, -0.45, 0.1, Math.PI * 1.05);
      at.stroke();
      satellite(at, 41, -17, 6, "#eef3ff");
    } else if (draw === "night") {
      at.fillStyle = "rgba(5, 9, 20, 0.9)";
      at.beginPath();
      at.arc(0, 0, 33, -Math.PI / 2, Math.PI / 2);
      at.fill();
      for (const [x, y] of [[8, -14], [15, -9], [20, 2], [10, 6], [16, 15], [6, 20]]) disc(at, x, y, 2.6, colour);
    } else {
      for (const [x, y, radius] of [[-14, 6, 10], [0, 0, 13], [14, 6, 10]]) disc(at, x, y, radius, colour);
      at.fillRect(-16, 6, 32, 10);
    }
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
  } else if (sign === "wheel") {
    paintHand(at, 32, 6, 1);
    paintHand(at, -32, -6, -1);
    paintCurve(at, 0, 0, 32, Math.PI * 1.3, Math.PI * 1.8);
    paintCurve(at, 0, 0, 32, Math.PI * 0.3, Math.PI * 0.8);
  } else if (sign === "grips") {
    paintHand(at, 34, 8, 1);
    paintHand(at, -34, 8, -1);
    paintCurve(at, 14, -14, 13, Math.PI * 1.9, Math.PI * 0.7);
    paintCurve(at, -14, -14, 13, Math.PI * 1.1, Math.PI * 2.3);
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
  const column = <Sign>(left: number, right: number, heading: string, indent: number, rows: HelpRow<Sign>[], draw: (sign: Sign) => void) => {
    at.fillStyle = colour;
    at.font = `600 32px ${FONT}`;
    at.fillText(heading, left, 136);
    // The headset has other fonts than this screen: the type shrinks before a word is lost.
    const line = (words: string, weight: number, largest: number, x: number, y: number) => {
      let size = largest;
      do at.font = `${weight} ${size}px ${FONT}`; while (at.measureText(words).width > right - x && --size > 18);
      at.fillText(words, x, y, right - x);
    };
    rows.slice(0, SHEET_ROWS).forEach(([sign, name, words], index) => {
      const middle = (rows.length > 6 ? 192 : 206) + index * (rows.length > 6 ? 92 : 100);
      at.save();
      at.translate(left + indent / 2 - 10, middle);
      draw(sign);
      at.restore();
      at.fillStyle = "#eef3ff";
      line(name, 600, 31, left + indent, middle - 5);
      at.fillStyle = "#b8c3da";
      line(words, 400, 26, left + indent, middle + 30);
    });
  };
  column(44, 626, status, 124, sheet.signs, (sign) => paintSign(at, sign));
  column(668, SHEET.width - 36, "Tes mains", 176, sheet.hands, (sign) => { at.scale(1.12, 1.12); paintHands(at, sign); });
  at.strokeStyle = "rgba(159, 194, 255, 0.3)";
  at.lineWidth = 2;
  at.beginPath();
  at.moveTo(643, 108);
  at.lineTo(643, SHEET.height - 44);
  at.stroke();
}
