import test from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
import { build } from "vite";
import { fileURLToPath } from "node:url";
const { output } = await build({
  configFile: false,
  publicDir: false,
  logLevel: "silent",
  ssr: { noExternal: true },
  build: {
    ssr: fileURLToPath(new URL("../src/decale-scene.ts", import.meta.url)),
    target: "node22",
    write: false,
  },
});
const { buildDecale, cellAt, center } = await import(
  "data:text/javascript;base64," + Buffer.from(output[0].code).toString("base64")
);
const { decode, puzzles, advance, hint, filled } = await importBrowserModule(
  new URL("../src/decale-puzzle.ts", import.meta.url),
);

test("Décale fits the 25 original floor quads and stores each board", () => {
  for (const i of puzzles.keys()) {
    const scene = buildDecale(i);
    validateStoredSceneDefinition(JSON.parse(JSON.stringify(scene)));
    const shell = scene.entities.find((e) => e.id === "common-room-shell").mesh;
    const edges = new Set();
    let count = 0;
    for (let k = 0; k < shell.indices.length; k += 3) {
      const points = shell.indices.slice(k, k + 3).map((n) => shell.positions.slice(3 * n, 3 * n + 3));
      if (points.some((p) => Math.abs(p[1]) > 0.0001)) continue;
      count++;
      for (const [x, , z] of points) for (const v of [x, z]) edges.add(Math.round(v * 2) / 2);
    }
    assert.equal(count, 50);
    assert.deepEqual(
      [...edges].sort((a, b) => a - b),
      [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5],
    );
    for (let j = 0; j < 25; j++) assert.equal(cellAt(center(j)), j);
  }
});
test("All ten puzzles have shortest solutions of increasing length", () => {
  const solutions = [
    "UU",
    "RRRUULD",
    "RRURULULD",
    "RDLDLLUULUR",
    "LLDDRUURRDLULDD",
    "LDDLDRRRUUDDDRUUU",
    "RRUUDDDRRUULDLLUUURDD",
    "LLDLDDRUDDRUURRDLLDLULURRR",
    "LLDLULUURDRRLLDUUURRDDURDDLULD",
    "DDRRUULRUULDRDDDLLLUUURRLDDRURDUUDLLURURD",
  ];
  assert.equal(puzzles.length, 10);
  puzzles.forEach(({ plan }, i) => {
    const board = decode(plan);
    assert.equal(hint(board, board).steps, solutions[i].length);
    let p = board;
    for (const dir of solutions[i]) {
      p = advance(board, p, dir);
      assert.ok(p);
    }
    assert.equal(filled(board, p), p.crates.length);
  });
});
test("No wrapping, double pushes, walking through walls or moving a stuck crate", () => {
  const b = decode("o...@/..#../.$$../...../.....");
  assert.equal(advance(b, b, "R"), null);
  assert.equal(advance(b, { ...b, player: 10 }, "R"), null);
  assert.equal(advance(b, { ...b, player: 17 }, "U"), null);
  assert.equal(hint(b, { player: 5, crates: [24] }), "stuck");
});
