import type { AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";

/** The human shoot button and automated pilots compose the same ordinary scene commands. */
export function fireHuntShot(api: GraphysXAgentWorldApi): boolean {
  const rules = api.rules.get(), state = api.state();
  if (!rules?.hunt || !rules.subjectId || !state || state.paused || api.rules.status()?.phase !== "running") return false;
  const subject = api.query({ ids: [rules.subjectId] })[0];
  if (!subject?.steering) return false;
  const tag = rules.hunt.projectileTag ?? "hunt-projectile", shots = api.query({ tag });
  if (shots.length >= 16) return false;
  // Simulation-time cooldown: pause and deterministic stepping behave identically.
  const tick = Math.floor(state.elapsedSeconds * 5), id = `hunt-shot-${tick}`;
  if (shots.some(shot => shot.id === id)) return false;
  const radians = subject.steering.headingDegrees * Math.PI / 180, dx = Math.sin(radians), dz = -Math.cos(radians);
  const radius = subject.geometry.radius * Math.max(...subject.scale), p = subject.position;
  return api.transaction([
    { op: "spawn", entity: { id, label: "Projectile · metal13", type: "sphere", ephemeral: true,
      transform: { position: [p[0] + dx * (radius + .35), p[1] - radius + .5, p[2] + dz * (radius + .35)] },
      geometry: { radius: .15, radialSegments: 12 }, material: { color: "#e0c9a4", metalness: .55, roughness: .35, texture: { id: "zombiekiller-metal13" } },
      physics: { mode: "dynamic", mass: 1, restitution: 0, friction: .6 }, tags: [tag] } },
    // Resolve the self-reference only after spawn has inserted the target in the world.
    { op: "update", id, patch: { interactions: [{ id: "launch", type: "apply-impulse", targetIds: [id], impulse: [dx * 26, .35, dz * 26] }] } },
    { op: "interact", id, interactionId: "launch" },
  ]).ok;
}

/** Freeze actual solver poses before authoring; loading a save must not rewind actors. */
export function keepHuntPoses(api: GraphysXAgentWorldApi): void {
  const actors = new Set(api.rules.get()?.hunt?.actors.map(a => a.id) ?? []);
  const subject = api.rules.get()?.subjectId;
  if (subject) actors.add(subject);
  api.pause(true);
  api.transaction(api.query().filter(e => actors.has(e.id)).map(e => ({ op: "update" as const, id: e.id, patch: { transform: { position: e.position.map(Math.fround) as AgentWorldVector3, rotationDegrees: e.rotationDegrees }, steering: { thrust: 0, turn: 0 } } })));
  // Re-anchor independent aim meshes to the newly committed float32 body poses.
  const heading = subject ? api.query({ ids: [subject] })[0]?.steering?.headingDegrees : undefined;
  if (subject && heading !== undefined) api.steer(subject, { headingDegrees: heading });
}

export function restartHuntRun(api: GraphysXAgentWorldApi): void {
  if (!api.rules.get()?.hunt || !api.rules.reset().ok) return;
  keepHuntPoses(api);
  const definition = api.exportDocument();
  if (definition && api.create(definition).ok) api.pause(false);
}
