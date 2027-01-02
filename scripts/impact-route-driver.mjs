import assert from "node:assert/strict";

export const routes = {
  towers: [
    [10, 3.1],
    [5, 4],
    [5, 14],
    [9, 12],
    [10, 3.4],
    [1.5, 3.5],
    [1.4, 13.4],
    [13.6, 7.5],
    [2, 7.5],
    [7.5, 14],
    [7.5, 3],
    [13, 13],
  ],
  banks: [
    [4, 3],
    [11, 3],
    [11, 14],
    [4, 14],
    [4, 3],
    [11, 3],
    // A glancing pass can leave a row just inside the right rail.
    // Sweep the inner lanes toward both exits before parking.
    [10, 14],
    [8, 14],
    [8, 3],
    [5, 3],
    [5, 14],
  ],
  bridge: [
    [12.5, 3],
    [13, 8.75],
    [2.5, 8.75],
    [2.5, 3],
    [2.5, 14],
    [3, 8.75],
    [13, 8.75],
    [13, 14],
  ],
};
export async function play(page, table, game) {
  const result = await page.evaluate(
    ({ path, game = true }) => {
      const api = window.__GRAPHYSX__;
      if (game) document.querySelector("[data-ip-start]").click();
      else document.querySelector("[data-ip-reset]").click();
      const player = () => api.query({ ids: ["impact-player"] })[0];
      const count = () =>
        api.rules.standings().filter((s) => s.subjectId !== "impact-player" && s.run.phase === "complete").length;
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
      const sample = [],
        at = () => [...player().position.map((n) => +n.toFixed(1)), count()];
      step(2);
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
          const keys = [];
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
      return { sample, count: count(), lost: api.rules.status().phase };
    },
    { path: routes[table], game },
  );
  assert.ok(result.count >= { towers: 6, banks: 10, bridge: 12 }[table], JSON.stringify(result));
  assert.equal(result.lost, "running");
  await page.locator(".ip-end:not([hidden])").waitFor();
  assert.equal(await page.textContent(".ip-end h2"), "Défi réussi !");
  return result;
}
