import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { KeyframeTrackBehavior } from "./agent-world-motion";
import data from "./content/blender-gate-studies.json";

export const GATE_STUDIES = data.studies;
export type GateStudy = typeof GATE_STUDIES[number];
export const GATE_STUDY_MOVER = "blender-gate-gateblock";
export const gateStudyWorldId = (study: GateStudy) => "archive-blender-gate-" + study.id;

export function gateStudyTrack(study: GateStudy): KeyframeTrackBehavior {
  return {
    id: "blender-gate-source-motion",
    type: "keyframes",
    durationSeconds: (study.lastFrame - study.firstFrame) / study.fps,
    loop: true,
    carryContacts: true,
    positions: study.animation.positions as [number, number, number, number][],
  };
}

export function buildGateStudy(study: GateStudy): AgentWorldDefinition {
  const entities: AgentWorldEntityDefinition[] = study.objects.map(object => {
    const moving = object.name === "GateBlock";
    return {
      id: "blender-gate-" + object.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      label: object.name,
      type: "model",
      asset: { id: object.url.split("/").at(-1)!.replace(".json", ""), url: object.url, format: "graphysx-mesh-json" },
      transform: { position: object.position as AgentWorldVector3 },
      physics: moving
        ? { mode: "kinematic", collider: "convex-hull", material: "ground" }
        : { mode: "static", collider: "trimesh", material: "ground" },
      ...(moving ? { behaviors: [gateStudyTrack(study)] } : {}),
      tags: ["blender-gate-study", "source-object", "source:" + object.name],
    };
  });
  if (study.curve) entities.push({
    id: "blender-gate-path", label: "NurbsPath · points de contrôle", type: "spline",
    path: { points: study.curve.points as AgentWorldVector3[], closed: study.curve.cyclic, tension: .5 },
    visible: false, material: { color: "#ffd366" }, tags: ["source-curve", "web-spline-adapter"],
  });
  entities.push(
    { id: "blender-gate-lamp", label: "Lamp · Blender", type: "point-light", marker: false,
      transform: { position: study.lamp.position as AgentWorldVector3 },
      intensity: Math.max(45, study.lamp.energy * 65), distance: study.lamp.distance,
      material: { color: "#ffffff" }, tags: ["source-lamp", "web-lighting-adapter"] },
    { id: "blender-gate-fill", label: "Éclairage de lecture", type: "ambient-light", intensity: .85,
      material: { color: "#e5f1ff" }, tags: ["web-lighting-adapter"] },
  );
  return {
    schema: "graphysx.agent-world/v2", id: gateStudyWorldId(study), label: study.label,
    environment: {
      background: "#172a39", sky: null,
      ground: { visible: false, size: 24, color: "#172a39", grid: false, gridColor: "#314556" },
      envelope: { fogNear: 60, fogFar: 100, cameraFar: 150 },
    },
    entities,
  };
}
