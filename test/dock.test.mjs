import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const data = await importBrowserModule(new URL("../src/station/dock-data.ts", import.meta.url));
const { demoTasks, projectDemo, demoDock } = await importBrowserModule(new URL("../src/station/dock-demo.ts", import.meta.url));
const { CROWN_CENTRE, CROWN_LEVEL, FLEET_LAYOUT, MODULE_SCALE } = await importBrowserModule(new URL("../src/station/station-model.ts", import.meta.url));
const { pileHeight, tankerBerth, tankerLength } = await importBrowserModule(new URL("../src/station/dock-model.ts", import.meta.url));

const NOW = Date.parse("2026-12-24T15:00:00Z");
const human = (code, tone, rank) => ({ code, actor: "human", attention: true, rank, tone, label: `Label ${code}`, detail: "Core's own detail.", action: "Core's own action.", reference: "/pipeline?task=9601", lastEvidenceAt: "2026-12-13T15:00:00.000Z" });
// The shape AgentX V3D-A1 serves at /owner/work/data/dock (sourceReader adds state and checkedAt).
function coreAnswer(overrides = {}) {
  return {
    state: "read", checkedAt: "2026-12-24T15:00:01.000Z", observedAt: "2026-12-24T15:00:00.000Z", services: ["agentx", "core"],
    counts: { queued: 3, in_progress: 1, review: 1, blocked: 1, done: 1 }, hasMore: false,
    piles: [{ epic: "Station", count: 2 }, { epic: "Voix", count: 1 }],
    waitingCount: 2,
    waiting: [
      { pipelineId: "9605", title: "Blocked", status: "blocked", epic: "", priority: 2, attempts: 1, startedAt: null, nextAction: human("inspect_blocker", "blocked", 0) },
      { pipelineId: "9601", title: "Review", status: "review", epic: "Station", priority: 1, attempts: 1, startedAt: null, nextAction: human("human_review", "review", 1) },
    ],
    archived: 0,
    running: [{ pipelineId: "9609", title: "Running", status: "in_progress", epic: "Station", priority: 1, attempts: 1, startedAt: "2026-12-24T14:30:00.000Z",
      nextAction: { code: "observe_progress", actor: "worker", attention: false, rank: 5, tone: "running", label: "Worker running", detail: null, action: null, reference: "/pipeline?task=9609", lastEvidenceAt: null } }],
    delivered: { count: 1, recent: [{ pipelineId: "9606", title: "Done", at: "2026-12-24T14:55:00.000Z" }] },
    heavyWork: { observedAt: "2026-12-24T15:00:00.000Z", summary: { schema: "agentx.heavy-work-summary/v1", total: 3, active: 3, counts: { action_required: 0 } },
      live: [{ id: "h3", title: "Running", phase: "dispatching", kind: "benchmark" }],
      convoys: [{ id: "h1", title: "Same lot", phase: "automatic_queue", requestCount: 2, actor: "core", code: "wait_admission", detail: "In order." }] },
    executors: { checkedAt: "2026-12-24T15:00:00.000Z", executors: [{ id: "ugalien-opencode", label: "UGAlien", capacity: 1, enabled: true, acceptNewWork: true }] },
    ...overrides,
  };
}

test("dock: Core's answer parses, alone, as its route answers it, or inside /owner/work/data", () => {
  const dock = data.parseDock(coreAnswer());
  assert.ok(dock);
  assert.equal(dock.waitingCount, 2);
  assert.deepEqual(dock.waiting.map((task) => task.pipelineId), ["9605", "9601"]);
  assert.equal(dock.heavyWork.convoys[0].requestCount, 2);
  assert.equal(dock.executors.executors[0].label, "UGAlien");
  assert.equal(dock.demo, false);
  assert.ok(data.parseDock({ pipeline: {}, registry: {}, dock: coreAnswer() }));
  const { state: _state, checkedAt: _checked, ...bare } = coreAnswer();
  assert.ok(data.parseDock(bare));
});

test("dock: a reading that breaks the contract is refused whole", () => {
  assert.equal(data.parseDock({ state: "unavailable", reason: "timeout", checkedAt: "2026-12-24T15:00:00Z" }), null);
  assert.equal(data.parseDock(coreAnswer({ counts: { queued: -1, in_progress: 0, review: 0, blocked: 0, done: 0 } })), null);
  // The sas holds only what waits for a human: a row that does not is a breach, not a filter.
  const notHuman = coreAnswer();
  notHuman.waiting[0].nextAction.actor = "agent";
  assert.equal(data.parseDock(notHuman), null);
  assert.equal(data.parseDock(coreAnswer({ waitingCount: 1 })), null, "fewer waiting than listed");
  assert.equal(data.parseDock(coreAnswer({ heavyWork: { summary: {} } })), null);
  // Optional sources Core could not read are null, and that is allowed.
  assert.ok(data.parseDock(coreAnswer({ heavyWork: null, executors: null })));
  // A reference is only ever a path in Core.
  const away = coreAnswer();
  away.waiting[0].nextAction.reference = "https://example.com/x";
  assert.equal(data.parseDock(away).waiting[0].nextAction.reference, null);
});

test("dock: the last reading wins, an older one is refused, and silence turns it stale", () => {
  const live = data.createDockLiveState(25_000);
  assert.equal(live.view(NOW).status, "none");
  assert.equal(live.set(null, NOW), true);
  assert.equal(live.view(NOW).status, "unavailable");
  assert.equal(live.set(coreAnswer(), NOW), true);
  assert.equal(live.view(NOW + 10_000).status, "available");
  assert.equal(live.set(coreAnswer({ observedAt: "2026-12-24T14:59:00.000Z" }), NOW + 11_000), false, "out of order");
  assert.equal(live.set(null, NOW + 12_000), true);
  assert.equal(live.view(NOW + 24_000).status, "available");
  assert.equal(live.view(NOW + 26_000).status, "stale");
  assert.equal(live.view(NOW + 26_000).dock.observedAt, "2026-12-24T15:00:00.000Z");
});

test("dock demo: with 300 made-up tasks the sas shows only what waits for a gesture", () => {
  const rows = demoTasks(NOW, 300);
  assert.equal(rows.length, 300);
  const dock = projectDemo(rows, NOW);
  const expected = rows.filter((row) => row.status !== "done" && row.nextAction.attention && row.nextAction.actor === "human");
  assert.ok(expected.length > 0 && expected.length < 48);
  assert.equal(dock.waitingCount, expected.length);
  assert.deepEqual(dock.waiting.map((row) => row.pipelineId).sort(), expected.map((row) => row.pipelineId).sort());
  assert.ok(dock.waiting.every((row) => row.nextAction.attention && row.nextAction.actor === "human"));
  // Core's rank orders it: blocked (rank 0) before review (rank 1).
  const ranks = dock.waiting.map((row) => row.nextAction.rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  assert.equal(dock.piles.reduce((sum, pile) => sum + pile.count, 0), dock.counts.queued);
  assert.ok(dock.archived > 0, "reviews and blocks that need nobody go to the archive shelf");
  assert.equal(Object.values(dock.counts).reduce((sum, n) => sum + n, 0), 300);
  // The demo goes through the same contract as Core's reading.
  const parsed = data.parseDock(JSON.parse(JSON.stringify(demoDock(NOW))));
  assert.ok(parsed);
  assert.equal(parsed.demo, true);
});

test("dock: a pile has one box a task up to five, then follows a log scale", () => {
  assert.equal(pileHeight(0), 0);
  for (let n = 1; n <= 5; n += 1) assert.equal(pileHeight(n), n, "three tasks, three boxes");
  assert.equal(pileHeight(10), 6);
  assert.equal(pileHeight(100), 7);
  assert.equal(pileHeight(1000), 9);
  assert.equal(pileHeight(100000), 9);
  for (let n = 1; n < 2000; n += 1) assert.ok(pileHeight(n + 1) >= pileHeight(n));
});

test("dock: the ribbon is the sas in Core's order, seven entries at most, verb object age", () => {
  const dock = data.parseDock(demoDock(NOW));
  const ribbon = data.dockRibbon(dock, NOW);
  assert.ok(ribbon.length <= 7 && ribbon.length === Math.min(7, dock.waiting.length));
  assert.deepEqual(ribbon.map((entry) => entry.object), dock.waiting.slice(0, 7).map((row) => row.pipelineId));
  const core = data.parseDock(coreAnswer());
  assert.deepEqual(data.dockRibbon(core, NOW).map((entry) => entry.text), ["Débloquer 9605 · 11 j", "Revoir 9601 · 11 j"]);
  assert.equal(data.ageWords("2026-12-24T14:48:00Z", NOW), "12 min");
  assert.equal(data.ageWords("2026-12-24T12:00:00Z", NOW), "3 h");
});

test("dock: the summary sentence and the cards use Core's words", () => {
  const dock = data.parseDock(coreAnswer());
  assert.match(data.dockSummary(dock, "available"), /^2 décisions t'attendent\. L'agent de code d'UGAlien travaille sur 9609\. 3 tâches en file\.$/);
  assert.match(data.dockSummary(dock, "stale"), /^Données de \d+ h \d\d, plus mises à jour\./);
  assert.match(data.dockSummary(null, "none"), /pas de données/);
  const card = data.containerCard(dock.waiting[1], dock, NOW);
  assert.equal(card.status, "Label human_review");
  assert.equal(card.title, "9601 · Review");
  assert.ok(card.lines.includes("Core's own detail."));
  assert.ok(card.lines.includes("À faire : Core's own action."));
  assert.ok(card.lines.includes("Core : /pipeline?task=9601"));
  assert.ok(card.lines.length <= 6);
  assert.match(data.convoyCard(dock.heavyWork.convoys[0], dock).status, /^×2 · En file$/, "a code this page does not know yet keeps a plain word");
  assert.ok(data.convoyCard(dock.heavyWork.convoys[0], dock).lines.includes("In order."), "and Core's own detail");
  // Every state has a word and a glyph or pattern, not only a colour.
  for (const look of Object.values(data.DOCK_LOOK)) assert.ok(look.word && look.pattern);
});

test("dock: an arm says what it stands for, then what it does", () => {
  const busy = data.parseDock(coreAnswer());
  const id = "dock:arm:ugalien-opencode:0";
  const working = data.armCard(id, busy, "available", NOW);
  assert.equal(working.title, "L'agent de code d'UGAlien");
  assert.equal(working.status, "Au travail sur la tâche 9609");
  assert.equal(working.lines[0], "Ce bras, c'est une IA locale qui programme sur UGAlien");
  assert.ok(working.lines.some((line) => line.startsWith("Il tient : ")));
  const idle = data.parseDock(coreAnswer({ running: [] }));
  const resting = data.armCard(id, idle, "available", NOW);
  assert.match(resting.status, /^Au repos/);
  assert.ok(resting.lines.includes("3 en file : il en prend une si tu l'autorises"), "why it rests while tasks wait");
  for (const card of [working, resting]) assert.ok(card.lines.length <= 6 && card.lines.every((line) => line.length <= 56), JSON.stringify(card.lines));
  assert.match(data.armCard(id, idle, "stale", NOW).status, /^À \d+ h \d\d : Au repos/);
  const off = data.parseDock(coreAnswer({ running: [], executors: { checkedAt: null, executors: [{ id: "x", label: "devX", capacity: 1, enabled: false, acceptNewWork: false }] } }));
  assert.deepEqual([data.armCard("dock:arm:x:0", off, "available", NOW).title, data.armCard("dock:arm:x:0", off, "available", NOW).status], ["L'agent de code de devX", "Désactivé"]);
  assert.equal(data.armCard("dock:arm:other:0", idle, "available", NOW), null);
});

test("dock: an arm never claims a task nobody has been heard on", () => {
  const silent = coreAnswer();
  silent.running[0].nextAction = { ...silent.running[0].nextAction, code: "wait_worker", actor: "agent" };
  const dock = data.parseDock(silent);
  assert.deepEqual(data.armLoads(dock).map((load) => load.task), [null]);
  assert.deepEqual(data.unattributed(dock).map((task) => task.pipelineId), ["9609"]);
  assert.match(data.dockSummary(dock, "available"), /est au repos\. 1 tâche en cours, sans nouvelles de qui la fait\./);
});

test("dock: uncertain heavy work asks for a gesture, and old readings say so on every card", () => {
  const answer = coreAnswer();
  answer.heavyWork.summary.counts = { action_required: 1, uncertain: 2 };
  answer.heavyWork.live = [{ id: "h9", title: "Image", phase: "uncertain", kind: "image" }];
  const dock = data.parseDock(answer);
  assert.ok(data.dockCard(dock, "available").lines.some((line) => line.includes("3 attendent ton geste")));
  const [job] = dock.heavyWork.live;
  const fresh = data.liveCard(job, dock, "available");
  assert.equal(fresh.status, "À vérifier");
  assert.ok(fresh.lines.includes("Orange : il attend ton geste"));
  const old = [data.liveCard(job, dock, "stale"), data.convoyCard(dock.heavyWork.convoys[0], dock, "stale"), data.containerCard(dock.waiting[0], dock, NOW, "stale")];
  for (const card of old) assert.equal(card.colour, data.DOCK_LOOK.stale.colour, `${card.title} is grey`);
  assert.match(old[2].status, /^À \d/, "the container's state is dated");
});

test("dock: a pile, the archives and the deliveries say what they are", () => {
  const dock = data.parseDock(demoDock(NOW));
  const inbox = dock.piles.find((pile) => pile.epic === "MCP Inbox");
  const card = data.pileCard("MCP Inbox", inbox.count, dock, "available");
  assert.equal(card.title, "MCP Inbox");
  assert.equal(card.status, `Démo · ${inbox.count} tâche${inbox.count > 1 ? "s" : ""} en file`);
  assert.ok(card.lines.includes("Celle-ci : tâches déposées sans projet précisé"));
  assert.ok(!data.pileCard("Voix", 3, dock, "available").lines.some((line) => line.startsWith("Celle-ci")));
  assert.ok(data.pileCard("Autres", 3, dock, "available").lines.includes("Celle-ci : les plus petits projets, réunis"));
  const delivered = data.deliveredCard(dock, "available", NOW);
  assert.ok(delivered.lines[2].startsWith(dock.delivered.recent[0].pipelineId));
  assert.match(delivered.lines[1], /clignote/, "why one of them blinks");
  assert.match(data.archivesCard(dock, "available").lines.join(" "), /Pas terminées.*Les terminées sont les étoiles/);
  for (const each of [card, delivered, data.archivesCard(dock, "stale")]) assert.ok(each.lines.length <= 6 && each.lines.every((line) => line.length <= 56), JSON.stringify(each.lines));
});

test("dock: every tanker has its own berth, and says what it waits for", () => {
  // The longest tanker everywhere: the bodies stay apart.
  const half = tankerLength(1000) / 2;
  assert.ok(tankerLength(1) < tankerLength(10) && tankerLength(10) < tankerLength(100) && tankerLength(100000) === tankerLength(100));
  const berths = Array.from({ length: 16 }, (_, index) => tankerBerth(index));
  for (const [i, a] of berths.entries()) for (const b of berths.slice(i + 1)) {
    // On their rails: end to end along the bridge, or side by side across it.
    const apart = Math.abs(a.y - b.y) >= half * 2 + 0.03 || Math.abs(a.x - b.x) >= 0.032 + 0.04;
    assert.ok(apart, `berths ${a.toArray()} and ${b.toArray()}`);
  }
  const dock = data.parseDock(demoDock(NOW));
  const ordered = data.convoysInOrder(dock.heavyWork.convoys);
  assert.deepEqual(ordered.map(data.convoyWaits), [true, true, true, true, false], "what waits for you comes first");
  assert.equal(data.convoyWord(ordered[0]), "Créneau expiré");
  for (const convoy of ordered) {
    const card = data.convoyCard(convoy, dock);
    assert.ok(card.lines.length <= 6 && card.lines.every((line) => line.length <= 56), JSON.stringify(card.lines));
    assert.doesNotMatch(JSON.stringify(card), /action_required|automatic_queue|review_window/);
  }
});

test("fleet: the three machines' shapes are centred on one level", () => {
  for (const [id, { at, length }] of Object.entries(FLEET_LAYOUT)) assert.ok(Math.abs(at[2] + MODULE_SCALE * (length / 2 + 0.006 + CROWN_CENTRE) - CROWN_LEVEL) < 1e-9, id);
  assert.equal(Object.keys(FLEET_LAYOUT).length, 3);
});

test("dock: card lines wrap on words and never exceed their budget", () => {
  const lines = data.cardLines("one two three four five six seven eight nine ten eleven twelve", 12, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines.every((line) => line.length <= 12));
  assert.ok(lines[1].endsWith("…"));
  assert.deepEqual(data.cardLines(null), []);
});
