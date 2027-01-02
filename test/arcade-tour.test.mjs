import test from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { legs, board, qualifies, recordId, marginKey } = await importBrowserModule(
  new URL("../src/arcade-tour.ts", import.meta.url),
);

test("Existing game records count only for the appropriate cup and course", () => {
  const scores = new Map([
    ["graphysx.sillage.v1.0", "1450"],
    ["graphysx.decale.v1.4", "25"],
    ["graphysx.impact.v1.bridge", "68.5"],
    ["graphysx.duo.v1.port", "5"],
    ["graphysx.fronde.v1.earth", "4.12"],
    ["graphysx.harbor.v1.convoy", "56.9"],
    ["graphysx.rebond.v1", "42"],
  ]);
  const read = () => board((key) => scores.get(key));
  assert.deepEqual(
    read().map((c) => c.count),
    [2, 2, 2],
  );
  assert.deepEqual(
    read().map((c) => c.next),
    [1, 0, 0],
  );
  scores.set(marginKey, "2");
  assert.deepEqual(
    read().map((c) => c.count),
    [3, 3, 2],
  );
});
test("Three distinct challenges per title share only the solo win margin", () => {
  const records = new Map();
  for (const [i, cup] of [0, 1, 2].entries()) {
    for (const s of legs) {
      const k = recordId(s, cup);
      if (s.id !== "rebond") assert.equal(records.has(k), false);
      records.set(k, s.id === "rebond" ? i + 1 : s.id === "duo" ? 8 : 1);
    }
    const state = board((key) => records.get(key));
    assert.equal(state.filter((c) => c.won).length, i + 1);
    assert.equal(state[cup].next, -1);
  }
  assert.equal(records.size, 19);
});
test("Reject corrupt, incomplete and out-of-bounds results", () => {
  for (const s of legs) for (const v of [0, -1, NaN, Infinity]) assert.equal(qualifies(s, 0, v), false);
  for (const [name, value] of [
    ["rebond", 6],
    ["duo", 3],
    ["impact", 61],
    ["fronde", 7.1],
    ["harbor", 46],
    ["decale", 2.3],
    ["sillage", 1.25],
  ]) {
    assert.equal(
      qualifies(
        legs.find((s) => s.id === name),
        0,
        value,
      ),
      false,
    );
  }
});
