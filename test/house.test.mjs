import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const data = await importBrowserModule(new URL("../src/station/house-data.ts", import.meta.url));
const { demoHouse } = await importBrowserModule(new URL("../src/station/house-demo.ts", import.meta.url));
const NOW = Date.parse("2026-12-25T17:00:00Z"); // Noon at home.
const hour = 3_600_000;
const iso = (ms) => new Date(ms).toISOString();

test("house: a reading is taken whole or refused, and says what it could not read", () => {
  const house = data.parseHouse(demoHouse(NOW));
  assert.ok(house);
  assert.equal(house.rooms.length, 4);
  assert.equal(data.parseHouse({ ...demoHouse(NOW), boxes: [] }), null, "no plan, no house");
  assert.equal(data.parseHouse({ ...demoHouse(NOW), observedAt: "hier" }), null);
  const bad = demoHouse(NOW);
  bad.devices[0] = { ...bad.devices[0], position: [0, 0, 900] };
  assert.equal(data.parseHouse(bad), null, "one broken device is not one device less");
  const partial = data.parseHouse({ ...demoHouse(NOW), actions: null, mailbox: null, day: null });
  assert.equal(data.houseSummary(partial, "available", NOW), "actions non lues · boîte aux lettres non lue · 2 appareils allumés");
});

test("house: silence ages the last reading, it never empties it", () => {
  let now = NOW;
  const live = data.createHouseLiveState(() => now);
  assert.equal(live.view().status, "waiting");
  assert.equal(live.set(null), true);
  assert.equal(live.view().status, "unavailable");
  assert.equal(live.set(demoHouse(NOW)), true);
  assert.equal(live.view().status, "available");
  assert.equal(live.set({ nope: 1 }), false);
  now += data.HOUSE_STALE_MS + 1;
  live.set(null);
  assert.equal(live.view().status, "stale");
  assert.ok(live.view().house);
});

test("house: lanterns follow the due time, and invent no urgency", () => {
  const action = (id, dueAt) => ({ id, category: "Maison", title: id, dueAt, source: null });
  const rows = data.lanternsInOrder([action("sans", null), action("loin", iso(NOW + 90 * hour)), action("tantôt", iso(NOW + 2 * hour)), action("passée", iso(NOW - hour))], NOW);
  assert.deepEqual(rows.map((row) => [row.action.id, row.lantern]), [["passée", "late"], ["tantôt", "soon"], ["loin", "calm"], ["sans", "undated"]]);
});

test("house: an old date is a question, and a whole day has no hour on the ring", () => {
  const source = demoHouse(NOW);
  const house = data.parseHouse({ ...source, moreActions: true,
    actions: [{ id: "a", category: "Courriel", title: "Vieux formulaire", dueAt: iso(NOW - 900 * hour), source: null, recheck: true }],
    day: [{ startAt: iso(NOW - 12 * hour), endAt: iso(NOW + 12 * hour), title: "Noël", allDay: true }] });
  assert.equal(data.lanternOf(house.actions[0], NOW), "recheck");
  assert.match(data.houseSummary(house, "available", NOW), /^plus de 1 action · /, "not late");
  const card = data.houseItemCard("house:action:a", house, "available", NOW);
  assert.equal(card.status, "À revoir · Courriel");
  assert.match(card.lines[0], /encore utile \?$/);
  assert.equal(data.eventArc(house.day[0], NOW), null);
  assert.equal(data.nextEvent(house, NOW), null);
  assert.equal(data.houseItemCard("house:day", house, "available", NOW).lines[0], "Toute la journée · Noël");
});

test("house: a device silent for a day is unknown, not lit", () => {
  const house = data.parseHouse(demoHouse(NOW));
  const plug = house.devices.find((device) => device.id === "demo-prise");
  assert.equal(plug.state, "on");
  assert.equal(data.deviceState(plug, NOW), "unknown");
  assert.equal(data.houseItemCard("house:device:demo-prise", house, "available", NOW).status, "État inconnu");
});

test("house: the day's ring is home's day, midnight at the top", () => {
  assert.equal(data.dayTurn(NOW), 0.5);
  assert.equal(data.hourWords(NOW), "12 h 00");
  const event = (from, to) => ({ startAt: iso(from), endAt: iso(to), title: "x" });
  assert.deepEqual(data.eventArc(event(NOW, NOW + 6 * hour), NOW), { from: 0.5, to: 0.75 });
  assert.deepEqual(data.eventArc(event(NOW + 6 * hour, NOW + 20 * hour), NOW), { from: 0.75, to: 1 }, "cut at midnight");
  assert.deepEqual(data.eventArc(event(NOW - 20 * hour, NOW), NOW), { from: 0, to: 0.5 });
  assert.equal(data.eventArc(event(NOW - 40 * hour, NOW - 12 * hour), NOW), null, "it ended as the day began");
});

test("house: the view lands upright on home's ground, whatever the hour, and leaves it level", async () => {
  const { Vector3 } = await import("three");
  const { createNavigator } = await importBrowserModule(new URL("../src/station/station-nav.ts", import.meta.url));
  const earthCentre = new Vector3(0, 25, -97);
  const nav = createNavigator({ earthCentre, earthRadius: 24 });
  const up = new Vector3(0.7, 0.6, 0.4).normalize();
  const homeCentre = earthCentre.clone().addScaledVector(up, 24.5);
  const inputs = { stationCentre: new Vector3(0, 0, -9), issCentre: null, homeCentre };
  nav.update(0.016, inputs);
  const from = up.clone().multiplyScalar(0.85).add(new Vector3().crossVectors(up, new Vector3(0, 1, 0)).normalize());
  assert.equal(nav.focusHome(homeCentre, { from, up, metres: 3.2 }), true);
  let pose = null;
  let turned = 0;
  let last = nav.update(0, inputs).turn.clone();
  for (let frame = 0; frame < 170; frame += 1) { pose = nav.update(1 / 72, inputs); turned = Math.max(turned, pose.turn.angleTo(last)); last = pose.turn.clone(); }
  assert.equal(nav.moving(), false);
  assert.ok(turned < 0.06, `no jerk on the way (${turned})`);
  assert.ok(Math.abs(pose.position.distanceTo(homeCentre) - 3.2) < 1e-6);
  const ahead = new Vector3(0, 0, -1).applyQuaternion(pose.turn);
  assert.ok(ahead.angleTo(homeCentre.clone().sub(pose.position)) < 1e-6, "home straight ahead");
  const side = new Vector3(1, 0, 0).applyQuaternion(pose.turn);
  assert.ok(Math.abs(side.dot(up)) < 1e-6, "its ground lies level in the view");
  nav.surface();
  for (let frame = 0; frame < 170; frame += 1) pose = nav.update(1 / 72, inputs);
  assert.ok(Math.abs(pose.turn.w) > 1 - 1e-9, "the seat is level again");
});

test("house: titles are only on the card of what was opened", () => {
  const house = data.parseHouse(demoHouse(NOW));
  const titles = [...house.actions, ...house.day].map((row) => row.title);
  const glance = [data.houseSummary(house, "available", NOW), JSON.stringify(data.houseItemCard("house", house, "available", NOW)), JSON.stringify(data.houseItemCard("house:mailbox", house, "available", NOW))].join(" ");
  for (const title of titles) assert.ok(!glance.includes(title), title);
  assert.equal(data.houseItemCard("house:action:demo-2", house, "available", NOW).title, "Renouveler le permis (démo)");
  assert.equal(data.houseItemCard("house:action:nope", house, "available", NOW), null);
});
