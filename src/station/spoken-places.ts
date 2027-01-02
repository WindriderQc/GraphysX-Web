/**
 * A whole spoken order that moves the view: « montre-moi UGAlien », « va à la maison », « retour ». It acts
 * at once, before any model. Only a complete short order counts: « montre-moi la Terre vue de Mars » or
 * « la maison est-elle fermée ? » stay requests for Nestor. Missing an order is better than taking a
 * request away from him. The names are also what his own tool sends (AgentX `control_presentation`, `go`).
 * Pure: the Node tests read it.
 */
import type { PlaceId } from "./places";

export type SpokenWay = PlaceId | "back" | "upright";

/** As AgentX's `controlWords`: no accents, no punctuation, single spaces. */
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\p{P}\p{S}]/gu, " ").replace(/\s+/g, " ").trim();

// Recognition writes « UG » as it hears it: « U.G. », « eugé », « huge ».
const UG = "(?:u ?g ?|(?:e|h)?uge ?)?";
const NAMES: Record<PlaceId, string> = {
  system: "terre (?:et |et la )?lune|lune et (?:la )?terre|earth and (?:the )?moon",
  earth: "terre|planete|earth",
  station: "station|flotte|fleet",
  home: "maison|chez (?:moi|nous)|house|home",
  iss: "iss|i s s|station spatiale(?: internationale)?|space station",
  ugbrutal: `${UG}brutal`,
  ugfrank: `${UG}(?:frank|franck|franc)`,
  ugalien: `${UG}alien`,
  dock: "pont|quai|bridge",
};
const ARTICLE = "(?:(?:le|la|les|l|au|du|the|ma|notre|my) )?";
const VERB = "(?:montre(?: moi| nous)?|fais moi voir|(?:je veux|j aimerais|on peut) (?:voir|aller)|amene moi|emmene moi|ramene moi|retourne|reviens|va|vas y|on va|on retourne|allons|show me|take me|go|go back)";
const WAY = "(?: (?:a|sur|vers|voir|devant|dans|to|at))?";
const POLITE = "(?: (?:s il te plait|svp|please|nestor))?";
const named = (Object.entries(NAMES) as [PlaceId, string][]).map(([id, names]) => ({
  id, alone: new RegExp(`^${ARTICLE}(?:${names})$`), order: new RegExp(`^(?:nestor )?${VERB}${WAY} ${ARTICLE}(?:${names})${POLITE}$`),
}));
const BACK = new RegExp(`^(?:nestor )?(?:retour|reviens|recule|go back|reviens en arriere|retour en arriere|vue precedente)${POLITE}$`);
const UPRIGHT = new RegExp(`^(?:nestor )?(?:redresse(?: moi| la vue| toi)?|remets? (?:moi |la vue )?droite?)${POLITE}$`);

/** The place a name stands for, as his tool gives it: « Terre », « la maison ». */
export function placeNamed(name: string): PlaceId | null {
  const words = plain(name);
  return named.find(({ alone }) => alone.test(words))?.id ?? null;
}
/** What a whole order asks of the view, or null: the words then go to Nestor. */
export function spokenWay(text: string): SpokenWay | null {
  const words = plain(text);
  if (!words || words.length > 60) return null;
  if (BACK.test(words)) return "back";
  if (UPRIGHT.test(words)) return "upright";
  return named.find(({ order }) => order.test(words))?.id ?? null;
}
