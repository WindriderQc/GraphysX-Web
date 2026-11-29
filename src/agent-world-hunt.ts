/** Scene-native pursuit/contact rules. No clock, renderer or physics engine of its own. */
export type HuntVector = [number, number, number];
export type HuntRules = {
  actors: { id: string; role: "human" | "zombie"; spawn: HuntVector }[];
  /** x minimum, x maximum, z minimum, z maximum, in world units. */
  bounds: [number, number, number, number];
  seed?: number;
  wanderSeconds?: number;
  turnDegrees?: number;
  humanThrust?: number;
  infectionRadius?: number;
  infectionGraceSeconds?: number;
  squashRadius?: number;
  projectileTag?: string;
  projectileLifeSeconds?: number;
  projectileHitRadius?: number;
};
export type HuntActor = { id: string; position: HuntVector; heading: number; tags: readonly string[] };
export const HUNT_HUMAN = "hunt-human", HUNT_ZOMBIE = "hunt-zombie", HUNT_DEFEATED = "hunt-defeated";
export function huntCounts(entities: { id: string; tags: readonly string[] }[], rules: HuntRules) {
  const ids = new Set(rules.actors.map(a => a.id));
  let humans = 0, zombies = 0, defeated = 0;
  for (const actor of entities) if (ids.has(actor.id)) {
    if (actor.tags.includes(HUNT_DEFEATED)) defeated++;
    else if (actor.tags.includes(HUNT_ZOMBIE)) zombies++;
    else humans++;
  }
  return { humans, zombies, defeated, total: rules.actors.length };
}
function random(seed: number, actor: number, turn: number): number {
  let x = (seed ^ Math.imul(actor + 1, 0x9e3779b9) ^ Math.imul(turn + 1, 0x85ebca6b)) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad); x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}
export function huntSteering(rules: HuntRules, actors: HuntActor[], player: HuntVector, elapsed: number, previousTurn: number) {
  const turn = Math.floor(elapsed / (rules.wanderSeconds ?? 1 / 3));
  const [minX, maxX, minZ, maxZ] = rules.bounds;
  const alive = actors.filter(a => !a.tags.includes(HUNT_DEFEATED));
  const humans = alive.filter(a => !a.tags.includes(HUNT_ZOMBIE));
  return { turn, inputs: alive.map(actor => {
    let heading = actor.heading;
    if (actor.tags.includes(HUNT_ZOMBIE)) {
      let target = player, distance = Infinity;
      for (const candidate of [player, ...humans.map(a => a.position)]) {
        const d = Math.hypot(candidate[0] - actor.position[0], candidate[2] - actor.position[2]);
        if (d < distance) { distance = d; target = candidate; }
      }
      heading = Math.atan2(target[0] - actor.position[0], actor.position[2] - target[2]) * 180 / Math.PI;
    } else if (turn !== previousTurn) {
      heading += (random(rules.seed ?? 17, rules.actors.findIndex(a => a.id === actor.id), turn) * 2 - 1) * (rules.turnDegrees ?? 40);
    }
    // Point inward before the collider reaches the wall; no teleport through obstacles.
    if (actor.position[0] < minX + .6 || actor.position[0] > maxX - .6 || actor.position[2] < minZ + .6 || actor.position[2] > maxZ - .6) {
      heading = Math.atan2((minX + maxX) / 2 - actor.position[0], actor.position[2] - (minZ + maxZ) / 2) * 180 / Math.PI;
    }
    return { id: actor.id, headingDegrees: heading, thrust: actor.tags.includes(HUNT_ZOMBIE) ? 1 : (rules.humanThrust ?? 3.4 / 4.6) };
  }) };
}
export function huntContacts(rules: HuntRules, actors: HuntActor[], player: HuntVector, elapsed: number) {
  const alive = actors.filter(a => !a.tags.includes(HUNT_DEFEATED));
  const defeated = alive.filter(a => a.tags.includes(HUNT_ZOMBIE) && Math.hypot(...a.position.map((v, i) => v - player[i])) < (rules.squashRadius ?? 1.02)).map(a => a.id);
  const zombies = alive.filter(a => a.tags.includes(HUNT_ZOMBIE) && !defeated.includes(a.id));
  // Simultaneous contacts: newly infected actors cannot infect a second person this slice.
  const infected = elapsed < (rules.infectionGraceSeconds ?? 3) ? [] : alive.filter(a => !a.tags.includes(HUNT_ZOMBIE) && zombies.some(z => Math.hypot(...a.position.map((v, i) => v - z.position[i])) < (rules.infectionRadius ?? .85))).map(a => a.id);
  return { defeated, infected };
}
/** First intersection along the segment; null when the sphere is missed. */
export function huntShotHit(from: HuntVector, to: HuntVector, center: HuntVector, radius: number): number | null {
  const d = to.map((v, i) => v - from[i]), q = from.map((v, i) => v - center[i]);
  const a = d.reduce((s, v) => s + v * v, 0), c = q.reduce((s, v) => s + v * v, 0) - radius * radius;
  if (c <= 0) return 0;
  if (a < 1e-12) return null;
  const b = q.reduce((s, v, i) => s + v * d[i], 0), disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : null;
}
