/**
 * `?demo=1`: a made-up dock, in the shape of Core's projection (AgentX V3D-A1), labelled DÉMO.
 * It starts from 300 made-up task rows and projects them the way Core does: the sas keeps only the
 * rows whose next action waits for a human, ranked by Core's rank. Nothing here is real.
 */
import type { Dock, DockAction, DockTask } from "./dock-data";

/** The dock as Core sends it (its heavy-work part keeps Core's summary): it goes through parseDock. */
export type DockWire = Omit<Dock, "heavyWork"> & {
  heavyWork: { observedAt: string; summary: { total: number; active: number; counts: Record<string, number> }; live: { id: string; title: string; phase: string }[]; convoys: NonNullable<Dock["heavyWork"]>["convoys"] };
};

const EPICS = ["Station", "Voix", "Mémoire", "Benchmark", "DiskX", "MCP Inbox"];
const TITLES = [
  "Identifier la cible de test manquante", "Relier le relais Telegram", "Mesurer la latence d'allumage", "Corriger le gabarit de reçu",
  "Nettoyer les doublons d'empreintes", "Documenter la file lourde", "Tester la reprise du minuteur", "Vérifier le registre des exécuteurs",
];

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function action(status: string, roll: number, at: string, id: string): DockAction {
  const reference = `/pipeline?task=${id}`;
  if (status === "review" && roll < 0.35) {
    return { code: "human_review", actor: "human", attention: true, rank: 1, tone: "review", label: "Human review required · Coding Team receipt present",
      detail: "The Coding Team delivered a receipt; its evidence needs an owner's review before anything is merged.", action: "Read the dossier, then record your decision.", reference, lastEvidenceAt: at };
  }
  if (status === "blocked" && roll < 0.3) {
    return { code: "inspect_blocker", actor: "human", attention: true, rank: 0, tone: "blocked", label: "Blocked · worker_refused",
      detail: "The worker refused the task and left a diagnosis.", action: "Inspect the blocker, then requeue or close it.", reference, lastEvidenceAt: at };
  }
  if (status === "review" || status === "blocked") {
    return { code: "qualification_archived", actor: "none", attention: false, rank: 9, tone: "attention", label: "Qualification archived", detail: null, action: null, reference, lastEvidenceAt: at };
  }
  if (status === "in_progress") return { code: "observe_progress", actor: "worker", attention: false, rank: 5, tone: "running", label: "Recent heartbeat observed", detail: null, action: null, reference, lastEvidenceAt: at };
  return { code: "wait_queue", actor: "agent", attention: false, rank: 7, tone: "queued", label: "Queued for the Coding Team", detail: null, action: null, reference, lastEvidenceAt: at };
}

/** The made-up task rows (300 by default), before projection. */
export function demoTasks(nowMs: number, total = 300): DockTask[] {
  const random = seeded(1056);
  const rows: DockTask[] = [];
  for (let index = 0; index < total; index += 1) {
    const roll = random();
    const status = roll < 0.12 ? "done" : roll < 0.13 ? "in_progress" : roll < 0.2 ? "review" : roll < 0.26 ? "blocked" : "queued";
    const id = String(1000 + index);
    const at = new Date(nowMs - Math.floor(random() * 20 * 86_400_000)).toISOString();
    rows.push({
      pipelineId: id, title: TITLES[index % TITLES.length], status, epic: EPICS[Math.floor(random() * random() * EPICS.length)],
      priority: 1 + Math.floor(random() * 3), attempts: status === "queued" ? 0 : 1 + Math.floor(random() * 2),
      startedAt: status === "in_progress" ? new Date(nowMs - 25 * 60_000).toISOString() : null, nextAction: action(status, random(), at, id),
    });
  }
  return rows;
}

/** Project made-up rows as Core's dock does (same rule, same order). */
export function projectDemo(rows: DockTask[], nowMs: number): DockWire {
  const counts = { queued: 0, in_progress: 0, review: 0, blocked: 0, done: 0 };
  const piles = new Map<string, number>();
  for (const row of rows) {
    if (row.status in counts) counts[row.status as keyof typeof counts] += 1;
    if (row.status === "queued") piles.set(row.epic, (piles.get(row.epic) ?? 0) + 1);
  }
  const open = rows.filter((row) => row.status !== "done");
  const waits = (row: DockTask) => row.nextAction.attention && row.nextAction.actor === "human";
  const waiting = open.filter(waits).sort((a, b) => a.nextAction.rank - b.nextAction.rank || (a.priority ?? 9) - (b.priority ?? 9) || a.pipelineId.localeCompare(b.pipelineId));
  const observedAt = new Date(nowMs).toISOString();
  return {
    observedAt, counts,
    piles: [...piles].map(([epic, count]) => ({ epic, count })).sort((a, b) => b.count - a.count || a.epic.localeCompare(b.epic)),
    waitingCount: waiting.length, waiting: waiting.slice(0, 48),
    archived: open.filter((row) => ["review", "blocked"].includes(row.status) && !waits(row)).length,
    running: open.filter((row) => row.status === "in_progress"),
    delivered: { count: counts.done, recent: rows.filter((row) => row.status === "done").slice(-12).reverse().map((row, index) => ({ pipelineId: row.pipelineId, title: row.title, at: new Date(nowMs - index * 3_600_000 - 60_000).toISOString() })) },
    heavyWork: {
      observedAt, summary: { total: 249, active: 235, counts: { automatic_queue: 223, action_required: 11, running: 1 } },
      live: [{ id: "demo-render", title: "Rendu ArtX · démo", phase: "running" }],
      convoys: [
        // The shape of the real queue on 24 December: one long convoy that leaves by itself, small ones that wait.
        { id: "demo-lot", title: "Profiler · lot de mesures", phase: "automatic_queue", requestCount: 223, actor: "core", code: "await_native_admission", detail: "Admitted in order; one request at a time per GPU." },
        { id: "demo-operator", title: "Chargement de modèle", phase: "action_required", requestCount: 3, actor: "operator", code: "review_window", detail: "Waits for the operator's window." },
        { id: "demo-compare", title: "Comparaison de voix", phase: "action_required", requestCount: 3, actor: "operator", code: "plan_slot", detail: "Plan a slot." },
        { id: "demo-judge", title: "Essai de juge local", phase: "action_required", requestCount: 4, actor: "operator", code: "review_window", detail: "Waits for the operator's window." },
        { id: "demo-photos", title: "Tri des photos", phase: "action_required", requestCount: 1, actor: "operator", code: "run_in_slot", detail: "Waits for you." },
      ],
    },
    executors: { checkedAt: observedAt, executors: [{ id: "ugalien-opencode", label: "UGAlien", capacity: 1, enabled: true, acceptNewWork: true }] },
    demo: true,
  };
}

export function demoDock(nowMs: number, total = 300): DockWire {
  return projectDemo(demoTasks(nowMs, total), nowMs);
}
