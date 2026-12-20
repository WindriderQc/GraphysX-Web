import { Triangle, Vector3 } from "three";
import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import nav from "./content/ballz18-navmesh.json";
import model from "./content/ballz18-character-model.json";

export const BALLZ18_CHARACTER_ID = "ballz18-character";
export const BALLZ18_CHARACTER_TAG = "ballz18-nav-character";
export const BALLZ18_CHARACTER_MODEL_TAG = "ballz18-nav-model";
export const BALLZ18_CHARACTER_MODEL_ID = "ballz18-character-model";
export const BALLZ18_NAV_TARGET = nav.target;
export const BALLZ18_CHARACTER_SETTINGS = nav.settings;
export const BALLZ18_CHARACTER_START = nav.start as AgentWorldVector3;

type Polygon = { vertices: Vector3[]; center: Vector3; edges: Edge[] };
type Edge = { to: Polygon; points: Vector3[]; cost: number; portal?: [Vector3, Vector3] };

function point(values: number[]): Vector3 { return new Vector3().fromArray(values); }

const tiles = nav.tiles.map(tile => tile.polygons.map(source => {
  const vertices = source.vertices.map(index => point(tile.vertices[index]));
  return { vertices, center: vertices.reduce((sum, vertex) => sum.add(vertex), new Vector3()).divideScalar(vertices.length), edges: [] } as Polygon;
}));
const polygons = tiles.flat();

function project(polygon: Polygon, position: Vector3): Vector3 {
  let nearest = polygon.vertices[0].clone(), distance = Infinity;
  for (let i = 1; i < polygon.vertices.length - 1; i++) {
    const candidate = new Triangle(polygon.vertices[0], polygon.vertices[i], polygon.vertices[i + 1])
      .closestPointToPoint(position, new Vector3());
    const candidateDistance = candidate.distanceToSquared(position);
    if (candidateDistance < distance) { nearest = candidate; distance = candidateDistance; }
  }
  return nearest;
}

function nearestPolygon(position: Vector3): { polygon: Polygon; position: Vector3; distance: number } {
  let nearest = { polygon: polygons[0], position: project(polygons[0], position), distance: Infinity };
  for (const polygon of polygons) {
    const projected = project(polygon, position), distance = projected.distanceTo(position);
    if (distance < nearest.distance) nearest = { polygon, position: projected, distance };
  }
  return nearest;
}

function connect(from: Polygon, to: Polygon, points: Vector3[], portal?: [Vector3, Vector3]): void {
  if (from === to) return;
  const path = [from.center, ...points, to.center];
  const cost = path.slice(1).reduce((total, p, i) => total + p.distanceTo(path[i]), 0);
  from.edges.push({ to, points, cost, portal });
}

// Detour stores same-tile polygon neighbours directly. Tile boundary edges
// are flagged instead, and can meet only part of the neighbouring edge.
function sharedPortal(a: Vector3, b: Vector3, c: Vector3, d: Vector3): [Vector3, Vector3] | undefined {
  const axis = Math.abs(a.x - b.x) < .001 ? "x" : "z";
  const other = axis === "x" ? "z" : "x";
  if (Math.abs(a[axis] - b[axis]) > .001 || Math.abs(a[axis] - c[axis]) > .001 || Math.abs(a[axis] - d[axis]) > .001) return;
  const lo = Math.max(Math.min(a[other], b[other]), Math.min(c[other], d[other]));
  const hi = Math.min(Math.max(a[other], b[other]), Math.max(c[other], d[other]));
  if (hi - lo < .001) return;
  const endpoints = [lo, hi].map(value => {
    const p = a.clone().lerp(b, (value - a[other]) / (b[other] - a[other]));
    const q = c.clone().lerp(d, (value - c[other]) / (d[other] - c[other]));
    return { point: p.clone().lerp(q, .5), gap: Math.abs(p.y - q.y) };
  });
  if (endpoints.every(endpoint => endpoint.gap < .1)) return [endpoints[0].point, endpoints[1].point];
}

const boundaries: { tile: number; polygon: Polygon; a: Vector3; b: Vector3 }[] = [];
for (const [tileIndex, tile] of nav.tiles.entries()) {
  for (const [index, source] of tile.polygons.entries()) {
    const polygon = tiles[tileIndex][index];
    source.neighbours.forEach((neighbour, edge) => {
      const a = polygon.vertices[edge], b = polygon.vertices[(edge + 1) % polygon.vertices.length];
      if (neighbour & 0x8000) boundaries.push({ tile: tileIndex, polygon, a, b });
      else if (neighbour) connect(polygon, tiles[tileIndex][neighbour - 1], [a.clone().lerp(b, .5)], [a, b]);
    });
  }
}
for (const [i, boundary] of boundaries.entries()) {
  for (const other of boundaries.slice(i + 1)) {
    if (boundary.tile === other.tile) continue;
    const portal = sharedPortal(boundary.a, boundary.b, other.a, other.b);
    if (!portal) continue;
    const middle = portal[0].clone().lerp(portal[1], .5);
    connect(boundary.polygon, other.polygon, [middle], portal);
    connect(other.polygon, boundary.polygon, [middle], portal);
  }
}
for (const link of nav.offMeshLinks) {
  const start = nearestPolygon(point(link.start)), end = nearestPolygon(point(link.end));
  if (start.distance <= link.radius + .05 && end.distance <= link.radius + .05) {
    connect(start.polygon, end.polygon, [start.position, end.position]);
  }
}

/** Route to the nearest point on the recovered walkable surface. */
export function planBallz18Route(start: Vector3, target: Vector3): Vector3[] {
  const from = nearestPolygon(start), goal = nearestPolygon(target);
  const remaining = new Set(polygons), costs = new Map<Polygon, number>([[from.polygon, 0]]);
  const previous = new Map<Polygon, { from: Polygon; edge: Edge }>();
  while (remaining.size) {
    let best: Polygon | undefined, cost = Infinity;
    for (const polygon of remaining) {
      const next = costs.get(polygon) ?? Infinity;
      if (next < cost) { best = polygon; cost = next; }
    }
    if (!best) return [];
    if (best === goal.polygon) break;
    remaining.delete(best);
    for (const edge of best.edges) {
      const candidate = cost + edge.cost;
      if (candidate < (costs.get(edge.to) ?? Infinity)) {
        costs.set(edge.to, candidate);
        previous.set(edge.to, { from: best, edge });
      }
    }
  }
  const edges: Edge[] = [];
  for (let cursor = goal.polygon; cursor !== from.polygon;) {
    const entry = previous.get(cursor);
    if (!entry) return [];
    edges.unshift(entry.edge);
    cursor = entry.from;
  }
  const route = [
    { position: from.position, portal: undefined },
    ...edges.flatMap(edge => edge.points.map(position => ({ position: position.clone(), portal: edge.portal }))),
    { position: goal.position, portal: undefined },
  ];
  // Shorten the corridor across each shared edge. Between successive
  // crossings the straight segment lies inside a convex source polygon;
  // one-way off-mesh connections retain their original endpoints.
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < route.length - 1; i++) {
      const crossing = route[i];
      if (!crossing.portal) continue;
      const [a, b] = crossing.portal;
      const length = (t: number) => {
        const p = a.clone().lerp(b, t);
        return p.distanceTo(route[i - 1].position) + p.distanceTo(route[i + 1].position);
      };
      let lo = 0, hi = 1;
      for (let iteration = 0; iteration < 16; iteration++) {
        const left = (2 * lo + hi) / 3, right = (lo + 2 * hi) / 3;
        if (length(left) <= length(right)) hi = right;
        else lo = left;
      }
      crossing.position.copy(a).lerp(b, (lo + hi) / 2);
    }
  }
  return route.map(p => p.position).filter((p, index, list) => index === 0 || p.distanceToSquared(list[index - 1]) > 1e-8);
}

export type Ballz18Navigator = {
  feet: Vector3; yaw: number; speed: number; target?: Vector3; route: Vector3[];
};

export function createBallz18Navigator(feet: Vector3, yaw: number): Ballz18Navigator {
  return { feet: feet.clone(), yaw, speed: 0, route: [] };
}

export function stepBallz18Navigator(state: Ballz18Navigator, target: Vector3 | undefined, dt: number): void {
  if (dt <= 0) return;
  if (!target) { state.speed = 0; state.route = []; state.target = undefined; return; }
  if (!state.target || state.target.distanceToSquared(target) > .01) {
    state.target = target.clone();
    state.route = planBallz18Route(state.feet, target);
  }
  const route = state.route;
  const remaining = route.reduce((total, p, i) => total + p.distanceTo(i === 0 ? state.feet : route[i - 1]), 0);
  let distance = Math.min(Math.max(0, remaining - nav.settings.stoppingDistance), (state.speed + nav.settings.acceleration * dt) * dt, nav.settings.speed * dt);
  const before = state.feet.clone(), initialYaw = state.yaw;
  let heading: number | undefined;
  while (route.length && distance > 1e-8) {
    const offset = route[0].clone().sub(state.feet), length = offset.length();
    if (length < 1e-8) { route.shift(); continue; }
    const step = Math.min(distance, length);
    state.feet.addScaledVector(offset, step / length);
    if (Math.hypot(offset.x, offset.z) > .001) heading = Math.atan2(offset.x, offset.z);
    distance -= step;
    if (step === length) route.shift();
  }
  if (heading !== undefined) {
    const turn = Math.atan2(Math.sin(heading - initialYaw), Math.cos(heading - initialYaw));
    const limit = nav.settings.angularSpeed * Math.PI / 180 * dt;
    state.yaw = initialYaw + Math.max(-limit, Math.min(limit, turn));
  }
  state.speed = Math.min(nav.settings.speed, state.feet.distanceTo(before) / dt);
}

export function ballz18CharacterEntities(contacts: boolean): AgentWorldEntityDefinition[] {
  const { capsuleHeight: height, capsuleRadius: radius } = nav.settings;
  return [{
    id: BALLZ18_CHARACTER_ID, type: "cylinder", label: "Ethan · AIThirdPersonController",
    geometry: { height, radius, radialSegments: 12 },
    transform: { position: [nav.start[0], nav.start[1] + height / 2, nav.start[2]] },
    material: { opacity: 0 }, castShadow: false, receiveShadow: false,
    ...(contacts ? { physics: { mode: "kinematic" as const, friction: 0, restitution: 0 } } : {}),
    tags: ["archive", "ballz18", "Enemy1", BALLZ18_CHARACTER_TAG],
  }, {
    id: BALLZ18_CHARACTER_MODEL_ID, parentId: BALLZ18_CHARACTER_ID, type: "model",
    label: "Ethan · modèle et animations Unity",
    asset: { url: model.asset, format: "gltf", fitSize: model.height },
    tags: ["archive", "ballz18", BALLZ18_CHARACTER_MODEL_TAG], castShadow: true, receiveShadow: true,
  }];
}
