// Slime et Marmottes: the review board of the night class's lists.
//
// The lists of sciences, English and French (src/slime-lab/lists.ts) are content a person has to
// read over: is every placard right, beyond argument, and within reach of its age? This writes them
// all out as tables, by subject and by rule, in docs/SLIME_LISTS_REVIEW.md. The board is made from
// the data and never edited by hand: correct the list, then run
//
//   node scripts/slime-lists-review.mjs
//
// test/slime-lab-lists.test.mjs fails when the board and the lists have drifted apart.

import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LISTS, LIST_LINE, LIST_SUBJECTS, listLines } from "../src/slime-lab/lists.ts";

export const REVIEW_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "docs", "SLIME_LISTS_REVIEW.md");

const AGES = ["5 à 7 ans", "8 à 10 ans"];
const SHOWS = { image: "une image et son mot", word: "un mot seul", pair: "deux mots, l'un sous l'autre" };

/** What was left out of each rule on purpose, and what to look at first when reading it over. */
export const REVIEW_NOTES = {
  "vivant": "Écarté exprès : ce qui a été vivant et qu'on a cueilli, coupé ou pondu (fruit, bûche, œuf, graine, champignon de l'épicerie, fleur coupée, sapin de Noël) ; ce qui bouge sans vivre (feu, nuage, rivière, soleil à visage) ; les jouets en forme d'animal. À regarder : le bébé côté vivant, le robot côté non vivant.",
  "flotte": "Écarté exprès : ce qui flotte ou coule selon sa forme ou ce qu'il contient (bol, tasse, bouteille, canette, papier d'aluminium, coquillage, demi-noix de coco, citrouille évidée) ; ce qui flotte puis s'imbibe (papier, pain, maïs soufflé, éponge) ; ce qui est fait tantôt d'une matière, tantôt d'une autre (cuillère) ; ce qui change d'une fois à l'autre (œuf, orange, carotte, tomate, savon, tranche de melon, vélo à gros pneus). Le bateau reste : il est fait pour flotter. À essayer dans une bassine avant de valider : aubergine, concombre, arachide dans sa coque, laitue, poivron et champignon côté flotte ; patate et raisins côté coule.",
  "mammifere-oiseau": "Écarté exprès : tout animal qui n'est ni l'un ni l'autre (poissons, grenouilles, reptiles, insectes) et les noms qui désignent aussi autre chose (kiwi, cardinal, huard). À regarder : chauve-souris, baleine, dauphin et phoque côté mammifère ; pingouin et autruche côté oiseau.",
  "solide-liquide": "Écarté exprès : ce qui se verse sans être liquide (sable, farine, sucre, sel) ; ce qui est épais ou mou au point de se discuter (miel, ketchup, yogourt, dentifrice, beurre) ; ce qui fond dans la main (glaçon, neige, chocolat, crème glacée) ; les gaz ; les mots à deux sens (verre, glace, café, thé, tisane, bouillon : la boisson, ou les feuilles et le cube).",
  "aimant": "Côté oui : seulement des objets toujours en fer ou en acier, plusieurs par leur nom même. Côté non : seulement des choses qui ne sont pas du tout en métal. Écarté exprès : tous les autres métaux et ce qui est fait tantôt d'un métal, tantôt d'un autre (clé, pièce, cuillère, canette, casserole, cloche, bijoux, vis, boulon, ancre) ; ce qu'un jeu fabrique en n'importe quoi (épée, armure) ; l'aimant lui-même ; le sable, la roche et la brique (certains contiennent du fer) ; les mots qui ont un second sens en métal (trombone, punaise, aiguille, plume, bougie, corde, laine). À confirmer : aucun métal côté non, donc la règle ne dit pas encore qu'un métal peut ne pas être attiré ; « agrafe » plutôt que « broche ».",
  "image-mot": "Vingt premiers mots. Chaque mot est montré une fois sous sa propre image (oui) et une fois sous l'image de son voisin (non) : ni le mot ni l'image ne donne la réponse à lui seul.",
  "animal-nourriture": "Écarté exprès : les mots qui sont les deux (chicken, fish, turkey, lamb, duck, rabbit), les boissons (milk, juice, water) et les mots qui ont un autre sens (orange, hot dog).",
  "traduction": "Vingt mots qui n'ont qu'une traduction simple, justes une fois et échangés une fois avec leur voisin. Écarté exprès : les couleurs des pots (green, pink), yes et no (ce sont les réponses), les mots à plusieurs traductions (big, nice, hello).",
  "le-la": "Seulement des noms qui commencent par une consonne (pas de « l' »). Écarté exprès : les noms à deux genres selon le sens (livre, tour, manche, vase) ou selon l'usage et la région (sandwich, bus, trampoline, job) ; les images qu'on peut nommer par un nom de l'autre genre (la poule, qui est aussi « le poulet »).",
  "nom-verbe": "Les verbes sont des infinitifs qui ne sont jamais un nom ; les noms ne sont jamais une forme de verbe. Écarté exprès : rire, dîner, devoir, pouvoir, manger, lancer, marcher (une faute au basket) et leurs pareils ; des noms comme porte, marche, danse, neige, livre, lit. La plupart des noms finissent comme un infinitif (cahier, plaisir, miroir, frère) : la terminaison ne dit rien.",
  "masculin-feminin": "Noms écrits sans article, plusieurs avec une terminaison trompeuse (musée, trophée, squelette, peau, photo). Écarté exprès : ce que « le ou la » écarte, et les noms qui commencent par une voyelle et changent de genre dans la langue de tous les jours (avion, autobus, escalier, hôpital, orage, argent, arbre). À confirmer : trois masculins à voyelle initiale restent (oiseau, éléphant, océan), pour que la première lettre ne donne pas la réponse.",
};

const lines = (text) => listLines(text).join(" / ");
const cell = (rule, entry) => {
  if (rule.show === "pair") return `${lines(entry.word)} = ${lines(entry.second)}`;
  return rule.show === "image" ? `${entry.emoji} ${lines(entry.word)}` : lines(entry.word);
};
/** For a placard that claims what is not so: what would have been right. */
const right = (rule, entry) => (rule.show === "pair" ? `${entry.word} = ${entry.truth}` : `${entry.emoji} ${entry.truth}`);

/** The whole board, as Markdown. */
export function reviewBoard() {
  const out = [];
  const placards = LISTS.reduce((sum, rule) => sum + rule.entries[0].length + rule.entries[1].length, 0);
  out.push("# Slime et Marmottes — planche de relecture des listes", "");
  out.push("> Fichier produit par `node scripts/slime-lists-review.mjs` depuis `src/slime-lab/lists.ts`.");
  out.push("> Ne pas le corriger à la main : corriger la liste, relancer le script. Un test échoue si les deux divergent.", "");
  out.push(`Les ${LISTS.length} règles du mode Learning qui viennent de listes (sciences, anglais, français), soit ${placards} pancartes. Les maths sont fabriquées par le code et ne sont pas ici.`, "");
  out.push("**À relire par Yanik.** Chaque pancarte doit être juste, sans discussion possible, et à la portée de l'âge. Les tests vérifient la forme (nombre, équilibre, doublons, longueur, émojis, mots interdits) ; ils ne savent pas si un canard flotte.", "");
  out.push("Comment lire :", "");
  out.push("- **Vert** est le pot lime, à gauche ; **Rose** est le pot magenta, à droite. La colonne dit la couleur qui est la bonne réponse.");
  out.push(`- Une barre « / » montre où un mot de plus de ${LIST_LINE} lettres est coupé en deux lignes sur la pancarte.`);
  out.push("- Dans les règles « vont ensemble, oui ou non », la troisième colonne dit ce qui aurait été juste.");
  out.push("- La clé entre accents graves est le nom de la règle dans le code.", "");
  out.push("## Trois points laissés à Yanik", "");
  out.push("Pas encore tranchés. Les listes sont jouables telles quelles ; chacun est repris sous sa règle.", "");
  out.push("1. **Flotte ou coule ?** Rien n'a été mis dans une bassine : la règle repose sur ce qu'on sait. À essayer avant de valider : aubergine, concombre, arachide dans sa coque, laitue, poivron et champignon côté flotte ; patate et raisins côté coule.");
  out.push("2. **Attiré par l'aimant ?** le mot « agrafe » plutôt que « broche », qu'on dit plus souvent ici ; et aucun métal côté non, donc la règle ne dit pas encore qu'un métal peut ne pas être attiré.");
  out.push("3. **Masculin ou féminin ?** Trois masculins à voyelle initiale restent (oiseau, éléphant, océan), pour que la première lettre ne donne pas la réponse ; ceux qui changent de genre dans la langue de tous les jours sont écartés.", "");
  out.push("## Sommaire", "");
  out.push("| Matière | Règle | Âge | Sur la pancarte | Vert | Rose | Pancartes |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const subject of LIST_SUBJECTS) {
    for (const rule of LISTS.filter((one) => one.subject === subject.key)) {
      out.push(`| ${subject.name} | ${rule.title} | ${AGES[rule.level]} | ${SHOWS[rule.show]} | ${rule.meaning[0]} | ${rule.meaning[1]} | ${rule.entries[0].length} + ${rule.entries[1].length} |`);
    }
  }
  out.push("");
  for (const subject of LIST_SUBJECTS) {
    out.push(`## ${subject.name}`, "");
    for (const rule of LISTS.filter((one) => one.subject === subject.key)) {
      const [green, pink] = rule.entries;
      out.push(`### ${rule.title} — ${AGES[rule.level]}`, "");
      out.push(`Clé \`${rule.key}\` · ${SHOWS[rule.show]}${rule.lang === "en" ? " · mots en anglais" : ""} · ${green.length} + ${pink.length} pancartes`, "");
      out.push(REVIEW_NOTES[rule.key] ?? "", "");
      const claims = pink.some((entry) => entry.truth !== undefined);
      out.push(`| Vert : ${rule.meaning[0]} | Rose : ${rule.meaning[1]} |${claims ? " Ce qui serait juste |" : ""}`, `| --- | --- |${claims ? " --- |" : ""}`);
      for (let row = 0; row < Math.max(green.length, pink.length); row++) {
        const left = green[row] ? cell(rule, green[row]) : "";
        const second = pink[row] ? cell(rule, pink[row]) : "";
        out.push(`| ${left} | ${second} |${claims ? ` ${pink[row]?.truth !== undefined ? right(rule, pink[row]) : ""} |` : ""}`);
      }
      out.push("");
    }
  }
  return `${out.join("\n")}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(REVIEW_PATH, reviewBoard(), "utf8");
  console.log(`wrote ${path.relative(process.cwd(), REVIEW_PATH)}`);
}
