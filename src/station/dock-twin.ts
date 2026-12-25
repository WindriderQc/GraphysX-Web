/**
 * The dock's DOM twin (V3D-C2): everything a pinch reaches, a key reaches too, and a screen reader
 * hears it. A real list of buttons (Tab, Shift+Tab), one per object of the dock; Enter opens its
 * fiche, Escape closes it or goes back; the arrows turn, + and − zoom; R goes to the ribbon of
 * action, ? to the help. Every key goes through `window.graphysxStation`, never around it.
 *
 * The summary sentence is announced at most once a minute. Every state carries a shape or glyph
 * and a word besides its colour (the legend table). Reduced motion follows the system preference
 * and can be switched here.
 */
import { DOCK_LOOK, dockRibbon, dockSummary, type Dock, type DockStatus } from "./dock-data";
import type { DockTarget } from "./dock-model";
import type { ScreenCard } from "./satellite-screen";

const SUMMARY_EVERY_MS = 60_000;

export interface DockTwinApi {
  openDockItem(id: string): boolean;
  focusDockItem(id: string | null): boolean;
  closeSatellite(): void;
  back(): boolean;
  orbit(yaw: number, pitch: number): void;
  zoom(factor: number): void;
  help(): boolean;
  focusRibbon(): boolean;
  setReducedMotion(on: boolean): boolean;
}

export interface DockTwin {
  root: HTMLElement;
  render(dock: Dock | null, status: DockStatus, targets: DockTarget[], nowMs: number): void;
  /** The house on the Earth, when it has something to say: its one line, and its objects by category (never a title). */
  renderHouse(summary: string | null, targets: { id: string; name: string }[]): void;
  /** Show a fiche as text, with its link into Core when it has one. Null hides it. */
  showCard(card: ScreenCard | null, reference?: string | null): void;
  focusRibbon(): boolean;
  summary(): { text: string; announcedAt: number; buttons: number; ribbon: number };
}

const css = `
#dock-twin { position: fixed; top: 12px; right: 12px; width: min(340px, 42vw); max-height: calc(100vh - 220px); overflow: auto;
  padding: 12px 14px; border: 1px solid #34446a; border-radius: 14px; background: rgba(6, 12, 28, 0.9); color: #e8eeff;
  font: 14px/1.35 system-ui, "Segoe UI", sans-serif; text-align: left; }
#dock-twin h2 { margin: 0 0 6px; font-size: 13px; letter-spacing: 0.1em; text-transform: uppercase; color: #9fb4ff; }
#dock-twin h3 { margin: 10px 0 4px; font-size: 12px; color: #9fb0cc; font-weight: 600; }
#dock-summary { margin: 0 0 6px; }
#dock-twin ol, #dock-twin ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
#dock-twin button.dock-item { width: 100%; min-height: 34px; display: flex; gap: 8px; align-items: center; text-align: left; padding: 4px 8px;
  border: 1px solid #2c3a5c; border-radius: 8px; background: #0d1830; color: inherit; font: inherit; cursor: pointer; }
#dock-twin button.dock-item:focus-visible { outline: 4px solid #ffffff; outline-offset: 1px; box-shadow: 0 0 0 7px #1b6cff; }
#dock-twin .glyph { flex: none; width: 22px; height: 22px; border-radius: 4px; display: inline-grid; place-items: center; font-weight: 800; color: #140c02; }
#dock-twin .tone-blocked { background: repeating-linear-gradient(135deg, #ff5468 0 5px, #b8263a 5px 9px); color: #fff; }
#dock-twin .tone-review { background: #ffb13b; }
#dock-twin .tone-attention { background: #ffd27a; }
#dock-twin .tone-other { background: #6f86a8; color: #fff; }
#dock-card { margin-top: 8px; padding: 8px 10px; border-radius: 10px; border: 2px solid currentColor; background: #050a18; }
#dock-card[hidden] { display: none; }
#dock-card h4 { margin: 0; font-size: 15px; color: #fff; }
#dock-card p { margin: 3px 0; color: #d6def2; }
#dock-card a { display: inline-block; margin-top: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid #7fa6ff; color: #fff; text-decoration: none; }
#dock-card a:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
#dock-twin details { margin-top: 8px; color: #b9c4de; }
#dock-twin table { border-collapse: collapse; font-size: 12px; width: 100%; }
#dock-twin th, #dock-twin td { border-bottom: 1px solid #22304e; padding: 2px 4px; text-align: left; }
#dock-twin label { display: flex; gap: 6px; align-items: center; margin-top: 8px; font-size: 13px; }
#dock-twin .keys { font-size: 12px; color: #8e9bbb; margin: 6px 0 0; }
@media (max-width: 720px) { #dock-twin { width: auto; left: 12px; max-height: 40vh; } }
`;

const GLYPH: Record<string, string> = { blocked: "✋", review: "🔍", attention: "!" };

export function createDockTwin(api: DockTwinApi, options: { reducedMotion: boolean }): DockTwin {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  const root = document.createElement("aside");
  root.id = "dock-twin";
  root.setAttribute("aria-label", "Le quai : Pipeline et Coding Team");
  root.innerHTML = `
    <h2>Le quai</h2>
    <p id="dock-summary" role="status" aria-live="polite" aria-atomic="true"></p>
    <section id="dock-card" role="region" aria-live="polite" aria-label="Fiche" hidden tabindex="-1"></section>
    <h3 id="dock-ribbon-title">Ruban d'action</h3>
    <ol id="dock-ribbon" aria-labelledby="dock-ribbon-title"></ol>
    <h3 id="dock-objects-title">Objets du quai</h3>
    <ul id="dock-objects" aria-labelledby="dock-objects-title"></ul>
    <section id="house-twin" aria-label="La maison" hidden>
      <h3 id="house-title">La maison</h3>
      <p id="house-summary"></p>
      <ul id="house-objects" aria-labelledby="house-title"></ul>
    </section>
    <label><input type="checkbox" id="dock-reduced"> Mouvement réduit</label>
    <p class="keys">Tab : objet suivant · Entrée : ouvrir · Échap : fermer, retour · flèches : tourner · + − : zoomer · R : ruban · ? : aide</p>
    <details><summary>Lire sans la couleur</summary>
      <table><thead><tr><th>État</th><th>Forme, place</th><th>Glyphe, motif</th><th>Mot</th></tr></thead><tbody></tbody></table>
    </details>`;
  document.body.append(root);
  const summaryNode = root.querySelector("#dock-summary") as HTMLElement;
  const ribbonNode = root.querySelector("#dock-ribbon") as HTMLElement;
  const objectsNode = root.querySelector("#dock-objects") as HTMLElement;
  const cardNode = root.querySelector("#dock-card") as HTMLElement;
  const reduced = root.querySelector("#dock-reduced") as HTMLInputElement;
  const legend = root.querySelector("tbody") as HTMLElement;
  const rows: [string, string, keyof typeof DOCK_LOOK][] = [
    ["Attend ta revue", "Seul dans le sas", "review"], ["Bloquée", "Seul dans le sas", "blocked"], ["À examiner", "Seul dans le sas", "attention"],
    ["En cours", "Tenu par le bras (l'agent de code)", "running"], ["En file", "Pile", "queued"], ["Sans attention", "Pile à l'écart", "archived"], ["Périmé", "Tout le quai", "stale"],
  ];
  for (const [state, place, key] of rows) {
    const row = document.createElement("tr");
    for (const text of [state, place, `${DOCK_LOOK[key].glyph || "—"}, ${DOCK_LOOK[key].pattern}`, DOCK_LOOK[key].word]) {
      const cell = document.createElement("td");
      cell.textContent = text;
      row.append(cell);
    }
    legend.append(row);
  }
  reduced.checked = options.reducedMotion;
  reduced.addEventListener("change", () => api.setReducedMotion(reduced.checked));

  const startedAt = Date.now();
  let announced = "";
  let announcedWithData = false;
  let announcedAt = -Infinity;
  let pending = "";
  let buttons = 0;
  let ribbonCount = 0;
  let objectsKey = "";
  let ribbonKey = "";

  function item(id: string, text: string, tone: string, list: HTMLElement): HTMLLIElement {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dock-item";
    button.dataset.id = id;
    const glyph = document.createElement("span");
    glyph.className = `glyph tone-${tone}`;
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = GLYPH[tone] ?? "·";
    const words = document.createElement("span");
    words.textContent = text;
    button.append(glyph, words);
    button.addEventListener("click", () => api.openDockItem(id));
    button.addEventListener("focus", () => api.focusDockItem(id));
    button.addEventListener("blur", () => api.focusDockItem(null));
    li.append(button);
    list.append(li);
    return li;
  }

  // Keys pressed on the twin's own buttons (the page's handler leaves buttons alone).
  root.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const handled = (() => {
      switch (event.key) {
        case "Escape": if (!cardNode.hidden) { api.closeSatellite(); return true; } return api.back();
        case "ArrowLeft": api.orbit(0.12, 0); return true;
        case "ArrowRight": api.orbit(-0.12, 0); return true;
        case "ArrowUp": api.orbit(0, -0.08); return true;
        case "ArrowDown": api.orbit(0, 0.08); return true;
        case "+": case "=": api.zoom(1.15); return true;
        case "-": case "_": api.zoom(1 / 1.15); return true;
        default: return false;
      }
    })();
    if (handled) { event.preventDefault(); event.stopPropagation(); }
  });
  // R and ? anywhere on the page, except while typing.
  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (event.key === "r" || event.key === "R") { event.preventDefault(); api.focusRibbon(); }
    else if (event.key === "?") { event.preventDefault(); api.help(); }
  });

  function focusRibbon(): boolean {
    const first = ribbonNode.querySelector("button") ?? objectsNode.querySelector("button");
    if (!first) return false;
    (first as HTMLButtonElement).focus();
    return true;
  }

  let shownCard = "";
  let houseKey = "";
  const houseNode = root.querySelector("#house-twin") as HTMLElement;
  const houseSummaryNode = root.querySelector("#house-summary") as HTMLElement;
  const houseObjects = root.querySelector("#house-objects") as HTMLElement;
  return {
    root,
    render(dock, status, targets, nowMs) {
      // The sentence: at most once a minute, the newest one waits for its turn.
      pending = dockSummary(dock, status);
      // No source yet: give Core or the demo a few seconds before saying there is nothing.
      const early = !dock && status === "none" && nowMs - startedAt < 5_000;
      // The first sentence with data replaces a "no data" one at once; after that, once a minute.
      const due = nowMs - announcedAt >= SUMMARY_EVERY_MS || (!!dock && !announcedWithData);
      if (!early && pending !== announced && due) {
        announcedWithData = !!dock;
        summaryNode.textContent = pending;
        announced = pending;
        announcedAt = nowMs;
      }
      const ribbon = dockRibbon(dock, nowMs);
      const nextRibbonKey = ribbon.map((entry) => entry.text).join("|");
      if (nextRibbonKey !== ribbonKey) {
        ribbonKey = nextRibbonKey;
        ribbonNode.replaceChildren();
        for (const entry of ribbon) item(entry.id, entry.text, entry.tone, ribbonNode);
        if (!ribbon.length) {
          const li = document.createElement("li");
          li.textContent = dock ? "Rien ne t'attend." : "Sans données.";
          ribbonNode.append(li);
        }
        ribbonCount = ribbon.length;
      }
      const order: Record<string, number> = { task: 0, arm: 1, convoy: 2, pile: 3, archives: 4, delivered: 5, dock: 6 };
      const listed = targets.filter((target) => target.kind !== "dock").sort((a, b) => order[a.kind] - order[b.kind]);
      const key = listed.map((target) => `${target.id}:${target.name}`).join("|");
      if (key === objectsKey) return;
      objectsKey = key;
      const focused = (document.activeElement as HTMLElement | null)?.dataset?.id;
      const inside = objectsNode.contains(document.activeElement);
      objectsNode.replaceChildren();
      for (const target of listed) {
        const task = target.kind === "task" ? dock?.waiting.find((row) => `dock:task:${row.pipelineId}` === target.id) : undefined;
        const tone = task ? (task.nextAction.tone === "blocked" || task.status === "blocked" ? "blocked" : task.nextAction.tone === "review" || task.status === "review" ? "review" : "attention") : "other";
        item(target.id, target.name, tone, objectsNode);
      }
      buttons = listed.length;
      // A refresh keeps the keyboard where it was.
      if (inside && focused) (objectsNode.querySelector(`button[data-id="${CSS.escape(focused)}"]`) as HTMLButtonElement | null)?.focus();
    },
    renderHouse(summary, houseTargets) {
      const key = JSON.stringify([summary, houseTargets.map((target) => [target.id, target.name])]);
      if (key === houseKey) return;
      houseKey = key;
      houseNode.hidden = summary === null;
      houseSummaryNode.textContent = summary ?? "";
      const focused = houseObjects.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined;
      houseObjects.replaceChildren();
      for (const target of houseTargets) item(target.id, target.name, "other", houseObjects);
      if (focused) (houseObjects.querySelector(`button[data-id="${CSS.escape(focused)}"]`) as HTMLButtonElement | null)?.focus();
    },
    showCard(card, reference) {
      // The same words again: nothing to redraw, and the keyboard's place on its link is kept.
      const key = JSON.stringify([card, reference ?? null]);
      if (key === shownCard) return;
      shownCard = key;
      cardNode.replaceChildren();
      cardNode.hidden = !card;
      if (!card) return;
      cardNode.style.color = card.colour;
      const title = document.createElement("h4");
      title.textContent = card.title;
      const status = document.createElement("p");
      status.textContent = card.status;
      status.style.color = card.colour;
      cardNode.append(title, status, ...card.lines.map((line) => { const p = document.createElement("p"); p.textContent = line; return p; }));
      if (reference) {
        const link = document.createElement("a");
        link.href = reference;
        link.textContent = "Ouvrir dans Core";
        link.target = "_blank";
        link.rel = "noopener";
        cardNode.append(link);
      }
    },
    focusRibbon,
    summary: () => ({ text: announced, announcedAt, buttons, ribbon: ribbonCount }),
  };
}
