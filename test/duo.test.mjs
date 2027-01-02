import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
const { buildDuo, decks, startRound, deal, validDeck } = await importBrowserModule(
  new URL("../src/duo-scene.ts", import.meta.url),
);
const { GRAPHYSX_AGENT_WORLD_ASSET_CATALOG: assets } = await importBrowserModule(
  new URL("../src/agent-world-asset-catalog.ts", import.meta.url),
);
const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const { models } = read("public/assets/ports/archive-dominus.json");
const { entries } = read("src/content/object-library-placements.json");

test("All eighteen models are exact Dominus entries in ObjectLibrary and each layout is a stored v2 document", () => {
  const selected = new Set();
  assert.deepEqual(
    decks.map((d) => d.pieces.length),
    [4, 6, 8],
  );
  for (const deck of decks)
    for (const duel of [true, false])
      for (const portrait of [true, false]) {
        const scene = buildDuo(deck, duel, portrait);
        validateStoredSceneDefinition(JSON.parse(JSON.stringify(scene)));
        const cards = scene.entities.filter((e) => e.tags?.includes("duo-card"));
        assert.equal(cards.length, 2 * deck.pieces.length);
        assert.ok(validDeck(cards.map((e) => e.asset.id)));
        assert.equal(new Set(cards.map((c) => c.transform.position.join())).size, cards.length);
        for (const card of cards) {
          const { id } = card.asset;
          const asset = assets.find((a) => a.id === id);
          const source = models.find((m) => m.url === asset.url);
          assert.ok(source && card.tags.includes("dominus-model:" + source.id), id);
          assert.ok(
            entries.some((x) => x.kind === "dominus" && x.record.name.toLowerCase() === source.id),
            id,
          );
          assert.equal(Boolean(card.asset.colorKey), source.colorKey, id);
          assert.equal(card.tags.includes("duo-local"), duel);
          const pair = cards.find((c) => c !== card && c.asset.id === id);
          assert.notDeepEqual(pair.transform.rotationDegrees, card.transform.rotationDegrees);
          selected.add(id);
        }
      }
  assert.equal(selected.size, 18);
  assert.deepEqual(
    deal(2, () => 0),
    [1, 2, 3, 0],
  );
  assert.equal(validDeck(["a", "a", "b", "c"]), false);
});
test("A missed pair waits, locks selection, then hands off once. A match keeps the turn", () => {
  const round = startRound(["a", "b", "a", "b"], true);
  assert.equal(round.pick(0), true);
  assert.equal(round.pick(0), false);
  round.pick(1);
  assert.equal(round.pick(2), false);
  assert.equal(round.step(1.3), false);
  assert.equal(round.state().turn, 0);
  assert.equal(round.step(0.11), true);
  assert.equal(round.step(2), false);
  assert.deepEqual(round.state().open, []);
  round.pick(2);
  round.pick(0);
  assert.equal(round.pick(0), false);
  assert.equal(round.state().turn, 1);
  round.pick(1);
  round.pick(3);
  assert.deepEqual(round.state().scores, [0, 2]);
  assert.equal(round.state().done, true);
  assert.equal(round.state().tries, 3);
});
test("Each player can score in a tied game, and solo never passes control", () => {
  for (const duel of [true, false]) {
    const r = startRound(["a", "b", "c", "a", "b", "c", "d", "d"], duel);
    for (const i of [0, 3, 1, 4, 2, 6]) r.pick(i);
    r.step(5);
    for (const i of [2, 5, 6, 7]) r.pick(i);
    assert.equal(r.state().done, true);
    assert.deepEqual(r.state().scores, duel ? [2, 2] : [4, 0]);
  }
});
