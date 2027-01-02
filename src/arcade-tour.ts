// A cup is a selection of existing challenges, never a second copy of their scores.
export const cups = ["Découverte", "Adresse", "Maîtrise"];
export const legs = [
  {
    id: "sillage",
    name: "Sillage",
    param: "flight",
    values: ["1", "2", "3"],
    goals: [
      "Franchis le parcours de 8 portes",
      "Termine les 12 portes de Lacets",
      "Traverse les 16 portes de Tempête",
    ],
  },
  {
    id: "decale",
    name: "Décale",
    param: "board",
    values: ["1", "5", "10"],
    goals: ["Range la caisse du niveau 1", "Résous le niveau 5", "Résous le niveau 10"],
  },
  {
    id: "impact",
    name: "Impact",
    param: "table",
    values: ["towers", "banks", "bridge"],
    goals: [
      "Expulse 6 cylindres des tours",
      "Expulse 10 cylindres sur les bandes",
      "Expulse 12 cylindres sur le pont",
    ],
  },
  {
    id: "duo",
    name: "Duo",
    param: "deck",
    values: ["port", "camp", "village"],
    goals: [
      "Réunis 4 paires du port en solo",
      "Réunis 6 paires du camp en solo",
      "Réunis 8 paires du village en solo",
    ],
  },
  {
    id: "fronde",
    name: "Fronde",
    param: "mission",
    values: ["moon", "earth", "trio"],
    goals: ["Atteins la cible près de la Lune", "Réussis Terre et Lune", "Réussis la mission des trois astres"],
  },
  {
    id: "harbor",
    name: "Courrier du port",
    param: "voyage",
    values: ["bay", "wreck", "convoy"],
    goals: ["Livre 3 quais et rentre au port", "Livre 4 quais parmi les épaves", "Livre 5 quais de nuit"],
  },
  {
    id: "rebond",
    name: "Rebond",
    param: null,
    values: ["1", "2", "3"],
    goals: ["Bats l’ordinateur", "Gagne en solo avec 2 buts d’avance", "Gagne en solo avec 3 buts d’avance"],
  },
] as const;
export type Stage = (typeof legs)[number];
export const marginKey = "graphysx.rebond.solo-margin.v1";
export function recordMargin(margin: number) {
  if (!Number.isInteger(margin) || margin < 1 || margin > 5) return;
  try {
    const before = Number(localStorage.getItem(marginKey));
    if (!Number.isInteger(before) || before > 5 || before < margin)
      localStorage.setItem(marginKey, String(margin));
  } catch {
    /* Optional storage. */
  }
}
export function recordId(stage: Stage, cup: number) {
  if (stage.id === "rebond") return marginKey;
  const variant = stage.values[cup];
  return (
    "graphysx." +
    stage.id +
    ".v1." +
    (stage.id === "decale" || stage.id === "sillage" ? Number(variant) - 1 : variant)
  );
}
export function qualifies(stage: Stage, cup: number, value: number) {
  if (!(Number.isFinite(value) && value > 0)) return false;
  switch (stage.id) {
    case "impact":
      return value <= [60, 60, 75][cup];
    case "harbor":
      return value <= [45, 55, 60][cup];
    case "fronde":
      return value <= 7;
    case "rebond":
      return Number.isInteger(value) && value <= 5 && value >= cup + 1;
    case "duo":
      return Number.isSafeInteger(value) && value >= [4, 6, 8][cup];
    default:
      return Number.isSafeInteger(value);
  }
}
export function board(read: (key: string) => string | null) {
  return cups.map((name, cup) => {
    const completed = legs.map((stage) => qualifies(stage, cup, Number(read(recordId(stage, cup)))));
    const count = completed.filter(Boolean).length;
    return { name, completed, count, won: count === legs.length, next: completed.indexOf(false) };
  });
}
