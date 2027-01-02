// Slime lab: what a blob leaves where it lands. The numbers the page draws with, with no browser
// and no headset: how many drops fly, which of them mark the ground and how wide a mark is, and
// the gob on a marmot's fur. What the headset said on 2027-01-02 is written here as rules.
import assert from "node:assert/strict";
import { test } from "node:test";
import { splatGrow } from "../src/slime-lab/flow.ts";
import { CROWN, GOB, MARK, MARK_SHARE, SKIM, SPLAT_SHARE, crownDrops, gobShape, leavesMark, markWidth } from "../src/slime-lab/splash.ts";

/** Blobs as the page throws them: the smallest and the fullest a hand holds, the mouse's, the slingshot's. Radius, metres. */
const BLOBS = [0.03, 0.05, 0.062, 0.08];
/** Speeds a blob lands at, metres a second: a child's throw, an adult's, the slingshot drawn all the way. */
const SPEEDS = [3, 6, 9, 14, 18];
/** The drops of a crown are from half to one and a half times this share of their blob (`burst` in effects.ts, its callers in main.ts). */
const DROP = { world: 0.3, marmot: 0.32, least: 0.5, most: 1.5 };

test("a faster blob throws up more drops, and a marmot's fur keeps less of it than the ground", () => {
  for (const on of ["world", "marmot"]) {
    const counts = SPEEDS.map((speed) => crownDrops(speed, on));
    assert.deepEqual([...counts].sort((a, b) => a - b), counts, `${on}: ${counts}`);
    assert.ok(new Set(counts).size === counts.length, `${on}: a faster blob is seen to splash more: ${counts}`);
    assert.equal(crownDrops(-2, on), crownDrops(0, on), "a speed is never less than none");
    assert.ok(Number.isInteger(crownDrops(7.3, on)));
  }
  for (const speed of SPEEDS) assert.ok(crownDrops(speed, "marmot") > crownDrops(speed, "world"));
  // A hand's throw, and the slingshot's: a crown that is seen, not a cloud.
  assert.deepEqual([crownDrops(6, "world"), crownDrops(11, "world"), crownDrops(6, "marmot"), crownDrops(11, "marmot")], [10, 14, 14, 18]);
});

test("one drop in two leaves a mark, the first of a crown always, and chance has no say", () => {
  assert.equal(CROWN.marks, 2);
  assert.equal(leavesMark(0), true);
  for (const on of ["world", "marmot"]) {
    for (const speed of SPEEDS) {
      const drops = crownDrops(speed, on);
      const marks = Array.from({ length: drops }, (_, rank) => leavesMark(rank)).filter(Boolean).length;
      assert.equal(marks, Math.ceil(drops / 2), `${on} at ${speed} m/s`);
      // The slowest blob of all still leaves the few marks that say a splash was there.
      assert.ok(marks >= 3, `${on} at ${speed} m/s: ${marks}`);
    }
  }
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(leavesMark), [true, false, true, false, true, false]);
});

test("a mark is hardly wider than the drop that left it", () => {
  for (const blob of BLOBS) {
    for (const share of [DROP.world, DROP.marmot]) {
      for (const size of [DROP.least, 1, DROP.most]) {
        const drop = blob * share * size;
        const width = markWidth(drop);
        assert.ok(width > 2 * drop, "a drop that lands spreads a little");
        assert.ok(width <= 2 * drop * 1.25, `and no more than a quarter: ${width} for a drop of ${2 * drop}`);
        // The headset's verdict: marks a drop's width, not the seventeen centimetres they were.
        assert.ok(width * (1 + SKIM) < blob * 2, `even skimming, a mark is smaller than the blob it came from: ${width * (1 + SKIM)} against ${blob * 2}`);
      }
    }
  }
  // The biggest drop of a hand's fullest blob: under six centimetres across.
  assert.ok(markWidth(0.062 * DROP.marmot * DROP.most) < 0.07);
  // Every drop off the mouse's blob is thick enough to mark; the thinnest drops of a hand's smallest blob leave nothing.
  assert.ok(0.05 * DROP.world * DROP.least >= MARK.least);
  assert.ok(BLOBS[0] * DROP.world * DROP.least < MARK.least && BLOBS[0] * DROP.world * DROP.most > MARK.least);
});

test("the quad of a mark is sized from what its shader draws in it", () => {
  // The body of a mark in its field, where the quad's half-width is 2, and the creep of splatGrow once it has stopped.
  const settled = splatGrow(600);
  assert.ok(Math.abs(settled - MARK.creep) < 1e-6, `splatGrow settles at ${settled}`);
  assert.ok(Math.abs(MARK_SHARE - (MARK.body / 2) * settled) < 1e-6);
  for (const drop of [0.0075, 0.015, 0.024]) {
    // `stick` in main.ts: the quad's half-width is the body's radius over its share of the quad.
    const reach = (drop * MARK.spread) / MARK_SHARE;
    // To the micrometre: the sine that ends splatGrow's swell is not quite zero.
    assert.ok(Math.abs(2 * reach * (MARK.body / 2) * settled - markWidth(drop)) < 1e-6);
  }
  // A mark's body fills more of its quad than a splat's, whose arms need the room.
  assert.ok(MARK_SHARE > SPLAT_SHARE);
});

test("the gob on a marmot is the blob that landed, flattened: never a bigger ball", () => {
  for (const radius of BLOBS) {
    const landed = gobShape(radius, 0);
    assert.deepEqual([landed.wide, landed.thick], [radius * GOB.lands, radius * GOB.lands], "it lands as a ball");
    assert.ok(landed.wide <= radius, "no bigger than the blob that was thrown");
    const settled = gobShape(radius, 10);
    assert.deepEqual(settled, gobShape(radius, GOB.spread), "it stops spreading");
    assert.deepEqual([settled.wide, settled.thick], [radius * GOB.wide, radius * GOB.thick]);
    assert.ok(settled.wide > radius && settled.thick < radius * 0.6, "a patch: wider than the ball, much thinner");
    let last = landed;
    for (let frame = 1; frame <= 40; frame++) {
      const shape = gobShape(radius, frame / 72);
      assert.ok(shape.thick <= last.thick + 1e-12, "it only gets thinner");
      // Wider for a moment on the way, and never as wide as the thirteen centimetres it once was for every blob.
      assert.ok(shape.wide <= radius * 1.6, `at ${frame} frames: ${shape.wide / radius} radii`);
      // Half of it is in the fur: what shows is never more slime than the blob held.
      assert.ok(shape.wide * shape.wide * shape.thick <= 2 * radius ** 3, `at ${frame} frames`);
      last = shape;
    }
    assert.deepEqual(gobShape(radius, -1), landed, "before it lands it is the ball");
  }
  // It spreads in the time a splat does on the slab: seen, not waited for.
  assert.ok(GOB.spread >= 0.1 && GOB.spread <= 0.25);
  // A hand's blob: a patch of fifteen centimetres, two and a half out of the fur.
  const hand = gobShape(0.05, 1);
  assert.ok(Math.abs(hand.wide * 2 - 0.145) < 1e-9 && Math.abs(hand.thick - 0.025) < 1e-9);
});
