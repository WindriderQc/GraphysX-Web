import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { NESTOR_PAGE, NESTOR_COLOURS, nestorView, openNestorPage } = await importBrowserModule(new URL("../src/station/nestor-voice.ts", import.meta.url));
const reading = (state, more = {}) => ({ ready: true, state, active: !["idle", "paused", "error", "reviewing"].includes(state), asleep: false, input: 0, speech: 0, words: "", ...more });

test("every state of AgentX's conversation has its words", () => {
  const said = Object.fromEntries(["idle", "paused", "reviewing", "starting", "resuming", "recovering", "listening", "hearing", "transcribing", "waiting", "thinking", "preparing", "speaking", "error"]
    .map((state) => [state, nestorView(reading(state)).mood]));
  assert.deepEqual(said, { idle: "off", paused: "off", reviewing: "off", starting: "coming", resuming: "coming", recovering: "coming", listening: "listening", hearing: "hearing",
    transcribing: "thinking", waiting: "thinking", thinking: "thinking", preparing: "thinking", speaking: "speaking", error: "failed" });
  for (const mood of Object.values(said)) assert.match(NESTOR_COLOURS[mood], /^#[0-9a-f]{6}$/);
});

test("waiting for his name is told apart from listening, and an error keeps its reason", () => {
  assert.equal(nestorView(reading("listening", { asleep: true })).words, "Dis « Hey Nestor »");
  assert.equal(nestorView(reading("error", { words: "Microphone start timed out." })).detail, "Microphone start timed out.");
});

test("sound levels are the speaker's own, kept between 0 and 1", () => {
  assert.equal(nestorView(reading("speaking", { speech: 3, input: 0.2 })).level, 1);
  assert.equal(nestorView(reading("hearing", { speech: 0.9, input: 0.2 })).level, 0.2);
  assert.equal(nestorView(reading("thinking", { speech: 0.9, input: 0.2 })).level, 0);
});

function page(contentWindow) {
  const frame = { style: {}, setAttribute() {}, remove() { this.gone = true; }, contentWindow };
  return { frame, doc: { createElement: () => frame, body: { append() {} } } };
}
globalThis.window ??= globalThis;

test("his page is a hidden frame on this origin, allowed the microphone", async () => {
  const bridge = { version: 1, read: () => reading("idle"), start: () => true, pause: () => true };
  const { frame, doc } = page({ AgentXStationVoice: bridge });
  const opened = openNestorPage(doc);
  assert.equal(await opened.bridge, bridge);
  assert.equal(frame.src, NESTOR_PAGE);
  assert.ok(NESTOR_PAGE.startsWith("/"), "never another origin");
  assert.match(frame.allow, /microphone/);
  opened.remove();
  assert.equal(frame.gone, true);
});

test("a page that never comes, refuses, or speaks another version gives nothing", async () => {
  const silent = { version: 2, read: () => reading("idle") };
  const refused = Object.defineProperty({}, "AgentXStationVoice", { get() { throw new Error("cross-origin"); } });
  for (const contentWindow of [{}, null, { AgentXStationVoice: silent }, refused, { AgentXStationVoice: { version: 1, read: () => reading("idle", { ready: false }) } }])
    assert.equal(await openNestorPage(page(contentWindow).doc, NESTOR_PAGE, 0.2).bridge, null);
});
