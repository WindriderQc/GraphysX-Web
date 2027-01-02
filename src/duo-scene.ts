import type { AgentWorldDefinition, AgentWorldEntityDefinition as Entity } from "./agent-world-runtime";

// Registry id, French game label and gallery yaw. The source mesh remains
// unchanged. Each pair gets two distinct views of the same catalog asset.
type Piece = [string, string, number];
export const decks: { id: string; name: string; pieces: Piece[] }[] = [
  {
    id: "port",
    name: "Au port",
    pieces: [
      ["port-lighthouse", "Phare", -22],
      ["port-market", "Marché", 12],
      ["port-sunkship", "Épave", 24],
      ["port-windmill", "Moulin", -18],
    ],
  },
  {
    id: "camp",
    name: "Au camp",
    pieces: [
      ["camp1-tent1", "Tente", 20],
      ["tree-green04", "Feuillage", 8],
      ["port-cottage", "Chaumière", -22],
      ["port-fishhouse", "Pêcherie", 12],
      ["port-weathervain", "Girouette", 30],
      ["tree-dead02", "Arbre sec", -25],
    ],
  },
  {
    id: "village",
    name: "Au village",
    pieces: [
      ["port-inn01", "Auberge", 8],
      ["archive-dominus-port-crateshed", "Entrepôt", 25],
      ["camp1-tent2", "Pavillon", -16],
      ["port-hut", "Cabane", -34],
      ["port-house01", "Maison", 22],
      ["port-shipyard", "Chantier", 0],
      ["port-const1", "Caisse", 8],
      ["port-pub1", "Taverne", -14],
    ],
  },
];
export const meshId = (asset: string) =>
  asset === "port-cottage" ? "port_cottage1" : asset.replace("archive-dominus-", "").replaceAll("-", "_");
export function deal(size: number, random = Math.random) {
  const order = Array.from({ length: size * 2 }, (_, i) => i);
  for (let end = order.length - 1; end > 0; end--) {
    const index = Math.floor(random() * (end + 1));
    [order[end], order[index]] = [order[index], order[end]];
  }
  return order;
}
export function buildDuo(
  deck: (typeof decks)[number],
  duel: boolean,
  portrait: boolean,
  preview = false,
): AgentWorldDefinition {
  const n = deck.pieces.length,
    cols = portrait ? n / 2 : 4,
    rows = (n * 2) / cols;
  const entities: Entity[] = [
    { type: "ambient-light", id: "duo-fill", intensity: 1.64, material: { color: "#fff9ea" } },
    {
      type: "directional-light",
      id: "duo-key",
      intensity: 2.1,
      transform: { position: [-10, 16, 16] },
      material: { color: "#fff0cc" },
    },
  ];
  const order = preview ? Array.from({ length: n * 2 }, (_, i) => i) : deal(n);
  order.forEach((value, i) => {
    const [asset, label, yaw] = deck.pieces[value % n],
      source = meshId(asset);
    const cutout = asset === "port-market" || asset === "port-shipyard" || asset.startsWith("tree-");
    const x = (i % cols) - (cols - 1) / 2,
      y = (rows - 1) / 2 - Math.floor(i / cols);
    entities.push({
      type: "model",
      id: "duo-" + String(i + 1).padStart(2, "0"),
      label,
      asset: {
        id: asset,
        fitSize: 2.38,
        ...(cutout ? { colorKey: "#ff00ff", colorKeyTolerance: 0.04, alphaTest: 0.04 } : {}),
      },
      transform: { position: [x * 4, y * 4, 0], rotationDegrees: [22, yaw + (value >= n ? 67 : 0), 0] },
      tags: ["duo-card", "duo-deck:" + deck.id, "dominus-model:" + source, ...(duel ? ["duo-local"] : [])],
    });
  });
  return {
    schema: "graphysx.agent-world/v2",
    id: "dominus-duo-" + deck.id,
    label: "Duo · " + deck.name,
    entities,
    environment: {
      background: "#0a3034",
      sky: null,
      ground: { visible: false, grid: false, size: 30, color: "#0a3034", gridColor: "#0a3034" },
    },
  };
}

// A pair is identified by the model itself. Editing a caption cannot break a match.
export function validDeck(ids: string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return ids.length >= 4 && ids.length <= 16 && !counts.has("") && [...counts.values()].every((n) => n === 2);
}
export function startRound(ids: string[], duel: boolean) {
  const found = new Map<number, number>();
  let open: number[] = [],
    turn = 0,
    tries = 0,
    remaining = 0;
  const scores = [0, 0];
  function clear() {
    if (remaining > 0) {
      open = [];
      remaining = 0;
      if (duel) turn = 1 - turn;
    }
  }
  return {
    pick(i: number) {
      if (!ids[i] || found.has(i) || remaining > 0) return false;
      if (open.includes(i)) return false;
      open.push(i);
      if (open.length === 2) {
        tries++;
        if (ids[open[0]] === ids[i]) {
          for (const j of open) found.set(j, turn);
          open = [];
          scores[turn]++;
        } else remaining = 1.4;
      }
      return true;
    },
    step(seconds: number) {
      if (!remaining || !Number.isFinite(seconds) || seconds <= 0) return false;
      if (seconds >= remaining) {
        clear();
        return true;
      }
      remaining -= seconds;
      return false;
    },
    state: () => ({
      open: open.slice(),
      turn,
      tries,
      scores: scores.slice(),
      found: Object.fromEntries(found),
      pairs: found.size / 2,
      done: found.size === ids.length,
      miss: remaining > 0,
    }),
  };
}
