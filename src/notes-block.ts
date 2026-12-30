import type { AgentWorldEntityDefinition } from "./agent-world-runtime";

// The stand-alone block uses one hundredth of a TV3D unit. Its host may
// supply a parent to apply the same scale and visibility as the rest of a scene.
export function noteBlockEntities(parentId?: string): AgentWorldEntityDefinition[] {
  const entities: AgentWorldEntityDefinition[] = [];
  const parent = parentId ? { parentId } : {};
  for (let index = 0; index < 50; index++) entities.push({
    id: `note-plate-${index}`, ...parent, type: "box", label: `Plaque ${index + 1}`, visible: false,
    geometry: { width: 0.5, height: 0.5, depth: 0.1 },
    transform: { position: [Math.floor(index / 10) * 0.75, 0.5, -(index % 10) * 0.2] },
    material: { color: "#cccccc", roughness: 0.7, texture: { id: "notes-marble10" } },
    tags: ["archive", "note-plate", "source:BlocNote.cpp"],
  });
  for (let index = 0; index <= 50; index++) entities.push({
    id: `note-add-${index}`, ...parent, type: "box", label: index === 50 ? "Bloc complet · 50 plaques" : "Ajouter une plaque",
    visible: index === 0, geometry: { width: 0.3, height: 0.3, depth: 0.3 }, transform: { position: [0, -2.5, 0] },
    material: { color: index === 50 ? "#7e9d85" : "#cccccc", roughness: 0.7, texture: { id: "notes-marble10" } },
    interactions: index === 50 ? [] : [{ id: "add-note", type: "toggle-visibility", targetIds: [`note-plate-${index}`, `note-add-${index}`, `note-add-${index + 1}`] }],
    tags: ["archive", "note-add", "adapted-sequential-control"],
  });
  return entities;
}
