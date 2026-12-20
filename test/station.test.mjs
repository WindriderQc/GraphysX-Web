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
