import type { AgentWorldDefinition, AgentWorldEntityState, AgentWorldVector3 } from "./agent-world-runtime";

export const routes = [
  {
    title: "Décollage",
    speed: 11,
    radius: 4,
    points: [
      [0, 0],
      [5, 1],
      [6, 4],
      [0, 3],
      [-6, 1],
      [-4, -3],
      [2, -2],
      [0, 0],
    ],
  },
  {
    title: "Lacets",
    speed: 14,
    radius: 3.6,
    points: [
      [2, 1],
      [7, 3],
      [1, 0],
      [-6, 3],
      [-7, -3],
      [1, -4],
      [7, 1],
      [2, 4],
      [-6, 2],
      [-2, -3],
      [6, -2],
      [0, 1],
    ],
  },
  {
    title: "Tempête",
    speed: 17,
    radius: 3.3,
    points: [
      [0, 0],
      [5, 3],
      [0, 4],
      [-6, 0],
      [-3, -4],
      [4, -2],
      [7, 4],
      [1, 1],
      [-6, 3],
      [-5, -3],
      [2, -4],
      [6, 1],
      [0, 4],
      [-7, 1],
      [-2, -4],
      [0, 0],
    ],
  },
];
export type Gate = { x: number; y: number; z: number; radius: number; moving: boolean };
export const originY = 10;
export const step = 1 / 120;
export const span = 3.2;
export const routeGates = (level: number): Gate[] =>
  routes[level].points.map(([x, y], i) => ({
    x,
    y: y + originY,
    z: -24 * (i + 1),
    radius: routes[level].radius,
    moving: level === 2 && i % 2 === 1,
  }));
export function buildSillage(level: number): AgentWorldDefinition {
  const entities: AgentWorldDefinition["entities"] = [
    {
      id: "sl-plane",
      type: "model",
      label: "Airplane.glb · Playground",
      asset: { id: "archive-playground-airplane", fitSize: span },
      transform: { position: [0, originY, 0], rotationDegrees: [0, 90, 0] },
      tags: ["sillage-plane", "sillage-route-" + level],
    },
    { id: "sl-fill", type: "ambient-light", intensity: 1.4, material: { color: "#e7f3ff" } },
    {
      id: "sl-key",
      type: "directional-light",
      intensity: 2.6,
      material: { color: "#fff5df" },
      transform: { position: [6, 12, 5] },
    },
    {
      id: "sl-earth",
      type: "sphere",
      label: "Terre · Playground",
      geometry: { radius: 76, radialSegments: 48 },
      material: { color: "#ffffff", texture: { id: "playground-earth" } },
      transform: { position: [-97, 60, -24 * routes[level].points.length - 150] },
    },
  ];
  routeGates(level).forEach(({ x, y, z, radius, moving }, i) => {
    const final = i === routes[level].points.length - 1;
    entities.push({
      id: "sl-gate-" + i,
      label: "Porte " + (i + 1) + (moving ? " · mobile" : ""),
      type: "torus",
      transform: { position: [x, y, z] },
      geometry: { radius, tube: 0.17, radialSegments: 40 },
      material: {
        color: final ? "#ffc738" : moving ? "#ff6289" : "#3fffe5",
        emissive: final ? "#ff8200" : moving ? "#ff1659" : "#00c8df",
        emissiveIntensity: 1.2,
      },
      tags: ["sillage-gate", ...(moving ? ["sillage-wave"] : [])],
    });
  });
  return {
    schema: "graphysx.agent-world/v2",
    id: "playground-sillage-" + level,
    label: "Sillage · " + routes[level].title,
    environment: {
      background: "#050b23",
      sky: "playground-asteroids",
      ground: { visible: false, grid: false, size: 50, color: "#050b23", gridColor: "#050b23" },
      envelope: { fogNear: 220, fogFar: 700, cameraFar: 1500 },
    },
    entities,
  };
}
// Read the edited poses once before playback. Z, not the selection or creation order, determines the route.
export function readGates(pieces: AgentWorldEntityState[]) {
  const gates = pieces
    .map((p) => {
      const [x, y, z] = p.position;
      if (
        !p.visible ||
        p.parentId ||
        p.type !== "torus" ||
        p.rotationDegrees.some((a) => Math.abs(a) > 0.001) ||
        p.scale.some((a) => Math.abs(a - 1) > 0.001) ||
        Math.abs(x) > 10 ||
        Math.abs(y - originY) > 6 ||
        z < -600 ||
        z > -10 ||
        p.geometry.radius < 2 ||
        p.geometry.radius > 6
      )
        throw Error("Invalid gate");
      return { x, y, z, radius: p.geometry.radius, moving: p.tags.includes("sillage-wave"), id: p.id };
    })
    .sort((a, b) => b.z - a.z);
  if (!gates.length || gates.some((g, i) => i > 0 && gates[i - 1].z - g.z < 8)) throw Error("Invalid route");
  return gates;
}
export type Stick = { x: number; y: number; boost: boolean };
export function flight(level: number, gates: Gate[] = routeGates(level)) {
  const position: AgentWorldVector3 = [0, originY, 0];
  let time = 0,
    passed = 0,
    misses = 0,
    score = 0,
    combo = 0,
    perfect = 0,
    chain = 0,
    vx = 0,
    vy = 0,
    distance = 0;
  let last: "hit" | "miss" | "perfect" | null = null,
    flash = 0;
  const done = () => misses === 3 || passed === gates.length;
  const gateAt = (i: number, t = time) => {
    const g = gates[i];
    return { ...g, x: g.x + (g.moving ? 1.9 * Math.sin(t * 1.8 + i) : 0) };
  };
  function tick(input: Stick, budget = step) {
    if (done()) return;
    const seconds = Math.min(
      budget,
      (-gates[passed].z - distance) / (routes[level].speed * (input.boost ? 1.5 : 1)),
    );
    const response = 1 - Math.exp(-seconds * 12);
    const speed = 12 / Math.max(1, Math.hypot(input.x, input.y));
    vx += (input.x * speed - vx) * response;
    vy += (input.y * speed - vy) * response;
    const [x, y] = position;
    position[0] = Math.max(-12, Math.min(12, x + vx * seconds));
    position[1] = Math.max(originY - 7, Math.min(originY + 7, y + vy * seconds));
    time += seconds;
    flash = Math.max(0, flash - seconds);
    distance += seconds * routes[level].speed * (input.boost ? 1.5 : 1);
    position[2] = -distance;
    if (distance + 1e-8 < -gates[passed].z) return;
    const gate = gateAt(passed++);
    const error = Math.hypot(gate.x - position[0], gate.y - position[1]);
    flash = 0.65;
    if (error > gate.radius) {
      misses++;
      combo = 0;
      last = "miss";
    } else {
      last = error <= gate.radius * 0.32 ? "perfect" : "hit";
      if (last === "perfect") perfect++;
      chain = Math.max(chain, ++combo);
      score += 100 + Math.min(combo - 1, 5) * 20 + (last === "perfect" ? 50 : 0);
    }
    if (done() && misses < 3)
      score += Math.max(0, Math.round(100 * (-gates[gates.length - 1].z / routes[level].speed - time)));
    if (budget - seconds > 1e-9 && !done()) tick(input, budget - seconds);
  }
  const state = () => ({
    position: [...position],
    time,
    passed,
    total: gates.length,
    misses,
    combo,
    chain,
    perfect,
    score,
    done: done(),
    won: done() && misses < 3,
    last,
    flash,
    vx,
    vy,
    next: done() ? null : gateAt(passed),
  });
  return { tick, gateAt, state, done };
}
