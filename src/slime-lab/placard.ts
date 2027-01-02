/**
 * Slime et Marmottes: the placard a young marmot holds up in a lesson (lesson.ts), and the sign
 * above each pot that says what its colour means. What is drawn where is worked out here as plain
 * marks in the board's own measure, then painted on any 2D canvas; how big a board is on the hill,
 * and how big that makes it in the player's eyes, is worked out here too.
 *
 * Import-free: the layout and the sizes are tested in Node, and the painting only needs the 2D
 * context it is handed. A placard is cream on night blue, never lime nor magenta: the two pots'
 * colours are the answers, and a placard must not give one away.
 */

/** What a placard shows: the same shapes as lesson.ts's `Face`, which is passed here as it is. */
export type PlacardFace =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "dots"; readonly count: number }
  | { readonly kind: "operation"; readonly a: number; readonly sign: string; readonly b: number; readonly shown: number }
  | { readonly kind: "fraction"; readonly top: number; readonly bottom: number }
  | { readonly kind: "word"; readonly lines: readonly string[] }
  | { readonly kind: "picture"; readonly emoji: string; readonly lines: readonly string[] }
  | { readonly kind: "pair"; readonly top: string; readonly bottom: string };

/**
 * One thing to draw, in the board's measure: x from 0 to 1 across it, y from 0 at its top, both in
 * board widths. A text is centred on its point; `size` is its font's height, and it is drawn
 * smaller if it would be wider than `fit`. `look` says what the text is made of when it is not
 * figures: the letters of a word, or a picture, which is one emoji drawn in the device's own
 * colours.
 */
export type Mark =
  | { readonly kind: "text"; readonly text: string; readonly x: number; readonly y: number; readonly size: number; readonly fit: number; readonly look?: "word" | "picture" }
  | { readonly kind: "dot"; readonly x: number; readonly y: number; readonly radius: number }
  | { readonly kind: "bar"; readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** A placard is four wide for three high; a pot's sign two for one. Heights in board widths. */
export const PLACARD_RATIO = 0.75;
export const POT_SIGN_RATIO = 0.5;
/** Texture sizes that keep a placard sharp at 2.6 m in the headset. */
export const PLACARD_PIXELS = { width: 512, height: 384 } as const;
export const POT_SIGN_PIXELS = { width: 512, height: 256 } as const;

/** Share of a font's height that a digit is tall, and that it advances by: bold system sans-serif, near enough. */
const CAP = 0.72;
const ADVANCE = 0.6;
/**
 * Words: the share of the font's height a small letter is tall, and the share a letter advances by
 * at most on average (bold sans-serif; "m" and "w" are wider, "i" and "l" far narrower). A picture
 * is about as tall as its font, and a little wider.
 */
const SMALL = 0.52;
const LETTER = 0.58;
const PICTURE = { tall: 0.9, wide: 1.25 } as const;

/** How dots to count are set out, by rows, like the faces of a die: what the eye knows at a glance. */
const ROWS: readonly (readonly number[])[] = [[], [1], [2], [3], [2, 2], [2, 1, 2], [3, 3], [3, 1, 3], [3, 2, 3], [3, 3, 3], [3, 4, 3]];
const DOT = { pitch: 0.2, radius: 0.068 } as const;

const text = (words: string, x: number, y: number, size: number, fit = 0.86): Mark => ({ kind: "text", text: words, x, y, size, fit });
const word = (letters: string, y: number, size: number): Mark => ({ kind: "text", text: letters, x: 0.5, y, size, fit: 0.86, look: "word" });
const picture = (emoji: string, y: number, size: number): Mark => ({ kind: "text", text: emoji, x: 0.5, y, size, fit: 0.86, look: "picture" });
/** The biggest a line of letters is written for it to fit the board, up to `most`. */
const lettered = (most: number, ...lines: readonly string[]): number => Math.min(most, 0.86 / (LETTER * Math.max(1, ...lines.map((line) => line.length))));

/** What to draw on a placard for this face. */
export function placardMarks(face: PlacardFace): Mark[] {
  const middle = PLACARD_RATIO / 2;
  if (face.kind === "dots" && ROWS[face.count]?.length) {
    const rows = ROWS[face.count];
    return rows.flatMap((count, row) =>
      Array.from({ length: count }, (_, column): Mark => ({
        kind: "dot",
        x: 0.5 + (column - (count - 1) / 2) * DOT.pitch,
        y: middle + (row - (rows.length - 1) / 2) * DOT.pitch,
        radius: DOT.radius,
      })),
    );
  }
  if (face.kind === "operation") {
    // Two lines: the question, then what it claims. Half as many signs a line, so each is far bigger.
    return [text(`${face.a} ${face.sign} ${face.b}`, 0.5, 0.205, 0.3), text(`= ${face.shown}`, 0.5, 0.545, 0.3)];
  }
  if (face.kind === "word") {
    // One word, as big as the board takes it; a long one on two lines.
    if (face.lines.length < 2) return [word(face.lines[0] ?? "", middle, lettered(0.3, face.lines[0] ?? ""))];
    const size = lettered(0.2, ...face.lines);
    return [word(face.lines[0], 0.255, size), word(face.lines[1], 0.495, size)];
  }
  if (face.kind === "picture") {
    // The picture above, its word under it: the picture is what a child who does not read yet goes by.
    if (face.lines.length < 2) return [picture(face.emoji, 0.245, 0.36), word(face.lines[0] ?? "", 0.575, lettered(0.2, face.lines[0] ?? ""))];
    const size = lettered(0.14, ...face.lines);
    return [picture(face.emoji, 0.19, 0.28), word(face.lines[0], 0.445, size), word(face.lines[1], 0.605, size)];
  }
  if (face.kind === "pair") {
    // Two lines, like an operation: a word, then what the placard says it means.
    const claim = `= ${face.bottom}`;
    const size = lettered(0.24, face.top, claim);
    return [word(face.top, 0.205, size), word(claim, 0.545, size)];
  }
  if (face.kind === "fraction") {
    const wide = Math.max(String(face.top).length, String(face.bottom).length);
    return [
      text(String(face.top), 0.5, 0.19, 0.28),
      { kind: "bar", x: 0.5, y: middle, width: 0.2 + 0.14 * wide, height: 0.036 },
      text(String(face.bottom), 0.5, 0.56, 0.28),
    ];
  }
  // A number, or dots no die shows: the figure itself, as big as the board takes it.
  const figure = String(face.kind === "dots" ? face.count : face.value);
  return [text(figure, 0.5, middle, Math.min(0.6, 0.84 / (ADVANCE * figure.length)))];
}

/** The words of a pot's sign, on one line or cut in two near their middle: "plus petit" / "que 5". */
export function potSignLines(meaning: string): string[] {
  const words = meaning.trim();
  if (words.length <= 9 || !words.includes(" ")) return [words];
  let cut = -1;
  for (let index = words.indexOf(" "); index >= 0; index = words.indexOf(" ", index + 1)) {
    if (cut < 0 || Math.abs(index - words.length / 2) < Math.abs(cut - words.length / 2)) cut = index;
  }
  return [words.slice(0, cut), words.slice(cut + 1)];
}

/** What to draw on a pot's sign. */
export function potSignMarks(meaning: string): Mark[] {
  const lines = potSignLines(meaning);
  const longest = Math.max(...lines.map((line) => line.length));
  const size = Math.min(lines.length > 1 ? 0.2 : 0.3, 0.8 / (0.56 * longest));
  const pitch = size * 1.08;
  return lines.map((line, row) => text(line, 0.5, POT_SIGN_RATIO / 2 + (row - (lines.length - 1) / 2) * pitch, size, 0.8));
}

// ---------------------------------------------------------------- painting

/** Cream ink on a night-blue board with a pale wooden edge. None of it is a pot's colour. */
export const PLACARD_COLORS = { board: "#121a3c", edge: "#d8c29a", ink: "#fff6dc" } as const;
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
/** A picture is one emoji, drawn by whichever colour font the device has. */
export const PICTURE_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", "Twemoji Mozilla", sans-serif';

/** The part of a 2D canvas context the painting uses. */
type Pen = Pick<
  CanvasRenderingContext2D,
  "clearRect" | "beginPath" | "roundRect" | "arc" | "fill" | "stroke" | "fillText" | "measureText" | "fillStyle" | "strokeStyle" | "lineWidth" | "font" | "textAlign" | "textBaseline"
>;

function board(pen: Pen, width: number, height: number, edge: string): void {
  const line = width * 0.03;
  pen.clearRect(0, 0, width, height);
  pen.fillStyle = PLACARD_COLORS.board;
  pen.strokeStyle = edge;
  pen.lineWidth = line;
  pen.beginPath();
  pen.roundRect(line / 2, line / 2, width - line, height - line, width * 0.07);
  pen.fill();
  pen.stroke();
}

/** `rise`: how far above its baseline the middle of a line sits, in font heights. Half a digit's height for figures, less for words. */
function draw(pen: Pen, marks: readonly Mark[], width: number, ink: string, rise: number = CAP / 2): void {
  pen.fillStyle = ink;
  pen.textAlign = "center";
  for (const mark of marks) {
    pen.textBaseline = mark.kind === "text" && mark.look === "picture" ? "middle" : "alphabetic";
    if (mark.kind === "dot") {
      pen.beginPath();
      pen.arc(mark.x * width, mark.y * width, mark.radius * width, 0, Math.PI * 2);
      pen.fill();
    } else if (mark.kind === "bar") {
      pen.beginPath();
      pen.roundRect((mark.x - mark.width / 2) * width, (mark.y - mark.height / 2) * width, mark.width * width, mark.height * width, (mark.height * width) / 2);
      pen.fill();
    } else {
      let size = mark.size * width;
      // A font wider than expected shrinks the line rather than running off the board.
      const drawn = mark.look === "picture";
      for (let tries = 0; tries < 12; tries++) {
        pen.font = drawn ? `${Math.round(size)}px ${PICTURE_FONT}` : `800 ${Math.round(size)}px ${FONT}`;
        if (pen.measureText(mark.text).width <= mark.fit * width) break;
        size *= 0.93;
      }
      // A picture is centred on its point as its font sets it; a line of figures or letters by the middle of its capitals.
      pen.fillText(mark.text, mark.x * width, mark.y * width + (drawn ? 0 : rise * size));
    }
  }
}

/**
 * Paint a placard over the whole of a canvas `width` pixels wide and `PLACARD_RATIO` times that
 * high. `edge` is the colour of its rim: pale wood while it asks, and once it has been answered
 * the colour of the slime that answered it (any CSS colour). The board and the ink never change.
 */
export function paintPlacard(pen: Pen, face: PlacardFace, width: number = PLACARD_PIXELS.width, edge: string = PLACARD_COLORS.edge): void {
  board(pen, width, width * PLACARD_RATIO, edge);
  draw(pen, placardMarks(face), width, PLACARD_COLORS.ink);
}

/**
 * Paint a pot's sign: what its colour means, written and edged in that colour (any CSS colour).
 * Here the colour is the point: the sign belongs to its pot.
 */
export function paintPotSign(pen: Pen, meaning: string, color: string, width: number = POT_SIGN_PIXELS.width): void {
  board(pen, width, width * POT_SIGN_RATIO, color);
  draw(pen, potSignMarks(meaning), width, color, 0.3);
}

// ---------------------------------------------------------------- how big on the hill

/**
 * A placard on the hill, metres: its width in front of a marmot `near` metres away, and how it
 * grows further up (by the distance to the power `grow`), so that a side burrow's placard looks
 * nearly as big as a near one's without hiding half the hill. Proposals to settle in the headset.
 */
export const PLACARD = { width: 0.64, near: 2.9, grow: 0.75 } as const;

/** Width and height of the board held up `distance` metres from the player, metres. */
export function placardSize(distance: number): { width: number; height: number } {
  const width = PLACARD.width * Math.max(1, distance / PLACARD.near) ** PLACARD.grow;
  return { width, height: width * PLACARD_RATIO };
}

/** How tall something `metres` high looks from `distance` metres, in degrees. */
export const degreesTall = (metres: number, distance: number): number => (2 * Math.atan(metres / 2 / distance) * 180) / Math.PI;

/** How tall a text mark is, in board widths: a digit, a small letter of a word, a picture. */
export const signHeight = (mark: Extract<Mark, { kind: "text" }>): number => mark.size * (mark.look === "picture" ? PICTURE.tall : mark.look === "word" ? SMALL : CAP);
/** How wide a text mark is planned, at most, in board widths. */
export const signWidth = (mark: Extract<Mark, { kind: "text" }>): number =>
  Math.min(mark.fit, mark.size * (mark.look === "picture" ? PICTURE.wide : mark.text.length * (mark.look === "word" ? LETTER : ADVANCE)));

/**
 * The smallest thing to be read on this placard (a digit's height, a small letter's, a picture's, a
 * dot's width) as the player sees it from `distance` metres, in degrees. A Quest 3 shows about 25
 * pixels a degree.
 */
export function smallestSign(face: PlacardFace, distance: number): number {
  const { width } = placardSize(distance);
  const sizes = placardMarks(face).map((mark) => (mark.kind === "text" ? signHeight(mark) : mark.kind === "dot" ? mark.radius * 2 : Infinity));
  return degreesTall(Math.min(...sizes) * width, distance);
}
