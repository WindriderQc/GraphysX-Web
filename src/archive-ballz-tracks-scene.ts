import type { AgentWorldCommand, AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
export const TRACKS_SOURCE_URL = "/assets/ports/archive-ballz-tracks-v3.json";
export const TRACKS_WORLD_ID = "archive-ballz-tracks";
export type TrackView = "source" | "compare" | "trial" | "markers";
type Bounds = { min: number[]; max: number[]; size: number[] };
export type TrackModel = { id: string; label: string; url: string; source: string; sourceSha256: string; vertices: number; triangles: number; bounds: Bounds; host: { position: number[] | null; scale: number[] | null } | null; normalization: { anchor: number[]; displayScale: number } | null; materialGroups: number };
type AtmelMarkers = { count: number; first: number[]; step?: number[]; geometry?: { type: "sphere"; radius: number; slices: number; stacks: number; color: string } };
export type TrackSource = {
  schema: string;
  ids: string[];
  models: TrackModel[];
  assembly: {
    slide: { position: number[]; scale: number[] };
    ball: { position: number[]; scale: number[]; mass: number };
    physics: { gravity: number[] };
    rings?: AtmelMarkers;
    camera?: { offset: number[]; lookAtOffset: number[]; smoothing: number };
  };
  evidence: { faithful: string[]; adapted: string[]; unestablished: string[] };
};
const vec = (n: number[]) => n as AgentWorldVector3;
const reflect = (n: number[]) => vec([n[0], n[1], -n[2]]);
const center = (m: TrackModel) => m.bounds.min.map((n, a) => (n + m.bounds.max[a]) / 2);
const model = (s: TrackSource, id: string) => { const m = s.models.find(m => m.id === id); if (!m) throw Error("Missing track " + id); return m; };
export const trackRoot = (id: string) => "tracks-source-" + id;
export const ATMEL_MARKERS = "tracks-atmel-markers";
export const atmelMarkerId = (index: number) => `${ATMEL_MARKERS}-${index + 1}`;
const reference = (m: TrackModel, id: string, parentId?: string): AgentWorldEntityDefinition => ({ id, parentId, type: "model", label: m.label, asset: { url: m.url, format: "graphysx-mesh-json", fitSize: Math.max(...m.bounds.size) }, transform: { position: reflect(center(m)) }, tags: ["archive", "source:" + m.source, "track:" + m.id] });

/** CLLevel places these debug spheres in world coordinates, independently of the slide's pose. */
function atmelMarkerEntities(s: TrackSource): AgentWorldEntityDefinition[] {
  const rings = s.assembly.rings, geometry = rings?.geometry, step = rings?.step;
  if (!rings || !geometry || !step) return [];
  return [
    { id: ATMEL_MARKERS, parentId: trackRoot(s.ids[0]), type: "group", label: "Atmel · 100 repères de débogage", visible: false, tags: ["archive", "source:AtmelCubx/AtmelCubx/Level.cpp"] },
    ...Array.from({ length: rings.count }, (_, index): AgentWorldEntityDefinition => ({
      id: atmelMarkerId(index), parentId: ATMEL_MARKERS, type: "sphere", label: `Repère Atmel ${index + 1}`,
      transform: { position: reflect(rings.first.map((value, axis) => value + index * step[axis])) },
      geometry: { radius: geometry.radius, radialSegments: geometry.slices }, material: { color: geometry.color, roughness: .65 },
      tags: ["archive", "atmel-debug-marker", "source:AtmelCubx/AtmelCubx/Anneau.cpp"],
    })),
  ];
}

/** Reversible presentation transform. Source poses and native vertex buffers stay intact. */
export function buildBallzTracks(s: TrackSource, selected = s.ids[0]): AgentWorldDefinition {
  const sourceCount = ["graphysx.archive-ballz-tracks/v2", "graphysx.archive-ballz-tracks/v3"].includes(s.schema) ? 8 : s.schema === "graphysx.archive-ballz-tracks/v1" ? 7 : 0;
  if (!sourceCount || s.ids.length !== sourceCount || ![...s.ids, "slide1-stockroom-revision"].includes(selected)) throw Error("Unknown BallZ source manifest or selection");
  const entities: AgentWorldEntityDefinition[] = [
    { id: "tracks-selection", type: "group", label: "Vue des archives BallZ", tags: ["archive", "tracks-view:source", "tracks-asset:" + selected] },
    { id: "tracks-fill", type: "ambient-light", label: "Lumière de visite", material: { color: "#ffffff" }, intensity: 1.1 },
    { id: "tracks-key", type: "directional-light", label: "Lumière d’inspection", material: { color: "#ffffff" }, intensity: 2.2, transform: { position: [25, 40, 30] } },
  ];
  for (const id of [...s.ids, "slide1-stockroom-revision"]) {
    const m = model(s, id), rootId = trackRoot(id), p = m.host?.position ?? [0, 0, 0], scale = m.host?.scale ?? [1, 1, 1];
    const anchor = m.normalization?.anchor ?? center(m), factor = m.normalization?.displayScale ?? 24 / Math.max(...m.bounds.size);
    entities.push({ id: rootId, type: "group", label: m.label + " · présentation", visible: id === selected, transform: { position: [-anchor[0] * factor, -anchor[1] * factor, anchor[2] * factor], scale: [factor, factor, factor] }, tags: ["archive", "adapted:reversible-display", "source-scale:" + factor] },
      { id: rootId + "-pose", parentId: rootId, type: "group", label: (m.host?.position ? "Placement natif · " : "Repère local · ") + m.label, transform: { position: reflect(p), scale: vec(scale) }, tags: ["archive", m.host?.position && m.host.scale ? "source:host-pose" : "unestablished:host-pose"] },
      reference(m, rootId + "-model", rootId + "-pose"));
  }
  const ball = model(s, "ball-tvm-atmel");
  entities.push({ id: "tracks-ball-source-pose", parentId: trackRoot(s.ids[0]), type: "group", label: "Balle · placement Atmel d’origine", transform: { position: reflect(s.assembly.ball.position), scale: vec(s.assembly.ball.scale) } }, reference(ball, "tracks-ball-source", "tracks-ball-source-pose"));
  entities.push(...atmelMarkerEntities(s));
  entities.push({ id: "tracks-comparison", type: "group", label: "Comparaison actuelle · deux révisions Slide 1", visible: false, tags: ["archive", "adapted:revision-comparison"] });
  for (const [i, id] of [s.ids[0], "slide1-stockroom-revision"].entries()) {
    const m = model(s, id);
    entities.push({ ...reference(m, "tracks-compare-" + id, "tracks-comparison"), transform: { position: [i * 32 - 16, m.bounds.size[1] / Math.max(...m.bounds.size) * 12, 0] }, asset: { url: m.url, format: "graphysx-mesh-json", fitSize: 24 }, tags: ["archive", "adapted:comparison-scale", "track:" + id] });
  }
  entities.push(...trackTrialModels(s));
  return { schema: "graphysx.agent-world/v2", id: TRACKS_WORLD_ID, label: "BallZ · pistes et maquettes retrouvées", environment: { background: "#162b3b", envelope: { cameraFar: 2000, fogNear: 600, fogFar: 1500 }, ground: { visible: false, size: 150, color: "#223a49", grid: false, gridColor: "#45606d" } }, entities };
}

/** Separate world-root models so collider activation never mutates the source references. */
export function trackTrialModels(s: TrackSource): AgentWorldEntityDefinition[] {
  const slide = model(s, s.ids[0]), ball = model(s, "ball-tvm-atmel"), norm = slide.normalization!;
  return [slide, ball].map((m, i) => {
    const pose = i ? s.assembly.ball : s.assembly.slide, nativeCenter = center(m).map((n, a) => pose.position[a] + n * pose.scale[a]);
    const position = reflect(nativeCenter.map((n, a) => (n - norm.anchor[a]) * norm.displayScale));
    return { id: i ? "tracks-trial-ball" : "tracks-trial-slide", type: "model", label: i ? "Balle · essai physique actuel" : "Piste · collision de l’essai actuel", visible: false, asset: { url: m.url, format: "graphysx-mesh-json", fitSize: Math.max(...m.bounds.size) * pose.scale[0] * norm.displayScale }, transform: { position, rotationDegrees: [0, 0, 0] }, tags: ["archive", "adapted:rapier-trial", "track:" + m.id] };
  });
}

export function trackViewCommands(s: TrackSource, doc: AgentWorldDefinition, id: string, view: TrackView): AgentWorldCommand[] {
  if (![...s.ids, "slide1-stockroom-revision"].includes(id)) throw Error("Unknown track selection");
  if (view === "markers" && id !== s.ids[0]) throw Error("The debug markers belong to Atmel Slide 1");
  const tags = doc.entities.find(e => e.id === "tracks-selection")?.tags ?? [];
  const commands: AgentWorldCommand[] = [...s.ids, "slide1-stockroom-revision"].map(candidate => ({ op: "update", id: trackRoot(candidate), patch: { visible: (view === "source" || view === "markers") && id === candidate } }));
  if (doc.entities.some(e => e.id === ATMEL_MARKERS)) commands.push({ op: "update", id: ATMEL_MARKERS, patch: { visible: view === "markers" } });
  commands.push({ op: "update", id: "tracks-comparison", patch: { visible: view === "compare" } },
    { op: "update", id: "tracks-selection", patch: { tags: [...tags.filter(t => !t.startsWith("tracks-view:") && !t.startsWith("tracks-asset:")), "tracks-view:" + view, "tracks-asset:" + id] } },
    // Use a brisk presentation clock: scaling gravity down with the geometry lets the
    // solver's sleep threshold stop the ball in mid-air. Native poses remain untouched.
    { op: "set-environment", environment: { physics: { gravity: view === "trial" ? vec(s.assembly.physics.gravity) : [0, -9.81, 0] } } });
  for (const [i, entity] of trackTrialModels(s).entries()) commands.push({ op: "update", id: entity.id!, patch: { visible: view === "trial", ...(view === "trial" ? { transform: entity.transform } : {}), physics: view === "trial" ? { mode: i ? "dynamic" : "static", collider: i ? "convex-hull" : "trimesh", mass: i ? s.assembly.ball.mass : 0, friction: .075, restitution: .05, linearVelocity: [0, 0, 0], angularVelocity: [0, 0, 0] } : null } });
  return commands;
}
