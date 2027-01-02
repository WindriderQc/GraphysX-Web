import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { createFingerHold } = await importBrowserModule(new URL("../src/station/finger-hold.ts", import.meta.url));
const { allLines, createNestorBoard, plainly } = await importBrowserModule(new URL("../src/station/nestor-board.ts", import.meta.url));
const FRAME = 1 / 72;
const button = (id, x, more = {}) => ({ id, x, y: 0, width: 0.12, height: 0.05, ready: true, seconds: 2, ...more });
const buttons = [button("deny", -0.135), button("once", 0.135)];
const at = (x, z, more = {}) => ({ hand: "right", sure: true, x, y: 0, z, ...more });

/** Runs a finger's path, one entry a frame, and tells what was pressed, and when. */
function run(path, { hold = createFingerHold(), rows = buttons, seconds = FRAME } = {}) {
  const done = [];
  path.forEach((fingers, index) => { const step = hold.step([fingers].flat(), rows, seconds); if (step.done) done.push([step.done, index]); });
  return done;
}
const stay = (finger, seconds) => Array.from({ length: Math.round(seconds / FRAME) }, () => finger);

test("a finger kept two seconds answers once, and only the button it is on", () => {
  const done = run([at(0.135, 0.08), ...stay(at(0.135, 0), 5)]);
  assert.equal(done.length, 1);
  assert.equal(done[0][0], "once");
  assert.ok(Math.abs(done[0][1] * FRAME - 2) < 0.05, `after ${done[0][1] * FRAME} s`);
});

test("every doubt is a no: let go early, a hand lost for one frame, a slide, a frame too long", () => {
  const near = at(0.135, 0.08), on = at(0.135, 0), lost = at(0.135, 0, { sure: false });
  assert.deepEqual(run([near, ...stay(on, 1.9), near, ...stay(near, 1)]), [], "let go too early");
  assert.deepEqual(run([near, ...stay(on, 1.9), lost, ...stay(on, 5)]), [], "lost, then back on the button: it must leave first");
  assert.deepEqual(run([near, ...stay(on, 1.9), [], ...stay(on, 5)]), [], "its source gone");
  assert.deepEqual(run([near, ...stay(on, 1.9), at(0, 0), ...stay(on, 1.9)]), [], "slid off: the count starts again");
  assert.deepEqual(run([near, ...stay(on, 1.9), at(0.135, -0.06), ...stay(on, 1)]), [], "through the board");
  const hold = createFingerHold();
  assert.deepEqual(run([near, ...stay(on, 1.9)], { hold }), []);
  assert.equal(hold.step([on], buttons, 0.4).done, null, "a stalled frame does not count");
  assert.deepEqual(run(stay(on, 1), { hold }), []);
});

test("a board that comes under a finger, or a button that is not ready, takes nothing", () => {
  assert.deepEqual(run(stay(at(0.135, 0), 5)), []);
  assert.deepEqual(run([at(0.135, 0.08), ...stay(at(0.135, 0), 5)], { rows: [buttons[0], button("once", 0.135, { ready: false })] }), []);
  const hold = createFingerHold();
  run([at(0.135, 0.08), ...stay(at(0.135, 0), 1.9)], { hold });
  hold.reset(); // Another request took the place of the first.
  assert.deepEqual(run(stay(at(0.135, 0), 5), { hold }), []);
  assert.deepEqual(run([at(0, 0.08), at(0, 0), at(0, 0), at(0, 0)], { rows: [button("more", 0, { seconds: 0 })] }), [["more", 1]], "a plain touch presses once");
});

test("the other hand does not take over the count", () => {
  const left = { ...at(0.135, 0), hand: "left" };
  assert.deepEqual(run([[at(0.135, 0.08), { ...left, z: 0.08 }], ...stay(at(0.135, 0), 1.5), ...stay([at(0.135, 0.08), left], 1.5)]), []);
});

test("the whole command is there, and nothing hides in it", () => {
  const measure = (text) => [...text].length * 10;
  const command = `rm -rf ${"x".repeat(95)} && echo done\n  next line`;
  const lines = allLines(measure, command, 300);
  assert.equal(lines.join(""), command.replace("\n", ""));
  assert.ok(lines.every((line) => measure(line) <= 300));
  assert.equal(plainly("ls\u202e txt.sh\u200b\u0007"), "ls\\u{202e} txt.sh\\u{200b}\\u{7}");
  assert.equal(plainly("a\r\nb\tc\u00a0d"), "a\nb⇥ c\\u{a0}d");
  assert.equal(plainly("échappé 'été' — ok 👍"), "échappé 'été' — ok 👍");
});

// ---- the board itself, with a canvas that only measures
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const head = { position: new Vector3(0, 0, 0), forward: new Vector3(0, 0, -1) };
function visit(request) {
  const sent = [], board = createNestorBoard();
  let card = request;
  const voice = { version: 1, read() {}, start() {}, pause() {}, approval: () => card, picture: () => null,
    answer(id, choice) { if (!card || card.id !== id || card.answered) return false; sent.push([id, choice]); return true; } };
  const tick = (tip, seconds = FRAME) => board.tick(seconds, voice, head, [{ hand: "right", tip }]);
  const press = (id, seconds) => {
    const at = board.buttonAt(id), away = at.clone().add(new Vector3(0, 0, 0.1));
    tick(away);
    for (let spent = 0; spent < seconds; spent += FRAME) tick(at);
    tick(away);
  };
  tick(null);
  return { board, sent, tick, press, set(next) { card = next; } };
}
const request = (more = {}) => ({ id: "p", title: "Nestor demande ton accord", reason: "redémarrer", command: "docker restart x", where: "UGFrank", truncated: false, warning: "", answered: false, status: "",
  notice: "Sans réponse d'ici 4:59, la commande est refusée.", choices: [{ choice: "deny", label: "Refuser", ready: true }, { choice: "once", label: "Autoriser une fois", ready: true }], ...more });

test("allowed once, with the finger kept there; refused the same way", () => {
  for (const choice of ["once", "deny"]) {
    const visited = visit(request());
    visited.press(choice, 1.8);
    assert.deepEqual(visited.sent, [], "too short");
    visited.press(choice, 2.2);
    assert.deepEqual(visited.sent, [["p", choice]]);
    visited.press(choice, 2.2);
    assert.equal(visited.sent.length, 1, "never twice");
  }
});

test("a long command is allowed only once read to its end, and can be refused before", () => {
  const visited = visit(request({ command: "x\n".repeat(40) }));
  const { pages } = visited.board.state();
  assert.ok(pages >= 4);
  visited.press("once", 3);
  assert.deepEqual(visited.sent, []);
  for (let page = 1; page < pages; page += 1) visited.press("more", 0.05);
  assert.equal(visited.board.state().page, pages - 1);
  visited.press("once", 2.2);
  assert.deepEqual(visited.sent, [["p", "once"]]);
  const other = visit(request({ command: "x\n".repeat(40) }));
  other.press("deny", 2.2);
  assert.deepEqual(other.sent, [["p", "deny"]]);
});

test("a request that expired, or was settled elsewhere, says so and sends nothing", () => {
  const expired = visit(request());
  const at = expired.board.buttonAt("once");
  expired.tick(at.clone().add(new Vector3(0, 0, 0.1)));
  for (let spent = 0; spent < 1.5; spent += FRAME) expired.tick(at);
  expired.set(request({ answered: true, status: "Cette demande n'attend plus de réponse." }));
  for (let spent = 0; spent < 2; spent += FRAME) expired.tick(at);
  assert.deepEqual(expired.sent, []);
  assert.match(expired.board.state().status, /n'attend plus/);

  const settled = visit(request());
  settled.set(null);
  settled.tick(null);
  assert.match(settled.board.state().status, /Rien n'est parti d'ici/);
  for (let spent = 0; spent < 5; spent += 0.1) settled.tick(null, 0.1);
  assert.equal(settled.board.buttonAt("once"), null, "then it goes away");
  settled.set(request({ id: "q" }));
  settled.tick(null);
  assert.equal(settled.board.state().asked, "q", "the next one comes");
});

test("once answered, it says what his page says, or that the answer left", () => {
  const visited = visit(request());
  visited.press("once", 2.2);
  visited.set(request({ answered: true, status: "Envoi de ta réponse…" }));
  visited.tick(null);
  assert.match(visited.board.state().status, /Envoi/);
  visited.set(null);
  visited.tick(null);
  assert.equal(visited.board.state().status, "Ta réponse est partie.");
  const unsure = visit(request());
  unsure.press("once", 2.2);
  unsure.set(request({ answered: true, status: "Envoi de ta réponse…" }));
  unsure.tick(null);
  unsure.set(request({ answered: true, status: "Réponse non confirmée." }));
  unsure.tick(null);
  unsure.set(null);
  unsure.tick(null);
  assert.equal(unsure.board.state().status, "Réponse non confirmée.", "never told as received");
});

test("out of the headset nothing is drawn, and nothing answers", () => {
  const visited = visit(request());
  const at = visited.board.buttonAt("once");
  for (let spent = 0; spent < 5; spent += FRAME) visited.board.tick(FRAME, { version: 1, approval: () => request(), answer: () => assert.fail("sent") }, null, [{ hand: "right", tip: at }]);
  assert.equal(visited.board.group.children[0].visible, false);
});
