import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";

export const TICK_SECONDS = 1 / 60;
const MOUSE_LEAD = 1.5;
const LAP_SEQUENCE = ["finish", "half", "finish"];

export function courseFromScene(scene) {
  const { subjectId, finish, checkpoints, spawn } = scene.rules;
  const ball = scene.entities.find(entity => entity.id === subjectId);
  const floor = scene.entities.find(entity => entity.id === "ballz-floor" || entity.id === "archive-level3-floor");
  const walls = scene.entities.filter(entity => entity.tags?.includes("wall") || entity.tags?.includes("platform"));
  const scale = ball.geometry.radius / .3;
  const [originX, , originZ] = floor.transform.position;
  const halfSide = floor.geometry.width / scale / 2;
  const toSource = ([x, y, z]) => [(x - originX) / scale + halfSide, y / scale, (z - originZ) / scale + halfSide];
  const gates = [finish, checkpoints[0]].map(({ triggerId }, index) => {
    const gate = scene.entities.find(entity => entity.id === triggerId);
    const { width, height, depth } = gate.geometry;
    const half = [width, height, depth].map(size => size / scale / 2);
    const center = toSource(gate.transform.position);
    return {
      name: index === 0 ? "finish" : "half",
      minimum: center.map((coordinate, axis) => coordinate - half[axis]),
      maximum: center.map((coordinate, axis) => coordinate + half[axis]),
    };
  });
  return { scene, ball, floor, walls, scale, gates, toSource, start: toSource(spawn.position) };
}

export function createRapierLapDriver(course, { AgentWorldRuntime, createAgentWorldApi, advanceNativeBallThrottle }, sharp = false, { withCans = false } = {}) {
  const { scene, ball, floor, walls } = course;
  const { arrowId, ...steering } = ball.steering;
  assert.ok(arrowId);
  const track = sharp ? walls.map(wall => ({ ...wall, physics: { ...wall.physics, boxEdgeRadius: 0 } })) : walls;
  // The isolated replay has always allocated cans 1..10 (load consumes
  // entities in reverse). Keep that experiment independent of export order.
  const cans = withCans ? scene.entities.filter(e => e.id.startsWith("arduino-coke-"))
    .sort((a, b) => Number(b.id.split("-").at(-1)) - Number(a.id.split("-").at(-1))) : [];
  if (withCans) assert.equal(cans.length, 10);
  const runtime = new AgentWorldRuntime({
    schema: scene.schema, id: "arduino-lap-test", label: "ArduinoGUI contact test",
    environment: { ground: { visible: false }, physics: scene.environment.physics },
    entities: [floor, ...track, { ...ball, steering }, ...cans],
  });
  const api = createAgentWorldApi(runtime);
  api.pause(true);
  return driveRapier(course, runtime, api, advanceNativeBallThrottle, cans);
}

// A rules reset returns the player to spawn but leaves the falling stack
// where it is. Replay from several real start delays with every entity present.
export function createFullRapierLapDriver(course, { AgentWorldRuntime, createAgentWorldApi, advanceNativeBallThrottle }, delay, warmup = 0) {
  const runtime = new AgentWorldRuntime({ schema: course.scene.schema, id: "full", label: "ArduinoGUI", entities: [] });
  const api = createAgentWorldApi(runtime);
  try {
    assert.ok(api.load(course.scene).ok);
    api.pause(true);
    for (let i = 0; i < warmup; i++) assert.ok(api.step(TICK_SECONDS).ok);
    // The browser reopens the authored board before comparing the lap.
    assert.ok(api.load(course.scene).ok);
    api.pause(true);
    for (let i = 0; i < delay; i++) assert.ok(api.step(TICK_SECONDS).ok);
    assert.ok(api.rules.reset().ok);
    const cans = course.scene.entities.filter(e => /^arduino-coke-\d+$/.test(e.id));
    return driveRapier(course, runtime, api, advanceNativeBallThrottle, cans);
  } catch (error) {
    runtime.dispose();
    throw error;
  }
}

// Used by the isolated driver and by the complete browser game. Read raw
// contact manifolds for QA only; measured support is a fixed-body solver
// contact, and positive normal impulse excludes mere proximity.
export function stepCanContactFrame(
  { id, canIds = [], targetId, headingDegrees, thrust },
  runtime = window.__GRAPHYSX_HOST__.world,
  api = window.__GRAPHYSX__,
) {
  const check = result => { if (!result.ok) throw Error(result.error); };
  if (headingDegrees !== undefined) check(api.steerLive(id, { headingDegrees, thrust, turn: 0 }));
  check(api.step(1 / 60));
  const touchingCans = [], impactCans = [], supportedCans = [], supportedImpactCans = [];
  if (canIds.length) {
    const physics = runtime.physicsWorld, world = physics.world;
    const collider = entityId => physics.bodies.get(runtime.entities.get(entityId).body).colliders[0].collider;
    const ball = collider(id);
    for (const canId of canIds) {
      const can = collider(canId);
      const index = Number(canId.split("-").at(-1)) - 1;
      let touching = false, impulse = 0;
      world.contactPair(can, ball, manifold => {
        for (let i = 0; i < manifold.numContacts(); i++) {
          if (manifold.contactDist(i) <= .01) touching = true;
          impulse += Math.abs(manifold.contactImpulse(i));
        }
      });
      if (!touching) continue;
      touchingCans.push(index);
      const loaded = impulse > 1e-7;
      if (loaded) impactCans.push(index);
      let supported = false;
      world.contactPairsWith(can, other => {
        if (other.isSensor() || !other.parent()?.isFixed()) return;
        world.contactPair(can, other, manifold => {
          if (manifold.numSolverContacts()) supported = true;
        });
      });
      if (supported) supportedCans.push(index);
      if (supported && loaded) supportedImpactCans.push(index);
    }
  }
  return {
    position: runtime.getEntityObject(id).position.toArray(),
    velocity: api.query({ ids: [id] })[0].physics.linearVelocity,
    touchingCans, impactCans, supportedCans, supportedImpactCans,
    targetPosition: targetId ? runtime.getEntityObject(targetId).position.toArray() : undefined,
  };
}

export function summarizeCanContacts(frames) {
  const episodes = [];
  let contact = 0, impact = 0, supported = 0, supportedImpact = 0;
  for (const frame of frames) {
    if (!frame.touchingCans?.length) continue;
    contact++;
    if (frame.impactCans?.length) impact++;
    if (frame.supportedCans?.length) supported++;
    if (frame.supportedImpactCans?.length) supportedImpact++;
    let episode = episodes.at(-1);
    if (!episode || episode.end !== frame.tick - 1) {
      episode = { start: frame.tick, end: frame.tick, cans: [] };
      episodes.push(episode);
    }
    episode.end = frame.tick;
    episode.cans = [...new Set([...episode.cans, ...frame.touchingCans.map(index => index + 1)])].sort((a, b) => a - b);
  }
  return { contact, impact, supported, supportedImpact, first: episodes[0]?.start ?? 0,
    longest: Math.max(0, ...episodes.map(e => e.end - e.start + 1)), episodes };
}

function driveRapier({ ball, scale, toSource }, runtime, api, advanceNativeBallThrottle, cans = []) {
  const canIds = cans.map(can => can.id).sort((a, b) => Number(a.split("-").at(-1)) - Number(b.split("-").at(-1)));
  let throttle = 0;
  return {
    advance({ heading, held }) {
      throttle = advanceNativeBallThrottle(throttle, held, TICK_SECONDS);
      const state = stepCanContactFrame({ id: ball.id, canIds, headingDegrees: heading, thrust: throttle }, runtime, api);
      return { ...state, position: toSource(state.position), velocity: state.velocity.map(value => value / scale) };
    },
    close: () => runtime.dispose(),
  };
}

export async function createNewtonLapDriver(executable, grid, course, { withCans = false, detailed = false, delay, onFrame } = {}) {
  const exe = resolve(executable);
  const mode = delay !== undefined ? "--arduino-drive-cans-delay" : detailed ? "--arduino-drive-cans-detail" :
    withCans ? "--arduino-drive-cans" : "--arduino-drive";
  const args = [mode, resolve(grid)];
  if (delay !== undefined) args.push(String(delay));
  const child = spawn(exe, args, {
    cwd: dirname(exe), windowsHide: true, stdio: ["pipe", "pipe", "inherit"],
  });
  await once(child, "spawn");
  const exited = once(child, "exit");
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function read() {
    const line = await lines.next();
    assert.ok(!line.done, "Newton course probe closed its output");
    return JSON.parse(line.value);
  }
  async function close() {
    child.stdin.end();
    const [status] = await exited;
    assert.equal(status, 0, "Newton course probe failed");
  }
  try {
    const ready = await read();
    assert.equal(ready.version, 314);
    assert.equal(ready.blocks, course.walls.length);
    return {
      async advance({ heading, held }) {
        child.stdin.write(`${heading} ${Number(held)}\n`);
        const frame = await read();
        onFrame?.(frame);
        return frame;
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

function heading(dx, dz) {
  return (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
}

function pickToward(state, target, tick) {
  if (tick <= 60) return { heading: 270, held: false };
  const dx = target[0] - state.position[0], dz = target[1] - state.position[2];
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-9) return { heading: 0, held: false };
  const speed = Math.min(3, Math.sqrt(2 * distance));
  const vx = dx * speed / distance - state.velocity[0], vz = dz * speed / distance - state.velocity[2];
  return { heading: heading(vx, vz), held: Math.hypot(vx, vz) > .12 };
}

function inside(position, gate) {
  return position.every((n, axis) => n > gate.minimum[axis] && n < gate.maximum[axis]);
}

// The shared controller aims at floor points, just like the original C++
// mouse drive. A recording stores the absolute point and the held button.
// During replay each engine aims from its own ball position to that point.
export async function runArduinoLap(driver, course, waypoints, recordedPicks, { finishTailTicks = 0 } = {}) {
  let state = { position: course.start, velocity: [0, 0, 0] };
  let waypoint = 0;
  const positions = [], picks = [], gateTicks = [], canContacts = [], contactFrames = [];
  try {
    const budget = recordedPicks?.length ?? 4400;
    for (let tick = 1; tick <= budget; tick++) {
      let command;
      if (recordedPicks) {
        const [x, z, held] = recordedPicks[tick - 1];
        command = { heading: heading(x - state.position[0], z - state.position[2]), held };
      } else {
        command = pickToward(state, waypoints[waypoint], tick);
        const radians = command.heading * Math.PI / 180;
        picks.push([state.position[0] + MOUSE_LEAD * Math.sin(radians), state.position[2] - MOUSE_LEAD * Math.cos(radians), command.held]);
      }
      state = await driver.advance(command);
      positions.push(state.position);
      if (state.touchingCans?.length) {
        canContacts.push({ tick, touching: state.touchingCans });
        contactFrames.push({ tick, touchingCans: state.touchingCans, impactCans: state.impactCans,
          supportedCans: state.supportedCans, supportedImpactCans: state.supportedImpactCans });
      }
      const gate = course.gates.find(({ name }) => name === LAP_SEQUENCE[gateTicks.length]);
      if (gate && inside(state.position, gate)) gateTicks.push(tick);
      if (state.position[1] < -5) break;
      if (recordedPicks) continue;
      if (gateTicks.length === LAP_SEQUENCE.length && tick - gateTicks[2] >= finishTailTicks) break;
      const [x, z] = waypoints[waypoint];
      if (tick > 60 && Math.hypot(state.position[0] - x, state.position[2] - z) < .48) {
        waypoint = Math.min(waypoint + 1, waypoints.length - 1);
      }
    }
  } finally {
    await driver.close();
  }
  const seconds = gateTicks.length === LAP_SEQUENCE.length ? (gateTicks[2] - gateTicks[0]) * TICK_SECONDS : null;
  return { positions, picks, gateTicks, seconds, canContacts, contacts: summarizeCanContacts(contactFrames) };
}

export function compareLapPositions(reference, replay) {
  const errors = replay.positions.map((position, i) => Math.hypot(...position.map((value, axis) => value - reference.positions[i][axis])));
  const peak = Math.max(...errors);
  const rms = Math.sqrt(errors.reduce((sum, error) => sum + error ** 2, 0) / errors.length);
  return { peak, rms };
}
