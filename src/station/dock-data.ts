/**
 * The dock (vues 3D, lots V3D-C1 to C5): the station's view of Core's Pipeline and Coding Team.
 *
 * The data is Core's work-cockpit projection, `dock` block (AgentX V3D-A1,
 * `GET /owner/work/data/dock`, same origin as `/station`): exact counts, the tasks whose next
 * action waits for a human (already ranked by Core), the executors and the heavy-work convoys.
 * Nothing here sorts by status or decides what waits: Core's `nextAction` does. A reading that does
 * not fit the contract is refused whole; nothing absent is shown healthy.
 */
import type { ScreenCard } from "./satellite-screen";

export type DockAction = {
  code: string; actor: string; attention: boolean; rank: number; tone: string;
  label: string | null; detail: string | null; action: string | null; reference: string | null; lastEvidenceAt: string | null;
};
export type DockTask = {
  pipelineId: string; title: string | null; status: string; epic: string; priority: number | null;
  attempts: number; startedAt: string | null; nextAction: DockAction;
};
export type DockConvoy = { id: string; title: string | null; phase: string; requestCount: number; actor: string | null; code: string | null; detail: string | null };
export type DockExecutor = { id: string; label: string; capacity: number; enabled: boolean; acceptNewWork: boolean };
export type DockCounts = { queued: number; in_progress: number; review: number; blocked: number; done: number };
export type Dock = {
  observedAt: string;
  counts: DockCounts;
  piles: { epic: string; count: number }[];
  waitingCount: number;
  waiting: DockTask[];
  archived: number;
  running: DockTask[];
  delivered: { count: number; recent: { pipelineId: string; title: string | null; at: string | null }[] };
  heavyWork: { observedAt: string | null; total: number; active: number; actionRequired: number; uncertain: number; live: { id: string; title: string | null; phase: string }[]; convoys: DockConvoy[] } | null;
  executors: { checkedAt: string | null; executors: DockExecutor[] } | null;
  /** Made up (`?demo=1`): every view of it says DÉMO. */
  demo: boolean;
};

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const words = (value: unknown, length: number): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, length) : null);
const instant = (value: unknown): string | null => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null);

function parseAction(value: unknown): DockAction | null {
  if (!record(value) || typeof value.code !== "string" || typeof value.actor !== "string" || typeof value.attention !== "boolean") return null;
  if (typeof value.rank !== "number" || !Number.isFinite(value.rank)) return null;
  // Only a Core path is followed from the station ("Ouvrir dans Core"), never another site.
  const reference = typeof value.reference === "string" && /^\/[\w\-./?=&%]*$/.test(value.reference) && !value.reference.startsWith("//") ? value.reference : null;
  return {
    code: value.code.slice(0, 60), actor: value.actor.slice(0, 30), attention: value.attention, rank: value.rank,
    tone: typeof value.tone === "string" ? value.tone.slice(0, 20) : "", label: words(value.label, 160), detail: words(value.detail, 400),
    action: words(value.action, 300), reference, lastEvidenceAt: instant(value.lastEvidenceAt),
  };
}
function parseTask(value: unknown): DockTask | null {
  if (!record(value) || typeof value.pipelineId !== "string" || !/^[\w-]{1,24}$/.test(value.pipelineId) || typeof value.status !== "string") return null;
  const nextAction = parseAction(value.nextAction);
  if (!nextAction) return null;
  return {
    pipelineId: value.pipelineId, title: words(value.title, 160), status: value.status, epic: words(value.epic, 80) ?? "",
    priority: typeof value.priority === "number" && Number.isFinite(value.priority) ? value.priority : null,
    attempts: count(value.attempts) ? value.attempts : 0, startedAt: instant(value.startedAt), nextAction,
  };
}
function parseList<T>(value: unknown, parse: (row: unknown) => T | null, limit: number): T[] | null {
  if (!Array.isArray(value)) return null;
  const rows: T[] = [];
  for (const row of value.slice(0, limit)) {
    const parsed = parse(row);
    if (!parsed) return null;
    rows.push(parsed);
  }
  return rows;
}
/** The heavy-work part is optional in the contract: Core sends null when it cannot read its queue. */
function parseHeavy(value: unknown): Dock["heavyWork"] | undefined {
  if (value === null) return null;
  if (!record(value) || !record(value.summary) || !Array.isArray(value.convoys) || !Array.isArray(value.live)) return undefined;
  const summary = value.summary;
  const counts = record(summary.counts) ? summary.counts : {};
  const convoys = parseList(value.convoys, (row): DockConvoy | null => {
    if (!record(row) || typeof row.id !== "string" || typeof row.phase !== "string" || !count(row.requestCount) || row.requestCount < 1) return null;
    return { id: row.id.slice(0, 80), title: words(row.title, 120), phase: row.phase.slice(0, 30), requestCount: row.requestCount,
      actor: typeof row.actor === "string" ? row.actor.slice(0, 30) : null, code: typeof row.code === "string" ? row.code.slice(0, 60) : null, detail: words(row.detail, 300) };
  }, 16);
  const live = parseList(value.live, (row) => (record(row) && typeof row.id === "string" && typeof row.phase === "string"
    ? { id: row.id.slice(0, 80), title: words(row.title, 120), phase: row.phase.slice(0, 30) } : null), 16);
  if (!convoys || !live) return undefined;
  return {
    observedAt: instant(value.observedAt), total: count(summary.total) ? summary.total : 0, active: count(summary.active) ? summary.active : 0,
    actionRequired: count(counts.action_required) ? counts.action_required : 0, uncertain: count(counts.uncertain) ? counts.uncertain : 0, live, convoys,
  };
}
function parseExecutors(value: unknown): Dock["executors"] | undefined {
  if (value === null) return null;
  if (!record(value)) return undefined;
  const executors = parseList(value.executors, (row): DockExecutor | null => (record(row) && typeof row.id === "string"
    ? { id: row.id.slice(0, 60), label: words(row.label, 40) ?? row.id.slice(0, 40), capacity: count(row.capacity) ? Math.min(row.capacity, 6) : 1,
      enabled: row.enabled === true, acceptNewWork: row.acceptNewWork === true }
    : null), 8);
  return executors ? { checkedAt: instant(value.checkedAt), executors } : undefined;
}

/**
 * Core's dock projection: the bare block, its route's answer (`{ state: "read", … }`) or the whole
 * `/owner/work/data` answer (`{ dock }`). Null when it is refused or Core says it could not read it.
 */
export function parseDock(value: unknown): Dock | null {
  let data = value;
  if (record(data) && record(data.dock)) data = data.dock;
  if (!record(data) || ("state" in data && data.state !== "read")) return null;
  const observedAt = instant(data.observedAt);
  const counts = data.counts;
  if (!observedAt || !record(counts)) return null;
  for (const key of ["queued", "in_progress", "review", "blocked", "done"]) if (!count(counts[key])) return null;
  const piles = parseList(data.piles, (row) => (record(row) && typeof row.epic === "string" && count(row.count) ? { epic: row.epic.slice(0, 80), count: row.count } : null), 64);
  const waiting = parseList(data.waiting, parseTask, 48);
  const running = parseList(data.running, parseTask, 16);
  const delivered = record(data.delivered) ? data.delivered : null;
  const recent = delivered && parseList(delivered.recent, (row) => (record(row) && typeof row.pipelineId === "string"
    ? { pipelineId: row.pipelineId.slice(0, 24), title: words(row.title, 160), at: instant(row.at) } : null), 12);
  const heavyWork = parseHeavy(data.heavyWork ?? null);
  const executors = parseExecutors(data.executors ?? null);
  if (!piles || !waiting || !running || !delivered || !recent || !count(delivered.count) || !count(data.waitingCount) || !count(data.archived)) return null;
  if (heavyWork === undefined || executors === undefined || data.waitingCount < waiting.length) return null;
  // The sas holds what waits for a human, and only that (rule 2 of the dossier): a row that does not
  // is a contract breach, not something to filter quietly.
  if (waiting.some((task) => !(task.nextAction.attention && task.nextAction.actor === "human"))) return null;
  return {
    observedAt, counts: { queued: counts.queued as number, in_progress: counts.in_progress as number, review: counts.review as number, blocked: counts.blocked as number, done: counts.done as number },
    piles, waitingCount: data.waitingCount, waiting, archived: data.archived, running,
    delivered: { count: delivered.count, recent }, heavyWork, executors, demo: data.demo === true,
  };
}

export type DockStatus = "none" | "available" | "stale" | "unavailable";
/** Last arrived wins, an older reading is refused, and a silent source turns stale (grey) after 25 s. */
export function createDockLiveState(staleAfterMs = 25_000) {
  let last: Dock | null = null;
  let receivedAt = 0;
  let enabled = false;
  return {
    set(value: unknown, nowMs = Date.now()): boolean {
      enabled = true;
      if (value === null) return true; // Silent: keep the last reading, it turns grey with its date.
      const next = parseDock(value);
      if (!next) return false;
      if (last && Date.parse(next.observedAt) < Date.parse(last.observedAt)) return false;
      last = next;
      receivedAt = nowMs;
      return true;
    },
    view(nowMs = Date.now()): { status: DockStatus; dock: Dock | null } {
      if (!enabled) return { status: "none", dock: null };
      if (!last) return { status: "unavailable", dock: null };
      return { status: nowMs - receivedAt > staleAfterMs ? "stale" : "available", dock: last };
    },
  };
}

/** What a container in the sas is, without colour: a shape and place, a glyph or pattern, a word. */
export type DockTone = "review" | "blocked" | "attention";
export function dockTone(task: DockTask): DockTone {
  if (task.nextAction.tone === "blocked" || task.status === "blocked") return "blocked";
  if (task.nextAction.tone === "review" || task.status === "review") return "review";
  return "attention";
}
export const DOCK_LOOK: Readonly<Record<DockTone | "running" | "queued" | "archived" | "stale", { colour: string; word: string; glyph: string; pattern: string }>> = {
  review: { colour: "#ffb13b", word: "Revoir", glyph: "loupe", pattern: "plein" },
  blocked: { colour: "#ff5468", word: "Bloquée", glyph: "main", pattern: "hachures" },
  attention: { colour: "#ffd27a", word: "Examiner", glyph: "point d'exclamation", pattern: "cadre" },
  running: { colour: "#cfe6ff", word: "En cours", glyph: "", pattern: "au bras" },
  queued: { colour: "#6f86a8", word: "En file", glyph: "nombre", pattern: "pile" },
  archived: { colour: "#8e98ad", word: "De côté", glyph: "", pattern: "pile à l'écart" },
  stale: { colour: "#7a8294", word: "Données de", glyph: "", pattern: "tout gris, avec l'heure" },
};
/** The ribbon's verb for one decision (three words: verb, object, age). */
export function dockVerb(task: DockTask): string {
  const tone = dockTone(task);
  if (tone === "blocked") return "Débloquer";
  if (tone === "review") return "Revoir";
  if (task.nextAction.code.startsWith("intake")) return "Trier";
  return "Vérifier";
}
/** An age in a few letters: "12 min", "3 h", "11 j". */
export function ageWords(iso: string | null, nowMs: number): string {
  if (!iso) return "âge inconnu";
  const minutes = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / 1440)} j`;
}
/** A clock time in Québec's way of writing it: "14 h 05". */
export function clockTime(iso: string): string {
  const at = new Date(iso);
  return `${at.getHours()} h ${String(at.getMinutes()).padStart(2, "0")}`;
}
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
function dayWords(iso: string): string {
  const at = new Date(iso);
  return `${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

/** The ribbon of action: at most seven decisions, in Core's order (the sas's order). */
export type RibbonEntry = { id: string; verb: string; object: string; age: string; tone: DockTone; reference: string | null; text: string };
export function dockRibbon(dock: Dock | null, nowMs: number, limit = 7): RibbonEntry[] {
  if (!dock) return [];
  return dock.waiting.slice(0, limit).map((task) => {
    const verb = dockVerb(task);
    const age = ageWords(task.nextAction.lastEvidenceAt, nowMs);
    return { id: `dock:task:${task.pipelineId}`, verb, object: task.pipelineId, age, tone: dockTone(task), reference: task.nextAction.reference, text: `${verb} ${task.pipelineId} · ${age}` };
  });
}

/**
 * Who is at work: the executor arms, each holding what runs (in order) or folded. Core's `running` is
 * every task in progress, whoever has it: an arm only takes one whose worker was heard recently
 * (`observe_progress`). The others are said to run, never by whom (`unattributed`).
 */
const heard = (task: DockTask): boolean => task.nextAction.code === "observe_progress";
export function unattributed(dock: Dock): DockTask[] {
  const held = new Set(armLoads(dock).map((load) => load.task?.pipelineId));
  return dock.running.filter((task) => !held.has(task.pipelineId));
}
export function armLoads(dock: Dock): { executor: DockExecutor; task: DockTask | null }[] {
  const executors = dock.executors?.executors ?? [];
  const running = dock.running.filter(heard);
  const arms: { executor: DockExecutor; task: DockTask | null }[] = [];
  for (const executor of executors) {
    for (let slot = 0; slot < Math.max(1, executor.capacity); slot += 1) arms.push({ executor, task: running.shift() ?? null });
  }
  return arms;
}

/** "d'UGAlien", "de devX". */
function of(label: string): string { return /^[aeiouyh]/i.test(label) ? `d'${label}` : `de ${label}`; }

/**
 * An arm's fiche. 24 December, live test: "an arm, it says it is at rest, but I understand nothing more;
 * I don't even know what the arm is". Its card repeated the dock's counts. It now says what it stands
 * for (AgentX docs/CODING_AUTONOMY.md: a queued task runs only once authorized, one at a time per
 * executor, and the loop ends at the human review), then what it is doing.
 */
export function armCard(id: string, dock: Dock, status: DockStatus, nowMs: number): ScreenCard | null {
  const load = armLoads(dock).find(({ executor }, index) => armId(executor, index) === id);
  if (!load) return null;
  const { executor, task } = load;
  const state = task ? `Au travail sur la tâche ${task.pipelineId}` : !executor.enabled ? "Désactivé"
    : !executor.acceptNewWork ? "Au repos · ne prend plus de tâches" : "Au repos · rien à faire pour l'instant";
  const { queued } = dock.counts;
  return {
    title: `L'agent de code ${of(executor.label)}`,
    status: `${dock.demo ? "Démo · " : ""}${status === "stale" ? `À ${clockTime(dock.observedAt)} : ` : ""}${state}`,
    colour: status === "stale" ? DOCK_LOOK.stale.colour : task ? DOCK_LOOK.running.colour : "#9fb0cc",
    lines: [
      `Ce bras, c'est une IA locale qui programme sur ${executor.label}`,
      ...(task
        ? [...cardLines(`Il tient : ${task.title ?? "(sans titre)"}`, 50, 1), task.startedAt ? `Commencée il y a ${ageWords(task.startedAt, nowMs)}` : ""]
        : ["Quand il travaille, il se lève et tient sa tâche"]),
      queued ? `${queued} en file : il en prend une si tu l'autorises` : "Aucune tâche en file",
      "Son travail fini va au sas, pour ta révision",
      "Il ne fusionne et ne déploie jamais rien",
    ].filter(Boolean).slice(0, 6),
  };
}
/**
 * A pile's fiche. Same live test: « MCP Inbox » said nothing of what it holds. In Core it is the name
 * a task gets when whoever adds it gives no epic (pipelineTaskService), so the card says that.
 */
export function pileCard(epic: string, count: number, dock: Dock, status: DockStatus): ScreenCard {
  const others = epic === "Autres" && !dock.piles.some((pile) => pile.epic === epic);
  return {
    title: epic || "Sans épopée",
    status: `${dock.demo ? "Démo · " : ""}${status === "stale" ? `À ${clockTime(dock.observedAt)} : ` : ""}${count} tâche${count > 1 ? "s" : ""} en file`,
    colour: status === "stale" ? DOCK_LOOK.stale.colour : "#cfe0ff",
    lines: [
      "Une pile : les tâches de code d'un même projet",
      epic === "MCP Inbox" ? "Celle-ci : tâches déposées sans projet précisé" : others ? "Celle-ci : les plus petits projets, réunis" : "",
      `${count} des ${dock.counts.queued} tâches en file`,
      "L'agent de code en prend une si tu l'autorises",
      count <= 5 ? "Une boîte par tâche" : "Plus la pile est haute, plus il y en a",
    ].filter(Boolean),
  };
}
export function archivesCard(dock: Dock, status: DockStatus): ScreenCard {
  return {
    title: "Mises de côté", status: `${dock.demo ? "Démo · " : ""}${dock.archived} tâche${dock.archived > 1 ? "s" : ""}`, colour: status === "stale" ? DOCK_LOOK.stale.colour : DOCK_LOOK.archived.colour,
    lines: ["Pas terminées : en révision ou bloquées dans Core", "Aucune n'attend ton geste : rien à faire ici", "Aucun lien avec la pile voisine", "Les terminées sont les étoiles, au-dessus"],
  };
}
export function deliveredCard(dock: Dock, status: DockStatus, nowMs: number): ScreenCard {
  return {
    title: "Les livrées", status: `${dock.demo ? "Démo · " : ""}${dock.delivered.count} tâche${dock.delivered.count > 1 ? "s" : ""} terminée${dock.delivered.count > 1 ? "s" : ""}`, colour: status === "stale" ? DOCK_LOOK.stale.colour : "#dfe8ff",
    lines: ["Chaque étoile est une tâche terminée", "Celle qui clignote : livrée il y a moins de 10 min", ...dock.delivered.recent.slice(0, 3).map((row) => cardLines(`${row.pipelineId} · ${row.title ?? "(sans titre)"}${row.at ? ` · ${ageWords(row.at, nowMs)}` : ""}`, 50, 1)[0])],
  };
}
export function armId(executor: DockExecutor, index: number): string { return `dock:arm:${executor.id}:${index}`; }

/**
 * The one sentence a screen reader hears (at most once a minute): "4 décisions t'attendent. L'agent
 * de code d'UGAlien est au repos. 235 tâches en file."
 */
export function dockSummary(dock: Dock | null, status: DockStatus): string {
  if (!dock) return status === "none" ? "Le quai n'a pas de données : ouvre la station depuis Core ou en démo." : "Le quai n'a reçu aucune donnée de Core.";
  const parts: string[] = [];
  if (dock.demo) parts.push("Démo, données fictives.");
  if (status === "stale") parts.push(`Données de ${clockTime(dock.observedAt)}, plus mises à jour.`);
  const waiting = dock.waitingCount;
  parts.push(waiting === 0 ? "Aucune décision ne t'attend." : `${waiting} décision${waiting > 1 ? "s" : ""} t'attend${waiting > 1 ? "ent" : ""}.`);
  const arms = armLoads(dock);
  for (const label of [...new Set(arms.map((arm) => arm.executor.label))]) {
    const mine = arms.filter((arm) => arm.executor.label === label);
    const busy = mine.filter((arm) => arm.task).length;
    parts.push(busy ? `L'agent de code ${of(label)} travaille sur ${mine.map((arm) => arm.task?.pipelineId).filter(Boolean).join(", ")}.` : `L'agent de code ${of(label)} est au repos.`);
  }
  if (!dock.executors) parts.push("Exécuteurs non lus.");
  const loose = unattributed(dock).length;
  if (loose) parts.push(loose > 1 ? `${loose} tâches en cours, sans nouvelles de qui les fait.` : "1 tâche en cours, sans nouvelles de qui la fait.");
  parts.push(`${dock.counts.queued} tâche${dock.counts.queued > 1 ? "s" : ""} en file.`);
  return parts.join(" ");
}

/** Cut a text into card lines of about `width` characters, on words. */
export function cardLines(text: string | null, width = 46, max = 3): string[] {
  if (!text) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && (line + " " + word).length > width) {
      lines.push(line);
      line = word;
      if (lines.length === max) break;
    } else line = line ? `${line} ${word}` : word;
  }
  if (lines.length < max && line) lines.push(line);
  else if (lines.length === max && line) lines[max - 1] = `${lines[max - 1].slice(0, width - 1)}…`;
  return lines;
}

/** A container's fiche: Core's own words (label, detail, action, reference), never rewritten. */
export function containerCard(task: DockTask, dock: Dock, nowMs: number, status: DockStatus = "available"): ScreenCard {
  const tone = dockTone(task);
  const evidence = task.nextAction.lastEvidenceAt;
  const lines = [
    `${DOCK_LOOK[tone].word.toUpperCase()} · ${evidence ? `preuve du ${dayWords(evidence)} (il y a ${ageWords(evidence, nowMs)})` : "sans preuve datée"} · ${task.attempts} tentative${task.attempts > 1 ? "s" : ""}`,
    ...cardLines(task.nextAction.detail, 50, 2),
    ...cardLines(task.nextAction.action ? `À faire : ${task.nextAction.action}` : null, 50, 2),
    task.nextAction.reference ? `Core : ${task.nextAction.reference}` : "Pas de lien Core",
  ];
  return {
    title: `${task.pipelineId} · ${task.title ?? "(sans titre)"}`,
    status: `${dock.demo ? "Démo · " : ""}${status === "stale" ? `À ${clockTime(dock.observedAt)} : ` : ""}${task.nextAction.label ?? task.nextAction.code}`,
    colour: status === "stale" ? DOCK_LOOK.stale.colour : DOCK_LOOK[tone].colour,
    lines: lines.slice(0, 6),
  };
}
/** Whether a convoy waits for the operator (amber) or leaves by itself (grey blue). */
export function convoyWaits(convoy: DockConvoy): boolean {
  return convoy.actor === "human" || convoy.actor === "operator" || convoy.phase === "action_required";
}
/** What waits for the operator first, then Core's order. */
export function convoysInOrder(convoys: readonly DockConvoy[]): DockConvoy[] {
  return [...convoys.filter(convoyWaits), ...convoys.filter((convoy) => !convoyWaits(convoy))];
}
// Core's next-action codes (heavyWorkQueueReadModel): a word for the label, a sentence for the card.
const CONVOY_WORDS: Readonly<Record<string, readonly [string, string]>> = {
  review_window: ["Créneau expiré", "Son heure de départ est passée. Il ne partira pas seul : revois s'il faut encore le faire."],
  review_schedule: ["Créneau invalide", "Son heure de départ est absente ou invalide : revois-la avant tout départ."],
  prepare_executor: ["À préparer", "C'est seulement une demande : il reste à préparer ce qui doit l'exécuter."],
  plan_slot: ["À planifier", "Il lui faut un créneau et un mode de départ."],
  run_in_slot: ["À lancer", "Il attend que tu le lances pendant son créneau."],
  use_native_executor: ["À lancer", "Il attend ton accord, puis son propre outil le lance."],
  await_native_admission: ["Part tout seul", "Core le lance dès que la machine est libre."],
  wait_not_before: ["Part plus tard", "Core le lance tout seul, à partir de son heure."],
  wait_slot: ["Part plus tard", "Core le lance tout seul, à son créneau."],
  observe_dispatch: ["En départ", "Le départ est noté, pas encore confirmé."],
  observe_result: ["En cours", "Il est noté en cours."],
  reconcile_original: ["À vérifier", "Son résultat est incertain : à vérifier avant d'en relancer un autre."],
};
export function convoyWord(convoy: DockConvoy): string {
  return CONVOY_WORDS[convoy.code ?? ""]?.[0] ?? (convoyWaits(convoy) ? "Attend ton geste" : "En file");
}
/** A tanker's fiche: what it is, what it holds and what happens next, in plain words. */
export function convoyCard(convoy: DockConvoy, dock: Dock, status: DockStatus = "available"): ScreenCard {
  const waits = convoyWaits(convoy);
  return {
    title: convoy.title ?? convoy.id,
    status: `${dock.demo ? "Démo · " : ""}×${convoy.requestCount} · ${convoyWord(convoy)}`,
    colour: status === "stale" ? DOCK_LOOK.stale.colour : waits ? DOCK_LOOK.review.colour : "#9fc2ff",
    lines: [
      "Un réservoir : du travail lourd pour les GPU",
      convoy.requestCount > 1 ? `Celui-ci : ${convoy.requestCount} demandes au même point` : "Celui-ci : une seule demande",
      ...cardLines(CONVOY_WORDS[convoy.code ?? ""]?.[1] ?? convoy.detail, 50, 2),
      status === "stale" ? "Lecture ancienne : Core ne répond plus" : waits ? "Orange : il attend ton geste" : "Gris : rien à faire de ton côté",
      dock.heavyWork?.observedAt ? `Lu à ${clockTime(dock.heavyWork.observedAt)}` : "",
    ].filter(Boolean).slice(0, 6),
  };
}
/** Work already sent to the GPUs: Core keeps an uncertain one here, for the operator to settle. */
export type DockLive = NonNullable<Dock["heavyWork"]>["live"][number];
export function liveWord(job: DockLive): string {
  return job.phase === "uncertain" ? "À vérifier" : job.phase === "dispatching" ? "En départ" : job.phase === "running" ? "En cours" : "État inconnu";
}
export function liveCard(job: DockLive, dock: Dock, status: DockStatus): ScreenCard {
  const uncertain = job.phase === "uncertain";
  return {
    title: job.title ?? job.id,
    status: `${dock.demo ? "Démo · " : ""}${liveWord(job)}`,
    colour: status === "stale" ? DOCK_LOOK.stale.colour : uncertain ? DOCK_LOOK.review.colour : "#ffe9b8",
    lines: [
      "Un réservoir branché : du travail lourd envoyé aux GPU",
      ...cardLines(uncertain ? "Son résultat est incertain : à vérifier avant d'en relancer un autre." : job.phase === "dispatching" ? "Le départ est noté, pas encore confirmé." : "Il est noté en cours.", 50, 2),
      status === "stale" ? "Lecture ancienne : Core ne répond plus" : uncertain ? "Orange : il attend ton geste" : "Rien à faire de ton côté",
      dock.heavyWork?.observedAt ? `Lu à ${clockTime(dock.heavyWork.observedAt)}` : "",
    ].filter(Boolean),
  };
}
export function dockCard(dock: Dock | null, status: DockStatus): ScreenCard {
  if (!dock) return { title: "Le quai · Coding Team", status: "Sans données de Core", colour: DOCK_LOOK.stale.colour, lines: [dockSummary(null, status)] };
  return {
    title: "Le quai · Coding Team",
    status: dock.demo ? "Démo · données fictives" : status === "stale" ? `Données de ${clockTime(dock.observedAt)}` : `Observé à ${clockTime(dock.observedAt)}`,
    colour: status === "available" && !dock.demo ? "#7fe0c4" : DOCK_LOOK.stale.colour,
    lines: [
      `${dock.waitingCount} au sas : elles attendent ton geste`,
      `${dock.counts.queued} en file · ${dock.counts.in_progress} en cours · ${dock.archived} de côté`,
      `${dock.delivered.count} livrées : les étoiles au-dessus`,
      dock.heavyWork ? `Travaux lourds : ${dock.heavyWork.active} actifs, ${dock.heavyWork.actionRequired + dock.heavyWork.uncertain} attendent ton geste` : "Travaux lourds : non lus",
      "Fusion, déploiement : jamais d'ici",
    ],
  };
}
