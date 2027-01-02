import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { FrameMeter } = await importBrowserModule(new URL("../src/station/frame-meter.ts", import.meta.url));
const { createStarField, seededRandom } = await importBrowserModule(new URL("../src/station/star-field.ts", import.meta.url));

test("frame meter reports frames per second over its window", () => {
  const meter = new FrameMeter(1000);
  assert.deepEqual(meter.reading(), { fps: null, worstMs: null, frames: 0 });
  for (let index = 0; index <= 90; index += 1) meter.tick(index * (1000 / 90));
  const reading = meter.reading();
  assert.equal(reading.fps, 90);
  assert.equal(reading.frames, 91);
  assert.ok(Math.abs(reading.worstMs - 11.1) < 0.2);
});

test("frame meter shows a dropped frame as its worst gap", () => {
  const meter = new FrameMeter(1000);
  let at = 0;
  for (let index = 0; index < 60; index += 1) { meter.tick(at); at += 1000 / 90; }
  at += 40; // One long frame.
  meter.tick(at);
  assert.ok(meter.reading().worstMs >= 50);
});

test("frame meter forgets old frames and survives a clock restart", () => {
  const meter = new FrameMeter(1000);
  for (let index = 0; index < 200; index += 1) meter.tick(index * 20); // 50 fps for 4 s.
  assert.equal(meter.reading().fps, 50);
  meter.tick(5); // New XR session clock.
  meter.tick(25);
  assert.equal(meter.reading().fps, 50);
  meter.reset();
  assert.equal(meter.reading().frames, 0);
  assert.throws(() => new FrameMeter(0));
});

test("star field is deterministic, on its sphere, and two draw calls", () => {
  const a = seededRandom(7), b = seededRandom(7);
  for (let index = 0; index < 5; index += 1) assert.equal(a(), b());
  const field = createStarField({ radius: 100, stars: 300, bandStars: 200, brightStars: 20, seed: 3 });
  assert.equal(field.group.children.length, 2);
  const [ordinary, bright] = field.group.children;
  assert.equal(ordinary.geometry.getAttribute("position").count, 500);
  assert.equal(bright.geometry.getAttribute("position").count, 20);
  const positions = ordinary.geometry.getAttribute("position");
  for (let index = 0; index < positions.count; index += 37) {
    const length = Math.hypot(positions.getX(index), positions.getY(index), positions.getZ(index));
    assert.ok(Math.abs(length - 100) < 1e-3, `star ${index} sits on the sphere`);
  }
  const again = createStarField({ radius: 100, stars: 300, bandStars: 200, brightStars: 20, seed: 3 });
  assert.equal(again.group.children[0].geometry.getAttribute("position").getX(11), positions.getX(11));
  field.dispose();
  again.dispose();
});

const { subsolarPoint, earthFixedVector, earthOrientation, normalizeLongitude } = await importBrowserModule(new URL("../src/station/sun-position.ts", import.meta.url));
const { Euler, Quaternion, Vector3 } = await import("three");

test("subsolar point follows the seasons and the clock", () => {
  const solstice = subsolarPoint(new Date("2026-12-21T12:00:00Z"));
  assert.ok(Math.abs(solstice.latDeg + 23.44) < 0.25, `December solstice ${solstice.latDeg}`);
  const june = subsolarPoint(new Date("2026-06-21T12:00:00Z"));
  assert.ok(Math.abs(june.latDeg - 23.44) < 0.25, `June solstice ${june.latDeg}`);
  const equinox = subsolarPoint(new Date("2026-03-20T12:00:00Z"));
  assert.ok(Math.abs(equinox.latDeg) < 0.6, `March equinox ${equinox.latDeg}`);
  // Noon UTC puts the Sun near Greenwich, shifted only by the equation of time (under 17 min = 4.1°).
  assert.ok(Math.abs(solstice.lonDeg) < 4.2);
  // Six hours later it is a quarter turn west.
  const evening = subsolarPoint(new Date("2026-12-21T18:00:00Z"));
  assert.ok(Math.abs(normalizeLongitude(evening.lonDeg - solstice.lonDeg) + 90) < 0.2);
  assert.equal(normalizeLongitude(190), -170);
});

test("earth-fixed vectors follow the equirectangular sphere convention", () => {
  const close = (v, x, y, z) => assert.ok(Math.abs(v.x - x) < 1e-9 && Math.abs(v.y - y) < 1e-9 && Math.abs(v.z - z) < 1e-9, `${v.x},${v.y},${v.z}`);
  close(earthFixedVector(0, 0), 1, 0, 0);
  close(earthFixedVector(0, 90), 0, 0, -1);
  close(earthFixedVector(90, 0), 0, 1, 0);
});

test("earth orientation puts the subsolar point under the Sun with north kept up", () => {
  const sun = new Vector3(-1, 0.2, 0.06).normalize();
  const point = { latDeg: -23.4, lonDeg: -173 };
  const q = earthOrientation(point, sun);
  const mapped = earthFixedVector(point.latDeg, point.lonDeg).applyQuaternion(q);
  assert.ok(mapped.distanceTo(sun) < 1e-9, "subsolar point faces the Sun");
  // North tilts only toward or away from the Sun (the season, plus the Sun's height in the scene):
  // it stays in the vertical plane that holds the Sun's direction, never leaning sideways.
  const north = new Vector3(0, 1, 0).applyQuaternion(q);
  const side = new Vector3().crossVectors(sun, new Vector3(0, 1, 0)).normalize();
  assert.ok(Math.abs(north.dot(side)) < 1e-9, "north does not lean sideways");
  const expectedTilt = (23.4 + Math.asin(sun.y) * 180 / Math.PI) * Math.PI / 180;
  assert.ok(Math.abs(north.y - Math.cos(expectedTilt)) < 1e-6, `north tilt (${north.y})`);
  // Québec at 18:30 local in December is in the night: its normal points away from the Sun.
  const night = earthOrientation(subsolarPoint(new Date("2026-12-20T23:30:00Z")), sun);
  const quebec = earthFixedVector(46.81, -71.21).applyQuaternion(night);
  assert.ok(quebec.dot(sun) < 0, "Québec is on the night side");
  const noon = earthOrientation(subsolarPoint(new Date("2026-12-20T17:00:00Z")), sun);
  assert.ok(earthFixedVector(46.81, -71.21).applyQuaternion(noon).dot(sun) > 0.2, "Québec is lit around local noon");
});

const { parseGpuStatus, reactorLook, gpuFor } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));

test("GPU telemetry is parsed defensively and stale hosts carry no numbers", () => {
  const status = parseGpuStatus({ hosts: [
    { hostId: "UGAlien", state: "fresh", sampledAt: "2026-12-20T00:36:37Z", gpus: [{ index: 0, name: "RTX 3090", utilizationPct: 140, vramUsedMiB: 18998, vramTotalMiB: 24576, temperatureC: 52 }] },
    { hostId: "UGFrank", state: "stale", sampledAt: null },
  ] });
  assert.equal(status.hosts[0].hostId, "ugalien");
  assert.equal(status.hosts[0].gpus[0].utilizationPct, 100, "clamped");
  assert.deepEqual(status.hosts[1].gpus, []);
  assert.equal(gpuFor(status, "ugfrank", 0), null);
  assert.equal(gpuFor(status, "ugalien", 0).name, "RTX 3090");
  assert.equal(parseGpuStatus({ hosts: [{ hostId: "a", state: "fresh", gpus: [{ index: 0 }] }] }), null);
  assert.equal(parseGpuStatus({ hosts: [{ hostId: "bad host!", state: "fresh", gpus: [] }] }), null);
  assert.deepEqual(parseGpuStatus([]), { hosts: [] }, "Core answering no rows is a valid, empty read");
  assert.equal(parseGpuStatus("x"), null);
  assert.equal(parseGpuStatus([{ telemetry: {} }]), null, "a row needs a host id");
});

test("reactor look: grey without telemetry, brighter with load, warmer with heat", () => {
  assert.equal(reactorLook(null).label, "Sans télémétrie");
  const idle = reactorLook({ index: 0, name: "G", utilizationPct: 0, vramUsedMiB: 0, vramTotalMiB: 10, temperatureC: 40 });
  const busy = reactorLook({ index: 0, name: "G", utilizationPct: 100, vramUsedMiB: 5, vramTotalMiB: 10, temperatureC: 85 });
  assert.ok(busy.intensity > idle.intensity && idle.intensity > reactorLook(null).intensity);
  assert.equal(idle.colour, "#4ff2ff");
  assert.equal(busy.colour, "#ff667a");
  assert.equal(busy.vramFraction, 0.5);
});

const { parseOrbitLive, createOrbitLiveState, cadenceRank, orbitRadius, orbitPeriod, idHash, unwrapCoreEnvelope } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));

const ORBIT = {
  contract: "agentx.orbit-live/v1", generatedAt: "2026-12-20T18:00:00.000Z", expiresAt: "2026-12-20T18:00:30.000Z",
  satellites: [
    { id: "operations:gmail-triage", name: "Tri", scope: "host", hostId: "ugfrank", cadenceSeconds: 3600, observed: true, lastRunAt: "2026-12-20T17:59:00.000Z", lastResult: "success", nextRunAt: "2026-12-20T18:59:00.000Z" },
    { id: "fleet:x", name: "", scope: "fleet", hostId: null, cadenceSeconds: null, observed: false, lastRunAt: null, lastResult: "missed", nextRunAt: null },
  ],
};

test("orbit-live parses Core's contract, enveloped or not, and refuses anything else", () => {
  assert.equal(parseOrbitLive(ORBIT).satellites.length, 2);
  assert.equal(parseOrbitLive({ status: "success", data: ORBIT }).satellites[1].name, "fleet:x", "empty name falls back to the id");
  assert.equal(parseOrbitLive({ ...ORBIT, contract: "agentx.orbit-live/v2" }), null);
  assert.equal(parseOrbitLive({ ...ORBIT, satellites: [ORBIT.satellites[0], ORBIT.satellites[0]] }), null, "duplicate ids");
  assert.equal(parseOrbitLive({ ...ORBIT, satellites: [{ ...ORBIT.satellites[0], scope: "planet" }] }), null);
  assert.equal(parseOrbitLive({ ...ORBIT, satellites: [{ ...ORBIT.satellites[0], hostId: "UG Frank" }] }), null);
  assert.equal(parseOrbitLive({ ...ORBIT, satellites: Array.from({ length: 65 }, (_, i) => ({ ...ORBIT.satellites[1], id: `s${i}` })) }), null);
  assert.equal(unwrapCoreEnvelope({ status: "error", data: 1 }).status, "error");
});

test("orbit state ignores older answers and greys when it expires", () => {
  const state = createOrbitLiveState();
  assert.equal(state.view().status, "none");
  assert.equal(state.set(ORBIT), true);
  assert.equal(state.view(Date.parse("2026-12-20T18:00:10Z")).status, "available");
  assert.equal(state.view(Date.parse("2026-12-20T18:00:31Z")).status, "stale");
  assert.equal(state.set({ ...ORBIT, generatedAt: "2026-12-20T17:00:00.000Z" }), false, "older read refused");
  assert.equal(state.set(null), true);
  assert.equal(state.view().status, "unavailable");
});

test("cadence places frequent jobs close and fast, rare ones wide and slow", () => {
  assert.equal(cadenceRank(60), 0);
  assert.equal(cadenceRank(7 * 86400), 1);
  assert.equal(cadenceRank(null), 0.5);
  assert.ok(orbitRadius({ scope: "host", cadenceSeconds: 60 }) < orbitRadius({ scope: "host", cadenceSeconds: 86400 }));
  // The clock: one ring per frequency, the same for a machine's job and the fleet's.
  assert.equal(orbitRadius({ scope: "host", cadenceSeconds: 3600 }), orbitRadius({ scope: "fleet", cadenceSeconds: 3600 }));
  assert.ok(orbitPeriod({ cadenceSeconds: 60 }) < orbitPeriod({ cadenceSeconds: 86400 }));
  assert.equal(idHash("a"), idHash("a"));
  assert.notEqual(idHash("a"), idHash("b"));
});

test("Core's GPU route rows convert, and only fresh rows keep numbers", () => {
  const status = parseGpuStatus({ status: "success", data: [
    { hostId: "ugalien", telemetry: { status: "fresh", sampledAt: "2026-12-20T18:00:00Z" }, gpus: [
      { index: 0, name: "RTX 3090", utilization: 12, temperature: 50, vramUsed: 1000, vramTotal: 24576 },
      { index: 1, name: "RTX 3090", utilization: null, temperature: 40, vramUsed: 0, vramTotal: 24576 } ] },
    { hostId: "ugfrank", telemetry: { status: "stale" }, gpus: [] },
    { hostId: "ugbrutal", telemetry: { status: "no_collector_host" }, gpus: [] },
  ] });
  assert.equal(gpuFor(status, "ugalien", 0).utilizationPct, 12);
  assert.equal(gpuFor(status, "ugalien", 1), null, "a card without numbers is not invented");
  assert.equal(gpuFor(status, "ugfrank", 0), null);
  assert.equal(status.hosts[2].state, "noData");
});

test("Core endpoint labels cannot invalidate the other hosts' GPU readings", () => {
  const gpu = { index: 0, name: "Test GPU", utilization: 42, temperature: 52, vramUsed: 512, vramTotal: 2048 };
  const status = parseGpuStatus({ status: "success", data: [
    { hostId: "cpu", hostname: "Node CPU", telemetry: { status: "no_collector_host" }, gpus: [] },
    { hostId: "primary", hostname: " Node ", telemetry: { status: "fresh" }, gpus: [gpu] },
    { hostId: "lane-b", hostname: "Node · B", telemetry: { status: "stale" }, gpus: [gpu] },
  ] });
  assert.equal(gpuFor(status, "node", 0)?.utilizationPct, 42);
  assert.deepEqual(status.hosts.map(host => [host.hostId, host.state, host.gpus.length]), [
    ["cpu", "noData", 0], ["node", "fresh", 1], ["lane-b", "stale", 0],
  ]);
  assert.equal(parseGpuStatus([{ hostId: "bad role", hostname: "bad name" }]), null);
});

// ---------------------------------------------------------------- NVR-C6/C7: gestures and navigation
const { pinchScale, pickByAngle, ease, relativeWords, cadenceWords, stepGain, pairMotion, wristsLead, wristsTip, pairTwist, palmFacesHead, sharedStep } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
const { createNavigator, BLINK, BLINK_SECONDS, DIVE_SECONDS, ISS_START, STATION_DISTANCE, STATION_VIEW, PITCH_MAX, ORBIT_PITCH_LIMIT, TILT_FROM } = await importBrowserModule(new URL("../src/station/station-nav.ts", import.meta.url));

test("two-hand zoom is the spread ratio, neutral when the start is degenerate", () => {
  assert.equal(pinchScale(0.2, 0.4), 2);
  assert.equal(pinchScale(0.4, 0.2), 0.5);
  assert.equal(pinchScale(0.01, 0.4), 1);
  assert.equal(pinchScale(0.2, 0), 1);
});

test("aiming picks the nearest target in angle within its cone, never one behind", () => {
  const origin = new Vector3();
  const forward = new Vector3(0, 0, -1);
  const candidates = [
    { position: new Vector3(0.3, 0, -3), maxAngle: 0.15 },
    { position: new Vector3(0.1, 0, -3), maxAngle: 0.15 },
    { position: new Vector3(0, 0, 3), maxAngle: 3.2 },
  ];
  assert.equal(pickByAngle(origin, forward, candidates), 1);
  assert.equal(pickByAngle(origin, new Vector3(1, 0, 0), candidates), -1);
  assert.equal(pickByAngle(origin, forward, [{ position: new Vector3(1, 0, -3), maxAngle: 0.15 }]), -1);
});

test("satellite screen words are French and relative", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  assert.equal(relativeWords("2026-12-20T11:48:00Z", now), "il y a 12 min");
  assert.equal(relativeWords("2026-12-20T15:00:00Z", now), "dans 3 h");
  assert.equal(relativeWords("2026-12-17T12:00:00Z", now), "il y a 3 jours");
  assert.equal(relativeWords(null, now), "inconnu");
  assert.equal(cadenceWords(3600), "chaque heure");
  assert.equal(cadenceWords(900), "toutes les 15 min");
  assert.equal(cadenceWords(86400), "chaque jour");
  assert.equal(cadenceWords(604800), "chaque semaine");
  assert.equal(cadenceWords(null), "fréquence inconnue");
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.equal(ease(0.5), 0.5);
});

test("a long jump goes through black: nothing turns while it is seen, and it comes in straight", () => {
  const earthCentre = new Vector3(0, 2.6, -10).normalize().multiplyScalar(100);
  const home = earthCentre.clone().add(new Vector3(-0.6, 0.5, 0.62).normalize().multiplyScalar(24.5));
  const inputs = { stationCentre: new Vector3(-1.5, -1, -11), issCentre: earthCentre.clone().add(new Vector3(20, 14, 8)), homeCentre: home, system: { centre: new Vector3(700, 0, 0), side: new Vector3(0, 0, 1), gap: 1400 } };
  const nav = createNavigator({ earthCentre, earthRadius: 24, stationSpan: 7.2, issSpan: 2.4 });
  nav.update(0.016, inputs);
  const jumps = { home: () => nav.focusHome(home), iss: () => nav.focusIss(new Vector3(), inputs.issCentre), earth: () => nav.focusEarth(new Vector3(), home), system: () => nav.focusSystem(), station: () => nav.dive(inputs.stationCentre), again: () => nav.back(), seat: () => nav.surface(), back: () => nav.back() };
  for (const [name, jump] of Object.entries(jumps)) {
    const from = structuredClone({ ...nav.update(0, inputs), position: null, turn: null });
    let last = nav.update(0, inputs).position.clone();
    let turn = nav.update(0, inputs).turn.clone();
    assert.equal(jump(), true, name);
    let pose, darkest = 0, seconds = 0, wasBlack = 0, seenTurn = 0, seenLeap = 0;
    do {
      pose = nav.update(1 / 72, inputs);
      seconds += 1 / 72;
      darkest = Math.max(darkest, pose.black);
      if (pose.black < 1 && wasBlack < 1) {
        seenTurn = Math.max(seenTurn, pose.turn.angleTo(turn));
        seenLeap = Math.max(seenLeap, pose.position.distanceTo(last) / Math.max(1, nav.snapshot().distance));
      }
      last = pose.position.clone(); turn = pose.turn.clone(); wasBlack = pose.black;
    } while (pose.moving && seconds < 5);
    assert.equal(darkest, 1, `${name} closes the view`);
    assert.ok(seenTurn < 1e-6, `${name} turns in the dark only (${seenTurn})`);
    assert.ok(seenLeap < 0.02, `${name} moves gently when seen (${seenLeap})`);
    assert.ok(Math.abs(seconds - BLINK_SECONDS) < 0.05 && BLINK_SECONDS < DIVE_SECONDS, `${name} took ${seconds}`);
    assert.deepEqual([pose.black, pose.fade, pose.leaving], [0, 0, false], `${name}, from ${from.focus}`);
  }
  assert.ok(BLINK.hold > 2 / 72, "the turn happens in full black at any headset rate");
});

test("« Terre » shows home's side, whatever side the eye comes from", () => {
  const earthCentre = new Vector3(0, 2.6, -10).normalize().multiplyScalar(100);
  const inputs = { stationCentre: new Vector3(0, 0, -9) };
  // Behind the globe as seen from the seat, and high: the eye goes round, as high as a level view does.
  for (const side of [new Vector3(0.3, 0.4, -1), new Vector3(-1, 0.2, 0.1), new Vector3(0.1, 0.9, 0.3)]) {
    const nav = createNavigator({ earthCentre, earthRadius: 24 });
    nav.update(0.016, inputs);
    const home = earthCentre.clone().add(side.clone().normalize().multiplyScalar(24.5));
    assert.equal(nav.focusEarth(new Vector3(), home), true);
    const pose = nav.update(BLINK_SECONDS + 0.01, inputs);
    const seen = pose.position.clone().sub(earthCentre).angleTo(home.clone().sub(earthCentre));
    assert.ok(seen < 0.6, `home is ${(seen * 180 / Math.PI).toFixed(0)} degrees off the middle`);
  }
});

test("the places: the way up, here, and what is inside, never more than the panel holds", async () => {
  const { placeRow, PLACE_SLOTS } = await importBrowserModule(new URL("../src/station/places.ts", import.meta.url));
  const row = (here, there) => placeRow(here, there).map(({ id, role }) => `${role}:${id}`);
  assert.deepEqual(row("home"), ["above:system", "above:earth", "here:home"]);
  assert.deepEqual(row("earth"), ["above:system", "here:earth", "inside:home", "inside:iss"]);
  assert.deepEqual(row("earth", (id) => id !== "iss"), ["above:system", "here:earth", "inside:home"], "no ISS without its elements");
  assert.deepEqual(row(null), ["above:system", "inside:earth", "inside:station"], "the seat");
  // Everything is reached from the top, and every row fits.
  const seen = new Set(), walk = (id) => { seen.add(id); assert.ok(placeRow(id).length <= PLACE_SLOTS, id); for (const place of placeRow(id)) if (place.role === "inside") walk(place.id); };
  walk("system");
  assert.equal(seen.size, 9);
});

test("the help sheet: seven gestures, each with its own drawing", async () => {
  const { HANDS, SHEET_ROWS } = await importBrowserModule(new URL("../src/station/help-sheet.ts", import.meta.url));
  assert.equal(HANDS.length, SHEET_ROWS);
  assert.equal(new Set(HANDS.map(([sign]) => sign)).size, HANDS.length);
  assert.match(HANDS.map(([, name, words]) => `${name} ${words}`).join(" "), /Une main avancer.*Deux mains vers toi.*monter, descendre, de côté.*tourner autour.*incliner la vue.*poignets : de dessus, de dessous/s);
});

test("the Earth stays quiet under the hand while it or one of its children is chosen", async () => {
  const { earthQuiet } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
  for (const kind of ["earth", "iss", "home"]) assert.ok(earthQuiet(kind, null, null) && earthQuiet("station", kind, null), kind);
  for (const card of ["iss", "house", "house:mailbox"]) assert.ok(earthQuiet("station", null, card), card);
  assert.equal(earthQuiet("station", "station", "module:ugfrank"), false, "from the fleet, it can be aimed at");
  assert.equal(earthQuiet("station", null, null), false);
});

test("one hand moving the observer follows one direction at a time", async () => {
  const { createHandRail, followRail } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
  const step = (pull, rise, side) => ({ spread: 0, twist: 0, roll: 0, pull, rise, side, right: new Vector3(1, 0, 0) });
  const sum = (rail, steps, now) => {
    const total = { pull: 0, rise: 0, side: 0 };
    for (let index = 0; index < steps; index += 1) { const kept = followRail(rail, now); for (const axis of Object.keys(total)) total[axis] += kept[axis]; }
    return total;
  };
  const rail = createHandRail();
  // Up, as a real hand goes: it also drifts forward and aside.
  const up = sum(rail, 40, step(0.002, 0.005, -0.0015));
  assert.ok(up.rise > 0.17 && up.pull === 0 && up.side === 0, JSON.stringify(up));
  // Then clearly to the right, without letting go: the new direction takes over.
  const right = sum(rail, 40, step(0.0005, 0.001, 0.005));
  assert.ok(right.side > 0.1 && right.pull === 0 && right.rise < 0.05, JSON.stringify(right));
  assert.deepEqual(sum(createHandRail(), 5, step(0.001, 0.001, 0.001)), { pull: 0, rise: 0, side: 0 }, "a tremble goes nowhere");
});

test("a short jump takes two eased seconds, darkens the edges, and arrives facing the station at eye level", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 2.6, -10), earthRadius: 3.2, stationYaw: 0 });
  // Clear of the ground: the arrival is 0.7 m from the station, and the eye stays out of the Earth.
  const inputs = { stationCentre: new Vector3(0.5, 2.2, -4.5) };
  let pose = nav.update(0.016, inputs);
  assert.equal(pose.focus, "earth");
  assert.equal(pose.home, true);
  assert.equal(pose.yaw, 0);
  assert.ok(pose.position.length() < 1e-9, "the seat on the Moon");
  assert.equal(nav.dive(), true);
  assert.equal(nav.dive(), false, "a second dive changes nothing");
  pose = nav.update(DIVE_SECONDS / 2, inputs);
  assert.ok(pose.moving && pose.fade > 0.55, `mid-dive fade ${pose.fade}`);
  pose = nav.update(DIVE_SECONDS / 2 + 0.01, inputs);
  assert.equal(pose.moving, false);
  assert.equal(pose.fade, 0);
  const offset = pose.position.clone().sub(inputs.stationCentre);
  assert.ok(Math.abs(offset.length() - STATION_DISTANCE.start) < 1e-9, "at the start distance");
  // 22 Dec: the resting view is lifted a little (STATION_VIEW), so the clock reads from above.
  assert.ok(Math.abs(Math.atan2(offset.y, Math.hypot(offset.x, offset.z)) - (0.12 + STATION_VIEW.lift)) < 1e-9, "a little above: the station ahead, the clock seen from slightly over");
  assert.ok(0.12 + STATION_VIEW.lift < 0.6, "still ahead, not underfoot");
  // Facing the station: the rig's forward (-Z turned by yaw) points at it horizontally.
  const forward = new Vector3(-Math.sin(pose.yaw), 0, -Math.cos(pose.yaw));
  const toStation = inputs.stationCentre.clone().sub(pose.position).setY(0).normalize();
  assert.ok(forward.dot(toStation) > 0.9999);
});

test("the arrival: the Earth, the Moon beside it, then a flight to the seat that never whips the view round", async () => {
  const { createEntry, behindEarth, ENTRY_HOLD_SECONDS, ENTRY_FLIGHT_SECONDS } = await importBrowserModule(new URL("../src/station/station-entry.ts", import.meta.url));
  const degrees = 180 / Math.PI;
  const earth = new Vector3(0, 2.6, -10).normalize().multiplyScalar(100);
  const moon = new Vector3(-9, -5, -20);
  const station = new Vector3(-1.5, -1, -11);
  const entry = createEntry({ earth, earthRadius: 24, moon, station, seat: new Vector3() });
  // 1 January 2027: "more on the whole of the Moon, our station; a little too much only the Earth". The
  // first view: three things clear of each other, the Moon the nearest to the middle.
  const seen = [["earth", earth, 24], ["moon", moon, 6.55], ["station", station, 3.9]].map(([name, at, radius]) => {
    const to = at.clone().sub(entry.vista);
    return { name, to, disc: Math.asin(radius / to.length()) * degrees, off: entry.gaze(0).angleTo(to) * degrees };
  });
  const [theEarth, theMoon, theFleet] = seen;
  for (const [index, a] of seen.entries()) for (const b of seen.slice(index + 1)) {
    assert.ok(a.to.angleTo(b.to) * degrees > a.disc + b.disc, `${a.name} and ${b.name} stand beside each other`);
  }
  assert.ok(theMoon.disc > 9 && theFleet.disc > 6 && theEarth.disc < 15, `half widths: ${seen.map((row) => row.disc.toFixed(1))}`);
  assert.ok(theMoon.off < 12 && theFleet.off < 25 && theEarth.off < 25, `off the middle: ${seen.map((row) => row.off.toFixed(1))}`);
  const toEarth = theEarth.to;
  // The Sun starts right behind the Earth.
  const sun = behindEarth(entry.vista, earth, 700).multiplyScalar(700).sub(entry.vista);
  assert.ok(sun.angleTo(toEarth) < 1e-6);
  // The flight: clear of everything, the fleet kept in sight, a gentle turn, and the seat facing ahead.
  const steps = 360, eye = new Vector3();
  let last = entry.yaw(0);
  for (let step = 0; step <= steps; step += 1) {
    const progress = step / steps;
    entry.position(progress, eye);
    assert.ok(eye.distanceTo(earth) > 24 * 1.3 && eye.distanceTo(moon) > 6.55 + 1.2 && eye.distanceTo(station) > 8, `clear at ${progress}`);
    const turn = Math.abs(entry.yaw(progress) - last) * degrees / (ENTRY_FLIGHT_SECONDS / steps);
    assert.ok(turn < 8, `${turn.toFixed(1)} degrees a second at ${progress}`);
    last = entry.yaw(progress);
    const heading = new Vector3(-Math.sin(last), 0, -Math.cos(last));
    assert.ok(heading.angleTo(station.clone().sub(eye).setY(0)) * degrees < 35, `the fleet is in sight at ${progress}`);
  }
  assert.ok(eye.length() < 1e-9 && Math.abs(last) < 1e-9);
  // In the navigator: it holds, flies, and ends seated; nothing to go back to.
  const nav = createNavigator({ earthCentre: earth, earthRadius: 24 });
  const inputs = { stationCentre: station };
  nav.enter(entry);
  let pose = nav.update(ENTRY_HOLD_SECONDS - 0.1, inputs);
  assert.ok(pose.position.distanceTo(entry.vista) < 1e-9 && pose.entry === 0 && pose.fade === 0);
  nav.update(ENTRY_FLIGHT_SECONDS / 2, inputs);
  pose = nav.update(ENTRY_FLIGHT_SECONDS / 2 + 0.2, inputs);
  assert.deepEqual([pose.home, pose.moving, pose.yaw, pose.position.length(), nav.canGoBack()], [true, false, 0, 0, false]);
  // Cut short, it reaches the seat in a jump's time; a jump asked meanwhile leaves from where the eye is.
  nav.enter(entry);
  nav.update(ENTRY_HOLD_SECONDS + 3, inputs);
  nav.skipEntry();
  assert.equal(nav.entering(), false);
  pose = nav.update(DIVE_SECONDS + 0.01, inputs);
  assert.ok(pose.home && !pose.moving && pose.position.length() < 1e-9);
  nav.enter(entry);
  pose = nav.update(1, inputs);
  assert.equal(nav.dive(station), true);
  assert.ok(nav.update(0.001, inputs).position.distanceTo(entry.vista) < 1);
  assert.equal(nav.back(), true);
  assert.equal(nav.home(), true, "« Retour » leads to the seat");
});

test("both hands turn about what the eyes are on: choosing it moves nothing, then it keeps its place in the view", () => {
  const earthCentre = new Vector3(0, 25, -97);
  const nav = createNavigator({ earthCentre, earthRadius: 24, stationSpan: 7.2 });
  // From the seat, looking 30 degrees to the left at a machine 9 m away; the subject was the Earth.
  const machine = new Vector3(-4.5, -1, -7.8);
  const inputs = { stationCentre: machine };
  const before = structuredClone({ ...nav.update(0.016, inputs), position: null });
  /** Where a point stands for the rig: what the head sees of it. */
  const seen = (pose, point) => point.clone().sub(pose.position).applyAxisAngle(new Vector3(0, 1, 0), -pose.yaw).applyAxisAngle(new Vector3(1, 0, 0), -pose.tilt);
  assert.equal(nav.turnAbout("station", machine), true);
  let pose = nav.update(0.016, inputs);
  assert.ok(pose.position.length() < 1e-9 && Math.abs(pose.yaw - before.yaw) < 1e-9 && Math.abs(pose.tilt - before.tilt) < 1e-9, "neither the eye nor its heading moves");
  assert.deepEqual([nav.focus(), nav.home(), nav.looking(), nav.canGoBack()], ["station", false, true, true]);
  const place = seen(pose, machine);
  for (let turn = 0; turn < 12; turn += 1) {
    nav.orbit(Math.PI / 6);
    pose = nav.update(0.016, inputs);
    assert.ok(seen(pose, machine).distanceTo(place) < 1e-9, "it stays where the eyes had it, all the way round");
  }
  nav.orbit(Math.PI);
  pose = nav.update(0.016, inputs);
  assert.ok(pose.position.z < machine.z - 5, "the eye is now behind it");
  // Coming closer goes toward it, and a point beyond the usual limits never makes the eye jump.
  nav.zoom(2);
  assert.ok(Math.abs(nav.update(0.016, inputs).position.distanceTo(machine) - place.length() / 2) < 1e-9);
  const far = new Vector3(0, 0, -80);
  assert.equal(nav.surface(), true);
  nav.settle();
  nav.update(0.016, inputs);
  assert.equal(nav.looking(), false, "a jump frames its subject again");
  assert.equal(nav.turnAbout("station", far), true);
  nav.zoom(1.01);
  assert.ok(nav.update(0.016, { stationCentre: far }).position.length() < 1);
  // « Station » still answers, even though the fleet is already what the view turns about.
  assert.equal(nav.dive(machine), true);
  assert.equal(nav.looking(), false);
});

test("the same rule round everything: the eye gets behind the Earth, the Moon, the fleet and the ISS", () => {
  const earthCentre = new Vector3(0, 2.6, -10).normalize().multiplyScalar(100);
  const moon = new Vector3(-9, -5, -20), moonClear = 24 * 0.273 + 1.2;
  const iss = earthCentre.clone().add(new Vector3(-12, 8, 24));
  const subjects = [["earth", earthCentre], ["station", new Vector3(-1.5, -0.3, -11)], ["station", moon], ["iss", iss]];
  for (const [kind, at] of subjects) {
    for (const way of [1, -1]) {
      const nav = createNavigator({ earthCentre, earthRadius: 24, stationSpan: 7.2, issSpan: 2.4, keepOut: { centre: moon, distance: moonClear } });
      const inputs = { stationCentre: at, issCentre: iss };
      const start = nav.update(0.016, inputs).position.clone();
      assert.equal(nav.turnAbout(kind, at), true, kind);
      let last = start.clone();
      const step = Math.PI / 180;
      for (let degree = 0; degree < 180; degree += 1) {
        nav.orbit(way * step);
        const { position } = nav.update(0.016, inputs);
        assert.ok(position.distanceTo(last) < at.distanceTo(start) * step * 2, `${kind}: no jump at ${degree} degrees`);
        assert.ok(position.distanceTo(earthCentre) >= 24 && position.distanceTo(moon) >= moonClear - 1e-9, `${kind}: never inside a globe`);
        last = position.clone();
      }
      const from = start.clone().sub(at).setY(0), to = last.clone().sub(at).setY(0);
      assert.ok(from.angleTo(to) > 2.6, `${kind}: behind it`);
    }
  }
  // By the ISS, backing off goes on: no jump to another subject.
  const nav = createNavigator({ earthCentre, earthRadius: 24, issSpan: 2.4 });
  const inputs = { stationCentre: new Vector3(), issCentre: iss };
  nav.focusIss(new Vector3(), iss);
  nav.settle();
  nav.update(0.016, inputs);
  assert.equal(nav.turnAbout("iss", iss), true);
  for (let step = 0; step < 6; step += 1) nav.zoom(0.6);
  assert.deepEqual([nav.focus(), nav.moving()], ["iss", false]);
  assert.ok(nav.update(0.016, inputs).position.distanceTo(iss) > 30);
  // From the Earth, backing off to the end still leads to the Earth and the Moon together.
  const wide = createNavigator({ earthCentre, earthRadius: 24 });
  const pair = { ...inputs, system: { centre: new Vector3(700, 0, 0), side: new Vector3(0, 0, 1), gap: 1400 } };
  wide.update(0.016, pair);
  assert.equal(wide.turnAbout("earth", earthCentre), true);
  for (let step = 0; step < 6 && wide.focus() === "earth"; step += 1) wide.zoom(0.5);
  assert.equal(wide.focus(), "system");
});

test("one Moon at a time: the near one is gone before the true one shows", async () => {
  const { moonShares, MOON_CHANGE_SECONDS } = await importBrowserModule(new URL("../src/station/earth-moon.ts", import.meta.url));
  assert.deepEqual(moonShares(0), { near: 1, far: 0 });
  assert.deepEqual(moonShares(1), { near: 0, far: 1 });
  for (let change = 0; change <= 1; change += 0.01) {
    const { near, far } = moonShares(change);
    assert.ok(near === 0 || far === 0, `both at ${change}`);
  }
  assert.ok(MOON_CHANGE_SECONDS < DIVE_SECONDS, "over before the jump ends");
});

test("the card of what is chosen comes along when the eye backs off, at the same size", async () => {
  const hadDocument = "document" in globalThis;
  if (!hadDocument) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  try {
    const { createSatelliteScreen } = await importBrowserModule(new URL("../src/station/satellite-screen.ts", import.meta.url));
    const { Group, PerspectiveCamera } = await import("three");
    const card = { title: "ISS", status: "", colour: "#fff", lines: [] };
    const rig = new Group(), camera = new PerspectiveCamera();
    rig.add(camera);
    const subject = new Vector3(0, 0, -5);
    const screen = createSatelliteScreen();
    screen.openCard("iss", card);
    screen.place(subject, camera);
    const size = screen.apparentDegrees(camera);
    const at = screen.mesh.position.clone();
    // The head leans: the card stays where it is, to be looked at.
    camera.position.set(0.2, 0, 0);
    screen.place(subject, camera);
    assert.ok(screen.mesh.position.distanceTo(at) < 1e-9);
    camera.position.set(0, 0, 0);
    // Backing off, then turning about the subject: always as near, as large, on the same side.
    for (const away of [10, 25, 60]) {
      rig.position.set(0, 0, away);
      screen.place(subject, camera);
      assert.ok(Math.abs(screen.apparentDegrees(camera) - size) < 1e-6, `as large from ${away} m`);
      assert.ok(rig.worldToLocal(screen.mesh.position.clone()).distanceTo(at) < 1e-6);
    }
    rig.position.set(65, 0, -5);
    rig.rotation.y = Math.PI / 2;
    screen.place(subject, camera);
    assert.ok(rig.worldToLocal(screen.mesh.position.clone()).distanceTo(at) < 1e-6, "still beside its subject");
    // The overview's fixed place is left once the eye backs off from it, and found again on return.
    rig.rotation.y = 0;
    rig.position.set(0, 0, 0);
    const fixed = new Vector3(2, 2, -10);
    screen.openCard("module:x", card);
    screen.place(subject, camera, fixed);
    assert.ok(screen.mesh.position.distanceTo(fixed) < 1e-9);
    const whole = screen.apparentDegrees(camera);
    rig.position.set(0, 0, 20);
    screen.place(subject, camera, fixed);
    assert.ok(screen.apparentDegrees(camera) > whole * 0.9, "readable from far");
    rig.position.set(0, 0, 0);
    screen.place(subject, camera, fixed);
    assert.ok(screen.mesh.position.distanceTo(fixed) < 1e-9);
    screen.dispose();
  } finally {
    if (!hadDocument) delete globalThis.document;
  }
});

test("a gaze falls on a globe or passes beside it", async () => {
  const { gazeHitsBall } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
  const ball = { centre: new Vector3(0, 0, -100), radius: 24 };
  assert.equal(gazeHitsBall(new Vector3(), new Vector3(0, 0, -1), ball), 76);
  assert.equal(gazeHitsBall(new Vector3(), new Vector3(0.3, 0, -1).normalize(), ball), null);
  assert.equal(gazeHitsBall(new Vector3(), new Vector3(0, 0, 1), ball), null);
  assert.equal(gazeHitsBall(new Vector3(0, 0, -90), new Vector3(0, 0, -1), ball), null, "from inside, nothing");
});

test("a slow hand places the view finely, a frank one keeps its reach", async () => {
  const { handPrecision, FINE_SHARE } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
  assert.equal(handPrecision(0), FINE_SHARE);
  assert.equal(handPrecision(0.05), FINE_SHARE);
  assert.equal(handPrecision(0.3), 1);
  assert.equal(handPrecision(2), 1);
  assert.equal(handPrecision(Infinity), 1);
  for (let speed = 0; speed < 0.4; speed += 0.01) assert.ok(handPrecision(speed + 0.01) >= handPrecision(speed), "never less for a faster hand");
});

test("both hands: a turn, a spread and a slide do not leak into one another", () => {
  // What the hands do together counts at the slower hand's pace; one hand alone, or two going
  // opposite ways, slides nothing.
  assert.equal(sharedStep(0.03, 0.02), 0.02);
  assert.equal(sharedStep(-0.02, -0.05), -0.02);
  assert.equal(sharedStep(0.03, 0), 0);
  assert.equal(sharedStep(0.03, -0.03), 0);
  // Turned like a wheel lying flat, by a quarter turn, whatever the pair's height or place.
  const left = new Vector3(-0.2, 1, -0.4);
  const right = new Vector3(0.2, 1, -0.4);
  assert.ok(Math.abs(Math.abs(pairTwist(left, right, new Vector3(0, 1.1, -0.2), new Vector3(0, 1.1, -0.6))) - Math.PI / 2) < 1e-9);
  assert.equal(Math.sign(pairTwist(left, right, new Vector3(-0.2, 1, -0.3), new Vector3(0.2, 1, -0.5))), -Math.sign(pairTwist(left, right, new Vector3(-0.2, 1, -0.5), new Vector3(0.2, 1, -0.3))));
  // Spread at arm's length: each hand is further from the head, and that is not a push.
  const head = new Vector3(0, 1.2, 0);
  const spread = pairMotion(left, right, new Vector3(-0.4, 1, -0.4), new Vector3(0.4, 1, -0.4), head);
  assert.ok(Math.abs(spread.spread - Math.log(2)) < 1e-9);
  assert.deepEqual([spread.pull, spread.rise, spread.side, spread.twist], [0, 0, 0, 0]);
  // The same slide to the right and pull, whether the head looks ahead or to the left.
  const ahead = pairMotion(left, right, new Vector3(-0.1, 1, -0.35), new Vector3(0.3, 1, -0.35), head);
  assert.ok(Math.abs(ahead.side - 0.1) < 1e-9 && Math.abs(ahead.pull - 0.05) < 1e-9 && ahead.spread === 0 && Math.abs(ahead.twist) < 1e-9);
  const turned = (point) => new Vector3(point.z, point.y, -point.x);
  const aside = pairMotion(turned(left), turned(right), turned(new Vector3(-0.1, 1, -0.35)), turned(new Vector3(0.3, 1, -0.35)), head);
  assert.ok(Math.abs(aside.side - 0.1) < 1e-9 && Math.abs(aside.pull - 0.05) < 1e-9);
  // Spread, slid or raised together: no turn. One hand above the other: no heading, no turn.
  assert.equal(pairTwist(left, right, new Vector3(-0.4, 1.2, -0.3), new Vector3(0.3, 1.2, -0.3)), 0);
  assert.equal(pairTwist(new Vector3(0, 1, -0.4), new Vector3(0.01, 1.3, -0.4), new Vector3(0, 1, -0.4), new Vector3(0, 1.3, -0.41)), 0);
});

test("orbiting turns around the focus at a constant distance, with pitch capped and never inside the Moon", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 2.6, -10), earthRadius: 3.2, stationYaw: 0 });
  const inputs = { stationCentre: new Vector3(3, 4, -9) };
  nav.dive();
  nav.settle();
  nav.orbit(Math.PI / 2, 0);
  let pose = nav.update(0.016, inputs);
  assert.ok(Math.abs(pose.position.distanceTo(inputs.stationCentre) - STATION_DISTANCE.start) < 1e-9);
  assert.ok(pose.position.x > inputs.stationCentre.x + STATION_DISTANCE.start * 0.9, "a quarter turn moves the eye to the side");
  // 24 Dec: every axis, around every subject: the eye goes nearly over the poles.
  nav.orbit(0, 10);
  assert.equal(nav.snapshot().pitch, ORBIT_PITCH_LIMIT);
  nav.orbit(0, -10);
  assert.equal(nav.snapshot().pitch, -ORBIT_PITCH_LIMIT);
  assert.ok(ORBIT_PITCH_LIMIT > PITCH_MAX && ORBIT_PITCH_LIMIT < Math.PI / 2, "past where a jump arrives, never over the pole");
  assert.equal(nav.focusEarth(pose.position), true);
  nav.settle();
  nav.orbit(0, 10);
  assert.equal(nav.snapshot().pitch, ORBIT_PITCH_LIMIT);
  nav.orbit(0, -10);
  assert.equal(nav.snapshot().pitch, -ORBIT_PITCH_LIMIT);
  assert.equal(nav.surface(), true);
  nav.settle();
  pose = nav.update(0.016, inputs);
  assert.ok(pose.home && pose.position.length() < 1e-9 && pose.yaw === 0, "the beacon brings the seat back exactly");
  assert.equal(nav.surface(), false);
});

test("the Moon is a ball the eye stays out of, and the station's distances follow its size", () => {
  const moonCentre = new Vector3(0, -7.8, 0);
  const nav = createNavigator({ earthCentre: new Vector3(0, 32, -122), earthRadius: 24, stationSpan: 3.4, keepOut: { centre: moonCentre, distance: 7.8 } });
  const inputs = { stationCentre: new Vector3(10, 30, -100) };
  // Orbit the Earth until the path would cross the Moon: the eye is pushed back to its surface.
  nav.zoom(1e-9); // Far: 3x the seat distance, the Moon lies inside the orbit's reach.
  let deepest = Infinity;
  for (let step = 0; step < 72; step += 1) {
    nav.orbit(Math.PI / 36, -0.05);
    deepest = Math.min(deepest, nav.update(0.016, inputs).position.distanceTo(moonCentre));
  }
  assert.ok(deepest >= 7.8 - 1e-9, `closest approach to the Moon's centre ${deepest}`);
  nav.dive();
  nav.settle();
  assert.ok(Math.abs(nav.snapshot().distance - STATION_DISTANCE.start * 3.4) < 1e-9);
  assert.deepEqual(nav.snapshot().limits, { min: STATION_DISTANCE.min * 3.4, max: STATION_DISTANCE.max * 3.4 });
});

test("zoom is capped around the Earth and the station, and ignores nonsense", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 2.6, -10), earthRadius: 3.2 });
  nav.zoom(1e9);
  assert.equal(nav.snapshot().distance, 3.2 * 1.25, "never inside the Earth");
  assert.equal(nav.snapshot().home, false);
  nav.zoom(1e-9);
  assert.equal(nav.snapshot().distance, nav.distanceLimits().max);
  const before = nav.snapshot().distance;
  nav.zoom(0);
  nav.zoom(Number.NaN);
  nav.orbit(Number.NaN, 0);
  assert.equal(nav.snapshot().distance, before);
  nav.dive();
  nav.settle();
  nav.zoom(1e9);
  assert.equal(nav.snapshot().distance, STATION_DISTANCE.min);
  nav.zoom(1e-9);
  assert.equal(nav.snapshot().distance, STATION_DISTANCE.max);
});

test("the view flies up to one thing of the fleet, facing its name, and « Retour » and « Station » both leave it", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 2.6, -10), earthRadius: 3.2 });
  const inputs = { stationCentre: new Vector3(0, 0, -3), issCentre: null, homeCentre: null };
  nav.dive(inputs.stationCentre);
  nav.settle();
  const eye = nav.update(0.016, inputs).position.clone();
  assert.equal(nav.overview(), true);
  const thing = inputs.stationCentre.clone().add(new Vector3(0.4, 0.1, 0));
  // Its face looks 80 degrees away from the eye: arriving straight, its name could not be read.
  const toEye = Math.atan2(eye.x - thing.x, eye.z - thing.z);
  const face = new Vector3(Math.sin(toEye + 1.4), 0, Math.cos(toEye + 1.4));
  assert.equal(nav.approach(eye, thing, 0.8, face), true);
  const near = { ...inputs, stationCentre: thing };
  let last = eye;
  let step = 0;
  assert.equal(nav.approaching(), true);
  for (let frame = 0; frame < 160; frame += 1) {
    const at = nav.update(1 / 72, near).position.clone();
    step = Math.max(step, at.distanceTo(last));
    last = at;
  }
  assert.equal(nav.moving(), false);
  assert.ok(step < eye.distanceTo(thing) * 0.05, `no jump on the way (${step})`);
  assert.ok(Math.abs(last.distanceTo(thing) - 0.8) < 1e-6);
  const side = last.clone().sub(thing);
  assert.ok(Math.abs(Math.atan2(side.x, side.z) - Math.atan2(face.x, face.z)) < 0.36 || Math.abs(side.setY(0).angleTo(face)) < 0.36, "in front of its name");
  assert.equal(nav.overview(), false);
  // A second one from there adds no step to the way back.
  nav.approach(last, inputs.stationCentre.clone().add(new Vector3(-0.4, 0, 0)), 0.8);
  nav.settle();
  assert.equal(nav.back(), true);
  nav.settle();
  assert.ok(nav.update(0.016, inputs).position.distanceTo(eye) < 1e-9, "back to the whole fleet");
  assert.equal(nav.dive(inputs.stationCentre), false, "already there");
  nav.approach(eye, thing, 0.8);
  nav.settle();
  assert.equal(nav.dive(inputs.stationCentre), true, "« Station » leaves a machine too");
});

test("a jump brings its subject where the chair faces, not where the headset started", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 30, -90), earthRadius: 24, stationSpan: 7.2 });
  const inputs = { stationCentre: new Vector3(-3, -1, -9), issCentre: null, homeCentre: null, chairYaw: 1.1 };
  nav.update(0.016, inputs);
  nav.dive(inputs.stationCentre);
  const before = nav.update(0.0001, inputs).turn.clone();
  assert.ok(before.angleTo(new Quaternion()) < 0.01, "it starts from the heading it had");
  let pose = null;
  for (let frame = 0; frame < 160; frame += 1) pose = nav.update(1 / 72, inputs);
  const gaze = new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), 1.1).applyQuaternion(pose.turn);
  const toFleet = inputs.stationCentre.clone().sub(pose.position).setY(0);
  assert.ok(gaze.setY(0).angleTo(toFleet) < 1e-6, "the fleet is straight ahead of the chair");
  nav.surface();
  for (let frame = 0; frame < 160; frame += 1) pose = nav.update(1 / 72, inputs);
  assert.ok(pose.turn.angleTo(new Quaternion()) < 1e-6, "the seat itself never turns");
});

test("past the Moon, the eye stays on the side it is on", () => {
  const moon = new Vector3(-10, -6, -22);
  const nav = createNavigator({ earthCentre: new Vector3(0, 25, -97), earthRadius: 24, stationSpan: 7.2, keepOut: { centre: moon, distance: 7 } });
  const fleet = new Vector3(-3, -1, -9);
  nav.dive(fleet);
  nav.settle();
  // Straight beyond the Moon, seen from the fleet.
  const beyond = moon.clone().sub(fleet).normalize().multiplyScalar(14).add(moon);
  const first = nav.update(0.016, { stationCentre: fleet }).position.clone();
  const shifted = { stationCentre: fleet.clone().add(beyond).sub(first) };
  assert.ok(nav.update(0.016, shifted).position.distanceTo(beyond) < 1e-6);
  assert.equal(nav.turnAbout("station", fleet), true);
  let last = nav.update(0.016, { stationCentre: fleet }).position.clone();
  assert.ok(last.distanceTo(beyond) < 1e-6, "taking the fleet as centre moves nothing");
  for (let index = 0; index < 60; index += 1) {
    nav.orbit(0.01, 0);
    const at = nav.update(0.016, { stationCentre: fleet }).position.clone();
    assert.ok(at.distanceTo(last) < 1, `no jump to the near side (${at.distanceTo(last)})`);
    last = at;
  }
  assert.ok(nav.keepClear(moon.clone().add(new Vector3(1, 0, 0))).distanceTo(moon) >= 7 - 1e-9);
});

test("Core's cloud meta is read through its envelope, dated and attributed", async () => {
  const { parseCloudMeta } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const meta = { status: "success", data: { acquiredAt: "2026-12-20T15:00:00Z", expiresAt: "2026-12-20T21:00:00.000Z", stale: false, width: 4096, height: 2048, mimeType: "image/jpeg", attribution: "Contains modified EUMETSAT data" } };
  assert.deepEqual(parseCloudMeta(meta), { acquiredAt: "2026-12-20T15:00:00.000Z", expiresAt: "2026-12-20T21:00:00.000Z", stale: false, attribution: "Contains modified EUMETSAT data" });
  assert.equal(parseCloudMeta({ ...meta.data, stale: true, attribution: "" }).attribution, "Contains modified EUMETSAT data", "the attribution is never dropped");
  assert.equal(parseCloudMeta({ ...meta.data, acquiredAt: "hier" }), null);
  assert.equal(parseCloudMeta({ ...meta.data, stale: "non" }), null);
  assert.equal(parseCloudMeta(null), null);
});

test("the real sky: planets as ArtX computes them, Polaris on the Earth's axis, figures complete", async () => {
  const sky = await importBrowserModule(new URL("../src/station/sky.ts", import.meta.url));
  const { earthOrientation, subsolarPoint } = await importBrowserModule(new URL("../src/station/sun-position.ts", import.meta.url));
  const date = new Date("2026-12-20T23:30:00Z");
  // Reference values from AgentX ArtX nightSky.js for the same instant (the formulas are ported).
  const expected = { venus: [221.148, -12.633], mars: [160.39, 11.41], jupiter: [149.111, 13.486], saturn: [8.077, 0.762] };
  for (const [id, [ra, dec]] of Object.entries(expected)) {
    const position = sky.planetPosition(id, date);
    assert.ok(Math.abs(position.raDeg - ra) < 0.002 && Math.abs(position.decDeg - dec) < 0.002, `${id} ${position.raDeg} ${position.decDeg}`);
  }
  const sun = new Vector3(-1, 0.2, 0.06).normalize();
  const rotation = earthOrientation(subsolarPoint(date), sun);
  const axis = new Vector3(0, 1, 0).applyQuaternion(rotation);
  const [, ra, dec] = sky.STARS.find(([name]) => name === "Polaris");
  const polaris = sky.skyDirection(ra * 15, dec, sky.siderealDegrees(date), rotation);
  assert.ok(polaris.angleTo(axis) < (1 * Math.PI) / 180, "Polaris within a degree of the north pole's direction");
  const names = new Set(sky.STARS.map(([name]) => name));
  for (const figure of sky.FIGURES) for (const [a, b] of figure.lines) assert.ok(names.has(a) && names.has(b), `${figure.name}: ${a}-${b}`);
});

test("the ISS's TLE: epoch read from line 1, malformed bodies refused, altitude drawn three times higher", async () => {
  const { parseTle, drawnRadius, ISS_ALTITUDE_EXAGGERATION } = await importBrowserModule(new URL("../src/station/iss.ts", import.meta.url));
  const tle = "ISS (ZARYA)\n1 25544U 98067A   26354.41562872  .00003729  00000+0  73459-4 0  9997\n2 25544  51.6318  98.3758 0006892 148.4938 211.6465 15.49931469600628\n";
  const parsed = parseTle(tle);
  assert.equal(new Date(parsed.epochMs).toISOString().slice(0, 19), "2026-12-20T09:58:30");
  assert.ok(parsed.line1.startsWith("1 25544U") && parsed.line2.startsWith("2 25544"));
  assert.equal(parseTle("pas un TLE"), null);
  assert.equal(parseTle("1 25544U\n2 25544"), null);
  assert.equal(ISS_ALTITUDE_EXAGGERATION, 3);
  assert.ok(Math.abs(drawnRadius(6371 + 420, 3.2) - 3.2 * (1 + (3 * 420) / 6371)) < 1e-9);
  assert.equal(drawnRadius(6000, 3.2), 3.2, "never below the surface");
});

test("one hand only moves the observer, finer than both, at a pace set by what is chosen", () => {
  assert.deepEqual(stepGain(null), { side: 1.3, pull: 4.5 }, "nothing chosen: what it holds is two metres ahead");
  // Both hands do 0.65 and 2.2 of the distance, for each metre of hand.
  for (const away of [5, 11, 40, 100]) assert.ok(stepGain(away).side < away * 0.65 / 2 && stepGain(away).pull < away * 2.2 / 2, `finer at ${away} m`);
  assert.ok(stepGain(40).side > 5, "before the whole Earth, a hand still moves something");
  assert.ok(stepGain(0).side > 0 && stepGain(0).pull > 0, "never stuck against a thing");
});

test("hands on a steering wheel lean the view, and nothing else", () => {
  const head = new Vector3(0, 1.3, 0), left = new Vector3(-0.2, 1, -0.4), right = new Vector3(0.2, 1, -0.4);
  const move = (a, b) => pairMotion(left, right, left.clone().add(new Vector3(...a)), right.clone().add(new Vector3(...b)), head);
  const turned = move([0, 0.1, 0], [0, -0.1, 0]);
  assert.ok(Math.abs(turned.roll - 0.5) < 1e-9, "the right hand down: clockwise, 10 cm on a 20 cm wheel");
  for (const other of ["spread", "pull", "rise", "side", "twist"]) assert.ok(Math.abs(turned[other]) < 1e-9, other);
  assert.ok(Math.abs(move([0, -0.1, 0], [0, 0.1, 0]).roll + 0.5) < 1e-9, "and back");
  for (const [name, a, b] of [["raised together", [0, 0.1, 0], [0, 0.06, 0]], ["one hand alone", [0, 0.1, 0], [0, 0, 0]], ["a wheel lying flat", [0, 0, 0.1], [0, 0, -0.1]], ["spread along a slant", [-0.1, 0.06, 0], [0.1, -0.06, 0]]]) assert.ok(Math.abs(move(a, b).roll) < 1e-9, name);
  assert.ok(move([-0.1, 0.06, 0], [0.1, -0.06, 0]).spread > 0.3, "a slanted spread still zooms");
  // All the way round a real circle: one turn, no zoom, no slide.
  const sum = { roll: 0, spread: 0, rise: 0, side: 0 };
  const at = (angle) => [new Vector3(-0.2 * Math.cos(angle), 1 + 0.2 * Math.sin(angle), -0.4), new Vector3(0.2 * Math.cos(angle), 1 - 0.2 * Math.sin(angle), -0.4)];
  for (let degree = 0; degree < 180; degree += 1) {
    const now = pairMotion(...at(degree * Math.PI / 180), ...at((degree + 1) * Math.PI / 180), head);
    for (const part of Object.keys(sum)) sum[part] += now[part];
  }
  assert.ok(Math.abs(sum.roll - Math.PI) < 0.01, `half a turn: ${sum.roll}`);
  assert.ok(Math.abs(sum.spread) < 1e-6 && Math.abs(sum.rise) < 1e-6 && Math.abs(sum.side) < 1e-6);
});

test("both wrists rolled back tip the view; one alone, or another axis, does not", () => {
  const still = new Quaternion(), x = new Vector3(1, 0, 0);
  const about = (axis, angle) => new Quaternion().setFromAxisAngle(new Vector3(...axis), angle);
  assert.ok(Math.abs(wristsTip(still, still, about([1, 0, 0], 0.3), about([1, 0, 0], 0.2), x) - 0.2) < 1e-9, "what both do");
  assert.ok(Math.abs(wristsTip(still, still, about([1, 0, 0], -0.3), about([1, 0, 0], -0.3), x) + 0.3) < 1e-9);
  assert.equal(wristsTip(still, still, about([1, 0, 0], 0.3), still, x), 0);
  assert.equal(wristsTip(still, still, about([1, 0, 0], 0.3), about([1, 0, 0], -0.3), x), 0);
  assert.ok(Math.abs(wristsTip(still, still, about([0, 1, 0], 0.3), about([0, 1, 0], 0.3), x)) < 1e-9);
  // However the hands are held to start with, and across the quaternion's two signs.
  const held = about([0.3, 0.5, 0.8124038404635961], 2.9), turned = about([1, 0, 0], 0.25).multiply(held);
  assert.ok(Math.abs(wristsTip(held, held, turned, turned.clone().set(-turned.x, -turned.y, -turned.z, -turned.w), x) - 0.25) < 1e-6);
});

test("a throttle is told from arms that rise, and from a hand that trembles", () => {
  const run = (turn, arm, frames = 30) => { const lead = { turn: 0, arm: 0 }; let last; for (let i = 0; i < frames; i += 1) last = wristsLead(lead, turn / frames, arm / frames, 1 / 72); return last; };
  assert.equal(run(0.5, 0), true, "wrists alone");
  assert.equal(run(0.5, 0.02), true, "hands are never quite still");
  assert.equal(run(0.35, 0.12), false, "arms raised 12 cm turn the wrists 20 degrees");
  assert.equal(run(0.7, 0.2), false, "both pulled in");
  assert.equal(run(0.6, 0.02, 250), true, "a slow, careful roll");
  assert.equal(run(0.015, 0), false, "a tremble");
  const lead = { turn: 0, arm: 0 };
  for (let i = 0; i < 30; i += 1) wristsLead(lead, 0, 0.01, 1 / 72);
  let after = 0;
  while (!wristsLead(lead, 0.02, 0, 1 / 72) && after < 200) after += 1;
  assert.ok(after / 72 < 0.8, `once the arms stop, the wrists take over: ${(after / 72).toFixed(2)} s`);
});

test("leaning turns the view about its subject alone, and straightens exactly", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 0, -100), earthRadius: 24 });
  const subject = new Vector3(0, 0, -100), inputs = { stationCentre: new Vector3(3, 4, -9) };
  assert.equal(nav.roll(0.5), false, "only a free view leans");
  nav.focusEarth(new Vector3());
  nav.settle();
  nav.update(0.016, inputs);
  nav.turnAbout("earth", subject);
  nav.orbit(0.8, 0.5);
  const seen = (pose) => subject.clone().sub(pose.position).applyQuaternion(pose.turn.clone().invert());
  const before = nav.update(0.016, inputs), eye = before.position.clone(), turn = before.turn.clone(), view = seen(before);
  const level = nav.lean();
  assert.ok(Math.abs(level) < 0.35, `hardly leaning to start with: ${level}`);
  for (const angle of [0.4, -1.3, 2.5]) {
    const was = nav.lean();
    assert.equal(nav.roll(angle), true);
    const pose = nav.update(0.016, inputs);
    assert.ok(pose.position.distanceTo(eye) < 1e-9 && seen(pose).distanceTo(view) < 1e-9, "the eye stays, and what it looks at");
    const went = nav.lean() - was - angle;
    assert.ok(Math.abs(Math.atan2(Math.sin(went), Math.cos(went))) < 1e-9, `leans by ${angle}`);
  }
  // Clockwise for the observer: what was up goes to the right.
  const up = new Vector3(0, 1, 0).applyQuaternion(turn);
  nav.roll(-nav.lean() + level + 0.3);
  assert.ok(up.applyQuaternion(nav.update(0.016, inputs).turn.clone().invert()).x > 0.25);
  nav.roll(-nav.lean());
  assert.ok(Math.abs(nav.lean()) < 1e-9, "upright");
  assert.ok(new Vector3(0, 1, 0).applyQuaternion(nav.update(0.016, inputs).turn).y > 0, "head up");
});

test("the observer goes round the Earth like a station in orbit: over the pole and on, the Earth never moving in the view", () => {
  const earthCentre = new Vector3(0, 0, -100);
  const nav = createNavigator({ earthCentre, earthRadius: 24 });
  const inputs = { stationCentre: new Vector3(3, 4, -9) };
  nav.focusEarth(new Vector3());
  nav.settle();
  const start = nav.update(0.016, inputs);
  const from = start.position.clone();
  const away = from.distanceTo(earthCentre);
  /** Where the Earth stands in the rig's own frame. */
  const seen = (pose) => earthCentre.clone().sub(pose.position).applyQuaternion(pose.turn.clone().invert());
  const before = seen(start);
  assert.equal(nav.turnAbout("earth", earthCentre), true);
  let last = from.clone();
  let highest = 0;
  for (let degree = 1; degree <= 360; degree += 1) {
    nav.orbit(0, Math.PI / 180);
    const pose = nav.update(0.016, inputs);
    assert.ok(pose.position.distanceTo(last) < away * Math.PI / 180 + 1e-6, `no jump at ${degree}`);
    assert.ok(seen(pose).distanceTo(before) < 1e-6, `the Earth stays put in the view at ${degree}`);
    highest = Math.max(highest, pose.position.y);
    if (degree === 180) assert.ok(pose.position.distanceTo(earthCentre.clone().multiplyScalar(2).sub(from)) < 1e-6, "half a turn over the top: behind it");
    last = pose.position.clone();
  }
  assert.ok(Math.abs(highest - away) < 0.05, "right over the pole");
  assert.ok(last.distanceTo(from) < 1e-6, "a whole turn comes back");
  // Every direction from there, mixed: always as far, always in the same place of the view.
  for (let step = 0; step < 200; step += 1) {
    nav.orbit(0.07, 0.05);
    const pose = nav.update(0.016, inputs);
    assert.ok(Math.abs(pose.position.distanceTo(earthCentre) - away) < 1e-6 && seen(pose).distanceTo(before) < 1e-5);
  }
  // A jump levels the view again, without a leap on its first frame.
  const leaning = nav.update(0.016, inputs).turn.clone();
  assert.equal(nav.focusEarth(last), true, "the Earth again, straight");
  assert.ok(nav.update(0.001, inputs).turn.angleTo(leaning) < 0.02);
  for (let step = 0; step < 40; step += 1) nav.update(0.1, inputs);
  const settled = nav.update(0.016, inputs);
  assert.ok(new Vector3(1, 0, 0).applyQuaternion(settled.turn).y < 1e-9, "level");
  assert.equal(nav.looking(), false);
});

test("the observer goes round the whole fleet from any distance, the Moon behind it, and never loses it", () => {
  const moon = new Vector3(-9, -5, -20), clear = 24 * 0.273 + 1.2, fleet = new Vector3(-1.5, -0.3, -11);
  for (const distance of [5, 7, 11, 20]) {
    for (const [round, over] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1]]) {
      const nav = createNavigator({ earthCentre: new Vector3(0, 25.16, -96.78), earthRadius: 24, stationSpan: 7.2, keepOut: { centre: moon, distance: clear } });
      const inputs = { stationCentre: fleet };
      nav.dive(fleet);
      nav.settle();
      nav.zoom(nav.snapshot().distance / distance);
      const start = nav.update(0.016, inputs).position.clone();
      assert.equal(nav.turnAbout("station", fleet), true);
      assert.ok(nav.update(0.016, inputs).position.distanceTo(start) < 1e-9, "a grab moves nothing");
      const seen = (pose) => fleet.clone().sub(pose.position).applyQuaternion(pose.turn.clone().invert()).normalize();
      const before = seen(nav.update(0.016, inputs));
      let last = start.clone();
      for (let degree = 0; degree < 720; degree += 1) {
        nav.orbit((round * Math.PI) / 360, (over * Math.PI) / 360);
        const pose = nav.update(0.016, inputs);
        const where = `${distance} m, ${[round, over]}, ${degree}`;
        assert.ok(seen(pose).angleTo(before) < 1e-6, `the fleet stays where it was seen: ${where}`);
        assert.ok(pose.position.distanceTo(moon) >= clear - 1e-6, `out of the Moon: ${where}`);
        assert.ok(pose.position.distanceTo(fleet) > 4.5, `never on top of it: ${where}`);
        assert.ok(pose.position.distanceTo(last) < distance * (Math.PI / 360) * 5, `no jump: ${where} ${pose.position.distanceTo(last)}`);
        last = pose.position.clone();
      }
    }
  }
});

test("over a pole the rig tips to keep the subject ahead, and stays level otherwise", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 0, -100), earthRadius: 24 });
  const inputs = { stationCentre: new Vector3(3, 4, -9) };
  assert.equal(nav.update(0.016, inputs).tilt, 0, "level at the seat");
  /** How far below or above the rig's forward axis the subject is, in radians. */
  const gaze = (pose, subject) => {
    const local = subject.clone().sub(pose.position).applyAxisAngle(new Vector3(0, 1, 0), -pose.yaw).applyAxisAngle(new Vector3(1, 0, 0), -pose.tilt);
    return Math.atan2(local.y, -local.z);
  };
  nav.orbit(0, TILT_FROM - 0.05);
  assert.equal(nav.update(0.016, inputs).tilt, 0, "the horizon stays level at an ordinary height");
  for (const way of [1, -1]) {
    nav.orbit(0, way * 10);
    const pose = nav.update(0.016, inputs);
    assert.ok(Math.abs(Math.abs(pose.tilt) - (ORBIT_PITCH_LIMIT - TILT_FROM)) < 1e-9);
    assert.ok(Math.abs(gaze(pose, new Vector3(0, 0, -100)) + way * TILT_FROM) < 1e-9, "the head never looks further than TILT_FROM");
  }
});

test("the left hand's move shifts the Earth's view, and the eye never enters the globe", () => {
  const earthCentre = new Vector3(0, 0, -100);
  const nav = createNavigator({ earthCentre, earthRadius: 24 });
  const inputs = { stationCentre: new Vector3(), offset: new Vector3() };
  nav.leaveSeat();
  const seat = nav.update(0.016, inputs).position.clone();
  assert.equal(nav.home(), false);
  assert.ok(seat.length() < 1e-9, "leaving the seat moves nothing");
  const moved = nav.update(0.016, { ...inputs, offset: new Vector3(5, -2, 0) });
  assert.ok(moved.position.distanceTo(new Vector3(5, -2, 0)) < 1e-9 && Math.abs(moved.yaw) < 1e-9, "the eye slides without turning");
  nav.zoom(1e9);
  const pressed = nav.update(0.016, { ...inputs, offset: new Vector3(0, 0, -20) });
  assert.ok(pressed.position.distanceTo(earthCentre) >= 24 * 1.04 - 1e-9, "pushed into the ground, it stays above it");
});

test("stuck by the Earth: pushing past the limit of the ISS or home steps back to the whole Earth", () => {
  const earthCentre = new Vector3(0, 32, -122);
  const nav = createNavigator({ earthCentre, earthRadius: 24, issSpan: 1.3 });
  const inputs = { stationCentre: new Vector3(20, 30, -110), issCentre: new Vector3(10, 40, -100), homeCentre: new Vector3(0, 50, -106) };
  for (const go of [() => nav.focusIss(new Vector3(), inputs.issCentre), () => nav.focusHome(inputs.homeCentre)]) {
    assert.equal(go(), true);
    nav.settle();
    nav.update(0.016, inputs);
    const stuckAt = nav.focus();
    nav.zoom(1e-9);
    assert.equal(nav.focus(), stuckAt, "first to its own limit");
    nav.zoom(0.99);
    assert.equal(nav.focus(), "earth");
    assert.equal(nav.moving(), true, "an eased jump, not a cut");
    nav.settle();
    const eye = nav.update(0.016, inputs).position;
    assert.ok(eye.distanceTo(earthCentre) > 24 * 2, "far enough to see the globe whole");
    assert.equal(nav.canGoBack(), true, "Retour comes back to it");
  }
});

test("a palm turned to the eyes is the Quest's system gesture, never a navigation pinch", () => {
  const head = new Vector3(0, 0, 0);
  // Right hand in front, palm toward the face (fingers up, thumb side to the left as seen).
  const wrist = new Vector3(0, -0.1, -0.35);
  assert.equal(palmFacesHead("right", wrist, new Vector3(0.03, -0.02, -0.35), new Vector3(-0.03, -0.03, -0.35), head), true);
  // Same hand turned away (palm out, as when pointing): not the system gesture.
  assert.equal(palmFacesHead("right", wrist, new Vector3(-0.03, -0.02, -0.35), new Vector3(0.03, -0.03, -0.35), head), false);
  // The left hand mirrors it.
  assert.equal(palmFacesHead("left", wrist, new Vector3(-0.03, -0.02, -0.35), new Vector3(0.03, -0.03, -0.35), head), true);
});

test("the ISS and home can be the focus; a vanished ISS falls back to orbiting the Earth", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 32, -122), earthRadius: 24, issSpan: 1.3 });
  const issAt = new Vector3(10, 40, -100);
  const inputs = { stationCentre: new Vector3(20, 30, -110), issCentre: issAt, homeCentre: new Vector3(0, 50, -110) };
  assert.equal(nav.focusIss(new Vector3(), issAt), true);
  nav.settle();
  let pose = nav.update(0.016, inputs);
  assert.equal(pose.focus, "iss");
  assert.ok(Math.abs(pose.position.distanceTo(issAt) - ISS_START * 1.3) < 1e-9);
  pose = nav.update(0.016, { ...inputs, issCentre: null });
  assert.equal(pose.focus, "earth", "no elements, no ISS to follow");
  assert.equal(nav.focusHome(inputs.homeCentre), true);
  nav.settle();
  pose = nav.update(0.016, inputs);
  assert.equal(pose.focus, "home");
  assert.ok(Math.abs(pose.position.distanceTo(inputs.homeCentre) - 6) < 1e-9);
  assert.ok(pose.position.y > inputs.homeCentre.y, "above home, not under the ground");
});

test("the ISS uses the newest matching Core observation and never falls back to another origin", async (t) => {
  const { readIssTle, ISS_TLE_URL } = await importBrowserModule(new URL("../src/station/iss.ts", import.meta.url));
  const tle1 = "1 25544U 98067A   26354.41562872  .00003729  00000+0  73459-4 0  9997";
  const tle2 = "2 25544  51.6318  98.3758 0006892 148.4938 211.6465 15.49931469600628";
  const iss = { noradId: "25544", tle1, tle2 };
  const data = [
    null, { payload: { ...iss, noradId: "12345" } },
    { payload: { ...iss, tle2: tle2.replace("25544", "12345") } },
    { payload: { ...iss, tle1: "1 25544U" } },
    { payload: iss }, { payload: { ...iss, tle1: tle1.replace("26354", "26231") } },
  ];
  const replies = [
    Response.json({ status: "success", data }), Response.json({ status: "success", data: data.slice(0, 4) }),
    Response.json({ status: "error", data }), new Response(null, { status: 503 }), new Response("standalone"),
  ];
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift());
  assert.equal(await readIssTle("core"), `${tle1}\n${tle2}`);
  for (let i = 0; i < 3; i++) assert.equal(await readIssTle("core"), null);
  assert.equal(fetch.mock.callCount(), 4);
  for (const call of fetch.mock.calls) {
    assert.equal(call.arguments[0], "/api/data-toolbox/live-data/satellites/latest?limit=100");
    assert.equal(call.arguments[1].mode, "same-origin");
  }
  assert.equal(await readIssTle("sbqc"), "standalone");
  assert.equal(fetch.mock.calls[4].arguments[0], ISS_TLE_URL);
});

test("Saturn's rings: the ring's colour says whose job it is", async () => {
  const { ringColour, RING_COLOURS, orbitRadius } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  assert.equal(ringColour({ scope: "fleet", hostId: null }), RING_COLOURS.fleet);
  assert.equal(ringColour({ scope: "host", hostId: "ugalien" }), RING_COLOURS.ugalien);
  assert.equal(ringColour({ scope: "host", hostId: "inconnu" }), "#9aa8be");
  assert.notEqual(RING_COLOURS.ugfrank, RING_COLOURS.ugbrutal);
  // Sixth headset test: rings crossed the solar wings (they reach 0.88 from the centre).
  assert.ok(orbitRadius({ scope: "host", cadenceSeconds: 60 }) > 0.9, "every ring clears the wings");
});

test("the clock: one ring per frequency, and each job's place on its turn", async () => {
  const { CLOCK_RINGS, clockRing, clockFraction } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  // Four bands (eighth headset test): 1–5 min, 15–30 min, 1–6 h, a day or more.
  assert.deepEqual([60, 300, 900, 1800, 3600, 10800, 86400, 604800].map(clockRing), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.equal(clockRing(null), CLOCK_RINGS.length - 1, "an unknown cadence goes on the outer ring");
  for (let index = 1; index < CLOCK_RINGS.length; index += 1) assert.ok(CLOCK_RINGS[index].radius > CLOCK_RINGS[index - 1].radius);
  const now = Date.parse("2026-12-22T12:00:00Z");
  const hourly = (lastRunAt, nextRunAt = null) => ({ cadenceSeconds: 3600, lastRunAt, nextRunAt });
  assert.equal(clockFraction(hourly("2026-12-22T12:00:00Z"), now).fraction, 0, "just ran: on the hand");
  assert.ok(Math.abs(clockFraction(hourly("2026-12-22T11:30:00Z"), now).fraction - 0.5) < 1e-9, "half way round");
  assert.ok(Math.abs(clockFraction(hourly(null, "2026-12-22T12:15:00Z"), now).fraction - 0.75) < 1e-9, "from the next run alone");
  assert.equal(clockFraction(hourly("2026-12-22T10:00:00Z", "2026-12-22T11:00:00Z"), now).late, true, "an hour overdue: late, waiting on the hand");
  assert.equal(clockFraction(hourly("2026-12-22T11:00:00Z", "2026-12-22T11:59:00Z"), now).late, false, "within its grace");
  assert.equal(clockFraction(hourly(null, null), now), null, "never ran, no date: no place in time");
  assert.equal(clockFraction({ cadenceSeconds: null, lastRunAt: "2026-12-22T11:00:00Z", nextRunAt: null }, now), null);
});

test("Core as seen on UGFrank: GPU rows found by hostname, and a 41-node live view accepted", async () => {
  const { parseGpuStatus, gpuFor, stationLiveCatalog } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const { createEcosystemLiveState } = await importBrowserModule(new URL("../src/ecosystem-live-state.ts", import.meta.url));
  // hostId carries the machine's role; hostname names the module.
  const gpus = parseGpuStatus({ status: "success", data: [
    { hostId: "inference-primary", hostname: "UGAlien", telemetry: { status: "fresh", sampledAt: "2026-12-20T18:00:00Z" },
      gpus: [{ index: 0, name: "RTX 3090", utilization: 61, temperature: 66, vramUsed: 12000, vramTotal: 24576 }] },
    { hostId: "services", hostname: "UGFrank", telemetry: { status: "fresh", sampledAt: "2026-12-20T18:00:00Z" },
      gpus: [{ index: 0, name: "RTX 3080 Ti", utilization: 5, temperature: 41, vramUsed: 900, vramTotal: 12288 }] },
  ] });
  assert.equal(gpuFor(gpus, "ugalien", 0).utilizationPct, 61);
  assert.equal(gpuFor(gpus, "ugfrank", 0).name, "RTX 3080 Ti");
  // A v2 live view naming nodes the station does not draw: accepted, the known ones painted.
  const revision = "a".repeat(64);
  const at = "2026-12-20T18:00:00.000Z", until = "2026-12-20T18:00:30.000Z";
  const node = (id) => ({ id, state: "online", source: "product_service", observedAt: at, expiresAt: until, freshness: "current" });
  const ids = ["ugfrank", "ugalien", "ugbrutal", ...Array.from({ length: 38 }, (_, index) => `service-${index}`)];
  const payload = { contract: "agentx.ecosystem-live/v2", generatedAt: at, expiresAt: until, nodes: ids.map(node),
    read: { contract: "agentx.presentation-read/v1", id: `view_${revision}`, revision, source: "core.ecosystem.live", observedAt: at, expiresAt: until } };
  const station = createEcosystemLiveState(stationLiveCatalog);
  assert.equal(station.set(payload), true, "41 nodes, 38 unknown to the station");
  const strict = createEcosystemLiveState();
  assert.equal(strict.set(payload), false, "the bundled catalogue alone refuses them (the defect seen on UGFrank)");
  assert.equal(station.set({ ...payload, generatedAt: "2026-12-20T18:00:01.000Z", nodes: [node("Pas un id!")] }), false, "malformed ids are still refused");
});

test("Retour walks the views back; approaches keep the Earth behind the subject; no path through the Earth", () => {
  const earthCentre = new Vector3(0, 32, -122);
  const nav = createNavigator({ earthCentre, earthRadius: 24, stationSpan: 3.4 });
  const stationAt = new Vector3(0, 32, -90); // On the near side of the Earth, toward the seat.
  const inputs = { stationCentre: stationAt };
  assert.equal(nav.canGoBack(), false);
  assert.equal(nav.dive(stationAt), true);
  nav.settle();
  let pose = nav.update(0.016, inputs);
  // The eye is beyond the station, away from the Earth. 23 Dec: the view is face on (STATION_VIEW
  // offsets ~0); given no facing, the station is framed with the Earth behind it. The page always
  // gives the fleet's facing toward open sky (see "the fleet faces open sky").
  const toStation = stationAt.clone().sub(pose.position).normalize();
  const toEarth = earthCentre.clone().sub(pose.position).normalize();
  const apart = Math.acos(toStation.dot(toEarth));
  // 24 Dec: the view looks down on the fleet, so the Earth sits that much above the line.
  assert.ok(apart < STATION_VIEW.lift + 0.05, `without a facing, the Earth behind the station (${apart.toFixed(2)} rad apart)`);
  assert.equal(nav.canGoBack(), true);
  assert.equal(nav.back(), true);
  nav.settle();
  pose = nav.update(0.016, inputs);
  assert.equal(pose.home, true, "back to the seat");
  assert.equal(nav.back(), false, "nothing further back");
  // From the seat to a station on the far side of the Earth: the path slides over the Earth.
  const farStation = new Vector3(0, 32, -160);
  nav.dive(farStation);
  let closest = Infinity;
  for (let step = 0; step < 40; step += 1) closest = Math.min(closest, nav.update(0.05, { stationCentre: farStation }).position.distanceTo(earthCentre));
  assert.ok(closest >= 24 * 1.25 * 0.95 - 1e-9, `closest to the Earth's centre ${closest}`);
});

test("« Terre » from the seat leaves the seat and comes closer to the Earth", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 32, -122), earthRadius: 24, stationSpan: 3.4 });
  const inputs = { stationCentre: new Vector3(20, 4, -30) };
  const seat = nav.update(0.016, inputs).position.clone();
  const before = seat.distanceTo(new Vector3(0, 32, -122));
  assert.equal(nav.home(), true);
  assert.equal(nav.focusEarth(seat), true, "the Earth button acts from the seat");
  nav.settle();
  const pose = nav.update(0.016, inputs);
  assert.equal(pose.home, false);
  assert.ok(pose.position.distanceTo(new Vector3(0, 32, -122)) < before * 0.7, "the eye comes closer to the Earth");
  assert.equal(nav.focusEarth(pose.position), false, "already focused on the Earth, away from the seat");
});

test("gesture map: sticks start gently, buttons and keys keep one meaning each", async () => {
  const { stickValue, faceButton, keyAction } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
  assert.equal(stickValue(0.1), 0, "a resting thumb drifts inside the dead zone");
  assert.equal(stickValue(undefined), 0);
  assert.ok(stickValue(0.2) > 0 && stickValue(0.2) < 0.05, "the motion starts from zero past the dead zone");
  assert.equal(stickValue(1), 1);
  assert.equal(stickValue(-1), -1);
  assert.equal(faceButton("right", 4), "hide-dashboard");
  assert.equal(faceButton("right", 5), "back");
  assert.equal(faceButton("left", 4), "help");
  assert.equal(faceButton("left", 5), "home");
  assert.equal(faceButton("right", 0), null, "the trigger stays a pinch");
  assert.equal(keyAction("Escape").kind, "close");
  assert.equal(keyAction("Backspace").kind, "back");
  assert.equal(keyAction("Home").kind, "home");
  assert.equal(keyAction("l").kind, "help");
  assert.equal(keyAction("?"), null, "the dock's page list answers it: twice would open and close");
  assert.equal(keyAction("Enter").kind, "dive");
  assert.equal(keyAction("ArrowLeft").yaw, -keyAction("ArrowRight").yaw);
  assert.equal(keyAction("+").factor * keyAction("-").factor, 1);
  assert.equal(keyAction("a"), null, "other keys stay with the page");
});

test("station: a job wears its machine's shape, so job and host match on sight", async () => {
  const { machineShape } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  assert.equal(machineShape({ scope: "host", hostId: "ugfrank" }), "ugfrank");
  assert.equal(machineShape({ scope: "host", hostId: "devx" }), "devx");
  assert.equal(machineShape({ scope: "fleet", hostId: "ugfrank" }), "fleet", "a fleet job is the fleet's, wherever it ran");
  assert.equal(machineShape({ scope: "host", hostId: "nouvelle-machine" }), "fleet", "an unknown host shares the sphere");
  assert.equal(machineShape({ scope: "host" }), "fleet");
});

test("station: a reading never takes a job backward in time", async () => {
  const { holdReading, ORBIT_HOLD_MS } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const now = Date.parse("2026-12-22T02:00:00Z");
  const seen = { id: "operations:tri", name: "Tri", scope: "host", hostId: "ugfrank", cadenceSeconds: 300, observed: true, lastRunAt: "2026-12-22T01:56:00.000Z", lastResult: "success", nextRunAt: "2026-12-22T02:01:00.000Z" };
  // Core lost sight of the source for a moment: the job keeps its run and its next time.
  const gap = { ...seen, observed: false, lastRunAt: null, lastResult: "unknown", nextRunAt: null };
  assert.deepEqual(holdReading(seen, gap, now, now - 30_000), seen);
  // After the hold, the gap is shown for what it is.
  assert.deepEqual(holdReading(seen, gap, now, now - ORBIT_HOLD_MS - 1), { ...gap, nextRunAt: seen.nextRunAt });
  // Its next time passed and Core dropped it: the last known one stays, so it waits at the hand.
  assert.equal(holdReading(seen, { ...seen, nextRunAt: null }, now, now).nextRunAt, seen.nextRunAt);
  // A real run wins: newer run, new next time (or none yet).
  const ran = { ...seen, lastRunAt: "2026-12-22T02:01:20.000Z", nextRunAt: null };
  assert.deepEqual(holdReading(seen, ran, now, now), ran);
  const scheduled = { ...seen, nextRunAt: "2026-12-22T02:06:00.000Z" };
  assert.deepEqual(holdReading(seen, scheduled, now, now), scheduled);
  assert.deepEqual(holdReading(null, gap, now, null), gap);
});

test("station: a due job waits at the hand until Core lists its run", async () => {
  const { holdReading, RECEIPT_WAIT_MS } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  // Measured 22 Dec: Core moved the next run at once and listed the run itself a minute later.
  const due = "2026-12-22T03:31:00.000Z";
  const before = { id: "operations:agentx-media-fingerprints", name: "Empreintes des médias", scope: "host", hostId: "ugfrank", cadenceSeconds: 1800, observed: true, lastRunAt: "2026-12-22T03:01:13.476Z", lastResult: "success", nextRunAt: due };
  const moved = { ...before, nextRunAt: "2026-12-22T04:01:00.000Z" };
  const now = Date.parse("2026-12-22T03:32:03Z");
  assert.equal(holdReading(before, moved, now, now).nextRunAt, due, "it waits at the hand");
  const listed = { ...moved, lastRunAt: "2026-12-22T03:31:53.481Z" };
  assert.deepEqual(holdReading(before, listed, now, now), listed, "the run arrives: it leaves the hand");
  // A skipped occurrence (no run ever listed) moves on once the wait is over.
  assert.equal(holdReading(before, moved, Date.parse(due) + RECEIPT_WAIT_MS + 1, now).nextRunAt, moved.nextRunAt);
  // Not yet due: a new next time is taken as it comes.
  assert.equal(holdReading(before, moved, Date.parse(due) - 60_000, now).nextRunAt, moved.nextRunAt);
});

test("station: every job reads how often it runs", async () => {
  const { cadenceShort, ringRadius, STATION_CLOCK, FLEET_CLOCK, CLOCK_RINGS } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  assert.deepEqual([60, 300, 900, 1800, 3600, 10800, 86400, 604800, null].map(cadenceShort),
    ["chaque minute", "aux 5 min", "aux 15 min", "aux 30 min", "chaque heure", "aux 3 h", "chaque jour", "chaque semaine", "fréquence inconnue"]);
  // A station's clock fits in the room it keeps (stations sit 1.0 apart); the fleet's surrounds them all.
  assert.ok(ringRadius(CLOCK_RINGS.length - 1, STATION_CLOCK) < 0.5);
  assert.ok(ringRadius(0, FLEET_CLOCK) > 1.5);
});

test("D1: a missed run or a fenced job shows amber, never as a job never seen", async () => {
  const { parseOrbitLive: parse, satelliteLook } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const at = "2026-12-22T04:00:00.000Z";
  const fenced = { id: "operations:relay", name: "Relais", scope: "fleet", hostId: null, cadenceSeconds: 60, observed: false, lastRunAt: null, lastResult: "fenced", nextRunAt: null };
  const parsed = parse({ contract: "agentx.orbit-live/v1", generatedAt: at, expiresAt: at, satellites: [fenced] });
  assert.equal(parsed.satellites[0].lastResult, "fenced", "Core's fenced result is accepted");
  assert.equal(parse({ contract: "agentx.orbit-live/v1", generatedAt: at, expiresAt: at, satellites: [{ ...fenced, lastResult: "stuck" }] }), null, "other values stay refused");
  assert.equal(satelliteLook(fenced, false, "available"), "fenced");
  assert.equal(satelliteLook({ observed: false, lastResult: "missed" }, false, "available"), "missed");
  assert.equal(satelliteLook({ observed: false, lastResult: "unknown" }, false, "available"), "unobserved");
  assert.equal(satelliteLook({ observed: true, lastResult: "success" }, true, "available"), "late");
  assert.equal(satelliteLook(fenced, false, "stale"), "stale", "an expired view greys everything");
});

test("station: a satellite never stops; it waits for confirmation while it keeps going", async () => {
  const { clockTarget, runGlowMs } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const job = { cadenceSeconds: 900, lastRunAt: "2026-12-22T05:00:00Z", nextRunAt: "2026-12-22T05:15:00Z" };
  const at = (iso) => clockTarget(job, Date.parse(iso));
  assert.ok(Math.abs(at("2026-12-22T05:07:30Z").turns - 0.5) < 1e-9, "half way round");
  assert.deepEqual([at("2026-12-22T05:14:59Z").pending, at("2026-12-22T05:15:00Z").pending], [false, true], "due: waiting for confirmation");
  assert.ok(at("2026-12-22T05:16:00Z").turns > 1, "past due it keeps going round");
  assert.equal(at("2026-12-22T05:16:00Z").late, false, "within its grace (90 s for 15 min)");
  assert.equal(at("2026-12-22T05:17:00Z").late, true);
  assert.equal(clockTarget({ cadenceSeconds: null, lastRunAt: null, nextRunAt: null }, 0), null);
  // A job every minute pulses: lit half its cadence, not a whole minute.
  assert.equal(runGlowMs(60), 30_000);
  assert.equal(runGlowMs(900), 60_000);
});

test("a fenced job shows at once: no held reading masks Core's verdict", async () => {
  const { holdReading } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const now = Date.parse("2026-12-22T15:00:00Z");
  const previous = { id: "operations:relay", name: "Relais", scope: "fleet", hostId: null, cadenceSeconds: 60, observed: true, lastRunAt: "2026-12-22T14:59:10Z", lastResult: "success", nextRunAt: "2026-12-22T15:00:00Z" };
  const fenced = { ...previous, observed: false, lastRunAt: null, lastResult: "fenced", nextRunAt: null };
  assert.deepEqual(holdReading(previous, fenced, now + 5_000, now - 10_000), fenced, "no last success, no old next run");
  const gap = { ...previous, observed: false, lastRunAt: null, lastResult: "unknown", nextRunAt: null };
  assert.equal(holdReading(previous, gap, now + 5_000, now - 10_000).lastResult, "success", "a mere gap still holds");
});

test("station: the selected ISS shows its way ahead and its track over the ground", async () => {
  // The ISS paints its name on a canvas: a minimal stand-in is enough here (no pixels are read).
  const hadDocument = "document" in globalThis;
  if (!hadDocument) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  const { createRealIss } = await importBrowserModule(new URL("../src/station/iss.ts", import.meta.url));
  const { Quaternion } = await import("three");
  const tle = "ISS (ZARYA)\n1 25544U 98067A   26354.41562872  .00003729  00000+0  73459-4 0  9997\n2 25544  51.6318  98.3758 0006892 148.4938 211.6465 15.49931469600628\n";
  const now = Date.parse("2026-12-20T12:00:00Z");
  const iss = createRealIss(3.2);
  assert.equal(await iss.setTle(tle, now), true);
  iss.update(now, new Quaternion());
  const lines = iss.group.children.filter((child) => child.isLine);
  const points = iss.group.children.filter((child) => child.isPoints);
  assert.equal(lines.length, 4, "orbit behind and ahead, ground behind and ahead");
  assert.equal(lines.filter((line) => line.visible).length, 2, "not selected: the orbit only");
  iss.setSelected(true);
  iss.update(now + 1000, new Quaternion());
  assert.equal(lines.filter((line) => line.visible).length, 4);
  assert.equal(points[0].visible, true, "a mark every ten minutes");
  for (const line of lines) {
    const array = line.geometry.attributes.position.array;
    assert.ok([...array].every(Number.isFinite) && array.some((value) => value !== 0), "drawn, no holes");
  }
  // The ground track lies on the globe, just above the clouds.
  const ground = lines[3].geometry.attributes.position.array;
  const radius = Math.hypot(ground[0], ground[1], ground[2]);
  assert.ok(Math.abs(radius - 3.2 * 1.016) < 1e-3, `on the ground (${radius})`);
  if (!hadDocument) delete globalThis.document;
});

test("station: the selected ISS shows its way up to the next pass over home", async () => {
  const hadDocument = "document" in globalThis;
  if (!hadDocument) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  try {
    const { createRealIss } = await importBrowserModule(new URL("../src/station/iss.ts", import.meta.url));
    const { searchPasses, passLabel } = await importBrowserModule(new URL("../src/station/iss-passes.ts", import.meta.url));
    const { Quaternion, Vector3 } = await import("three");
    const tle = "ISS (ZARYA)\n1 25544U 98067A   26354.41562872  .00003729  00000+0  73459-4 0  9997\n2 25544  51.6318  98.3758 0006892 148.4938 211.6465 15.49931469600628\n";
    const now = Date.parse("2026-12-20T12:00:00Z");
    const home = { latDeg: 46.81, lonDeg: -71.21 };
    const iss = createRealIss(3.2);
    assert.equal(await iss.setTle(tle, now), true);
    const search = searchPasses(iss.record(), home, now);
    let step = search.next();
    while (!step.done) step = search.next();
    const pass = step.value.next;
    const label = passLabel(pass);
    assert.match(label, /^Chez toi : .+ h .+/);
    iss.setHomePass({ riseMs: pass.rise.atMs, topMs: pass.top.atMs, setMs: pass.set.atMs, ...home, label });
    iss.update(now, new Quaternion());
    assert.equal(iss.homeWay(), null, "not selected: nothing more to draw");
    iss.setSelected(true);
    for (let update = 0; update < 8 && !iss.homeWay()?.complete; update += 1) iss.update(now + update * 1000, new Quaternion());
    const way = iss.homeWay();
    assert.ok(way.complete && way.shown);
    assert.equal(way.minutes, Math.ceil((pass.set.atMs - now) / 60000), "all the way to the end of the pass");
    // Where it is highest, home is as far on the ground as its height in the sky says.
    const apart = new Vector3().fromArray(way.top).angleTo(new Vector3().fromArray(way.home));
    const elevation = Math.atan2(Math.cos(apart) - 6371 / (6371 + 420), Math.sin(apart)) * 180 / Math.PI;
    assert.ok(Math.abs(elevation - pass.top.elDeg) < 1.5, `${elevation} for ${pass.top.elDeg} degrees`);
    assert.ok(new Vector3().fromArray(way.end).angleTo(new Vector3().fromArray(way.home)) < 0.37, "it ends at home's horizon");
    // Once the pass is over, it goes.
    iss.update(pass.set.atMs + 1000, new Quaternion());
    assert.equal(iss.homeWay().shown, false);
    iss.dispose();
  } finally {
    if (!hadDocument) delete globalThis.document;
  }
});

test("the Milky Way turns with the stars and its map puts the galactic centre where NASA does", async () => {
  const { celestialPoint, celestialTurn, milkyWayUv, skyDirection } = await importBrowserModule(new URL("../src/station/sky.ts", import.meta.url));
  const { Quaternion, Vector3 } = await import("three");
  const earthRotation = new Quaternion().setFromAxisAngle(new Vector3(0.3, 0.9, 0.2).normalize(), 1.1);
  for (const sidereal of [0, 47.5, 213]) {
    const turn = celestialTurn(sidereal, earthRotation);
    for (const [ra, dec] of [[0, 0], [266.4, -28.94], [83.8, -5.4], [10, 75], [192.9, 27.1]]) {
      const placed = celestialPoint(ra, dec).applyQuaternion(turn);
      const star = skyDirection(ra, dec, sidereal, earthRotation, new Vector3());
      assert.ok(placed.distanceTo(star) < 1e-6, `RA ${ra} Dec ${dec} at sidereal ${sidereal}`);
    }
  }
  // Sagittarius A* (RA 266.4°, Dec -28.9°): right of centre, below the equator on the map.
  const [u, v] = milkyWayUv(266.4, -28.94);
  assert.ok(Math.abs(u - 0.76) < 0.001 && Math.abs(v - 0.339) < 0.001);
  assert.deepEqual(milkyWayUv(0, 90), [0.5, 1]);
  assert.equal(milkyWayUv(90, 0)[0], 0.25); // 6h is left of centre.
});

test("the host inventory is read strictly: one pod per stack, stale hosts unlit, junk dropped", async () => {
  const { parseHostInventory, sampleInventory, stackCard, stackColour, INVENTORY_CONTRACT } = await importBrowserModule(new URL("../src/station/inventory.ts", import.meta.url));
  const now = Date.parse("2026-12-23T19:00:00Z");
  const sample = parseHostInventory({ ok: true, status: "success", data: sampleInventory(now) }, now);
  assert.deepEqual(sample.hosts.map((host) => [host.id, host.stacks.length, host.stale]), [["ugfrank", 11, false], ["ugalien", 5, false], ["ugbrutal", 1, false]]);
  assert.equal(sample.hosts[2].stacks[0].kind, "vm");
  assert.equal(parseHostInventory({ contract: "agentx.other/v1", generatedAt: "2026-12-23T19:00:00Z", hosts: [] }), null);
  assert.equal(parseHostInventory({ contract: INVENTORY_CONTRACT, hosts: [] }), null, "no generatedAt, no inventory");
  const messy = parseHostInventory({
    contract: INVENTORY_CONTRACT,
    generatedAt: "2026-12-23T19:00:00Z",
    hosts: [
      { id: "ugfrank", observedAt: "2026-12-23T18:50:00Z", stacks: [
        { id: "ugfrank/a", name: "A", kind: "compose", state: "degraded", members: [{ name: "a-1", state: "running", health: "unhealthy" }, { name: "a-2", state: "exited" }, { state: "running" }] },
        { id: "ugfrank/a", name: "duplicate" },
        { id: "Not An Id!", name: "bad" },
        { id: "ugfrank/b", kind: "spaceship", state: "on fire" },
      ] },
      { id: "ugfrank", stacks: [] },
      { id: "somewhere-else", observedAt: "2026-12-23T19:00:00Z", stacks: [] },
    ],
  }, now);
  assert.equal(messy.hosts.length, 1);
  const [host] = messy.hosts;
  assert.equal(host.stale, true, "a reading ten minutes old is stale");
  assert.deepEqual(host.stacks.map((stack) => [stack.id, stack.name, stack.kind, stack.state]), [["ugfrank/a", "A", "compose", "degraded"], ["ugfrank/b", "b", "container", "unknown"]]);
  assert.equal(host.stacks[0].members.length, 2);
  assert.equal(stackColour(host.stacks[0], host), "#8e98ad", "stale: not shown as current");
  assert.equal(stackColour(host.stacks[0], { ...host, stale: false }), "#f5b83d");
  const card = stackCard(host.stacks[0], { ...host, stale: false });
  assert.equal(card.title, "A");
  assert.equal(card.status, "Dégradé");
  assert.ok(card.lines.includes("1/2 en marche"));
  assert.ok(card.lines.some((line) => line.startsWith("▲ a-1") && line.includes("malade")));
  // The card holds six lines: what ails comes first, and it says how many it does not name.
  const many = { ...host.stacks[0], members: Array.from({ length: 9 }, (_, index) => ({ name: `m-${index}`, state: index === 8 ? "exited" : "running" })) };
  const crowded = stackCard(many, { ...host, stale: false }).lines;
  assert.ok(crowded.length <= 6);
  assert.ok(crowded[2].startsWith("○ m-8"), "the stopped one is named first");
  assert.equal(crowded.at(-1), "… et 6 autres, en marche");
});

test("an inventory nobody renews turns stale by itself", async () => {
  const { agedInventory, sampleInventory } = await importBrowserModule(new URL("../src/station/inventory.ts", import.meta.url));
  const now = Date.parse("2026-12-24T12:00:00Z");
  const fresh = sampleInventory(now);
  assert.equal(agedInventory(fresh, now + 30_000), fresh, "nothing to redraw");
  assert.ok(agedInventory(fresh, now + 180_000).hosts.every((host) => host.stale));
});

test("a text too long goes to a second line, then ends with an ellipsis, never squeezed", async () => {
  const { fitLines } = await importBrowserModule(new URL("../src/station/text-fit.ts", import.meta.url));
  const measure = (text) => text.length;
  assert.deepEqual(fitLines(measure, "court", 10), ["court"]);
  assert.deepEqual(fitLines(measure, "deux petites lignes", 12), ["deux petites", "lignes"]);
  const long = fitLines(measure, "un titre vraiment beaucoup trop long pour la carte", 14);
  assert.equal(long.length, 2);
  assert.ok(long[1].endsWith("…") && long.every((line) => line.length <= 14));
});

test("skipped passes are the slots between the last run and the next one, a late run keeping its slot", async () => {
  const { skippedPasses: skippedAt } = await importBrowserModule(new URL("../src/station/station-data.ts", import.meta.url));
  const now = Date.parse("2026-12-23T19:44:00Z");
  const skippedPasses = (satellite, at = now) => skippedAt(satellite, at);
  const job = (cadenceSeconds, lastRunAt, nextRunAt, observed = true) => ({ observed, cadenceSeconds, lastRunAt, nextRunAt });
  // archive-mirror on 23 Dec: every 15 min, last ran 06:45, next 19:45.
  assert.equal(skippedPasses(job(900, "2026-12-23T06:45:40.234Z", "2026-12-23T19:45:00.000Z")), 51);
  // accounting-delivery: ran at 19:31 for the 19:30 slot, next 19:45.
  assert.equal(skippedPasses(job(900, "2026-12-23T19:31:02.266Z", "2026-12-23T19:45:00.000Z")), 0);
  assert.equal(skippedPasses(job(86400, "2026-12-23T08:15:18Z", "2026-12-24T08:15:00Z")), 0);
  assert.equal(skippedPasses(job(900, "2026-12-23T19:38:00Z", "2026-12-23T19:45:00Z")), 0, "eight minutes late is still its slot");
  assert.equal(skippedPasses(job(900, "2026-12-23T19:00:00Z", "2026-12-23T19:45:00Z")), 2);
  assert.equal(skippedPasses(job(60, "2026-12-23T19:37:14Z", null)), null, "no next run: cannot be told");
  assert.equal(skippedPasses(job(null, "2026-12-23T19:37:14Z", "2026-12-23T19:45:00Z")), null);
  assert.equal(skippedPasses(job(900, null, "2026-12-23T19:45:00Z", false)), null);
  // A job that rests at night: planned four hours on, two minutes after a run, it has missed nothing.
  assert.equal(skippedPasses(job(1800, "2026-12-24T04:58:00Z", "2026-12-24T09:00:00Z"), Date.parse("2026-12-24T05:00:00Z")), 0);
});

test("the fleet clock writes the local time over its hand, midnight as 00", async () => {
  const { clockWords } = await importBrowserModule(new URL("../src/station/satellites.ts", import.meta.url));
  const at = new Date(2026, 11, 23, 14, 42, 7).getTime();
  assert.deepEqual(clockWords(at), { time: "14:42:07", day: "maintenant · mer. 23 déc." });
  assert.equal(clockWords(new Date(2026, 11, 24, 0, 5, 9).getTime()).time, "00:05:09");
});

test("the fleet faces open sky: seen face on, neither the Earth nor the Moon is behind it", async () => {
  const { clearFacing, createNavigator, STATION_VIEW } = await importBrowserModule(new URL("../src/station/station-nav.ts", import.meta.url));
  const { Vector3 } = await import("three");
  // The scene of 23 Dec: seat at the origin, fleet ahead, the Earth far up ahead, the Moon low left.
  const station = new Vector3(-1.5, -1, -11);
  const earth = new Vector3(0, 2.6, -10).normalize().multiplyScalar(100);
  const moon = new Vector3(-9, -5, -20);
  const bodies = [{ centre: earth, radius: 24 }, { centre: moon, radius: 24 * 0.273 }];
  const { face, clearance } = clearFacing({ station, seat: new Vector3(), bodies, maxOffSeat: (58 * Math.PI) / 180, maxPitch: (5 * Math.PI) / 180 });
  assert.ok(face.angleTo(new Vector3().sub(station)) <= (58 * Math.PI) / 180 + 1e-9, "the seat still sees the face");
  assert.ok(clearance > (30 * Math.PI) / 180, `more than 30 degrees of empty sky round the view's centre (got ${(clearance * 180 / Math.PI).toFixed(1)})`);
  // Facing away from the Earth (the old way) put the Earth right behind the fleet.
  const away = station.clone().sub(earth).normalize();
  const behind = away.clone().negate();
  assert.ok(behind.angleTo(earth.clone().sub(station).normalize()) < 0.01);
  // « Station » looks at it face on.
  const nav = createNavigator({ earthCentre: earth, earthRadius: 24, stationSpan: 7.2, stationFace: face });
  nav.dive(station);
  nav.settle();
  const eyeDirection = nav.update(0.016, { stationCentre: station }).position.clone().sub(station).normalize();
  assert.ok(Math.abs(eyeDirection.angleTo(face) - STATION_VIEW.lift) < 0.02, "the eye stands on the face's side, looking down on it by the view's lift");
  // 24 Dec, in the headset: "the view plunges too much": the head stays almost level on arrival.
  assert.ok(Math.asin(eyeDirection.y) > 0 && Math.asin(eyeDirection.y) < (15 * Math.PI) / 180, `the eye arrives ${(Math.asin(eyeDirection.y) * 180 / Math.PI).toFixed(1)} degrees above the fleet`);
});

test("ISS passes over home: the same times as AgentX's iss_passes tool, from the same elements", async () => {
  const { searchPasses, passLines, directionWords, groundDistanceKm } = await importBrowserModule(new URL("../src/station/iss-passes.ts", import.meta.url));
  const sat = await import("satellite.js");
  const record = sat.twoline2satrec(
    "1 25544U 98067A   26357.63940718  .00004349  00000+0  84233-4 0  9994",
    "2 25544  51.6328  82.4039 0006743 159.3593 200.7669 15.49966089601125");
  const from = Date.parse("2026-12-24T06:21:26.882Z");
  const steps = searchPasses(record, { latDeg: 46.81, lonDeg: -71.21 }, from);
  let step = steps.next();
  while (!step.done) step = steps.next();
  const { next, nextVisible } = step.value;
  // What the tool answered at that instant (its receipt of 24 Dec 2026, 01:21 Toronto).
  const near = (atMs, iso, seconds) => assert.ok(Math.abs(atMs - Date.parse(iso)) <= seconds * 1000, `${new Date(atMs).toISOString()} against ${iso}`);
  near(next.rise.atMs, "2026-12-24T07:00:05.007Z", 2);
  near(next.top.atMs, "2026-12-24T07:05:28.156Z", 5);
  near(next.set.atMs, "2026-12-24T07:10:51.882Z", 2);
  assert.ok(Math.abs(next.top.elDeg - 52.9) < 0.2 && directionWords(next.top.azDeg) === "sud-sud-est");
  assert.equal(next.visible, null, "in the Earth's shadow: not visible");
  near(nextVisible.visible.start.atMs, "2026-12-24T10:20:00.632Z", 11);
  near(nextVisible.visible.end.atMs, "2026-12-24T10:22:30.632Z", 11);
  assert.ok(Math.abs(nextVisible.visible.top.elDeg - 33.6) < 1);
  const lines = passLines(step.value, from).join(" | ");
  assert.match(lines, /2 h 00/);
  assert.match(lines, /5 h 20/);
  assert.match(lines, /du nord-nord-est vers l'est-nord-est, à 34°/);
  const brief = structuredClone(step.value);
  brief.nextVisible.visible.end = brief.nextVisible.visible.start;
  assert.match(passLines(brief, from).join(" | "), /5 h 20 \| au nord-nord-est, à 34°/);
  assert.match(passLines(null, from).join(" "), /calcul en cours/);
  assert.ok(Math.abs(groundDistanceKm({ latDeg: 0, lonDeg: 0 }, { latDeg: 0, lonDeg: 90 }) - 10007.5) < 1);
});

test("the Moon stands where the almanac puts it, at its true distance", async () => {
  const { sublunarPoint } = await importBrowserModule(new URL("../src/station/moon-position.ts", import.meta.url));
  // Meeus, Astronomical Algorithms, example 47.a: 12 April 1992, 0 h TD: declination 13.768 degrees, 368 409.7 km.
  const known = sublunarPoint(new Date("1992-04-12T00:00:00Z"));
  assert.ok(Math.abs(known.latDeg - 13.768) < 0.4, `declination ${known.latDeg}`);
  assert.ok(Math.abs(known.distanceKm - 368_410) < 1500, `distance ${known.distanceKm}`);
  // A full Moon stands opposite the Sun: 24 December 2026, 01:28 UTC.
  const full = new Date("2026-12-24T01:28:00Z");
  const moon = sublunarPoint(full), sun = subsolarPoint(full);
  const apart = Math.abs(((moon.lonDeg - sun.lonDeg + 540) % 360) - 180);
  assert.ok(apart > 172, `Sun and Moon ${apart} degrees apart in longitude`);
});

test("past the Earth's limit the view goes on to the Earth and the Moon, and comes back the same way", () => {
  const earthCentre = new Vector3(0, 32, -122);
  const nav = createNavigator({ earthCentre, earthRadius: 24 });
  const system = { centre: earthCentre.clone().add(new Vector3(720, 0, 0)), side: new Vector3(0, 0, 1), gap: 1440 };
  const inputs = { stationCentre: new Vector3(20, 30, -110), system };
  nav.update(0.016, inputs);
  nav.zoom(1e-9);
  assert.equal(nav.focus(), "earth", "first to the Earth's own limit");
  nav.zoom(0.99);
  assert.equal(nav.focus(), "system");
  nav.settle();
  const pose = nav.update(0.016, inputs);
  const forward = new Vector3(0, 0, -1).applyEuler(new Euler(pose.tilt, pose.yaw, 0, "YXZ"));
  for (const body of [earthCentre, earthCentre.clone().add(new Vector3(1440, 0, 0))]) {
    assert.ok(forward.angleTo(body.clone().sub(pose.position)) < (42 * Math.PI) / 180, "both within a headset's view");
  }
  nav.zoom(1e9);
  nav.zoom(1.01);
  assert.equal(nav.focus(), "earth", "pulling closer returns to the Earth");
});

test("the seat table: each decision is pinched where it is written, and the table turns to the head", async () => {
  const hadDocument = "document" in globalThis;
  if (!hadDocument) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
  try {
    const { createStationTable } = await importBrowserModule(new URL("../src/station/station-table.ts", import.meta.url));
    const table = createStationTable();
    const entries = Array.from({ length: 7 }, (_, index) => ({ id: `dock:task:${index}`, verb: "Débloquer", object: String(index), age: "3 j", tone: "blocked", reference: null, text: `Débloquer ${index} · 3 j` }));
    table.update({ dock: { waiting: 7, armBusy: false, demo: false, stale: false }, station: { halos: [null, null, null], reactorsLit: 0, reactors: 4, failed: 0, demo: false }, house: null, houseUnread: "lecture en cours", ribbon: entries });
    const head = new Vector3();
    // 2 January 2027: an unread house was announced as unbuilt. It is built; only its reading is missing.
    table.tick(0.1, 1, head);
    const named = Object.fromEntries(table.targets().filter((target) => target.kind === "model").map((target) => [target.id, target.name]));
    assert.deepEqual([named["table:house"], named["table:city"]], ["La maison · lecture en cours", "La ville · à venir"]);
    table.tick(0.1, 1, head);
    const ribbon = () => table.targets().filter((target) => target.kind === "ribbon").map((target) => target.position);
    // Seven cells over the drawn strip, from its first corner to its last.
    const strip = table.group.children.find((child) => child.geometry?.index?.count === 28 * 6).geometry.attributes.position;
    const from = Math.atan2(strip.getX(0), -strip.getZ(0));
    const to = Math.atan2(strip.getX(strip.count - 1), -strip.getZ(strip.count - 1));
    assert.ok(from < -0.8 && Math.abs(from + to) < 1e-6, `the strip spans ${from} to ${to}`);
    const angles = ribbon().map((position) => Math.atan2(position.x, -position.z));
    angles.forEach((angle, index) => assert.ok(Math.abs(angle - (from + (index + 0.5) * (to - from) / 7)) < 1e-6, `decision ${index} at ${angle}`));
    // Facing left (a quarter turn), the table is where the head looks, at the same distance.
    const before = ribbon()[3].clone();
    head.set(0.2, 0.1, -0.1);
    table.face(Math.PI / 2, head);
    table.tick(0.1, 1, head);
    const after = ribbon()[3];
    assert.ok(Math.abs(after.x - (head.x + before.z)) < 1e-6 && Math.abs(after.z - head.z) < 1e-6 && Math.abs(after.y - before.y) < 1e-6);
    // It fades as a whole, and comes back as it was: glass stays glass, a plate stays solid.
    const looks = () => { const all = []; table.group.traverse((part) => { if (part.material) all.push(part.material.opacity); }); return all; };
    const full = looks();
    table.setShare(0.5);
    table.tick(0.1, 1, head);
    looks().forEach((opacity, index) => assert.ok(Math.abs(opacity - full[index] / 2) < 1e-9, `part ${index}: ${opacity} of ${full[index]}`));
    table.setShare(1);
    table.tick(0.1, 1, head);
    assert.deepEqual(looks(), full);
    table.dispose();
  } finally {
    if (!hadDocument) delete globalThis.document;
  }
});
