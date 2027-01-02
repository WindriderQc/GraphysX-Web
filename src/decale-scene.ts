import type {
  AgentWorldDefinition,
  AgentWorldEntityDefinition as Entity,
  AgentWorldVector3 as V,
} from "./agent-world-runtime";
import { buildCommonRoom } from "./archive-worlds";
import { decode, puzzles } from "./decale-puzzle";
export const boardId = (index: number) => "common-decale-" + (index + 1);
export const worker = "decale-robot";
export const center = (cell: number, y = 0): V => [((cell % 5) - 2) * 5, y, (Math.floor(cell / 5) - 2) * 5];
export function cellAt([x, , z]: V) {
  const col = Math.round(x / 5) + 2,
    row = Math.round(z / 5) + 2;
  return col < 0 || col > 4 || row < 0 || row > 4 ? -1 : 5 * row + col;
}
export function buildDecale(index: number): AgentWorldDefinition {
  const { entities, environment } = buildCommonRoom();
  const { plan, title } = puzzles[index];
  const { player, walls, crates, targets } = decode(plan);
  const add = (e: Entity) => entities.push(e);
  const paint = (color: string, light = 0) => ({
    color,
    emissive: color,
    emissiveIntensity: light,
    roughness: 0.58,
  });
  const block = (id: string, position: V, size: V, color: string, parentId?: string, angle = 0, light = 0) => {
    const [width, height, depth] = size;
    add({
      id,
      type: "box",
      ...(parentId ? { parentId } : {}),
      geometry: { width, height, depth },
      transform: { position, rotationDegrees: [0, angle, 0] },
      material: paint(color, light),
    });
  };
  const group = (id: string, cell: number, tag: string, label: string) =>
    add({ id, type: "group", label, transform: { position: center(cell) }, tags: ["decale-" + tag] });
  const hoop = (id: string, parentId: string, y: number, radius: number, tube: number, color: string) =>
    add({
      id,
      parentId,
      type: "torus",
      geometry: { radius, tube, radialSegments: 40 },
      transform: { position: [0, y, 0], rotationDegrees: [90, 0, 0] },
      material: paint(color, 0.55),
    });
  add({
    id: "decale-light",
    type: "directional-light",
    transform: { position: [-9, 16, 8] },
    intensity: 1.6,
    material: { color: "#fff2d5" },
  });
  // Tint the original floor, keeping the mapped TV3D texture underneath the grid.
  add({
    id: "floor-tint",
    type: "box",
    geometry: { width: 24.98, height: 0.02, depth: 24.98 },
    transform: { position: [0, 0.025, 0] },
    material: { color: "#142840", opacity: 0.79 },
  });
  for (let i = 0; i <= 5; i++) {
    const v = (i - 2.5) * 5;
    block("line-x-" + i, [v, 0.065, 0], [0.09, 0.04, 25], "#608399");
    block("line-z-" + i, [0, 0.065, v], [25, 0.04, 0.09], "#608399");
  }
  targets.forEach((cell, i) => {
    const id = "dock-" + i;
    group(id, cell, "dock", "Cible " + (i + 1));
    hoop(id + "-ring", id, 0.21, 1.8, 0.16, "#00d383");
    hoop(id + "-core", id, 0.2, 0.43, 0.13, "#00d383");
  });
  walls.forEach((cell, i) => {
    const id = "barrier-" + i;
    group(id, cell, "wall", "Butée " + (i + 1));
    block(id + "-base", [0, 0.78, 0], [4.7, 1.5, 4.7], "#101a28", id);
    block(id + "-lid", [0, 1.57, 0], [4.36, 0.2, 4.36], "#566886", id);
    for (let j = -1; j < 2; j++)
      block(id + "-stripe-" + (j + 1), [j, 1.69, 0], [0.45, 0.05, 2.1], "#203045", id, -28);
  });
  crates.forEach((cell, i) => {
    const id = "cargo-" + i;
    group(id, cell, "crate", "Caisse " + (i + 1));
    block(id + "-box", [0, 1.3, 0], [3.5, 2.45, 3.5], "#d86f18", id);
    block(id + "-lid", [0, 2.57, 0], [3.54, 0.12, 3.54], "#ffb143", id);
    block(id + "-inlay", [0, 2.65, 0], [2.9, 0.08, 2.9], "#a14913", id);
    block(id + "-slash", [0, 2.72, 0], [0.43, 0.14, 3.85], "#ffd279", id, 45);
    block(id + "-cross", [0, 2.72, 0], [0.43, 0.14, 3.85], "#ffd279", id, -45);
    for (const j of [0, 1])
      block(id + "-belt-" + j, [j ? 1.39 : -1.39, 1.35, 0], [0.28, 2.42, 3.59], "#ffc564", id);
    hoop(id + "-lit", id, 2.89, 1.92, 0.12, "#1dff9d");
    entities[entities.length - 1].visible = false;
  });
  group(worker, player, "pilot", "Robot");
  hoop("robot-halo", worker, 0.29, 1.76, 0.14, "#32b7ff");
  add({
    id: "robot-shell",
    parentId: worker,
    type: "sphere",
    geometry: { radius: 1.5 },
    transform: { position: [0, 1.52, 0] },
    material: paint("#ddf6ff", 0.18),
  });
  block("robot-visor", [0, 2.76, 0.28], [2.36, 0.59, 1.39], "#081632", worker);
  for (const j of [0, 1]) {
    const sign = j ? 1 : -1;
    block("robot-eye-" + j, [sign * 0.58, 3.09, 0.28], [0.29, 0.13, 0.57], "#44faff", worker, 0, 1.7);
    block("robot-ear-" + j, [sign * 1.43, 1.58, 0], [0.5, 1.42, 1.53], "#0084ed", worker);
  }
  return {
    schema: "graphysx.agent-world/v2",
    id: boardId(index),
    label: "Décale · " + title,
    environment: { ...environment, background: "#0a1423" },
    entities,
  };
}
