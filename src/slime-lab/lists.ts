/**
 * Slime et Marmottes: the lists of the night class. Maths placards are made by the code; sciences,
 * English and French come from the lists below, about forty placards a rule, half for each pot.
 * A placard shows a picture with its word under it, a word alone, or two words one above the other;
 * a picture is one emoji, drawn on the placard with no image file.
 *
 * Every entry is meant to be right, beyond argument, and within reach of its age. What was left
 * out on purpose is said above each rule, and test/slime-lab-lists.test.mjs holds the words that
 * must never come back. docs/SLIME_LISTS_REVIEW.md shows every placard for a person to read over:
 * it is written from this file by scripts/slime-lists-review.mjs.
 *
 * Pure data and import-free (Node tests load it directly). Rules and placards are named by plain
 * keys of their own; the page joins them to the lesson's rules.
 */

/** 0: five to seven years old. 1: eight to ten. */
export type ListLevel = 0 | 1;
/** A pot: 0 the lime one on the left, 1 the magenta one on the right. */
export type ListSide = 0 | 1;
export type ListSubject = "sciences" | "anglais" | "francais";
/** What a rule's placards show: a picture and its word, a word alone, or two words. */
export type ListShow = "image" | "word" | "pair";

export interface ListEntry {
  /** Names the placard within its rule: what the sky and the parent's page know it by. */
  readonly key: string;
  /** The pot whose slime is the right answer. */
  readonly answer: ListSide;
  /** The picture of an image placard: one emoji. */
  readonly emoji?: string;
  /** The word written: under the picture, alone, or on top of a pair. */
  readonly word: string;
  /** The second word of a pair: the translation the placard claims. */
  readonly second?: string;
  /** On a placard that says two things go together when they do not: the word that would have been right. */
  readonly truth?: string;
}

export interface ListRule {
  readonly key: string;
  readonly subject: ListSubject;
  readonly level: ListLevel;
  /** The question, as the slate asks it. */
  readonly title: string;
  /** What each pot means, in the pots' order. */
  readonly meaning: readonly [string, string];
  readonly show: ListShow;
  /** The language of the words on the placards. */
  readonly lang: "fr" | "en";
  /** Every placard of the rule, by the pot that answers it. */
  readonly entries: readonly [readonly ListEntry[], readonly ListEntry[]];
}

export const LIST_SUBJECTS: readonly { readonly key: ListSubject; readonly name: string }[] = [
  { key: "sciences", name: "Sciences" },
  { key: "anglais", name: "Anglais" },
  { key: "francais", name: "Français" },
];

/** Letters a line of a placard holds at most, and lines a word may take. */
export const LIST_LINE = 10;
export const LIST_LINES = 2;

/**
 * A word as the placard writes it: on one line, or cut in two at the space or the hyphen nearest
 * its middle when it is longer than a line ("chauve-" / "souris", "melon" / "d'eau").
 */
export function listLines(word: string): string[] {
  if (word.length <= LIST_LINE) return [word];
  let cut = -1;
  for (let index = 1; index < word.length - 1; index++) {
    if (word[index] !== " " && word[index] !== "-") continue;
    if (cut < 0 || Math.abs(index - word.length / 2) < Math.abs(cut - word.length / 2)) cut = index;
  }
  if (cut < 0) return [word];
  return word[cut] === " " ? [word.slice(0, cut), word.slice(cut + 1)] : [word.slice(0, cut + 1), word.slice(cut + 1)];
}

// ---------------------------------------------------------------- how the lists are written down

const items = (list: string): string[] => list.split(",").map((item) => item.trim()).filter(Boolean);

/** "🐱 chat, 🐶 chien": pictures with their word, all for one pot. */
function pictures(answer: ListSide, list: string): ListEntry[] {
  return items(list).map((item) => {
    const space = item.indexOf(" ");
    const word = item.slice(space + 1);
    return { key: word, answer, emoji: item.slice(0, space), word };
  });
}

/** "chien, chat": words alone, all for one pot. */
const words = (answer: ListSide, list: string): ListEntry[] => items(list).map((word) => ({ key: word, answer, word }));

/**
 * Pictures and English words that go together or not. The list is written two by two: each word is
 * shown once under its own picture (yes) and once under its neighbour's (no), so neither a word nor
 * a picture says the answer by itself, and every wrong placard is one a beginner could believe.
 */
function matches(list: string): [ListEntry[], ListEntry[]] {
  const known = pictures(0, list);
  const yes = known.map((entry): ListEntry => ({ key: `${entry.word}=${entry.word}`, answer: 0, emoji: entry.emoji, word: entry.word }));
  const no = known.map((entry, index): ListEntry => {
    const other = known[index ^ 1];
    return { key: `${entry.word}=${other.word}`, answer: 1, emoji: other.emoji, word: entry.word, truth: other.word };
  });
  return [yes, no];
}

/**
 * English words and their translation, right or not. Written two by two like `matches`: "black
 * noir, white blanc" gives black = noir and white = blanc (yes), black = blanc and white = noir (no).
 */
function translations(list: string): [ListEntry[], ListEntry[]] {
  const known = items(list).map((item) => item.split(" "));
  const yes = known.map(([word, second]): ListEntry => ({ key: `${word}=${second}`, answer: 0, word, second }));
  const no = known.map(([word, second], index): ListEntry => ({ key: `${word}=${known[index ^ 1][1]}`, answer: 1, word, second: known[index ^ 1][1], truth: second }));
  return [yes, no];
}

// ---------------------------------------------------------------- sciences

/**
 * Left out: what was alive and is picked, cut or laid (a fruit, a log, an egg, a seed, a mushroom
 * from the shop, a cut flower, a Christmas tree), what moves by itself without living (fire, a
 * cloud, a river, the sun with a face), and toys that look like an animal.
 */
const VIVANT: ListRule = {
  key: "vivant", subject: "sciences", level: 0, title: "Vivant ou non vivant ?", meaning: ["vivant", "non vivant"], show: "image", lang: "fr",
  entries: [
    pictures(0, "🐱 chat, 🐶 chien, 🐰 lapin, 🐟 poisson, 🐦 oiseau, 🐝 abeille, 🦋 papillon, 🐌 escargot, 🐸 grenouille, 🐢 tortue, 🐜 fourmi, 🐮 vache, 🐴 cheval, 🐋 baleine, 👶 bébé, 🌳 arbre, 🌴 palmier, 🌵 cactus, 🪴 plante, 🐞 coccinelle"),
    pictures(1, "⚽ ballon, 🚗 auto, 🚲 vélo, 📖 livre, 🪑 chaise, 🏠 maison, 🌙 lune, ⭐ étoile, 🤖 robot, 🎁 cadeau, 🔑 clé, 🔔 cloche, 🚢 bateau, 🚂 train, 🚀 fusée, 🎸 guitare, 🔨 marteau, ⌚ montre, 💎 diamant, 🪨 roche"),
  ],
};

/**
 * Left out: what floats or sinks by the shape it is given or by what it holds (a bowl, a cup, a
 * bottle, a can, foil, a shell, half a coconut, a carved pumpkin), what floats and then soaks
 * (paper, bread, popcorn, a sponge), what is made of one thing or another (a spoon), and what
 * changes from one to the next (an egg, an orange, a carrot, a tomato, soap, a slice of melon, a
 * bicycle with fat tyres). A boat stays: it is built to float.
 */
const FLOTTE: ListRule = {
  key: "flotte", subject: "sciences", level: 0, title: "Flotte ou coule ?", meaning: ["flotte", "coule"], show: "image", lang: "fr",
  entries: [
    pictures(0, "🍎 pomme, 🍆 aubergine, 🥒 concombre, 🥜 arachide, 🧊 glaçon, 🍃 feuille, 🪶 plume, 🪵 bûche, 🎈 ballon, 🎾 balle de tennis, 🏀 ballon de basket, 🦆 canard, 🦢 cygne, 🛶 canot, ⛵ voilier, 🚢 bateau, 🩴 gougoune, 🥬 laitue, 🫑 poivron, 🍄 champignon"),
    pictures(1, "🪨 roche, 🔑 clé, 🪙 pièce, 🗿 statue, ⚓ ancre, 🔨 marteau, 🔔 cloche, 💍 bague, 💎 diamant, 🔒 cadenas, 🧲 aimant, 🧱 brique, 🔩 boulon, 🥇 médaille, 🔋 pile, 📱 téléphone, ⌚ montre, 🪝 crochet, 🥔 patate, 🍇 raisins"),
  ],
};

/** Left out: every animal that is neither (fish, frogs, reptiles, insects), and names that are also something else (kiwi, cardinal, huard). */
const MAMMIFERE: ListRule = {
  key: "mammifere-oiseau", subject: "sciences", level: 1, title: "Mammifère ou oiseau ?", meaning: ["mammifère", "oiseau"], show: "word", lang: "fr",
  entries: [
    words(0, "chien, chat, vache, cheval, lapin, souris, baleine, dauphin, chauve-souris, ours, loup, renard, singe, éléphant, girafe, castor, écureuil, marmotte, phoque, orignal"),
    words(1, "poule, canard, oie, cygne, aigle, hibou, pigeon, moineau, corneille, mouette, perroquet, pingouin, autruche, flamant, paon, dinde, colibri, hirondelle, merle, toucan"),
  ],
};

/**
 * Left out: what pours without being a liquid (sand, flour, sugar, salt), what is thick or soft
 * enough to be argued over (honey, ketchup, yogurt, toothpaste, butter), what melts in the hand
 * (an ice cube, snow, chocolate, ice cream), gases, and words with two senses (verre, glace, café,
 * thé, tisane, bouillon: the drink, or the leaves and the cube).
 */
const SOLIDE: ListRule = {
  key: "solide-liquide", subject: "sciences", level: 1, title: "Solide ou liquide ?", meaning: ["solide", "liquide"], show: "word", lang: "fr",
  entries: [
    words(0, "roche, bûche, fer, brique, bille, os, dent, clou, marteau, table, chaise, crayon, caillou, diamant, acier, planche, cuillère, clé, statue, coquille"),
    words(1, "eau, lait, jus, huile, vinaigre, encre, pluie, larme, sirop, limonade, essence, flaque, sueur, sève, pétrole, rosée, goutte, boisson, potion, sang"),
  ],
};

/**
 * Yes: only things that are always iron or steel, many of them by their very name. No: only things
 * that are not metal at all. Left out: every other metal and everything made of one metal or
 * another (a key, a coin, a spoon, a can, a pan, a bell, jewels, a screw, a bolt, an anchor), what
 * a game makes of anything (a sword, an armour), a magnet itself, sand, rock and brick (some hold
 * iron), and words with a second sense in metal (trombone, punaise, aiguille, plume, bougie, corde,
 * laine).
 */
const AIMANT: ListRule = {
  key: "aimant", subject: "sciences", level: 1, title: "Attiré par l'aimant ?", meaning: ["oui", "non"], show: "word", lang: "fr",
  entries: [
    words(0, "clou, agrafe, ciseaux, marteau, ressort, scie, hache, tournevis, enclume, rail, fer, fer à cheval, fil de fer, limaille de fer, hameçon, lame de patin, chaîne de vélo, coffre-fort, boulet de canon, locomotive"),
    words(1, "bois, papier, plastique, verre, caoutchouc, tissu, coton, carton, cuir, pomme, chaussette, tuque, mitaine, gomme, feuille, craie, savon, coquillage, diamant, éponge"),
  ],
};

// ---------------------------------------------------------------- English

/** Twenty first words, each under its own picture and under its neighbour's. */
const IMAGE_MOT: ListRule = {
  key: "image-mot", subject: "anglais", level: 0, title: "Le mot va avec l'image ?", meaning: ["oui", "non"], show: "image", lang: "en",
  entries: matches("🐱 cat, 🐶 dog, 🐟 fish, 🐦 bird, 🐮 cow, 🐷 pig, 🦆 duck, 🐸 frog, 🍎 apple, 🍌 banana, 🥚 egg, 🥛 milk, 🌞 sun, 🌙 moon, 🌳 tree, 🌷 flower, 🚗 car, 🚌 bus, 🎩 hat, 👟 shoe"),
};

/**
 * Left out: words that are both (chicken, fish, turkey, lamb, duck, rabbit), drinks (milk, juice,
 * water), and words with another sense (orange, hot dog).
 */
const ANIMAL: ListRule = {
  key: "animal-nourriture", subject: "anglais", level: 1, title: "Animal ou nourriture ?", meaning: ["animal", "nourriture"], show: "word", lang: "en",
  entries: [
    words(0, "cat, dog, bird, horse, cow, pig, sheep, zebra, mouse, bear, lion, tiger, monkey, frog, snake, bee, wolf, fox, whale, owl"),
    words(1, "apple, banana, bread, cheese, egg, cake, rice, soup, pizza, pasta, meat, butter, honey, carrot, potato, tomato, lemon, cookie, candy, sandwich"),
  ],
};

/**
 * Twenty words with one plain translation each, right once and swapped with their neighbour's
 * once. Left out: the pots' own colours (green, pink), yes and no (the answers), and words with
 * several translations (big, nice, hello).
 */
const TRADUCTION: ListRule = {
  key: "traduction", subject: "anglais", level: 1, title: "Le mot et sa traduction vont ensemble ?", meaning: ["oui", "non"], show: "pair", lang: "en",
  entries: translations("black noir, white blanc, red rouge, blue bleu, mother mère, father père, sister sœur, brother frère, boy garçon, girl fille, sun soleil, moon lune, day jour, night nuit, hand main, foot pied, hot chaud, cold froid, door porte, window fenêtre"),
};

// ---------------------------------------------------------------- French

/**
 * Only nouns that begin with a consonant (no "l'"). Left out: nouns with two genders by their
 * sense (livre, tour, manche, vase) or by the place or the habit (sandwich, bus, trampoline, job),
 * and pictures that could be called by a noun of the other gender (a hen that is also "le poulet").
 */
const LE_LA: ListRule = {
  key: "le-la", subject: "francais", level: 0, title: "Le ou la ?", meaning: ["le", "la"], show: "image", lang: "fr",
  entries: [
    pictures(0, "🐱 chat, 🐶 chien, 🐰 lapin, 🐟 poisson, 🐴 cheval, 🐷 cochon, 🐑 mouton, 🦁 lion, 🐵 singe, 🦆 canard, 🌞 soleil, ⚽ ballon, 🚲 vélo, 🚂 train, 🚢 bateau, 🚚 camion, 🎂 gâteau, 🍞 pain, 🧀 fromage, 🎩 chapeau"),
    pictures(1, "🐮 vache, 🍐 poire, 🐭 souris, 🐸 grenouille, 🐢 tortue, 🐋 baleine, 🦒 girafe, 🐜 fourmi, 🦄 licorne, 🌙 lune, 🌷 fleur, 🍎 pomme, 🍌 banane, 🍓 fraise, 🥕 carotte, 🏠 maison, 🚪 porte, 🔑 clé, 🎸 guitare, 🚀 fusée"),
  ],
};

/**
 * Verbs are infinitives that are never a noun; nouns are never a form of a verb. Left out: rire,
 * dîner, devoir, pouvoir, manger, lancer, marcher (a fault at basketball) and the like, and nouns
 * such as porte, marche, danse, neige, livre, lit. Most of the nouns end like an infinitive, so the ending says nothing.
 */
const NOM_VERBE: ListRule = {
  key: "nom-verbe", subject: "francais", level: 1, title: "Nom ou verbe ?", meaning: ["nom", "verbe"], show: "word", lang: "fr",
  entries: [
    words(0, "cahier, panier, pompier, fermier, soulier, collier, hiver, plaisir, miroir, tiroir, frère, lumière, rivière, arbre, maison, jardin, oiseau, chanson, soleil, château"),
    words(1, "chanter, sauter, dessiner, jouer, nager, fermer, donner, chercher, trouver, écouter, regarder, courir, finir, choisir, grandir, ouvrir, vendre, attendre, répondre, écrire"),
  ],
};

/**
 * Nouns written without their article, many with an ending that misleads (musée, squelette, peau,
 * photo). Left out: what "le ou la" leaves out, and the nouns that begin with a vowel and change
 * gender in everyday speech (avion, autobus, escalier, hôpital, orage, argent, arbre).
 */
const GENRE: ListRule = {
  key: "masculin-feminin", subject: "francais", level: 1, title: "Masculin ou féminin ?", meaning: ["masculin", "féminin"], show: "word", lang: "fr",
  entries: [
    words(0, "fromage, nuage, village, garage, musée, trophée, problème, téléphone, squelette, silence, bonheur, poisson, camion, crayon, vélo, fleuve, oiseau, éléphant, océan, monde"),
    words(1, "plage, cage, image, souris, fourmi, dent, main, mer, fleur, peau, eau, forêt, nuit, maison, leçon, chanson, photo, école, étoile, idée"),
  ],
};

/**
 * The rules that come from lists (docs/SLIME_GAME_DESIGN.md, "Premières règles"), by subject and
 * in the order lessons play them at each level. The first meaning is the lime pot's: it is the
 * first thing the question names, and "oui" when the question is answered by yes or no.
 */
export const LISTS: readonly ListRule[] = [VIVANT, FLOTTE, MAMMIFERE, SOLIDE, AIMANT, IMAGE_MOT, ANIMAL, TRADUCTION, LE_LA, NOM_VERBE, GENRE];

/** The rules of one subject, or of one subject at one level, in the order lessons play them. */
export const listsFor = (subject: ListSubject, level?: ListLevel): ListRule[] => LISTS.filter((rule) => rule.subject === subject && (level === undefined || rule.level === level));

/** One rule by its key. */
export const listRule = (key: string): ListRule | undefined => LISTS.find((rule) => rule.key === key);

/** A placard in plain words, for the page's state, the parent's page and tests: "🐱 chat", "black = noir". */
export function listText(rule: Pick<ListRule, "show">, entry: ListEntry): string {
  if (rule.show === "pair") return `${entry.word} = ${entry.second ?? ""}`;
  return rule.show === "image" ? `${entry.emoji ?? ""} ${entry.word}` : entry.word;
}

/** Every picture the lists use, once each, in the order it first comes: the page's trial board shows them all. */
export function listPictures(rules: readonly ListRule[] = LISTS): string[] {
  const seen = new Set<string>();
  for (const rule of rules) for (const side of rule.entries) for (const entry of side) if (entry.emoji) seen.add(entry.emoji);
  return [...seen];
}
