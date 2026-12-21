import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import { scene3dPlanets } from "./scene3d-planets";

export const SCENE3D_EDITOR = "archive-scene3d-editor";
export const editorViews = {
  entry: { label: "Caméra C++", eye: [-.5, 4, 7], target: [0, 0, 0] },
  drop: { label: "Chute du cube", eye: [7, 12, 38], target: [0, 11, 0] },
  planets: { label: "Voie lactée", eye: [-33, 22, 72], target: [-33, 13, -10] },
  surface: { label: "Relief du cube", eye: [1.7, 21, 1.9], target: [0, 20, 0] },
} satisfies Record<string, { label: string; eye: AgentWorldVector3; target: AgentWorldVector3 }>;

// Scene3D/EditorScreen.cpp::onEntry. Mirror native Z exactly once.
// The static editor composition does not call the 2015 planetary update.
export function scene3dEditorWorld(): AgentWorldDefinition {
  const light: AgentWorldVector3 = [25, 10, 5];
  return {
    schema: "graphysx.agent-world/v2", id: SCENE3D_EDITOR, label: "Scene3D · L’atelier orbital",
    environment: {
      background: "#081321", ground: { visible: false, grid: false, size: 200, color: "#163048", gridColor: "#405874" },
      physics: { gravity: [0, -9.81, 0] }, envelope: { cameraFar: 1200, fogNear: 350, fogFar: 900 },
    },
    entities: [
      ...scene3dPlanets(([x,y,z]) => [x,y,-z], 1, "scene3d-editor"),
      { id: "editor-test-sphere", type: "sphere", label: "test sphere · EarthHI", transform: { position: [3, 1.5, 0] },
        geometry: { radius: 1, radialSegments: 36 }, material: { color: "#ffffff", texture: { id: "scene3d-earth-hi" } } },
      { id: "editor-test-cube", type: "box", label: "test · TwoWay", transform: { position: [0, 20, 0] },
        geometry: { width: 1, height: 1, depth: 1 }, physics: { mode: "dynamic", mass: 2 },
        material: { color: "#ffffff", texture: { id: "two-way" }, normalTexture: { id: "archive-ball-normal" },
          shader: { id: "archive-ppl", lightPosition: [...light], bumpAmount: .025 } } },
      { id: "editor-floor", type: "box", label: "test · Damier", geometry: { width: 10, height: .01, depth: 10 },
        physics: { mode: "static", mass: 0 }, material: { color: "#ffffff", texture: { id: "scene3d-damier" } } },
      { id: "editor-light", label: "pointlight", type: "point-light", transform: { position: light },
        material: { color: "#ffffff" }, intensity: 380, distance: 100 },
      { id: "editor-fill", label: "Lumière de lecture · Web", type: "ambient-light", intensity: 1.6 },
      { id: "editor-key", label: "Soleil · Web", type: "directional-light", intensity: 2, transform: { position: [14, 25, 14] } },
    ],
  };
}

// Space in EditorScreen creates a default STEntityParam at the origin.
export function scene3dCube(): AgentWorldEntityDefinition {
  return { type: "box", label: "cubeBasic", geometry: { width: 1, height: 1, depth: 1 },
    transform: { position: [0, 0, 0] }, physics: { mode: "static", mass: 0 } };
}
