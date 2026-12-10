import type { AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";
import { SCENE3D_MUSIC_TAG } from "./scene3d-host-scene";
import { SUZANNE_SCALE } from "./suzanne-airplane-scene";

export const isScene3dSuzanne = (sourceId: unknown): boolean =>
  sourceId === "scene3d-suzanne1" || sourceId === "scene3d-suzanne2";

export type Scene3dRaceActions = { next?: () => void; home: () => void };

export function createScene3dProjectiles(api: GraphysXAgentWorldApi, subjectId: string) {
  const scale = SUZANNE_SCALE;
  const referenceHz = 60;
  const lifetime = 1000 / referenceHz;
  const shots = new Map<string, number>();
  let sequence = 0;

  function clear(expiredOnly = false): void {
    if (!shots.size) return;
    const now = api.state()?.elapsedSeconds ?? Infinity;
    const expired = [...shots].filter(([, born]) => !expiredOnly || now - born >= lifetime).map(([id]) => id);
    if (!expired.length) return;
    const ids = api.query({ ids: expired }).filter(e => e.ephemeral && e.tags.includes("scene3d-projectile")).map(e => e.id);
    if (!ids.length || api.transaction(ids.map(id => ({ op: "remove", id }))).ok) {
      for (const id of expired) shots.delete(id);
    }
  }

  function shoot(target: AgentWorldVector3 | null): boolean {
    clear(true);
    const state = api.state();
    if (!state || state.paused || api.rules.status()?.phase !== "running" || shots.size >= 24) return false;
    const subject = api.query({ ids: [subjectId] })[0];
    if (!subject?.steering) return false;
    const [x, y, z] = subject.position;
    const heading = subject.steering.headingDegrees * Math.PI / 180;
    const direction = target ? [target[0] - x, target[1] - y, target[2] - z] : [Math.sin(heading), 0, -Math.cos(heading)];
    const length = Math.hypot(...direction);
    if (length <= .0001) return false;
    const [dx, dy, dz] = direction.map(axis => axis / length);
    const radius = .15 * scale;
    const ballRadius = subject.geometry.radius * Math.max(...subject.scale);
    const offset = Math.max(ballRadius * 2, ballRadius + radius + .02);
    let id: string;
    do { id = `scene3d-projectile-${++sequence}`; } while (api.query({ ids: [id] }).length);
    // The old speed field is applied as a force for one Newton update.
    const impulse = 500 * scale / referenceHz;
    const result = api.transaction([
      { op: "spawn", entity: {
        id, label: "Projectile · metal13", type: "sphere", ephemeral: true,
        transform: { position: [x + dx * offset, y + dy * offset, z + dz * offset] },
        geometry: { radius, radialSegments: 14 }, material: { color: "#ffffff", texture: { id: "zombiekiller-metal13" }, roughness: .52 },
        physics: { mode: "dynamic", mass: 1 }, tags: ["scene3d-projectile"],
      } },
      { op: "update", id, patch: { interactions: [{ id: "launch", type: "apply-impulse", targetIds: [id], impulse: [dx * impulse, 0, dz * impulse] }] } },
      { op: "interact", id, interactionId: "launch" },
    ]);
    if (result.ok) shots.set(id, state.elapsedSeconds);
    return result.ok;
  }

  return { shoot, tick: () => clear(true), dispose: () => clear() };
}

/** Copy both editable audio sources into live-only playback for this run. */
export function playScene3dSoundtrack(api: GraphysXAgentWorldApi) {
  const tracks = api.exportDocument()?.entities.filter(entity =>
    entity.type === "sound" && entity.visible !== false && !entity.sound?.autoplay && entity.tags?.includes(SCENE3D_MUSIC_TAG)) ?? [];
  const playbackTag = "scene3d-score-playback";
  const entries = tracks.flatMap(track => {
    const id = track.id + "-playback";
    if (api.query({ ids: [id] }).length || !track.sound) return [];
    return [{ ...track, id, ephemeral: true, marker: false, tags: [playbackTag], sound: { ...track.sound, autoplay: true } }];
  });
  const result = entries.length && api.transaction(entries.map(entity => ({ op: "spawn", entity })));
  const activeTracks = () => result && result.ok
    ? api.query({ ids: entries.map(entity => entity.id) }).filter(entity => entity.ephemeral && entity.tags.includes(playbackTag))
    : [];
  return {
    mute: (muted: boolean) => {
      const active = activeTracks();
      if (active.length) api.transaction(active.map(({ id }) => ({ op: "update", id, patch: { visible: !muted } })));
    },
    dispose: () => {
      const active = activeTracks();
      if (active.length) api.transaction(active.map(({ id }) => ({ op: "remove", id })));
    },
  };
}
