import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareImpact } from "./arduino-impact-replay.mjs";

export const responses = JSON.parse(readFileSync(new URL("./fixtures/arduino-wall-stack.json", import.meta.url)));

export function prepareResponse(scene, trial, isolated = false) {
  return prepareImpact(scene, { ...trial, samples: trial.response.frames }, isolated);
}

// Also runs inside Chromium. Observe the rebound by velocity reversal. Newton
// reports the first active block joint, which may precede a velocity reversal.
export function measureResponse({ scene, ids, origin, scale, sampleTicks: ticks }, api = window.__GRAPHYSX__) {
  const check = result => { if (!result.ok) throw Error(result.error); };
  check(api.load(scene));
  api.pause(true);
  const targets = ids.slice(1);
  const frames = [], reversed = targets.map(() => 0);
  for (let tick = 1; tick <= ticks.at(-1); tick++) {
    check(api.step(1 / 60));
    if (tick !== ticks[frames.length]) continue;
    const bodies = api.query({ ids: targets });
    const states = targets.map((id, i) => {
      const { physics, position } = bodies.find(body => body.id === id);
      if (!reversed[i] && physics.linearVelocity[0] < 0) reversed[i] = tick;
      return {
        position: position.map((v, axis) => v / scale + origin[axis]),
        velocity: physics.linearVelocity.map(v => v / scale),
        omega: physics.angularVelocity,
        sleeping: physics.sleeping,
      };
    });
    frames.push({ tick, states });
  }
  return { frames, reversed };
}

export function responseErrors(trial, replay) {
  const frames = trial.response.frames;
  assert.deepEqual(replay.frames.map(f => f.tick), frames.map(f => f.tick));
  const final = replay.frames.at(-1).states;
  assert.equal(final.length, trial.initial.length);
  if (trial.level === 2) {
    const peak = key => Math.max(...final.map((body, i) =>
      Math.hypot(...body[key].map((v, axis) => v - frames.at(-1).states[i][key][axis]))));
    return { reversed: replay.reversed, velocity: peak("velocity"), spin: peak("omega") };
  }
  // Compare the height distribution, independently of which can landed
  // first. Score a departed can at zero and count exits separately.
  const heights = frame => frame.states.map(s => Math.max(0, s.position[1])).sort((a, b) => a - b);
  let squared = 0;
  for (const [i, sample] of frames.entries()) {
    const expected = heights(sample);
    const actual = heights(replay.frames[i]);
    assert.equal(actual.length, 10);
    for (const [j, y] of actual.entries()) squared += (y - expected[j]) ** 2;
  }
  return {
    heightRms: Math.sqrt(squared / (10 * frames.length)),
    lastHeight: heights(replay.frames.at(-1)).at(-1),
    exited: final.filter(s => s.position[1] < -2).length,
    sleeping: final.filter(s => s.sleeping).length,
  };
}
