import assert from "node:assert/strict";

export const routes = {
  bay: [
    [-11, 8],
    [-11, -8],
    [0, -9.7],
    [0, 9.7],
  ],
  wreck: [
    [0, 0],
    [0, -8],
    [11, -8],
    [0, -8],
    [0, 7],
    [-11, 8],
    [11, 8],
    [0, 8],
    [0, -8],
    [-11, -8],
    [0, -8],
    [0, 9.7],
  ],
  convoy: [
    [11, 8],
    [11, -8],
    [-11, -8],
    [-11, 8],
    [0, 8],
    [0, -9.7],
    [0, 9.7],
  ],
};
export async function play(page, voyage, game) {
  const result = await page.evaluate(
    ({ path, game = true }) => {
      const api = window.__GRAPHYSX__;
      if (game) document.querySelector("[data-sea-start]").click();
      else document.querySelector("[data-sea-retry]").click();
      const player = () => api.query({ ids: ["harbor-tug"] })[0];
      const count = () => api.rules.status().checkpointIndex;
      const step = (t) => {
        if (!api.step(t).ok) throw Error("step");
      };
      const held = new Set();
      const press = (keys) => {
        for (const k of held)
          if (!keys.includes(k)) {
            window.dispatchEvent(new KeyboardEvent("keyup", { code: k }));
            held.delete(k);
          }
        for (const k of keys)
          if (!held.has(k)) {
            window.dispatchEvent(new KeyboardEvent("keydown", { code: k }));
            held.add(k);
          }
      };
      const traffic = () =>
        api
          .query({ ids: ["pilot-a", "pilot-b"] })
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((p) => p.position[0]);
      const start = traffic();
      const sample = [],
        at = () => [...player().position.map((n) => +n.toFixed(1)), count()];
      step(2);
      const moved = traffic().map((x, i) => x - start[i]);
      sample.push(at());
      for (const [x, z] of path) {
        for (let i = 0; i < 45; i++) {
          const rig = player(),
            [a, y, b] = rig.position,
            [u, , v] = rig.physics.linearVelocity;
          if (y < -0.9 || (Math.hypot(x - a, z - b) < 0.38 && Math.hypot(u, v) < 1.7)) break;
          const dx = (x - a) * 2.8 - u,
            dz = (z - b) * 2.8 - v;
          const cut = Math.max(0.64, Math.hypot(dx, dz) * 0.4);
          const keys = ["Space"];
          if (Math.abs(dx) > cut) keys.push(dx > 0 ? "ArrowRight" : "ArrowLeft");
          if (Math.abs(dz) > cut) keys.push(dz > 0 ? "ArrowDown" : "ArrowUp");
          press(keys);
          step(0.1);
        }
        sample.push(at());
        if (player().position[1] < -0.9) break;
      }
      press([]);
      step(1.35);
      sample.push(at());
      return { sample, start, moved, count: count(), phase: api.rules.status().phase };
    },
    { path: routes[voyage], game },
  );
  assert.equal(result.count, { bay: 3, wreck: 4, convoy: 5 }[voyage], JSON.stringify(result));
  if (voyage === "convoy") assert.ok(result.moved[0] > 5 && result.moved[1] < -5, JSON.stringify(result));
  assert.equal(result.phase, "complete", JSON.stringify(result));
  await page.locator(".ip-end:not([hidden])").waitFor();
  assert.equal(await page.textContent(".ip-end h2"), "Livraison réussie !");
  return result;
}
