import type { AgentWorldRulesDefinition } from "./agent-world-rules";
import layouts from "./content/scene3d-layout-sources.json";

const tenLaps = layouts.raceOptions.find(option => option.id === "laps")!.laps!;
const fiveMinutes = layouts.raceOptions.find(option => option.id === "timed")!.seconds!;

export const SCENE3D_RACE_OPTIONS = [
  { id: "source", label: "Deux anneaux · règle C++" },
  { id: "rings", label: "Tous les anneaux · chronométré" },
  { id: "laps", label: "Dix tours · chrono et anneaux" },
  { id: "timed", label: "Cinq minutes · score libre" },
] as const;

export function scene3dRaceOption(rules: AgentWorldRulesDefinition | null): string {
  if (rules?.timer?.limitSeconds === fiveMinutes) return "timed";
  if (rules?.laps === tenLaps) return "laps";
  if (rules?.completion === "collectibles" && rules.collectibles?.targetCount === undefined) return "rings";
  return "source";
}

export function scene3dRaceRules(rules: AgentWorldRulesDefinition, choice: string): AgentWorldRulesDefinition | null {
  const base = { ...rules };
  delete base.laps;
  delete base.timer;
  const collectibles = { ...base.collectibles, requiredToFinish: false };
  delete collectibles.targetCount;
  switch (choice) {
    case "source":
      return { ...base, completion: "collectibles", collectibles: { ...collectibles, targetCount: 2 } };
    case "rings":
      return { ...base, completion: "collectibles", collectibles };
    case "laps":
      return { ...base, completion: "goals", collectibles, laps: tenLaps };
    case "timed":
      return { ...base, completion: "manual", collectibles, timer: { limitSeconds: fiveMinutes } };
    default:
      return null;
  }
}
