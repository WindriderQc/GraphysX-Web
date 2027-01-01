import type { AgentWorldDefinition } from "./agent-world-runtime";
import type { AgentWorldSubjectRun } from "./agent-world-rules";
import { IMPREZA_PLAYER, assembleImpreza } from "./impreza-scene";
import type { ImprezaSource } from "./impreza-source";
import { assembleParkCar, type ParkWorld } from "./motor-park";
import { RIVAL, duelId } from "./garage-driver";

// The two timing sheets belong to the document. The host provides only
// driver inputs, so the second hull can miss gates, lose grip or be blocked.
export function addGarageRival(scene: AgentWorldDefinition, source: ImprezaSource, track: ParkWorld | "oval") {
  const rules = scene.rules!;
  const rival = track === "oval" ? assembleImpreza(source, RIVAL, [25.4,4.4,5], true)
    : track === "valley" ? assembleParkCar(source,"gt4",-3.6,0,true,0,RIVAL)
    : assembleParkCar(source,"gt4",1.6,-22,true,-7.93,RIVAL);
  scene.id = duelId(track);
  scene.label = scene.label.replace(" · Contre-la-montre", "") + " · Duel";
  rival[0].tags = ["garage-rival", "track:" + track];
  rival[0].label = track === "oval" ? "Rival · Impreza" : "Rival · GT4";
  scene.entities.push(...rival, {
    id: "rival-beacon", type: "box", parentId: RIVAL, label: "Balise du rival",
    geometry: { width: 1.4, height: .18, depth: .35 }, transform: { position: [0,1.45,0] },
    material: { color: "#ff492b", emissive: "#ff3310", emissiveIntensity: 1.5 },
  });
  rules.subjects = [
    { id: IMPREZA_PLAYER, label: "Toi", spawn: { position: rules.spawn!.position } },
    { id: RIVAL, label: "Rival", spawn: { position: rival[0].transform!.position } },
  ];
}

export function duelResult(standings: AgentWorldSubjectRun[]) {
  const times = [IMPREZA_PLAYER, RIVAL].map(id => {
    const run = standings.find(s => s.subjectId === id)?.run;
    return run?.phase === "complete" ? run.elapsedSeconds : Infinity;
  });
  const [you, rival] = times;
  if (Math.min(you, rival) === Infinity) return null;
  return { winner: you === rival ? "tie" : you < rival ? "player" : "rival", seconds: Math.min(you, rival) };
}
