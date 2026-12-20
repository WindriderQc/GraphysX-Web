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
const { Vector3 } = await import("three");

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
  assert.ok(orbitRadius({ scope: "host", cadenceSeconds: 604800 }) < orbitRadius({ scope: "fleet", cadenceSeconds: 60 }), "fleet orbits enclose the station");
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

// ---------------------------------------------------------------- NVR-C6/C7: gestures and navigation
const { yawDelta, pinchScale, pickByAngle, ease, relativeWords, cadenceWords } = await importBrowserModule(new URL("../src/station/station-gestures.ts", import.meta.url));
const { createNavigator, DIVE_SECONDS, MOON_DOLLY_MAX, STATION_SCALE_MIN, STATION_SCALE_MAX } = await importBrowserModule(new URL("../src/station/station-nav.ts", import.meta.url));

test("a hand sweeping around the head gives a signed yaw, and none too close to the axis", () => {
  const front = new Vector3(0, 0, -0.4);
  const right = new Vector3(0.4 * Math.sin(0.3), 0, -0.4 * Math.cos(0.3));
  assert.ok(Math.abs(yawDelta(front, right) + 0.3) < 1e-9, "moving right is a negative yaw");
  assert.ok(Math.abs(yawDelta(right, front) - 0.3) < 1e-9);
  // Across the back seam (±π) the step stays small.
  assert.ok(Math.abs(yawDelta(new Vector3(-0.01, 0, 0.4), new Vector3(0.01, 0, 0.4))) < 0.06);
  assert.equal(yawDelta(new Vector3(0.05, 0, -0.05), new Vector3(-0.05, 0, -0.05)), 0);
});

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

test("the dive takes two eased seconds, darkens the edges, and arrives facing the station", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 2.6, -10) });
  const inputs = { stationCentre: new Vector3(3, 4, -9), stationEye: (scale) => new Vector3(3, 4, -9).add(new Vector3(0, 0, 1.25 * scale)) };
  let pose = nav.update(0.016, inputs);
  assert.equal(pose.level, "moon");
  assert.equal(pose.yaw, 0);
  nav.turn(0.4);
  assert.equal(nav.dive(), true);
  assert.equal(nav.dive(), false, "a second dive changes nothing");
  pose = nav.update(DIVE_SECONDS / 2, inputs);
  assert.ok(pose.moving && pose.fade > 0.55, `mid-dive fade ${pose.fade}`);
  const mid = pose.position.clone();
  assert.ok(Math.abs(mid.x - 1.5) < 1e-9, "eased: half-way at half time");
  pose = nav.update(DIVE_SECONDS / 2 + 0.01, inputs);
  assert.equal(pose.moving, false);
  assert.equal(pose.fade, 0);
  assert.ok(pose.position.distanceTo(new Vector3(3, 4, -7.75)) < 1e-9);
  assert.ok(Math.abs(pose.yaw) < 1e-9, "the station is straight ahead (user turn reset)");
});

test("zoom is capped on the Moon and at the station", () => {
  const nav = createNavigator({ earthCentre: new Vector3(0, 2.6, -10) });
  nav.zoom(1e9);
  assert.equal(nav.snapshot().dolly, MOON_DOLLY_MAX);
  nav.zoom(1e-9);
  assert.equal(nav.snapshot().dolly, 0, "never behind the seat");
  nav.zoom(0);
  nav.zoom(Number.NaN);
  assert.equal(nav.snapshot().dolly, 0);
  nav.dive();
  nav.settle();
  nav.zoom(1e9);
  assert.equal(nav.snapshot().stationScale, STATION_SCALE_MIN);
  nav.zoom(1e-9);
  assert.equal(nav.snapshot().stationScale, STATION_SCALE_MAX);
  const inputs = { stationCentre: new Vector3(0, 0, -5), stationEye: (scale) => new Vector3(0, 0, -5 + scale) };
  assert.ok(nav.update(0.016, inputs).position.distanceTo(new Vector3(0, 0, -5 + STATION_SCALE_MAX)) < 1e-9);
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
