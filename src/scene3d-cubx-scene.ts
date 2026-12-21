import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { KeyframeTrackBehavior } from "./agent-world-motion";
import { sourceActorMesh, sourceActorTransform } from "./cubz-menu-scene";
import { SUZANNE_SCALE, suzanneWorldPosition } from "./suzanne-airplane-scene";
import source from "./content/scene3d-cubx.json";

export const SCENE3D_CUBX_TAG = "scene3d-cubx-actor";
export const suzanneCubxEvidence = { ...source.source, native: source.native, layouts: source.layouts };

const scale = source.nativeScale * SUZANNE_SCALE;
const meshDefinitions = source.meshes.map(mesh => ({ nodeId: mesh.nodeId, mesh: sourceActorMesh(mesh) }));
const tracks = new Map(source.tracks.map(({ nodeId, ...channels }) => [nodeId, {
  ...channels,
  id: "scene3d-cubx-tva",
  type: "keyframes",
  durationSeconds: source.native.durationSeconds,
  loop: source.native.loop,
} as KeyframeTrackBehavior]));

export function cubxScreensaverEntities(id: string, label: string, position: AgentWorldVector3, actorScale: number, tag: string): AgentWorldEntityDefinition[] {
  const nodeId = (node: number) => id + "-node-" + node;
  const entities: AgentWorldEntityDefinition[] = [{
    id, type: "group", label,
    transform: { position, scale: [actorScale, actorScale, actorScale] },
    tags: [tag],
  }];
  for (const node of source.nodes) {
    const track = tracks.get(node.id);
    entities.push({
      id: nodeId(node.id), type: "group", parentId: node.parent < 0 ? id : nodeId(node.parent),
      label: node.name || "Pièce TVA " + node.id, transform: sourceActorTransform(node.localMatrix),
      ...(track && { behaviors: [track] }),
    });
  }
  for (const { nodeId: node, mesh } of meshDefinitions) {
    entities.push({
      id: id + "-mesh-" + node, type: "mesh", parentId: nodeId(node),
      label: (source.nodes[node].name || "Pièce TVA " + node) + " · maillage",
      mesh, material: { color: "#b5cbd0", roughness: .45, metalness: .35 },
      castShadow: true, receiveShadow: true, tags: ["scene3d-cubx-mesh"],
    });
  }
  return entities;
}

export function scene3dCubxEntities(board: 0 | 1): AgentWorldEntityDefinition[] {
  return source.layouts[board].anchors.flatMap((anchor, index) => cubxScreensaverEntities(
    "scene3d-cubx-" + (index + 1), "CubX " + (index + 1) + " · acteur TVA",
    suzanneWorldPosition(anchor), scale, SCENE3D_CUBX_TAG,
  ));
}
