/**
 * Slime et Marmottes: what the page tells a parent, out of the headset, of the night class on this
 * device: the rules that were played, the stars that are lit, and the few placards worth going over
 * together. It is made from what the sky keeps (constellations.ts, `recap`) and from the rules
 * themselves, and it is only words: the page writes them down as they are.
 *
 * Nothing here is a mark or a rank, and no word of it is against the child: a placard that keeps
 * being missed is one "to go over together". Nothing leaves the device, and the page says so.
 *
 * Pure and import-free, like lesson.ts and constellations.ts (Node tests load it directly).
 */

/** A subject, as the page names it. */
export interface RecapSubject {
  readonly key: string;
  readonly name: string;
}

/** A rule, as far as the page has to describe it: lesson.ts's `Rule` is one. */
export interface RecapRule {
  readonly id: string;
  readonly subject: string;
  readonly title: string;
  readonly meaning: readonly [string, string];
  readonly cards: readonly [readonly { readonly key: string; readonly text: string }[], readonly { readonly key: string; readonly text: string }[]];
}

/** What the sky keeps of a rule that was played: constellations.ts's `RuleRecap` is one. */
export interface RecapPlayed {
  readonly rule: string;
  readonly lessons: number;
  readonly answered: number;
  readonly stars: number;
  readonly room: number;
  readonly review: readonly { readonly placard: string }[];
}

/** One rule that was played, in words. `review` is empty when there is nothing to go over. */
export interface RecapLine {
  readonly rule: string;
  readonly title: string;
  /** One placard of each pot, with what its pot means: what the rule looks like. */
  readonly examples: string;
  readonly played: string;
  readonly stars: string;
  readonly review: string;
}

export interface ParentRecap {
  /** True while no rule has been played on this device. */
  readonly empty: boolean;
  readonly intro: string;
  /** Rules played and stars lit, over the whole class; empty while nothing was played. */
  readonly total: string;
  /** The subjects that were played, in the class's order, each with its rules in the order lessons play them. */
  readonly groups: readonly { readonly subject: string; readonly name: string; readonly rules: readonly RecapLine[] }[];
  /** What the device keeps, and that it sends nothing. */
  readonly note: string;
}

/** What the page calls this part of itself. */
export const RECAP_TITLE = "Pour le parent";
const NOTE = "Tout reste sur cet appareil : aucun compte, aucun envoi, aucun nom.";

const counted = (count: number, one: string, many: string): string => `${count} ${count > 1 ? many : one}`;
const quoted = (text: string): string => `« ${text} »`;

/**
 * The parent's page in words. `rules` are all the rules of the class, in the order lessons play
 * them; `played` is what the sky keeps. A rule the class no longer has, or a placard a list no
 * longer has, is left out rather than named by its key.
 */
export function parentRecap(subjects: readonly RecapSubject[], rules: readonly RecapRule[], played: readonly RecapPlayed[]): ParentRecap {
  const groups = subjects.flatMap((subject) => {
    const lines = rules.flatMap((rule): RecapLine[] => {
      const kept = rule.subject === subject.key ? played.find((one) => one.rule === rule.id) : undefined;
      if (!kept) return [];
      const shown = [0, 1].flatMap((pot) => (rule.cards[pot][0] ? [`${quoted(rule.cards[pot][0].text)} : ${rule.meaning[pot]}`] : []));
      const cards = [...rule.cards[0], ...rule.cards[1]];
      const again = kept.review.flatMap((one) => {
        const card = cards.find((other) => other.key === one.placard);
        return card ? [quoted(card.text)] : [];
      });
      return [{
        rule: rule.id,
        title: rule.title,
        examples: shown.join(" · "),
        played: `${kept.lessons > 0 ? counted(kept.lessons, "leçon terminée", "leçons terminées") : "Leçon commencée"} · ${counted(kept.answered, "pancarte rangée", "pancartes rangées")}`,
        stars: `${counted(kept.stars, "étoile allumée", "étoiles allumées")} sur ${kept.room}`,
        review: again.length ? `À revoir ensemble : ${again.join(", ")}` : "",
      }];
    });
    return lines.length ? [{ subject: subject.key, name: subject.name, rules: lines }] : [];
  });
  const told = groups.reduce((sum, group) => sum + group.rules.length, 0);
  const lit = groups.reduce((sum, group) => sum + group.rules.reduce((stars, line) => stars + (played.find((one) => one.rule === line.rule)?.stars ?? 0), 0), 0);
  return {
    empty: told === 0,
    intro: told ? "Ce que la classe de la nuit a vu passer sur cet appareil." : "La classe de la nuit n’a pas encore été ouverte sur cet appareil.",
    total: told ? `${counted(told, "règle jouée", "règles jouées")} · ${counted(lit, "étoile allumée", "étoiles allumées")} dans le ciel` : "",
    groups,
    note: NOTE,
  };
}
