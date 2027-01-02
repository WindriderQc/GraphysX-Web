import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
const { buildSillage, flight, routeGates, readGates, step } = await importBrowserModule(
  new URL("../src/sillage-scene.ts", import.meta.url),
);
const idle = { x: 0, y: 0, boost: false };
test("Each course stores ordinary v2 rings with the archived aircraft, Earth and sky", () => {
  const source = JSON.parse(
    readFileSync(new URL("../public/assets/ports/archive-playground.json", import.meta.url), "utf8"),
  );
  const assets = source.assets.filter((a) => /Airplane|earth|asteroids/.test(a.source));
  assert.equal(assets.length, 8);
  for (const a of assets)
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL("../public" + a.url, import.meta.url)))
        .digest("hex"),
      a.sha256,
    );
  for (const [level, n] of [8, 12, 16].entries()) {
    const scene = buildSillage(level);
    validateStoredSceneDefinition(JSON.parse(JSON.stringify(scene)));
    assert.equal(scene.entities.filter((e) => e.type === "torus").length, n);
    assert.equal(scene.entities.find((e) => e.id === "sl-plane").asset.id, "archive-playground-airplane");
    assert.equal(scene.environment.sky, "playground-asteroids");
    assert.equal(scene.entities.find((e) => e.id === "sl-earth").material.texture.id, "playground-earth");
  }
});
test("Crossing time, speed bonus and consecutive perfects use the crossing plane even between ticks", () => {
  const gates = routeGates(0)
    .slice(0, 3)
    .map((g) => ({ ...g, x: 0, y: 10 }));
  for (const boost of [false, true]) {
    const run = flight(0, gates);
    for (let i = 0; i < 10 / step; i++) run.tick({ ...idle, boost });
    const s = run.state();
    const time = 72 / (boost ? 16.5 : 11);
    assert.ok(Math.abs(time - s.time) < 1e-9);
    assert.equal(s.perfect, 3);
    assert.equal(s.score, 510 + Math.round((72 / 11 - time) * 100));
    assert.ok(s.won);
    assert.equal(s.next, null);
  }
});
test("A miss breaks the chain, the third ends play, and a final hit can still win with one life", () => {
  const gates = routeGates(0)
    .slice(0, 5)
    .map((g, i) => ({ ...g, x: i % 2 ? 10 : 0, y: 10 }));
  const result = () => {
    const game = flight(0, gates);
    for (let i = 0; i < 15 / step; i++) game.tick(idle);
    return game.state();
  };
  assert.equal(result().score, 450);
  assert.ok(result().won);
  gates[4].x = -10;
  assert.equal(result().misses, 3);
  assert.equal(result().won, false);
});
test("Studio gates sort by depth, reject overlaps and keep moving around their edited X", () => {
  const pieces = buildSillage(2)
    .entities.filter((e) => e.type === "torus")
    .map((p) => ({
      ...p,
      position: p.transform.position,
      rotationDegrees: [0, 0, 0],
      scale: [1, 1, 1],
      visible: true,
    }));
  pieces[1].position[0] = -2;
  const gates = readGates([...pieces].reverse());
  const run = flight(2, gates);
  assert.equal(gates[1].x, -2);
  assert.ok(gates[1].moving);
  assert.ok(Math.abs(run.gateAt(1, 0).x + 2 - 1.9 * Math.sin(1)) < 1e-8);
  assert.notEqual(run.gateAt(1, 0).x, run.gateAt(1, 1).x);
  assert.equal(gates[1].x, -2);
  pieces[1].position[2] = pieces[0].position[2];
  assert.throws(() => readGates(pieces), /Invalid route/);
});
