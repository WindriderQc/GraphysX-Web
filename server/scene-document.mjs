// Pure vocabulary shared by document storage, command validation and the browser runtime.
export const WORLD_SCHEMA = "graphysx.agent-world/v2";
export const WORLD_ENTITY_TYPES = Object.freeze([
  "group", "agent", "box", "sphere", "icosahedron", "cylinder", "cone", "torus", "plane",
  "spline", "model", "mesh", "emitter", "terrain", "water", "flock", "crowd", "force-field",
  "formula-field", "dna-tree", "sound", "ambient-light", "directional-light", "point-light",
]);

export function assertWorldDefinition(definition) {
  if (!definition || definition.schema !== WORLD_SCHEMA) throw new Error(`World schema must be ${WORLD_SCHEMA}`);
  if (typeof definition.id !== "string" || !definition.id.trim() || typeof definition.label !== "string" || !definition.label.trim()) {
    throw new Error("World id and label are required");
  }
  if (!Array.isArray(definition.entities)) throw new Error("World entities must be an array");
  if (definition.joints !== undefined && !Array.isArray(definition.joints)) throw new Error("World joints must be an array");
  for (const entity of definition.entities) {
    if (!entity || !WORLD_ENTITY_TYPES.includes(entity.type)) throw new Error(`Unsupported entity type: ${String(entity?.type)}`);
    assertBillboardCycle(entity);
  }
}

export function assertBillboardCycle(entity) {
  const cycle = entity.billboardCycle;
  if (cycle === undefined) return;
  if (entity.type !== "group") throw new Error("A TV3D billboard cycle needs a group entity");
  if (cycle !== "tv3d-fire" && cycle !== "tv3d-ballz2015-fire") throw new Error("Unknown TV3D billboard cycle");
}

const RULES_SCHEMA = "graphysx.agent-rules/v1";

export function assertRulesDefinition(rules, knownIds) {
  if (!rules || typeof rules !== "object") throw new Error("Rules must be an object");
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const vector = value => Array.isArray(value) && value.length === 3 && value.every(n => Number.isFinite(n) && Math.abs(n) <= 10000);
  if (rules.completion !== undefined && !["goals", "collectibles", "manual"].includes(rules.completion)) throw new Error("Invalid rules completion");
  if (rules.completion === "collectibles" && !rules.collectibles) throw new Error("Collectibles completion needs collectibles");
  if (rules.scoring !== undefined) {
    const s = rules.scoring;
    if (!object(s) || !["collectibles-per-lap-time", "collectible-percent-per-lap-time"].includes(s.mode) || !["seconds", "milliseconds"].includes(s.timeUnit) || !Number.isFinite(s.scale) || s.scale <= 0 || s.scale > 1e9 || !rules.finish) throw new Error("Invalid lap scoring");
    if (Object.keys(s).some(k => !["mode", "timeUnit", "scale"].includes(k))) throw new Error("Unknown scoring field");
  }
  if (rules.presentation !== undefined) {
    const p = rules.presentation;
    if (!object(p) || Object.keys(p).some(k => !["sourceId", "hud", "camera", "countdown", "lastLapTrace"].includes(k))) throw new Error("Invalid rules presentation");
    if (p.lastLapTrace !== undefined && typeof p.lastLapTrace !== "boolean") throw new Error("Invalid last lap trace option");
    if (p.lastLapTrace && (!rules.finish || !rules.subjectId || rules.subjects?.length || rules.hunt)) {
      throw new Error("A last lap trace needs one racing subject and a finish trigger");
    }
    if (p.countdown !== undefined) {
      const c = p.countdown;
      if (!object(c) || Object.keys(c).some(k => !["delaySeconds", "intervalSeconds", "audioEntityId"].includes(k)) || !Number.isFinite(c.delaySeconds) || c.delaySeconds < 0 || c.delaySeconds > 10 || !Number.isFinite(c.intervalSeconds) || c.intervalSeconds < .1 || c.intervalSeconds > 10 || (c.audioEntityId !== undefined && (typeof c.audioEntityId !== "string" || !knownIds.has(c.audioEntityId)))) throw new Error("Invalid presentation countdown");
    }
    if (p.sourceId !== undefined && (typeof p.sourceId !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(p.sourceId))) throw new Error("Invalid presentation sourceId");
    if (p.hud !== undefined) {
      const h = p.hud;
      if (!object(h) || Object.keys(h).some(k => !["fields", "speed", "score", "clock", "ringTokens"].includes(k)) || !Array.isArray(h.fields) || h.fields.length > 5 || new Set(h.fields).size !== h.fields.length || h.fields.some(f => !["time", "score", "lap", "speed", "last-lap"].includes(f))) throw new Error("Invalid HUD fields");
      if (h.clock !== undefined && !["elapsed", "lap"].includes(h.clock)) throw new Error("Invalid HUD clock");
      if (h.speed !== undefined && !["velocity", "placeholder"].includes(h.speed)) throw new Error("Invalid HUD speed mode");
      if (h.score !== undefined && !["collectibles", "lap-score", "source-lap-score"].includes(h.score)) throw new Error("Invalid HUD score mode");
      if (h.ringTokens !== undefined && (typeof h.ringTokens !== "boolean" || (h.ringTokens && !rules.collectibles))) throw new Error("Ring tokens need collectibles");
    }
    if (p.camera !== undefined) {
      const c = p.camera;
      if (!object(c) || Object.keys(c).some(k => !["mode", "position", "target", "fov", "smoothing", "orbit"].includes(k)) || !["fixed", "follow", "free", "arena-orbit"].includes(c.mode) || !vector(c.position) || (c.target !== undefined && !vector(c.target)) || (c.fov !== undefined && (!Number.isFinite(c.fov) || c.fov < 10 || c.fov > 120)) || (c.smoothing !== undefined && (!Number.isFinite(c.smoothing) || c.smoothing < 0 || c.smoothing > 30))) throw new Error("Invalid presentation camera");
      if (!rules.subjectId && c.mode !== "free" && !c.target) throw new Error("Presentation camera needs a target or subject");
      const o = c.orbit;
      if (c.mode === "arena-orbit" && (!o || !rules.subjectId)) throw new Error("Arena orbit needs a subject and orbit parameters");
      if (o !== undefined && (!object(o) || Object.keys(o).some(k => !["center", "radius", "elevationDegrees", "radialElevationDegrees"].includes(k))
        || !vector(o.center) || !Number.isFinite(o.radius) || o.radius <= 0 || o.radius > 10000
        || ![o.elevationDegrees, o.radialElevationDegrees].every(n => Number.isFinite(n) && n >= 0 && n <= 89))) throw new Error("Invalid arena orbit");
    }
  }
  for (const key of ["checkpoints", "subjects"]) {
    if (rules[key] !== undefined && !Array.isArray(rules[key])) throw new Error(`Rules ${key} must be an array`);
  }
  if (rules.collectibles?.triggerIds !== undefined && !Array.isArray(rules.collectibles.triggerIds)) {
    throw new Error("Rules collectible triggerIds must be an array");
  }
  if (rules.schema !== RULES_SCHEMA) {
    throw new Error(`Rules schema must be ${RULES_SCHEMA}`);
  }
  const require = (id, what) => {
    if (!knownIds.has(id)) throw new Error(`Rules ${what} references unknown entity: ${id}`);
  };
  if (rules.subjectId) require(rules.subjectId, "subject");
  if (rules.spawn) require(rules.spawn.entityId, "spawn");
  if (rules.finish) require(rules.finish.triggerId, "finish");
  for (const checkpoint of rules.checkpoints ?? []) require(checkpoint.triggerId, "checkpoint");
  for (const id of rules.collectibles?.triggerIds ?? []) require(id, "collectible");
  for (const gate of [...(rules.checkpoints ?? []), ...(rules.finish ? [rules.finish] : [])]) {
    if (gate.centerOnly !== undefined && typeof gate.centerOnly !== "boolean") throw new Error("Invalid gate center option");
  }
  const proximity = rules.collectibles?.proximityRadius;
  const finish = rules.finish;
  if (finish?.contact !== undefined && typeof finish.contact !== "boolean") throw new Error("Invalid finish contact option");
  if (finish?.contact && (!rules.subjectId || rules.subjects?.length || finish.centerOnly || finish.triggerId === rules.subjectId)) {
    throw new Error("Contact finish needs one subject and a separate solid");
  }
  if (finish?.resetPosition !== undefined && (!finish.contact || rules.completion !== "manual" || !vector(finish.resetPosition))) {
    throw new Error("Invalid contact lap return");
  }
  if (rules.collectibles?.allOverlaps !== undefined && (typeof rules.collectibles.allOverlaps !== "boolean" || proximity === undefined)) {
    throw new Error("Invalid simultaneous pickup option");
  }
  if (rules.collectibles?.pickupEmitterId !== undefined) {
    require(rules.collectibles.pickupEmitterId, "pickup emitter");
    if (proximity === undefined) throw new Error("Pickup emitter needs spherical proximity");
  }
  if (proximity !== undefined && (!rules.subjectId || rules.subjects?.length || !Number.isFinite(proximity) || proximity <= 0 || proximity > 1000)) {
    throw new Error("Collectible proximity needs one subject and a positive radius");
  }
  if (rules.rescue !== undefined) {
    const r = rules.rescue;
    if (!object(r) || Object.keys(r).some(k => !["planeId", "belowY", "minimumY", "takeoff", "nodesPerSecond", "retargetUpdates", "catchRadius"].includes(k))
      || !rules.subjectId || rules.spawn?.entityId !== rules.subjectId || rules.subjects?.length
      || r.planeId === rules.subjectId || !knownIds.has(r.planeId)
      || ![r.minimumY, r.belowY].every(n => Number.isFinite(n) && Math.abs(n) <= 10000) || r.minimumY >= r.belowY
      || !Array.isArray(r.takeoff) || r.takeoff.length < 2 || r.takeoff.length > 16 || !r.takeoff.every(vector)
      || !Number.isFinite(r.nodesPerSecond) || r.nodesPerSecond < .1 || r.nodesPerSecond > 30
      || !Number.isInteger(r.retargetUpdates) || r.retargetUpdates < 1 || r.retargetUpdates > 120
      || !Number.isFinite(r.catchRadius) || r.catchRadius <= 0 || r.catchRadius > 1000) throw new Error("Invalid airplane rescue");
  }

  const seen = new Set();
  for (const checkpoint of rules.checkpoints ?? []) {
    // A repeated gate in the ordered set would need the subject to cross the same volume
    // twice without leaving it, which AABB occupancy makes impossible — the second crossing
    // never fires and the lap deadlocks. Better to refuse the authoring than to ship a
    // course that cannot be finished.
    if (seen.has(checkpoint.triggerId)) throw new Error(`Rules repeat checkpoint: ${checkpoint.triggerId}`);
    seen.add(checkpoint.triggerId);
  }
  if (rules.laps !== undefined && (!Number.isFinite(rules.laps) || rules.laps < 1)) {
    throw new Error("Rules laps must be a positive number");
  }
  if (rules.subjects) {
    if (rules.subjects.length === 0) throw new Error("Rules subjects must not be an empty list");
    const subjectIds = new Set();
    for (const subject of rules.subjects) {
      require(subject.id, "race subject");
      if (subjectIds.has(subject.id)) throw new Error(`Rules repeat race subject: ${subject.id}`);
      subjectIds.add(subject.id);
    }
    // The primary must be a racer: a `status()` that answered for a subject outside the race
    // would rank nobody and desync every HUD built on it.
    if (rules.subjectId && !subjectIds.has(rules.subjectId)) {
      throw new Error(`Rules subjectId must be one of the race subjects: ${rules.subjectId}`);
    }
  }
  if (rules.timer?.limitSeconds !== undefined && !(rules.timer.limitSeconds > 0)) {
    throw new Error("Rules timer limitSeconds must be a positive number");
  }
  if (
    rules.collectibles?.targetCount !== undefined
    && (!Number.isInteger(rules.collectibles.targetCount) || rules.collectibles.targetCount < 1)
  ) {
    throw new Error("Rules collectibles.targetCount must be a positive integer");
  }
  if (rules.hunt !== undefined) {
    const h = rules.hunt;
    if (!h || typeof h !== "object" || Array.isArray(h)) throw new Error("Rules hunt must be an object");
    const boundedVector = (value, length) => Array.isArray(value) && value.length === length && value.every(n => Number.isFinite(n) && Math.abs(n) <= 10000);
    if (rules.spawn?.position !== undefined && !boundedVector(rules.spawn.position, 3)) throw new Error("Rules hunt subject spawn must stay within finite world limits (-10000 to 10000)");
    if (!rules.subjectId) throw new Error("Rules hunt needs a subjectId");
    if (rules.subjects || rules.finish || rules.checkpoints?.length || rules.collectibles) throw new Error("Hunt rules cannot also declare race/pickup goals");
    if (!Array.isArray(h.actors) || h.actors.length < 1 || h.actors.length > 128) throw new Error("Rules hunt needs 1 to 128 actors");
    const actors = new Set();
    for (const a of h.actors) {
      if (!a || !["human", "zombie"].includes(a.role)) throw new Error("Rules hunt actor role must be human or zombie");
      require(a.id, "hunt actor");
      if (actors.has(a.id) || a.id === rules.subjectId) throw new Error("Rules hunt actor ids must be unique and exclude the subject");
      actors.add(a.id);
      if (!boundedVector(a.spawn, 3)) throw new Error("Rules hunt actor spawn must stay within finite world limits (-10000 to 10000)");
    }
    if (!h.actors.some(a => a.role === "zombie")) throw new Error("Rules hunt needs an initial zombie");
    if (!boundedVector(h.bounds, 4) || h.bounds[0] >= h.bounds[1] || h.bounds[2] >= h.bounds[3]) throw new Error("Rules hunt bounds must be ordered finite X/Z limits within -10000 to 10000");
    const ranges = { wanderSeconds: [.05, 30], turnDegrees: [0, 180], humanThrust: [0, 1], infectionRadius: [.01, 10], infectionGraceSeconds: [0, 3600], squashRadius: [.01, 10], projectileLifeSeconds: [.05, 30], projectileHitRadius: [.01, 10] };
    const allowed = new Set(["actors", "bounds", "seed", "projectileTag", ...Object.keys(ranges)]);
    for (const key of Object.keys(h)) if (!allowed.has(key)) throw new Error(`Unknown hunt field: ${key}`);
    for (const [key, [min, max]] of Object.entries(ranges)) if (h[key] !== undefined && (!Number.isFinite(h[key]) || h[key] < min || h[key] > max)) throw new Error(`Rules hunt ${key} must be between ${min} and ${max}`);
    if (h.seed !== undefined && (!Number.isSafeInteger(h.seed) || Math.abs(h.seed) > 2147483647)) throw new Error("Rules hunt seed must be a signed 32-bit integer");
    if (h.projectileTag !== undefined && (typeof h.projectileTag !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(h.projectileTag))) throw new Error("Rules hunt projectileTag must be a stable tag");
  }
  if (rules.completion !== "manual" && !rules.finish && !rules.checkpoints?.length && !rules.collectibles && !rules.hunt) {
    // A block with a spawn and a clock and nothing to reach is almost certainly a half-typed
    // course rather than an intent. Say so now.
    throw new Error("Rules need at least a finish, a checkpoint or a collectible to be reachable");
  }
}
