// Slime et Marmottes: what is drawn on a lesson's placard and on a pot's sign, and how big a
// placard looks from where the player stands. No browser, no headset: the painting is checked
// against a pen that only writes down what it is asked.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS } from "../src/slime-lab/field.ts";
import { MATHS, classBurrows } from "../src/slime-lab/lesson.ts";
import {
  PLACARD, PLACARD_COLORS, PLACARD_PIXELS, PLACARD_RATIO, POT_SIGN_PIXELS, POT_SIGN_RATIO, degreesTall, paintPlacard, paintPotSign, placardMarks,
  placardSize, potSignLines, potSignMarks, smallestSign,
} from "../src/slime-lab/placard.ts";

/** Share of a bold digit's font height that it is tall, and that it advances by: what placard.ts plans with. A space is narrower. */
const CAP = 0.72;
const ADVANCE = 0.6;
const SPACE = 0.28;
const EDGE = 0.045;
/** Width of a line of text, in font heights. */
const wide = (words, advance = ADVANCE) => [...words].reduce((sum, sign) => sum + (sign === " " ? SPACE : advance), 0);
const faces = MATHS.flatMap((rule) => [...rule.cards[0], ...rule.cards[1]].map((card) => card.face));

/** The box a mark takes on the board, in board widths. */
function box(mark) {
  if (mark.kind === "dot") return { left: mark.x - mark.radius, right: mark.x + mark.radius, top: mark.y - mark.radius, bottom: mark.y + mark.radius };
  if (mark.kind === "bar") return { left: mark.x - mark.width / 2, right: mark.x + mark.width / 2, top: mark.y - mark.height / 2, bottom: mark.y + mark.height / 2 };
  const width = Math.min(mark.fit, wide(mark.text) * mark.size);
  return { left: mark.x - width / 2, right: mark.x + width / 2, top: mark.y - (CAP / 2) * mark.size, bottom: mark.y + (CAP / 2) * mark.size };
}

/** A pen that draws nothing and keeps what it was asked. Text is as wide as `advance` says. */
function pen(advance = ADVANCE) {
  const asked = { texts: [], dots: [], boxes: [], fills: [], strokes: [], cleared: 0 };
  let size = 0;
  return {
    asked,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    textAlign: "",
    textBaseline: "",
    set font(value) {
      size = Number(/(\d+)px/.exec(value)[1]);
      this.weight = value.split(" ")[0];
    },
    clearRect() {
      asked.cleared++;
    },
    beginPath() {},
    roundRect(x, y, width, height) {
      asked.boxes.push({ x, y, width, height });
    },
    arc(x, y, radius) {
      asked.dots.push({ x, y, radius });
    },
    fill() {
      asked.fills.push(this.fillStyle);
    },
    stroke() {
      asked.strokes.push(this.strokeStyle);
    },
    measureText(words) {
      return { width: wide(words, advance) * size };
    },
    fillText(words, x, y) {
      asked.texts.push({ words, x, y, size, color: this.fillStyle, align: this.textAlign });
    },
  };
}

test("a placard is laid out for its kind: a figure, dots to count, an operation on two lines, a fraction", () => {
  assert.deepEqual(placardMarks({ kind: "number", value: 7 }).map((mark) => [mark.kind, mark.text]), [["text", "7"]]);
  const [seven, fortyTwo, hundred] = [7, 42, 100].map((value) => placardMarks({ kind: "number", value })[0]);
  assert.ok(seven.size === fortyTwo.size && hundred.size < fortyTwo.size, "three digits are drawn smaller, to fit");
  assert.deepEqual([seven.x, seven.y], [0.5, PLACARD_RATIO / 2], "in the middle of the board");

  assert.deepEqual(placardMarks({ kind: "operation", a: 6, sign: "×", b: 7, shown: 42 }).map((mark) => mark.text), ["6 × 7", "= 42"], "the question, then what it claims");
  assert.deepEqual(placardMarks({ kind: "operation", a: 3, sign: "+", b: 4, shown: 8 }).map((mark) => mark.text), ["3 + 4", "= 8"]);

  const fraction = placardMarks({ kind: "fraction", top: 3, bottom: 4 });
  assert.deepEqual(fraction.map((mark) => mark.kind), ["text", "bar", "text"]);
  assert.deepEqual([fraction[0].text, fraction[2].text], ["3", "4"]);
  assert.ok(fraction[0].y < fraction[1].y && fraction[1].y < fraction[2].y, "top, bar, bottom");
  assert.ok(placardMarks({ kind: "fraction", top: 7, bottom: 10 })[1].width > fraction[1].width, "the bar is as wide as the widest of the two");

  for (let count = 1; count <= 10; count++) {
    const dots = placardMarks({ kind: "dots", count });
    assert.equal(dots.length, count, `${count} dots are ${count} dots`);
    assert.ok(dots.every((mark) => mark.kind === "dot" && mark.radius === dots[0].radius), "all the same size: nothing to read but their number");
    for (const one of dots) {
      for (const other of dots) {
        if (one !== other) assert.ok(Math.hypot(one.x - other.x, one.y - other.y) >= one.radius * 2.8, `${count} dots: each stands clear of the next`);
      }
    }
    // Set out evenly about the middle of the board.
    assert.ok(Math.abs(dots.reduce((sum, mark) => sum + mark.x, 0) / count - 0.5) < 1e-9);
    assert.ok(Math.abs(dots.reduce((sum, mark) => sum + mark.y, 0) / count - PLACARD_RATIO / 2) < 1e-9);
  }
  assert.deepEqual(placardMarks({ kind: "dots", count: 12 }).map((mark) => mark.text), ["12"], "more dots than a die shows are written as a figure");
  assert.deepEqual(placardMarks({ kind: "dots", count: 0 }).map((mark) => mark.text), ["0"]);
});

test("every placard of every rule fits on its board", () => {
  assert.ok(faces.length > 600, "every placard the rules of maths can show");
  for (const face of faces) {
    const marks = placardMarks(face);
    assert.ok(marks.length > 0);
    const boxes = marks.map(box);
    for (const taken of boxes) {
      assert.ok(taken.left >= EDGE && taken.right <= 1 - EDGE && taken.top >= EDGE && taken.bottom <= PLACARD_RATIO - EDGE, `${JSON.stringify(face)} stays inside the board's edge`);
    }
    // Lines and bars do not run into each other.
    for (let index = 1; index < boxes.length; index++) {
      if (marks[index].kind !== "dot") assert.ok(boxes[index].top >= boxes[index - 1].bottom + 0.015, `${JSON.stringify(face)}: a clear gap between its lines`);
    }
    for (const mark of marks) {
      if (mark.kind === "text") assert.ok(wide(mark.text) * mark.size <= mark.fit + 1e-9, `"${mark.text}" is planned at a size that fits`);
    }
  }
});

test("a placard is painted as it is laid out, in cream on night blue: never in a pot's colour", () => {
  const POTS = ["#b6ff3d", "#ff4fd8"];
  for (const color of Object.values(PLACARD_COLORS)) assert.ok(!POTS.includes(color.toLowerCase()), "a placard's colours give no answer away");
  assert.deepEqual([PLACARD_PIXELS.height / PLACARD_PIXELS.width, POT_SIGN_PIXELS.height / POT_SIGN_PIXELS.width], [PLACARD_RATIO, POT_SIGN_RATIO]);

  const dots = pen();
  paintPlacard(dots, { kind: "dots", count: 7 });
  assert.equal(dots.asked.cleared, 1);
  assert.deepEqual(dots.asked.boxes[0], { x: 7.68, y: 7.68, width: 512 - 15.36, height: 384 - 15.36 }, "the board takes the whole canvas, its edge inside it");
  assert.deepEqual(dots.asked.strokes, [PLACARD_COLORS.edge]);
  assert.equal(dots.asked.dots.length, 7);
  assert.deepEqual(dots.asked.fills, [PLACARD_COLORS.board, ...Array(7).fill(PLACARD_COLORS.ink)]);
  const laid = placardMarks({ kind: "dots", count: 7 });
  dots.asked.dots.forEach((dot, index) => assert.deepEqual(dot, { x: laid[index].x * 512, y: laid[index].y * 512, radius: laid[index].radius * 512 }));

  const product = pen();
  paintPlacard(product, { kind: "operation", a: 6, sign: "×", b: 7, shown: 42 }, 256);
  assert.deepEqual(product.asked.texts.map((line) => [line.words, line.color, line.align]), [["6 × 7", PLACARD_COLORS.ink, "center"], ["= 42", PLACARD_COLORS.ink, "center"]]);
  assert.equal(product.weight, "800", "heavy figures");
  assert.ok(product.asked.texts.every((line) => line.x === 128 && line.size === Math.round(0.3 * 256)), "half the pixels, half the size");

  const half = pen();
  paintPlacard(half, { kind: "fraction", top: 3, bottom: 4 });
  assert.deepEqual(half.asked.texts.map((line) => line.words), ["3", "4"]);
  assert.equal(half.asked.boxes.length, 2, "the board and the bar");

  // A font wider than planned: the line shrinks until it fits, rather than running off the board.
  const broad = pen(0.9);
  paintPlacard(broad, { kind: "number", value: 100 });
  const [line] = broad.asked.texts;
  assert.ok(line.size < Math.round(placardMarks({ kind: "number", value: 100 })[0].size * 512));
  assert.ok(3 * 0.9 * line.size <= 0.86 * 512);
});

test("a placard that was answered takes the slime's colour on its rim, and on nothing else", () => {
  const asking = pen();
  paintPlacard(asking, { kind: "number", value: 42 });
  const answered = pen();
  paintPlacard(answered, { kind: "number", value: 42 }, 512, "#ff4fd8");
  assert.deepEqual(answered.asked.strokes, ["#ff4fd8"], "the rim is the pot's colour");
  assert.deepEqual(answered.asked.fills, asking.asked.fills, "the board and the ink are what they were");
  assert.deepEqual(answered.asked.texts, asking.asked.texts, "and so is what is written");
  assert.deepEqual(answered.asked.boxes, asking.asked.boxes);
});

test("a pot's sign says what its colour means, in that colour, on one line or two", () => {
  assert.deepEqual(potSignLines("pair"), ["pair"]);
  assert.deepEqual(potSignLines("impair"), ["impair"]);
  assert.deepEqual(potSignLines("plus petit que 5"), ["plus petit", "que 5"]);
  assert.deepEqual(potSignLines("plus grand que ½"), ["plus grand", "que ½"]);
  assert.deepEqual(potSignLines("  vrai "), ["vrai"]);
  assert.deepEqual(potSignLines("anticonstitutionnel"), ["anticonstitutionnel"], "a single long word stays whole, and is drawn smaller");

  for (const rule of MATHS) {
    for (const meaning of rule.meaning) {
      const marks = potSignMarks(meaning);
      assert.deepEqual(marks.map((mark) => mark.text), potSignLines(meaning));
      for (const taken of marks.map(box)) {
        assert.ok(taken.left >= 0.06 && taken.right <= 0.94 && taken.top >= 0.04 && taken.bottom <= POT_SIGN_RATIO - 0.04, `"${meaning}" stays inside its sign`);
      }
      // 24 cm wide above a pot, 80 cm from the eyes: small letters still two thirds of a degree tall.
      assert.ok(degreesTall(marks[0].size * 0.5 * 0.24, 0.8) > 0.65, `"${meaning}" can be read above its pot`);
    }
  }
  assert.ok(potSignMarks("oui")[0].size > potSignMarks("plus petit que 5")[0].size, "a short word is written bigger");

  const sign = pen(0.56);
  paintPotSign(sign, "plus petit que 5", "#b6ff3d");
  assert.deepEqual(sign.asked.strokes, ["#b6ff3d"], "edged in its pot's colour");
  assert.deepEqual(sign.asked.texts.map((line) => [line.words, line.color]), [["plus petit", "#b6ff3d"], ["que 5", "#b6ff3d"]]);
  assert.deepEqual(sign.asked.boxes[0], { x: 7.68, y: 7.68, width: 512 - 15.36, height: 256 - 15.36 });
});

test("a placard is big enough to read from every burrow a lesson uses", () => {
  assert.deepEqual(placardSize(PLACARD.near), { width: PLACARD.width, height: PLACARD.width * PLACARD_RATIO });
  assert.deepEqual(placardSize(1), placardSize(PLACARD.near), "never smaller than in front of a near burrow");
  assert.ok(placardSize(4.9).width > placardSize(2.9).width * 1.4 && placardSize(4.9).width < 1, "bigger up the hill, and still under a metre");

  // A Quest 3 shows about 25 pixels a degree. The smallest figure of any placard, from the
  // furthest burrow of a lesson, is more than two degrees tall: some fifty pixels. A dot to count
  // is more than one and a third: some thirty-five. Arithmetic, not a verdict: the headset has the say.
  const open = classBurrows(BURROWS);
  for (const burrow of open) {
    const away = Math.hypot(BURROWS[burrow].x, BURROWS[burrow].z);
    const board = placardSize(away);
    assert.ok(degreesTall(board.width, away) > 10.5 && degreesTall(board.width, away) < 13, `burrow ${burrow}: the board is about as wide in the eye from anywhere`);
    for (const face of faces) {
      const least = smallestSign(face, away);
      assert.ok(least >= (face.kind === "dots" ? 1.35 : 2.1), `${JSON.stringify(face)} from ${away.toFixed(2)} m: ${least.toFixed(2)} degrees`);
    }
  }
  assert.ok(Math.abs(degreesTall(1, 57.3) - 1) < 1e-3, "one metre at 57.3 m is one degree");
});
