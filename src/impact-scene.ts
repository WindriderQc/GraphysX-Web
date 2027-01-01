import type {
  AgentWorldDefinition,
  AgentWorldEntityDefinition as Entity,
  AgentWorldVector3,
} from "./agent-world-runtime";
import type { AgentWorldSubjectRun } from "./agent-world-rules";
import { buildNativeIntro } from "./archive-revival-scenes";

export const tables = {
  towers: { title: "Les tours", goal: 6, seconds: 60, tip: "Fonce dans les deux piles et freine avant le bord." },
  banks: {
    title: "Les bandes",
    goal: 10,
    seconds: 60,
    tip: "Utilise les deux bandes pour rebondir vers les sorties.",
  },
  bridge: { title: "Le pont", goal: 12, seconds: 75, tip: "Traverse au centre. Les deux fossés comptent aussi." },
} as const;
export type Table = keyof typeof tables;
export const tableFor = (id: string | null): Table => (id === "banks" || id === "bridge" ? id : "towers");
export const PLAYER = "impact-player";
export const tableId = (id: Table) => "archive-impact-" + id;
export const center: AgentWorldVector3 = [7.5, 0, 8.75];

export function buildImpact(table: Table): AgentWorldDefinition {
  const original = buildNativeIntro();
  const level = tables[table];
  const pieces = original.entities.filter((e) => e.type === "cylinder");
  const surface = original.entities.find((e) => e.id === "intro-floor")!;
  const entities: Entity[] = [];
  const box = (
    id: string,
    position: AgentWorldVector3,
    width: number,
    height: number,
    depth: number,
    color: string,
    solid = false,
  ) => {
    entities.push({
      id,
      type: "box",
      geometry: { width, height, depth },
      transform: { position },
      material: { color, emissive: color, emissiveIntensity: solid ? 0.08 : 0.55 },
      ...(solid ? { physics: { mode: "static" as const, restitution: 0.65 } } : {}),
    });
  };
  function platform(id: string, x: number, z: number, w: number, d: number) {
    entities.push({
      ...surface,
      id,
      receiveShadow: true,
      label: "Dalle Alien",
      tags: ["impact-floor"],
      geometry: { width: w, height: 0.6, depth: d },
      transform: { position: [x, -0.3, z] },
      physics: { mode: "static", friction: 0.16, restitution: 0.12 },
      material: {
        ...surface.material,
        color: "#30435e",
        texture: { id: "classic-alien01", repeat: [w * 0.4, d * 0.4] },
        normalTexture: { id: "classic-alien01-normal", repeat: [w * 0.4, d * 0.4] },
      },
    });
    for (const side of [-1, 1]) {
      box(id + "-x" + side, [x + side * (w / 2 - 0.05), 0.01, z], 0.1, 0.02, d, "#ff6f49");
      box(id + "-z" + side, [x, 0.01, z + side * (d / 2 - 0.05)], w, 0.02, 0.1, "#ff6f49");
    }
  }
  if (table === "bridge") {
    platform("west", 2.5, 8.75, 5, 14);
    platform("east", 12.5, 8.75, 5, 14);
    platform("bridge", 7.5, 8.75, 5, 3.8);
  } else platform("table", 7.5, 8.75, 15, 14);
  if (table === "banks") {
    for (const side of [-1, 1]) {
      box("rail" + side, [7.5 + side * 7.35, 0.42, 8.75], 0.3, 0.84, 10, "#00b4cd", true);
      box("stripe" + side, [7.5 + side * 7.35, 0.86, 8.75], 0.32, 0.04, 10, "#75fff7");
    }
  }
  // Preserve both source families. Only the first layout uses the original
  // falling columns. The other two split each into a pair of five.
  pieces.forEach((piece, i) => {
    const index = Math.floor(i / 2),
      small = i % 2 === 1;
    if (table !== "towers") {
      const x = table === "bridge" ? (index < 5 ? 2.5 : 12.5) : index < 5 ? 4 : 11;
      piece.transform = { position: [x, 0.32 + (index % 5) * (small ? 0.52 : 0.275), small ? 5 : 10.5] };
    }
    delete piece.interactions;
    piece.castShadow = true;
    piece.tags = ["impact-target", "source:IntroScreen.cs"];
    piece.physics = {
      ...piece.physics!,
      friction: 0.125,
      restitution: 0.34,
      linearDamping: table === "towers" && small ? 0.95 : 0.23,
      angularDamping: 1,
    };
    piece.material = { ...piece.material, color: small ? "#ffe4a3" : "#f25b14", metalness: 0.29, roughness: 0.32 };
  });
  const start: AgentWorldVector3 = [table === "towers" ? 10 : table === "banks" ? 4 : 12.5, 0.62, 13.6];
  entities.push(
    ...pieces,
    {
      id: PLAYER,
      castShadow: true,
      label: "Bille à impulsion",
      type: "sphere",
      geometry: { radius: 0.59 },
      transform: { position: start },
      material: {
        color: "#0083bc",
        emissive: "#0082cb",
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.15,
      },
      physics: {
        mode: "dynamic",
        mass: 1,
        friction: 0.18,
        restitution: 0.18,
        linearDamping: 1,
        angularDamping: 1,
      },
      steering: { headingDegrees: 0, force: 22, speedCap: 6, kickImpulse: 6 },
      tags: ["impact-driver"],
    },
    {
      id: "impact-catch",
      type: "box",
      visible: false,
      geometry: { width: 100, height: 6, depth: 100 },
      transform: { position: [7.5, -4, 8.75] },
      tags: ["impact-goal:" + level.goal],
      physics: { mode: "trigger" },
    },
    {
      id: "impact-sun",
      type: "directional-light",
      castShadow: true,
      intensity: 2.1,
      transform: { position: [-4, 16, 17] },
      material: { color: "#fff4da" },
    },
    { id: "impact-fill", type: "ambient-light", intensity: 0.55, material: { color: "#d1e7ff" } },
  );
  return {
    schema: "graphysx.agent-world/v2",
    id: tableId(table),
    label: "Impact · " + level.title,
    environment: {
      background: "#081524",
      sky: null,
      ground: { visible: false, grid: false, size: 40, color: "#081524", gridColor: "#081524" },
      physics: { gravity: [0, -9.81, 0] },
    },
    entities,
    rules: {
      schema: "graphysx.agent-rules/v1",
      presentation: { sourceId: tableId(table) },
      subjectId: PLAYER,
      spawn: { entityId: PLAYER },
      subjects: [{ id: PLAYER, label: "Bille" }, ...pieces.map((p) => ({ id: p.id!, label: p.label }))],
      finish: { triggerId: "impact-catch", centerOnly: true },
      timer: { limitSeconds: level.seconds },
    },
  };
}

// Each falling body has one independent finish in the shared rules layer.
// Resolve by event time even if one stepped frame contains several falls.
export function impactScore(rows: AgentWorldSubjectRun[], goal: number, limit: number) {
  const player = rows.find((s) => s.subjectId === PLAYER)?.run;
  const falls = rows
    .filter((s) => s.subjectId !== PLAYER && s.run.phase === "complete")
    .map((s) => s.run.elapsedSeconds)
    .sort((a, b) => a - b);
  const lostAt = player?.phase === "complete" ? player.elapsedSeconds : Infinity;
  const winAt = falls[goal - 1] ?? Infinity;
  const elapsed = Math.min(limit, player?.elapsedSeconds ?? 0, winAt, lostAt);
  const result =
    lostAt <= limit && lostAt <= winAt
      ? "fell"
      : winAt <= limit
        ? "won"
        : player?.phase === "expired"
          ? "timeout"
          : "running";
  return {
    result,
    count: falls.filter((t) => t <= elapsed).length,
    elapsed,
    remaining: Math.max(0, limit - elapsed),
    clean: rows.every((s) => !s.run.desynced),
  };
}
