import type { AgentWorldDefinition, AgentWorldEntityDefinition as Entity } from "./agent-world-runtime";

export const target = 5;
export const tick = 1 / 120;
const radius = 0.72,
  goal = 15,
  line = 12;
const sides = [1, -1];
const colors = ["#00ded7", "#ff310d"];
export function buildRebond(duel: boolean): AgentWorldDefinition {
  // The loader centres the mesh. Put the painted floor at Y=0.
  const lift = 0.731365978717804 + (1.0467250347137451 - 1) / 2;
  const entities: Entity[] = [
    {
      id: "rb-court",
      label: "Unity Arena · OBJ",
      type: "model",
      asset: { id: "archive-unity-arena", fitSize: 40 },
      transform: { position: [0, lift, 0] },
      tags: ["unity-arena"],
    },
    { id: "rb-fill", type: "ambient-light", intensity: 1.55, material: { color: "#fffbee" } },
    {
      id: "rb-sun",
      type: "directional-light",
      intensity: 1.85,
      material: { color: "#fff8e0" },
      transform: { position: [-8, 20, 5] },
    },
    {
      id: "rb-puck",
      label: "Palet",
      type: "sphere",
      geometry: { radius },
      transform: { position: [0, 0.8, 9] },
      material: { color: "#ffdb00", emissive: "#ffc400" },
      tags: ["rebond-puck", ...(duel ? ["rebond-local"] : [])],
    },
  ];
  sides.forEach((s, i) => {
    const material = { color: colors[i], emissive: i ? "#ca240c" : "#008f9a" };
    entities.push(
      {
        id: "rb-pad-" + i,
        label: "Raquette " + (i + 1),
        type: "box",
        geometry: { width: 5, height: 1, depth: 1 },
        transform: { position: [0, 0.55, s * line] },
        material,
        tags: ["rebond-pad"],
      },
      {
        id: "rb-goal-" + i,
        label: "But " + (i + 1),
        type: "box",
        geometry: { width: 17.6, height: 0.12, depth: 0.28 },
        transform: { position: [0, 0.09, s * goal] },
        material,
      },
    );
  });
  return {
    schema: "graphysx.agent-world/v2",
    id: "unity-rebond",
    label: "Rebond · Unity Arena",
    entities,
    environment: {
      background: "#0a1022",
      sky: null,
      ground: { visible: false, grid: false, size: 48, color: "#0a1022", gridColor: "#0a1022" },
    },
  };
}

export type Paddle = { x: number; half: number };
const clamp = (x: number, r: number) => Math.max(-r, Math.min(r, x));
const walls = Array.from({ length: 8 }, (_, i) => [
  Math.sin((Math.PI * (i + 0.5)) / 4),
  Math.cos((Math.PI * (i + 0.5)) / 4),
]);
const rim = 19.379 * Math.cos(Math.PI / 8) - radius;
export type Control = { axis: number; aim?: number };
export function match(
  duel: boolean,
  pads: Paddle[] = [
    { x: 0, half: 2.5 },
    { x: 0, half: 2.5 },
  ],
) {
  const score = [0, 0],
    x = pads.map((p) => p.x);
  let side = 1,
    hold = 0,
    goalBy = -1,
    hits = 0,
    longest = 0,
    travel = 0;
  const puck = { x: 0, z: 9, vx: 6, vz: -15 };
  function reflect(nx: number, nz: number, overlap: number) {
    if (overlap <= 0) return;
    puck.x -= nx * overlap;
    puck.z -= nz * overlap;
    const dot = puck.vx * nx + puck.vz * nz;
    if (dot > 0) {
      puck.vx -= 2 * dot * nx;
      puck.vz -= 2 * dot * nz;
    }
  }
  function serve() {
    const n = score[0] + score[1];
    Object.assign(puck, { x: 0, z: 9 * side, vx: [6, -8, 10, -5, -7, 9, -10, 8, -6][n], vz: -15 * side });
    hits = travel = hold = 0;
  }
  function step(inputs: Control[]) {
    if (score.includes(target)) return;
    for (let i = 0; i < 2; i++) {
      const bot = !duel && i === 1;
      const { axis, aim } = inputs[i];
      const dx = bot ? (puck.vz < 0 ? puck.x * 0.94 : 0) - x[i] : aim === undefined ? axis : aim - x[i];
      x[i] = clamp(x[i] + clamp(dx, (bot ? 8 : 27) * tick), 12.8 - pads[i].half);
    }
    if (hold) {
      hold--;
      if (!hold) serve();
      return;
    }
    puck.x += puck.vx * tick;
    puck.z += puck.vz * tick;
    for (const [nx, nz] of walls) reflect(nx, nz, nx * puck.x + nz * puck.z - rim);
    const d = Math.hypot(puck.x, puck.z);
    // Circumscribed circle for the small central octagon.
    if (d > 0) reflect(-puck.x / d, -puck.z / d, 1.444 + radius - d);
    const i = puck.z > 0 ? 0 : 1,
      s = sides[i];
    const gap = s * puck.z - (line - 0.5 - radius);
    const offset = (puck.x - x[i]) / (pads[i].half + radius * 0.7);
    if (gap >= 0 && gap <= 0.5 && s * puck.vz > 0 && Math.abs(offset) <= 1) {
      const speed = Math.min(32, Math.hypot(puck.vx, puck.vz) + 1.45);
      const angle = offset * 1.06;
      puck.z -= s * gap;
      puck.vx = Math.sin(angle) * speed;
      puck.vz = -s * Math.cos(angle) * speed;
      longest = Math.max(longest, ++hits);
      travel = 0;
    }
    if (s * puck.z >= goal) {
      goalBy = 1 - i;
      score[goalBy]++;
      side = s;
      hold = 108;
    } else if (++travel >= 1200) {
      // Break horizontal orbits without awarding a goal.
      puck.vz = (puck.z < 0 ? -1 : 1) * 12;
      puck.vx = clamp(puck.vx, 15);
      travel = 0;
    }
  }
  return {
    step,
    finished: () => score.includes(target),
    state: () => ({
      score: [...score],
      pads: [...x],
      puck: { ...puck },
      hits,
      longest,
      goalBy,
      hold,
      done: score.includes(target),
    }),
  };
}
