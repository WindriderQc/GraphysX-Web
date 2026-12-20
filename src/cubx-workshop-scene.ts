import { Euler, Quaternion, Vector3 } from "three";
import type { AgentWorldCommand, AgentWorldDefinition, AgentWorldEntityDefinition as Entity } from "./agent-world-runtime";
import { modelMaterialSlotId } from "./agent-world-model-materials";
import { sampleKeyframeTrack } from "./agent-world-motion";
import { cubzSourceTrack, sourceActorMesh, sourceActorTransform, type CubzActor } from "./cubz-menu-scene";
import { ATMEL_SCALE, type CubxAtmelSource } from "./cubx-atmel-scene";
import font from "./content/cubx-font.json";

export const WORKSHOP_ID = "archive-cubx-workshop";
export const RIG = "cubx-take", LINE = "cubx-line";
export const TAKE_TRACK = "cubx-tva";
export const takeName = (actor: CubzActor) => actor.source.split("/").at(-1)!;

export function cubxTakes(source: CubxAtmelSource) {
  const active = Object.values(source.actors), studies = Object.values(source.studies);
  if (active.length !== 8 || studies.length !== 8) throw Error("Incomplete CubX actor family");
  return [...active, ...studies].map((actor, i) => {
    const range = actor.ranges[0];
    if (actor.ranges.length !== 1 || range.start !== 0 || !range.fps || !range.end) throw Error("Unsupported CubX range");
    return { actor, name: takeName(actor), study: i >= active.length, frames: range.end, fps: range.fps };
  });
}

export type CubxTake = ReturnType<typeof cubxTakes>[number];

export function actorEntities({actor, name, fps, frames}: CubxTake): Entity[] {
  const scale = ATMEL_SCALE;
  const result: Entity[] = [{ id: RIG, type: "group", label: name,
    tags: ["cubx-take", "source:" + actor.source, "sha256:" + actor.sha256],
    transform: { scale: [scale, scale, scale] } }];
  const nodeId = (id: number) => "cubx-joint-" + id;
  for (const node of actor.nodes) {
    const track = actor.tracks.find(t => t.nodeId === node.id);
    result.push({ id: nodeId(node.id), type: "group", label: node.name || "Pivot " + node.id,
      parentId: node.parent < 0 ? RIG : nodeId(node.parent), transform: sourceActorTransform(node.localMatrix),
      ...(track ? { behaviors: [{ ...cubzSourceTrack(actor, track, 0, 0, 0, false, frames / fps), id: TAKE_TRACK }] } : {}) });
  }
  for (const mesh of actor.meshes) {
    const name = actor.nodes[mesh.nodeId].name;
    result.push({ id: "cubx-piece-" + mesh.nodeId, parentId: nodeId(mesh.nodeId), type: "mesh",
      label: name || "Pièce " + mesh.nodeId, mesh: sourceActorMesh(mesh), tags: ["cubx-piece"],
      material: { color: /cyl/i.test(name) ? "#d89355" : "#87c4bd", metalness: .44, roughness: .3 } });
  }
  return result;
}

// CubXScene.cpp WriteString. Keep empty cells in the advance, including unknown
// characters. The display scale and the centered origin belong to this workbench.
export function cubxLettering(text: string, color: string, size: number, native = false): Entity[] {
  const chars = Array.from(text);
  if (chars.length > 50 || !/^#[a-f0-9]{6}$/i.test(color) || !Number.isFinite(size) || size < .5 || size > 2) throw Error("Invalid CubX lettering");
  const widths = chars.map(c => native ? 55 : Math.max(55,(font[c.toLowerCase() as keyof typeof font]?.width ?? 0) + 6));
  const length = widths.reduce((a,b) => a+b,0);
  const scale = Math.min(.012, 7.15 / Math.max(length,1)) * size;
  let cursor = -length / 2;
  const result: Entity[] = [{ id: LINE, type: "group", label: text.trim() || "Texte 3D",
    tags: ["cubx-line", "source:WriteString", ...(text.trim() ? [] : ["cubx-empty"]), native ? "cubx-native" : "cubx-aligned", "size:" + size, "color:" + color], transform: { position: [0,-3,0], scale: [scale,scale,scale] } }];
  chars.forEach((letter,i) => {
    const key = letter.toLowerCase(), x = cursor + widths[i] / 2;
    cursor += widths[i];
    const id = "cubx-char-" + i;
    if (letter === ".") {
      result.push({ id, type: "sphere", label: "Point", parentId: LINE, transform: { position: [x,-20,0] },
        geometry: { radius: 10, radialSegments: 8 }, material: { color } });
    } else if (/^[a-z0-9]$/.test(key)) {
      const { pivot: [cx, cy, cz], span, sha256 } = font[key as keyof typeof font];
      const upper = key.toUpperCase();
      const slot = modelMaterialSlotId("Archive Glyph " + upper, 0, "archive-font-gold", 0);
      // Native pivot -> reflect Z -> rotate X by +90 in the Web frame.
      result.push({ id, type: "model", label: upper, parentId: LINE, tags: ["cubx-glyph","sha256:" + sha256],
        asset: { id: "archive-glyph-" + key, fitSize: span },
        transform: { position: native ? [x + cx, cz, cy] : [x,0,cy], rotationDegrees: [90,0,0] },
        modelMaterialOverrides: { [slot]: { color, emissive: "#000000" } } });
    }
  });
  return result;
}

export function buildWorkshop(take: CubxTake, letters: Entity[]): AgentWorldDefinition {
  return { schema: "graphysx.agent-world/v2", id: WORKSHOP_ID, label: "CubX · atelier des animations",
    environment: { background: "#0c202a", ground: { visible: false, size: 40, color: "#19343b", grid: false, gridColor: "#3c716c" },
      lighting: { source: "hdri", hdri: "studio-small-08", intensity: .82, yawDegrees: -25, backgroundIntensity: 0, backgroundBlur: .3 } },
    entities: [
      { id: "cubx-fill", type: "ambient-light", intensity: 1, material: { color: "#ffffff" } },
      { id: "cubx-key", type: "directional-light", intensity: 2.4, transform: {position:[6,12,8]}, material: {color:"#fff4db"} },
      ...actorEntities(take), ...letters,
    ] };
}

// Removing a group also deletes descendants. A user-supplied attachment must
// stay with its parent until the user chooses where to move it in Studio.
export function hasAttachment(scene: AgentWorldDefinition, root: typeof RIG | typeof LINE) {
  const owned = root === RIG ? /^cubx-(joint|piece)-\d+$/ : /^cubx-char-\d+$/;
  return scene.entities.some(e => e.parentId && (e.parentId === root || owned.test(e.parentId)) && !owned.test(e.id!));
}

export function replacePart(id: typeof RIG | typeof LINE, entities: Entity[]): AgentWorldCommand[] {
  return [{op: "remove", id}, ...entities.map(entity => ({op: "spawn" as const, entity}))];
}

// A moving copy restarts on its own Studio clock. A still copy bakes only our tracks.
export function workshopCopy(source: AgentWorldDefinition, seconds: number, animated: boolean) {
  if (source.id !== WORKSHOP_ID) throw Error("A different scene owns the viewport");
  const copy = structuredClone(source);
  const rad = Math.PI / 180;
  for (const e of copy.entities) {
    const track = e.behaviors?.find(b => b.id === TAKE_TRACK);
    if (track?.type !== "keyframes" || !e.id?.startsWith("cubx-joint-")) continue;
    if (animated) { track.loop = true; continue; }
    const position = new Vector3(...(e.transform?.position ?? [0,0,0]));
    const scale = new Vector3(...(e.transform?.scale ?? [1,1,1]));
    const rotation = new Quaternion().setFromEuler(new Euler(...(e.transform?.rotationDegrees ?? [0,0,0]).map(n => n * rad) as [number,number,number]));
    sampleKeyframeTrack(track, seconds, position, rotation, {visible: true, scale});
    const angles = new Euler().setFromQuaternion(rotation);
    e.transform = { position: position.toArray(), scale: scale.toArray(), rotationDegrees: [angles.x/rad,angles.y/rad,angles.z/rad] };
    e.behaviors = e.behaviors?.filter(b => b !== track);
  }
  copy.id += animated ? "-loop" : "-pose";
  copy.label = "CubX · " + (animated ? "animation" : "pose") + " · " + copy.entities.find(e => e.id === RIG)?.label;
  return copy;
}
