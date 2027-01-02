import type { PlatformHost } from "./platform-host";
import type { AgentWorldCommand, AgentWorldEntityState as Entity } from "./agent-world-runtime";
import { advance, filled, hint, puzzles, type Board, type Position, type Direction } from "./decale-puzzle";
import { buildDecale, cellAt, center } from "./decale-scene";
import "./decale.css";

const arrows = { U: "↑", L: "←", D: "↓", R: "→" };
const keys: Record<string, Direction> = {
  ArrowUp: "U",
  ArrowLeft: "L",
  ArrowRight: "R",
  ArrowDown: "D",
  KeyW: "U",
  KeyA: "L",
  KeyS: "D",
  KeyD: "R",
};
const bestKey = (i: number) => "graphysx.decale.v1." + i;

export function mountDecale(
  root: HTMLElement,
  host: PlatformHost,
  home: () => void,
  studio: () => void,
  replay = false,
) {
  const { api } = host,
    orbit = host.orbitEnabled,
    oldTitle = document.title;
  const panel = document.createElement("main");
  panel.className = "gx-decale";
  panel.innerHTML = `
 <div class="dc-field"></div>
 <header><button data-dc-home>← Accueil</button><strong>DÉCALE <i>◆</i> COMMON ROOM</strong><button data-dc-studio>Studio ↗</button></header>
 <section class="dc-title">
 <select aria-label="Tableau" data-dc-board>${puzzles.map((p, i) => '<option value="' + i + '">' + (i + 1) + " / 10 · " + p.title + "</option>").join("")}</select>
 <div class="dc-stats"><span data-dc-filled></span><span data-dc-count></span><span data-dc-best></span></div>
 </section>
 <section class="dc-console">
 <div role="status" data-dc-status></div>
 <div class="dc-pad"><button data-dc-undo title="Annuler (Z)">↶<small>Annuler</small></button>
 <div class="dc-arrows">${Object.entries(arrows)
   .map(
     ([k, v]) =>
       '<button data-dc-key="' +
       k +
       '" aria-label="' +
       { U: "Haut", L: "Gauche", D: "Bas", R: "Droite" }[k] +
       '">' +
       v +
       "</button>",
   )
   .join("")}</div>
 <button data-dc-hint title="Indice (I)">?<small>Indice</small></button>
 <button data-dc-next hidden>Suite →</button>
 </div>
 <footer><button data-dc-reset>↻ Recommencer</button><button data-dc-help>Règles et commandes</button></footer>
 </section>
 <dialog><h2>Décale</h2><p>Guide le robot bleu et pousse une caisse à la fois sur les cercles verts. Tu ne peux pas tirer les caisses. Chaque déplacement compte pour le record.</p>
 <p>Utilise les flèches ou glisse sur le plateau. Z annule, I suggère un pas, R recommence et F active le plein écran.</p>
 <p>La salle vient de TV3D. Les dix casse-têtes sont des créations Web. Dans le Studio, déplace les groupes de pièces par pas de 5 sur X ou Z, puis teste ton tableau.</p>
 <button data-dc-close>Compris</button></dialog>`;
  root.append(panel);
  const el = <T extends HTMLElement = HTMLButtonElement>(q: string) => panel.querySelector<T>(q)!;
  const select = el<HTMLSelectElement>("[data-dc-board]"),
    dialog = el<HTMLDialogElement>("dialog");
  const field = el<HTMLElement>(".dc-field");
  const startIndex = Number(new URLSearchParams(location.search).get("board")) - 1;
  let index = puzzles[startIndex] ? startIndex : 0;
  let loading = false,
    foreign = false,
    invalid = false,
    notice = "";
  let board: Board,
    history: Position[] = [],
    anchors: Entity[] = [],
    actors: Entity[] = [],
    lamps: Entity[] = [];
  const best = new Map<number, number>();
  if (!replay)
    for (const i of puzzles.keys()) {
      try {
        const n = Number(localStorage.getItem(bestKey(i)));
        if (Number.isSafeInteger(n) && n > 0) best.set(i, n);
      } catch {
        /* Memory only. */
      }
    }
  const current = () => history[history.length - 1];
  const won = () => !invalid && filled(board, current()) === board.targets.length;
  const moves = () => history.length - 1;
  function paint() {
    const win = won();
    el("[data-dc-filled]").textContent = invalid
      ? ""
      : filled(board, current()) +
        " / " +
        board.targets.length +
        (board.targets.length === 1 ? " placée" : " placées");
    el("[data-dc-count]").textContent = invalid ? "" : moves() + " pas";
    el("[data-dc-best]").textContent = best.has(index) ? "Record " + best.get(index) : "";
    el("[data-dc-undo]").disabled = !moves() || invalid;
    el("[data-dc-hint]").hidden = win;
    el("[data-dc-hint]").disabled = invalid;
    el("[data-dc-next]").hidden = !win;
    el("[data-dc-next]").textContent = replay || index === puzzles.length - 1 ? "Rejouer" : "Suite →";
    for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-dc-key]")) b.disabled = invalid || win;
    panel.classList.toggle("dc-win", win);
    el("[data-dc-status]").textContent =
      notice ||
      (win
        ? replay
          ? "Tableau réussi !"
          : best.size === puzzles.length
            ? "Les 10 tableaux sont résolus !"
            : "Bravo ! Toutes les caisses sont en place."
        : "Pousse les caisses sur les cercles verts.");
  }
  function frame() {
    if (foreign) return;
    const aspect = host.camera.aspect;
    const reserve = innerHeight < 540 && aspect > 1.25 ? 65 : innerWidth <= 700 ? 174 : 186;
    const scale = Math.max(1.14 / aspect, innerHeight / Math.max(180, innerHeight - reserve * 1.72));
    const distance = (13.8 * scale) / Math.tan((host.camera.fov * Math.PI) / 360);
    host.frameView([0, distance, distance * 0.21], [0, 0, 0], 0);
  }
  // The Studio document supplies the board. Only move the actor groups and
  // their indicator rings. Return every edited transform on leaving play.
  function sync(restore = false) {
    if (foreign || invalid) return;
    const cells = [current().player, ...current().crates];
    const commands: AgentWorldCommand[] = [];
    actors.forEach((e, i) => {
      const position = restore ? e.position : center(cells[i], e.position[1]);
      commands.push({ op: "update", id: e.id, patch: { transform: { position } } });
    });
    if (restore || !moves()) {
      for (const anchor of anchors) {
        const position = restore ? anchor.position : center(cellAt(anchor.position), anchor.position[1]);
        commands.push({ op: "update", id: anchor.id, patch: { transform: { position } } });
      }
    }
    for (const lamp of lamps) {
      const i = actors.findIndex((e) => e.id === lamp.parentId);
      commands.push({
        op: "update",
        id: lamp.id,
        patch: { visible: restore ? lamp.visible : board.targets.includes(cells[i]) },
      });
    }
    const result = api.transaction(commands);
    if (!result.ok) throw Error(result.error);
  }
  function load(i: number) {
    if (foreign) return;
    index = i;
    notice = "";
    select.value = String(index);
    if (!replay) {
      loading = true;
      try {
        const r = api.create(buildDecale(index));
        if (!r.ok) throw Error(r.error);
      } finally {
        loading = false;
      }
      const url = new URL(location.href);
      url.searchParams.set("board", String(index + 1));
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    host.setOrbitEnabled(false);
    api.pause(true);
    const pieces = (tag: string) => api.query({ tag: "decale-" + tag });
    const robot = pieces("pilot"),
      cargo = pieces("crate");
    actors = robot.concat(cargo);
    lamps = api.query({ ids: cargo.map((c) => c.id + "-lit") });
    const cell = (e: Entity) => cellAt(e.position);
    const docks = pieces("dock"),
      walls = pieces("wall");
    anchors = docks
      .concat(walls)
      .filter((e) => center(cell(e)).some((n, axis) => axis !== 1 && n !== e.position[axis]));
    board = { targets: docks.map(cell), walls: walls.map(cell) };
    const cells = actors.map(cell),
      blocked = board.walls.concat(cells),
      fixed = board.walls.concat(board.targets);
    invalid =
      robot.length !== 1 ||
      !cargo.length ||
      cargo.length !== board.targets.length ||
      [blocked, fixed].some((s) => s.includes(-1) || new Set(s).size !== s.length);
    if (invalid) notice = "Vérifie les cases et le nombre de caisses et de cibles dans le Studio.";
    history = [{ player: cells[0], crates: cargo.map(cell) }];
    sync();
    frame();
    paint();
  }
  function move(dir: Direction) {
    if (foreign || invalid || won()) return;
    const next = advance(board, current(), dir);
    if (!next) {
      notice = "Passage bloqué.";
      paint();
      return;
    }
    history.push(next);
    notice = "";
    sync();
    if (won() && !replay && moves() < (best.get(index) ?? Infinity)) {
      best.set(index, moves());
      try {
        localStorage.setItem(bestKey(index), String(moves()));
      } catch {
        /* Memory only. */
      }
      notice = "Réussi ! Nouveau record en " + moves() + " pas.";
    }
    paint();
  }
  function back(reset = false) {
    if (foreign || invalid) return;
    history.length = reset ? 1 : Math.max(1, moves());
    notice = "";
    sync();
    paint();
  }
  function suggest() {
    if (foreign || invalid || won()) return;
    const h = hint(board, current());
    notice =
      h === "stuck"
        ? "Impasse. Annule un ou plusieurs pas."
        : h === "limit"
          ? "Recherche trop longue. Essaie un autre chemin."
          : h.first
            ? "Prochain pas " + arrows[h.first] + " · Encore " + h.steps + " pas."
            : "";
    paint();
  }
  select.onchange = () => {
    load(Number(select.value));
    select.blur();
  };
  if (replay) {
    select.hidden = el("[data-dc-home]").hidden = true;
    el("[data-dc-studio]").textContent = "← Studio";
  }
  el("[data-dc-home]").onclick = home;
  el("[data-dc-studio]").onclick = () => {
    if (foreign) return;
    if (!replay) {
      load(index);
      api.select([actors[0].id]);
    }
    studio();
  };
  el("[data-dc-undo]").onclick = () => back();
  el("[data-dc-reset]").onclick = () => back(true);
  el("[data-dc-next]").onclick = () => {
    if (replay || index === puzzles.length - 1) back(true);
    else load(index + 1);
  };
  el("[data-dc-hint]").onclick = suggest;
  el("[data-dc-help]").onclick = () => dialog.showModal();
  el("[data-dc-close]").onclick = () => dialog.close();
  for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-dc-key]"))
    b.onclick = () => move(b.dataset.dcKey as Direction);
  // Chromium can suppress the synthesized click immediately after a swipe.
  // Commit a tap once, only when it ends on its original button.
  panel.addEventListener(
    "touchend",
    (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      const touch = event.changedTouches[0];
      if (!button || !touch || !event.cancelable || event.touches.length) return;
      event.preventDefault();
      if (button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) button.click();
    },
    { passive: false },
  );
  let origin: number[] = [];
  field.onpointerdown = (e) => {
    if (e.button === 0) {
      field.setPointerCapture(e.pointerId);
      origin = [e.clientX, e.clientY];
    }
  };
  field.onpointerup = (e) => {
    if (!field.hasPointerCapture(e.pointerId)) return;
    const x = e.clientX - origin[0],
      y = e.clientY - origin[1];
    if (Math.max(Math.abs(x), Math.abs(y)) >= 15)
      move(Math.abs(x) > Math.abs(y) ? (x > 0 ? "R" : "L") : y > 0 ? "D" : "U");
  };
  const events = new AbortController(),
    opts = { signal: events.signal };
  window.addEventListener(
    "keydown",
    (e) => {
      if (foreign || dialog.open || e.altKey || e.metaKey || e.ctrlKey || e.target === select) return;
      if (keys[e.code]) {
        e.preventDefault();
        move(keys[e.code]);
      } else if (e.code === "KeyZ") back();
      else if (e.code === "KeyR") back(true);
      else if (e.code === "KeyI") suggest();
      else if (e.code === "KeyF" && !e.repeat) {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => {});
      }
    },
    opts,
  );
  window.addEventListener("resize", frame, opts);
  const off = host.world.subscribeEvents((e) => {
    if (!loading && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      panel.hidden = true;
      dialog.close();
    }
  });
  document.title = "Décale · Common Room";
  load(index);
  const state = () => ({
    id: "decale",
    ready: !foreign && !invalid,
    board: index + 1,
    phase: foreign ? "foreign" : invalid ? "invalid" : won() ? "won" : "play",
    moves: moves(),
    best: best.get(index) ?? null,
    guide: notice,
    grid: "0..24, row major from top left, right +1, down +5",
    ...board,
    ...current(),
  });
  return {
    state,
    advanceTime: state,
    dispose() {
      off();
      events.abort();
      if (replay) sync(true);
      panel.remove();
      host.setOrbitEnabled(orbit);
      document.title = oldTitle;
    },
  };
}
