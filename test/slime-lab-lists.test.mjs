// Slime et Marmottes: the lists of the night class (sciences, English, French). What a test can
// hold: how many placards, how they are shared between the two pots, that none comes twice, that
// they fit on a placard, that a picture is one emoji, and that the words left out on purpose stay
// out. Whether a duck floats is for a person to read over: docs/SLIME_LISTS_REVIEW.md.
// No browser, no headset.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { REVIEW_NOTES, REVIEW_PATH, reviewBoard } from "../scripts/slime-lists-review.mjs";
import { LISTS, LIST_LINE, LIST_LINES, LIST_SUBJECTS, listLines, listPictures, listRule, listText, listsFor } from "../src/slime-lab/lists.ts";

const all = (rule) => [...rule.entries[0], ...rule.entries[1]];
const rule = (key) => {
  const found = listRule(key);
  assert.ok(found, `the rule ${key} exists`);
  return found;
};
const wordsOf = (key, side) => rule(key).entries[side].map((entry) => entry.word);
/** Every text a placard writes: its word, and the second word of a pair. */
const written = (entry) => [entry.word, entry.second].filter((text) => text !== undefined);

test("the design's rules are all there, by subject and by level", () => {
  // docs/SLIME_GAME_DESIGN.md, "Premières règles".
  const table = Object.fromEntries(LIST_SUBJECTS.map((subject) => [subject.key, [0, 1].map((level) => listsFor(subject.key, level).map((one) => one.key))]));
  assert.deepEqual(table, {
    sciences: [["vivant", "flotte"], ["mammifere-oiseau", "solide-liquide", "aimant"]],
    anglais: [["image-mot"], ["animal-nourriture", "traduction"]],
    francais: [["le-la"], ["nom-verbe", "masculin-feminin"]],
  });
  assert.equal(LISTS.length, 11, "eleven rules from lists");
  assert.deepEqual(LIST_SUBJECTS.flatMap((subject) => listsFor(subject.key)), [...LISTS], "the lists are in the subjects' order");
  const keys = LISTS.map((one) => one.key);
  assert.equal(new Set(keys).size, keys.length, "no two rules share a key");
  for (const one of LISTS) {
    assert.match(one.key, /^[a-z]+(-[a-z]+)*$/, `${one.key}: a plain key`);
    assert.ok(one.level === 0 || one.level === 1, `${one.key} has its level`);
    assert.ok(["image", "word", "pair"].includes(one.show) && ["fr", "en"].includes(one.lang), `${one.key} says what it shows, and in which language`);
    assert.ok(one.title.endsWith(" ?") && one.title.length <= 40, `${one.key} asks a short question: ${one.title}`);
    assert.equal(one.meaning.length, 2);
    assert.notEqual(one.meaning[0], one.meaning[1]);
    // A pot's sign is short (placard.ts cuts it in two at a space beyond nine letters).
    for (const meaning of one.meaning) assert.ok(meaning.length > 0 && meaning.split(" ").every((part) => part.length <= 10), `${one.key}: "${meaning}" fits a pot's sign`);
    assert.equal(listRule(one.key), one);
  }
  assert.equal(listRule("pair-impair"), undefined, "maths is not a list");
  // The small ones, who may not read yet, always get a picture; English is the only other language.
  for (const one of LISTS) {
    if (one.level === 0) assert.equal(one.show, "image", `${one.key}: a picture for five to seven`);
    assert.equal(one.lang, one.subject === "anglais" ? "en" : "fr", one.key);
  }
  // A question answered by yes or no gives yes to the lime pot.
  for (const one of LISTS) if (one.meaning.includes("oui")) assert.deepEqual(one.meaning, ["oui", "non"], one.key);
});

test("forty placards a rule, half for each pot, none twice", () => {
  for (const one of LISTS) {
    assert.deepEqual(one.entries.map((side) => side.length), [20, 20], `${one.key}: twenty placards for each pot`);
    one.entries.forEach((side, answer) => side.forEach((entry) => assert.equal(entry.answer, answer, `${one.key}, ${entry.key}: on the side of its answer`)));
    const keys = all(one).map((entry) => entry.key);
    assert.equal(new Set(keys).size, keys.length, `${one.key}: no key twice`);
    const texts = all(one).map((entry) => listText(one, entry));
    assert.equal(new Set(texts).size, texts.length, `${one.key}: no placard twice`);
    for (const entry of all(one)) {
      // What the sky and the parent's page will know it by (constellations.ts takes up to 64 letters).
      assert.ok(entry.key.length > 0 && entry.key.length <= 64 && entry.key === entry.key.trim(), `${one.key}: "${entry.key}" is a plain key`);
    }
    // Outside the yes-or-no rules a word belongs to one pot, and a picture too.
    if (!one.meaning.includes("oui")) {
      const words = all(one).map((entry) => entry.word);
      assert.equal(new Set(words).size, words.length, `${one.key}: no word twice`);
      const pictures = all(one).flatMap((entry) => entry.emoji ?? []);
      assert.equal(new Set(pictures).size, pictures.length, `${one.key}: no picture twice`);
    }
  }
  assert.equal(LISTS.reduce((sum, one) => sum + all(one).length, 0), 440);
});

test("every word fits on a placard read from the far side of the class", () => {
  assert.deepEqual([LIST_LINE, LIST_LINES], [10, 2]);
  assert.deepEqual(listLines("chat"), ["chat"]);
  assert.deepEqual(listLines("hirondelle"), ["hirondelle"], "ten letters stay on one line");
  assert.deepEqual(listLines("chauve-souris"), ["chauve-", "souris"], "cut after the hyphen, which stays");
  assert.deepEqual(listLines("melon d'eau"), ["melon", "d'eau"], "cut at the space, which goes");
  assert.deepEqual(listLines("limaille de fer"), ["limaille", "de fer"], "at the space nearest the middle");
  assert.deepEqual(listLines("réfrigérateur"), ["réfrigérateur"], "a long word with nowhere to cut is left whole, and the test below refuses it");
  let longest = "";
  for (const one of LISTS) {
    for (const entry of all(one)) {
      for (const text of written(entry)) {
        const label = `${one.key}: "${text}"`;
        const lines = listLines(text);
        assert.ok(lines.length <= LIST_LINES && lines.every((line) => line.length > 0 && line.length <= LIST_LINE), `${label} takes ${JSON.stringify(lines)}`);
        if (lines.some((line) => line.length > longest.length)) longest = lines.reduce((one, other) => (other.length > one.length ? other : one), longest);
        // Small letters only, with their accents: no capital, no figure, no sign but a hyphen or an apostrophe inside a word.
        assert.match(text, /^\p{Ll}+(?:[ '-]\p{Ll}+)*$/u, `${label} is written in small letters`);
        assert.equal(text, text.normalize("NFC"), `${label}: accents written the one way`);
      }
      if (one.lang === "en") assert.match(entry.word, /^[a-z]+$/, `${one.key}: "${entry.word}" is a plain English word`);
      // A word under a picture, or above another word, is one word of one line or a few short ones.
      if (one.show === "pair") for (const text of written(entry)) assert.deepEqual(listLines(text), [text], `${one.key}: "${text}" holds on its line of the pair`);
    }
  }
  assert.equal(longest.length, LIST_LINE, `the longest line is a full one: ${longest}`);
});

test("a picture is one emoji, that a headset of 2023 can draw", () => {
  // Added to Unicode in 2021 or later (Emoji 14 and up): left out until seen in the headset.
  const late = (code) =>
    [[0x1f6dc, 0x1f6df], [0x1f7f0, 0x1f7f0], [0x1f979, 0x1f979], [0x1f9cc, 0x1f9cc], [0x1fa75, 0x1fa77], [0x1fa7b, 0x1fa7c], [0x1fa87, 0x1fa8f], [0x1faa9, 0x1faaf], [0x1fab7, 0x1fabf], [0x1fac3, 0x1facf], [0x1fad7, 0x1faff]]
      .some(([from, to]) => code >= from && code <= to);
  for (const one of LISTS) {
    for (const entry of all(one)) {
      const label = `${one.key}, ${entry.key}`;
      assert.equal(entry.emoji !== undefined, one.show === "image", `${label}: a picture on image placards, and only there`);
      assert.equal(entry.second !== undefined, one.show === "pair", `${label}: a second word on pairs, and only there`);
      if (entry.emoji === undefined) continue;
      const points = [...entry.emoji];
      // One code point that is drawn in colour by itself: no joined sequence, no skin tone, no
      // variation selector that a canvas may or may not honour.
      assert.equal(points.length, 1, `${label}: ${entry.emoji} is one sign (${points.map((point) => point.codePointAt(0).toString(16))})`);
      assert.match(entry.emoji, /^\p{Emoji_Presentation}$/u, `${label}: ${entry.emoji} is drawn as a picture by default`);
      assert.ok(!late(points[0].codePointAt(0)), `${label}: ${entry.emoji} is not a recent emoji`);
      assert.equal([...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(entry.emoji)].length, 1);
    }
  }
  // Whatever the rule, a picture is always called the same: the cat is "chat" everywhere.
  for (const lang of ["fr", "en"]) {
    const names = new Map();
    for (const one of LISTS.filter((each) => each.lang === lang && each.show === "image")) {
      for (const entry of all(one)) {
        const name = entry.truth ?? entry.word;
        assert.equal(names.get(entry.emoji) ?? name, name, `${entry.emoji} has one name in ${lang}`);
        names.set(entry.emoji, name);
      }
    }
  }
  // The trial board shows each picture once.
  const pictures = listPictures();
  assert.equal(new Set(pictures).size, pictures.length);
  assert.deepEqual(new Set(pictures), new Set(LISTS.flatMap((one) => all(one).flatMap((entry) => entry.emoji ?? []))));
  assert.ok(pictures.length > 80, `${pictures.length} pictures to look at in the headset`);
  assert.deepEqual(listPictures([rule("nom-verbe")]), []);
});

test("a placard in plain words", () => {
  assert.equal(listText(rule("vivant"), rule("vivant").entries[0][0]), "🐱 chat");
  assert.equal(listText(rule("nom-verbe"), rule("nom-verbe").entries[1][0]), "chanter");
  assert.equal(listText(rule("traduction"), rule("traduction").entries[1][0]), "black = blanc");
  assert.equal(listText(rule("image-mot"), rule("image-mot").entries[1][0]), "🐶 cat");
});

test("two things that go together, or not: neither says the answer by itself", () => {
  for (const key of ["image-mot", "traduction"]) {
    const one = rule(key);
    const [yes, no] = one.entries;
    // Each word is shown once for each pot.
    assert.deepEqual(no.map((entry) => entry.word), yes.map((entry) => entry.word), `${key}: the same words on both sides`);
    assert.equal(new Set(yes.map((entry) => entry.word)).size, 20, `${key}: twenty words`);
    const shown = (entry) => (one.show === "pair" ? entry.second : entry.emoji);
    // What is shown with it (a picture, a translation) comes once for each pot too.
    assert.deepEqual([...no.map(shown)].sort(), [...yes.map(shown)].sort(), `${key}: the same pictures or translations on both sides`);
    assert.equal(new Set(yes.map(shown)).size, 20);
    yes.forEach((entry, index) => {
      assert.equal(entry.truth, undefined, `${key}, ${entry.key}: what is right needs no correction`);
      const wrong = no[index];
      assert.notEqual(shown(wrong), shown(entry), `${key}, ${wrong.key}: it does not go together`);
      // The wrong placard borrows from the word's neighbour, and says what would have been right.
      const lent = yes[index ^ 1];
      assert.equal(shown(wrong), shown(lent), `${key}, ${wrong.key}: borrowed from its neighbour`);
      assert.equal(wrong.truth, one.show === "pair" ? entry.second : lent.word, `${key}, ${wrong.key}: what would have been right`);
    });
    assert.deepEqual(yes.map((entry) => entry.key), yes.map((entry) => `${entry.word}=${one.show === "pair" ? entry.second : entry.word}`));
    assert.deepEqual(no.map((entry) => entry.key), no.map((entry, index) => `${entry.word}=${one.show === "pair" ? entry.second : yes[index ^ 1].word}`));
  }
  // The translation of an English word is French, and is not the same word.
  for (const entry of all(rule("traduction"))) assert.notEqual(entry.word, entry.second);
});

test("a placard never says an answer", () => {
  // The names of the pots, in both languages, and yes and no.
  const answers = new Set(["vert", "verte", "rose", "lime", "magenta", "green", "pink", "oui", "non", "yes", "no", "vrai", "faux", "true", "false"]);
  for (const one of LISTS) {
    const meanings = new Set(one.meaning.flatMap((meaning) => meaning.split(" ")));
    for (const entry of all(one)) {
      for (const text of written(entry)) {
        for (const part of text.split(/[ '-]/)) {
          assert.ok(!answers.has(part), `${one.key}: "${text}" names a pot or an answer`);
          assert.ok(!meanings.has(part), `${one.key}: "${text}" says what a pot means`);
        }
      }
    }
  }
});

test("sciences: what can be argued over stays out", () => {
  const none = (key, banned, why) => {
    const words = new Set(all(rule(key)).map((entry) => entry.word));
    for (const word of banned) assert.ok(!words.has(word), `${key}: "${word}" is out (${why})`);
  };
  none("vivant", ["pomme", "fruit", "carotte", "œuf", "graine", "noix", "bûche", "bois", "feuille", "fleur", "tulipe", "sapin", "champignon", "plume", "coquillage", "os"], "was alive, or part of something alive, or known picked and cut");
  none("vivant", ["feu", "nuage", "soleil", "rivière", "vent", "eau", "volcan", "peluche", "poupée", "toutou"], "moves or looks alive without living");
  none("flotte", ["bol", "tasse", "verre", "bouteille", "canette", "casserole", "seau", "assiette", "pâte à modeler", "coquillage", "noix de coco", "citrouille"], "floats or sinks by its shape or what it holds");
  none("flotte", ["œuf", "orange", "citron", "carotte", "tomate", "banane", "poire", "savon", "éponge", "papier", "pain", "maïs soufflé", "crayon", "auto", "poisson", "trombone", "aiguille", "cuillère", "vélo", "melon d'eau", "fleur"], "not the same every time");
  none("mammifere-oiseau", ["poisson", "requin", "grenouille", "tortue", "serpent", "lézard", "crocodile", "dinosaure", "abeille", "papillon", "fourmi", "araignée", "escargot", "crabe", "pieuvre", "kiwi", "cardinal", "huard", "ornithorynque"], "neither, or a name with two senses");
  none("solide-liquide", ["sable", "farine", "sucre", "sel", "riz", "miel", "ketchup", "yogourt", "dentifrice", "gelée", "beurre", "fromage", "colle", "peinture", "savon", "crème", "pâte"], "pours, or is thick or soft");
  none("solide-liquide", ["neige", "glaçon", "chocolat", "glace", "verre", "café", "thé", "tisane", "bouillon", "air", "vapeur", "fumée", "nuage", "feu", "bois", "lave"], "melts, is a gas, or has two senses");
  none("aimant", ["clé", "pièce", "monnaie", "cuillère", "fourchette", "couteau", "canette", "casserole", "cloche", "bague", "bijou", "médaille", "cadenas", "chaîne", "vélo", "auto", "frigo", "pelle", "vis", "boulon", "écrou", "ancre", "épée", "armure"], "made of one metal or another");
  none("aimant", ["aluminium", "cuivre", "or", "argent", "acier", "nickel", "plomb", "laiton", "bronze", "métal", "aimant", "boussole", "sable", "roche", "caillou", "brique", "trombone", "punaise", "aiguille", "lime", "plume", "bougie", "corde", "laine"], "a metal that is not plainly iron, a magnet, what may hold iron, or a word with a second sense in metal");
  none("animal-nourriture", ["chicken", "fish", "turkey", "lamb", "duck", "rabbit", "crab", "shrimp", "salmon", "tuna", "milk", "juice", "water", "orange", "nut"], "both, a drink, or a word with two senses");
  // Where a thing is in two rules of sciences, it is the same thing: nothing both floats and sinks.
  const floats = new Set(wordsOf("flotte", 0));
  for (const word of wordsOf("flotte", 1)) assert.ok(!floats.has(word));
  // The mammals and birds are not on the other list under another spelling: every bird named is in the design's sense a bird.
  assert.ok(wordsOf("mammifere-oiseau", 0).includes("chauve-souris") && wordsOf("mammifere-oiseau", 1).includes("pingouin"), "the ones that make the rule worth asking");
});

test("French: a noun's gender is never a matter of sense, place or habit", () => {
  // Two genders by the sense.
  const twoSenses = ["livre", "tour", "manche", "poêle", "vase", "moule", "page", "poste", "mode", "voile", "mousse", "somme", "pendule", "mémoire", "crêpe", "chèvre", "vapeur", "trompette", "radio", "critique", "garde", "guide", "orange", "rose", "merci", "espace", "physique"];
  // Two genders by the place or the habit (Quebec and France, spoken and written), and the ones people hesitate over.
  const twoHabits = ["sandwich", "bus", "job", "gang", "trampoline", "toast", "moustiquaire", "pétale", "tentacule", "parapluie", "légume", "avion", "autobus", "escalier", "hôpital", "hôtel", "ascenseur", "orteil", "oreiller", "orage", "argent", "éclair", "incendie", "habit", "érable", "après-midi", "horloge", "arbre", "élève", "enfant", "artiste", "camarade"];
  // A picture that a noun of the other gender names as well: the hen that is also "le poulet".
  assert.ok(!all(rule("le-la")).some((entry) => ["poule", "poulet", "coq"].includes(entry.word)));
  for (const key of ["le-la", "masculin-feminin"]) {
    const words = new Set(all(rule(key)).map((entry) => entry.word));
    for (const word of [...twoSenses, ...twoHabits]) assert.ok(!words.has(word), `${key}: "${word}" is out`);
  }
  // "Le ou la": never "l'". No noun that begins with a vowel or an h.
  for (const entry of all(rule("le-la"))) assert.match(entry.word, /^[bcdfgjklmnpqrstvwxz]/, `le-la: "${entry.word}" begins with a consonant`);
  // A noun that is in both rules has one gender.
  const gender = new Map(all(rule("le-la")).map((entry) => [entry.word, entry.answer]));
  let shared = 0;
  for (const entry of all(rule("masculin-feminin"))) {
    if (!gender.has(entry.word)) continue;
    shared++;
    assert.equal(entry.answer, gender.get(entry.word), `"${entry.word}" has the same gender in both rules`);
  }
  assert.ok(shared >= 4, "and some are: what the small ones learnt comes back");
  // "Masculin ou féminin" is worth asking: the ending does not say it, nor the first letter.
  const [masculine, feminine] = rule("masculin-feminin").entries.map((side) => side.map((entry) => entry.word));
  for (const ending of ["age", "ée", "on", "o", "eur", "eau", "e"]) {
    assert.ok(masculine.some((word) => word.endsWith(ending)) && feminine.some((word) => word.endsWith(ending)), `nouns in -${ending} on both sides`);
  }
  const vowel = (word) => /^[aeiouéèêàâîôûœh]/.test(word);
  assert.ok(masculine.filter(vowel).length >= 3 && feminine.filter(vowel).length >= 3, "nouns that begin with a vowel on both sides");
});

test("French: a noun is never a verb, and a verb never a noun", () => {
  const [nouns, verbs] = rule("nom-verbe").entries.map((side) => side.map((entry) => entry.word));
  // Infinitives that are nouns too.
  const both = ["rire", "sourire", "dîner", "souper", "déjeuner", "goûter", "pouvoir", "devoir", "savoir", "vouloir", "être", "avoir", "manger", "boire", "parler", "penser", "coucher", "lever", "toucher", "lancer", "tomber", "sortir", "aller", "dire", "lire", "vivre", "souvenir", "baiser", "marcher", "ranger", "boucher", "pêcher", "cocher", "clocher", "conseiller", "rocher", "plancher", "dormir", "repentir", "loisir", "plaisir"];
  for (const verb of verbs) {
    assert.match(verb, /(er|ir|re)$/, `"${verb}" is an infinitive`);
    assert.ok(!both.includes(verb), `"${verb}" is also a noun`);
  }
  // Nouns that are a form of a verb: il porte, je bois, il neige.
  const forms = ["porte", "marche", "danse", "ferme", "montre", "place", "joue", "lit", "bois", "neige", "nuit", "livre", "table", "étoile", "bouche", "botte", "été", "souris", "rue", "classe", "chambre", "cuisine", "soupe", "farine", "fraise", "pomme", "carotte", "sucre", "beurre", "zèbre", "terre", "dessert", "lampe", "route", "image", "voiture", "fenêtre", "peigne", "brosse", "scie", "colle", "gomme", "règle", "plume", "glace", "plante", "pêche", "rêve", "fête", "pince", "balance", "lance", "pompe", "rame", "masque", "casque", "ceinture", "poivre", "huile", "tartine", "grille", "chiffre", "nombre", "phrase", "figure", "forme", "cercle", "cube", "boule", "ancre", "vis", "cours", "sens", "voyage", "rire", "devoir", "pouvoir", "souvenir", "dîner", "goûter"];
  for (const noun of nouns) assert.ok(!forms.includes(noun), `"${noun}" is also a form of a verb`);
  // And none is a form of a verb of this very list: "ferme" beside "fermer", "danse" beside "danser".
  for (const verb of verbs) {
    const stem = verb.replace(/(er|ir|re)$/, "");
    for (const form of [stem, `${stem}e`, `${stem}es`, `${stem}ent`, `${stem}s`, `${stem}t`, `${stem}is`, `${stem}it`, `${stem}u`, `${stem}é`]) assert.ok(!nouns.includes(form), `"${form}" is a form of ${verb}`);
  }
  // The ending says nothing: most nouns end as an infinitive does.
  const like = nouns.filter((noun) => /(er|ir|re)$/.test(noun));
  assert.ok(like.length >= 12, `${like.length} nouns end like an infinitive: ${like.join(", ")}`);
  assert.ok(nouns.some((noun) => noun.endsWith("er")) && nouns.some((noun) => noun.endsWith("ir")) && nouns.some((noun) => noun.endsWith("re")));
});

test("the review board says what the lists say", () => {
  const board = reviewBoard();
  const kept = readFileSync(REVIEW_PATH, "utf8").replaceAll("\r\n", "\n");
  assert.equal(kept, board, "docs/SLIME_LISTS_REVIEW.md is out of date: run node scripts/slime-lists-review.mjs");
  for (const one of LISTS) {
    assert.ok(REVIEW_NOTES[one.key]?.length > 40, `${one.key}: the board says what was left out`);
    assert.ok(board.includes(`### ${one.title}`) && board.includes(`\`${one.key}\``), `${one.key} is on the board`);
    // Every placard is on the board, under its rule.
    const section = board.slice(board.indexOf(`Clé \`${one.key}\``)).split("\n### ")[0];
    for (const entry of all(one)) {
      const text = one.show === "pair" ? `${entry.word} = ${entry.second}` : `${entry.emoji ? `${entry.emoji} ` : ""}${listLines(entry.word).join(" / ")}`;
      assert.ok(section.includes(`| ${text} |`), `${one.key}: "${text}" is on the board`);
    }
    assert.equal(section.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| Vert") && !line.startsWith("| ---")).length, 20, `${one.key}: twenty rows`);
  }
  assert.deepEqual(Object.keys(REVIEW_NOTES).sort(), LISTS.map((one) => one.key).sort(), "a note for every rule, and for no other");
});
