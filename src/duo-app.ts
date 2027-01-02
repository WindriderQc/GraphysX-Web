import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldEntityState as Piece } from "./agent-world-runtime";
import { buildDuo, decks, startRound, validDeck } from "./duo-scene";
import "./duo.css";

const rose = `<svg aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="33" fill="none" stroke="currentColor"/><circle cx="50" cy="50" r="28" fill="none" stroke="currentColor" stroke-dasharray="1 5"/><path d="M50 3 58 42 97 50 58 58 50 97 42 58 3 50 42 42Z" fill="currentColor"/><path d="M50 9 50 50 43 43ZM91 50 50 50 57 43ZM50 91 50 50 57 57ZM9 50 50 50 43 57Z" fill="#167578"/><circle cx="50" cy="50" r="6" fill="#092f39" stroke="currentColor"/></svg>`;

export function mountDuo(
  root: HTMLElement,
  host: PlatformHost,
  home: () => void,
  studio: () => void,
  replay = false,
) {
  const { api } = host,
    orbit = host.orbitEnabled,
    oldTitle = document.title;
  const params = new URLSearchParams(location.search);
  let deck = decks.find((d) => d.id === params.get("deck")) ?? decks[0],
    duel = params.get("duel") === "1";
  let creating = false,
    foreign = false,
    preview = !replay,
    phase: "loading" | "ready" | "error" = "loading";
  let improved = false;
  let pieces: Piece[] = [],
    round = startRound([], false),
    best: number | null = null;
  const panel = document.createElement("main");
  panel.className = "gx-duo";
  panel.innerHTML = `
 <header><button data-du-home>← Accueil</button><strong>DUO <i>✦</i> DOMINUS</strong><button data-du-studio>Studio ↗</button></header>
 <section class="du-choice">
 <select aria-label="Collection" data-du-deck>${decks.map(({ id, name, pieces }) => '<option value="' + id + '">' + name + " · " + pieces.length + " paires</option>").join("")}</select>
 <button data-du-mode></button></section>
 <div class="du-cards" role="group" aria-label="Cartes"></div>
 <footer><div class="du-score"></div><div role="status"></div>
 <div class="du-actions"><button data-du-help>Règles</button><button data-du-start></button></div></footer>
 <dialog><h2>Duo · Dominus</h2><p>Retrouve deux vues du même objet. Retourne deux cartes avec la souris, le doigt ou les flèches et Entrée.</p><p>En solo, gagne en un minimum d’essais. À deux sur le même écran, une paire te donne un point et tu rejoues. Sinon, passe la main.</p><p>Les modèles viennent du catalogue ObjectLibrary. Ce jeu est une création Web. Le Studio conserve la disposition, les objets et le mode. Les essais dans le Studio ne changent pas tes records.</p><button data-du-close>Compris</button></dialog>`;
  root.append(panel);
  const el = <T extends HTMLElement = HTMLButtonElement>(q: string) => panel.querySelector<T>(q)!;
  const board = el<HTMLElement>(".du-cards"),
    select = el<HTMLSelectElement>("[data-du-deck]"),
    dialog = el<HTMLDialogElement>("dialog");
  const mode = el("[data-du-mode]"),
    launch = el("[data-du-start]");
  const buttons: HTMLButtonElement[] = [];
  const saved = () => "graphysx.duo.v1." + deck.id;
  function result() {
    const { scores, turn, done, tries, pairs, miss, open } = round.state();
    if (phase === "loading") return "Préparation des modèles…";
    if (phase === "error") return "Il faut deux exemplaires visibles de chaque modèle chargé.";
    if (preview)
      return duel
        ? "Une paire trouvée, et tu rejoues. Sinon, passe la main."
        : "Retrouve les deux vues de chaque objet après le mélange.";
    if (done) {
      if (duel)
        return scores[0] === scores[1] ? "Égalité !" : "Joueur " + (scores[0] > scores[1] ? 1 : 2) + " gagne !";
      return (
        (tries === pairs ? "Sans faute !" : "Toutes les paires sont réunies !") +
        (improved ? " Nouveau record !" : best === tries ? " Record égalé." : "")
      );
    }
    if (miss) return duel ? "Paire manquée. Passe la main." : "Deux objets différents…";
    return (
      (duel ? "Joueur " + (turn + 1) + " · " : "") + (open.length ? "Trouve l’autre vue." : "Choisis une carte.")
    );
  }
  function paint() {
    if (foreign) return;
    const { open, found, turn, pairs, tries, scores, done, miss } = round.state();
    const ready = phase === "ready";
    panel.dataset.turn = duel ? String(turn) : "solo";
    panel.classList.toggle("du-wait", !ready);
    board.hidden = !ready;
    buttons.forEach((b, i) => {
      const owner = found[i],
        matched = owner !== undefined;
      const up = preview || matched || open.includes(i);
      b.dataset.face = matched ? "matched" : up ? "up" : "back";
      b.dataset.owner = matched ? String(owner) : "";
      b.setAttribute(
        "aria-label",
        "Carte " + (i + 1) + (up ? " · " + pieces[i].label : "") + (matched ? " · trouvée" : ""),
      );
      b.setAttribute("aria-disabled", String(up || miss));
      b.querySelector("span")!.textContent = up ? pieces[i].label : String(i + 1);
      b.querySelector("b")!.textContent = matched ? (duel ? "J" + (owner + 1) : "✓") : "";
    });
    el(".du-score").textContent = !ready
      ? ""
      : duel
        ? "J1  " + scores[0] + "   ·   J2  " + scores[1]
        : pairs +
          " / " +
          pieces.length / 2 +
          " paires   ·   " +
          tries +
          (tries === 1 ? " essai" : " essais") +
          (best ? "   ·   Record " + best : "");
    el("[role=status]").textContent = result();
    mode.textContent = duel ? "Jouer en solo" : "Jouer à deux";
    mode.setAttribute("aria-pressed", String(duel));
    launch.disabled = phase === "loading";
    launch.textContent =
      phase === "error" ? "Réessayer" : preview ? "Mélanger et jouer" : done ? "Rejouer" : "Recommencer";
  }
  function frame() {
    if (foreign || phase !== "ready" || !pieces.length) return;
    const xs = pieces.map((p) => p.position[0]),
      ys = pieces.map((p) => p.position[1]);
    const width = Math.max(...xs) - Math.min(...xs) + 4,
      height = Math.max(...ys) - Math.min(...ys) + 4;
    const x = Math.min(...xs) + width / 2 - 2,
      y = Math.min(...ys) + height / 2 - 2;
    const short = innerHeight < 550 && innerWidth > innerHeight;
    const unit = Math.min(
      (innerWidth - (short ? 370 : 16)) / width,
      (innerHeight - (short ? 16 : innerWidth < 640 ? 285 : 278)) / height,
    );
    const distance = innerHeight / (2 * Math.max(8, unit) * Math.tan((host.camera.fov * Math.PI) / 360));
    host.frameView([x, y, distance], [x, y, 0], 0);
    host.camera.updateMatrixWorld();
    pieces.forEach((p, i) => {
      const projected = new Vector3(...p.position).project(host.camera);
      const scale = distance / (distance - p.position[2]);
      const b = buttons[i];
      b.style.left = (projected.x + 1) * 50 + "%";
      b.style.top = (1 - projected.y) * 50 + "%";
      b.style.width = 3.77 * Math.max(8, unit) * scale + "px";
    });
  }
  function choose(i: number) {
    if (phase !== "ready" || preview || foreign || round.state().miss) return;
    if (!round.pick(i)) return;
    const { done, tries } = round.state();
    if (done && !replay && !duel && tries < (best ?? Infinity)) {
      improved = true;
      best = tries;
      try {
        localStorage.setItem(saved(), String(best));
      } catch {
        /* Keep the result in memory. */
      }
    }
    paint();
  }
  function refresh() {
    if (phase !== "loading" || foreign) return;
    pieces = api.query({ tag: "duo-card" }).sort((a, b) => a.id.localeCompare(b.id));
    if (pieces.some((p) => p.asset?.status === "loading")) return;
    const keys = pieces.map((p) => (p.visible && p.asset?.status === "ready" ? p.asset.url : ""));
    if (!validDeck(keys)) {
      phase = "error";
      paint();
      return;
    }
    if (replay) duel = pieces[0].tags.includes("duo-local");
    round = startRound(keys, duel);
    pieces.forEach((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.duCard = String(i);
      b.innerHTML = rose + "<span></span><b></b>";
      b.onclick = () => choose(i);
      board.append(b);
      buttons.push(b);
    });
    phase = "ready";
    frame();
    paint();
  }
  function load(show: boolean) {
    if (foreign) return;
    improved = false;
    preview = show;
    phase = "loading";
    buttons.length = 0;
    board.replaceChildren();
    best = null;
    if (!replay) {
      const url = new URL(location.href);
      url.searchParams.set("deck", deck.id);
      if (duel) url.searchParams.set("duel", "1");
      else url.searchParams.delete("duel");
      history.replaceState(null, "", url.pathname + url.search);
      select.value = deck.id;
      if (!duel)
        try {
          const n = Number(localStorage.getItem(saved()));
          if (Number.isSafeInteger(n) && n >= deck.pieces.length) best = n;
        } catch {
          /* Optional storage. */
        }
      creating = true;
      try {
        const created = api.create(buildDuo(deck, duel, innerWidth < innerHeight, preview));
        if (!created.ok) throw Error(created.error);
      } finally {
        creating = false;
      }
    }
    api.pause(true);
    host.setOrbitEnabled(false);
    paint();
    refresh();
  }
  function step(seconds: number) {
    if (foreign || dialog.open || document.hidden) return;
    if (phase === "loading") refresh();
    else if (phase === "ready" && round.step(seconds)) paint();
  }
  if (replay) {
    el("[data-du-home]").hidden = el(".du-choice").hidden = true;
    el("[data-du-studio]").textContent = "← Studio";
  }
  el("[data-du-home]").onclick = home;
  el("[data-du-studio]").onclick = () => {
    if (!foreign) studio();
  };
  mode.onclick = () => {
    duel = !duel;
    load(true);
  };
  select.onchange = () => {
    deck = decks.find((d) => d.id === select.value)!;
    load(true);
  };
  launch.onclick = () => load(false);
  el("[data-du-help]").onclick = () => dialog.showModal();
  el("[data-du-close]").onclick = () => dialog.close();
  const events = new AbortController(),
    opts = { signal: events.signal };
  window.addEventListener("resize", frame, opts);
  window.addEventListener(
    "keydown",
    (e) => {
      if (foreign || e.ctrlKey || e.altKey || e.metaKey || dialog.open || e.target === select) return;
      if (e.code === "KeyF" && !e.repeat) {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.().catch(() => {});
        return;
      }
      if (!e.code.startsWith("Arrow") || phase !== "ready") return;
      e.preventDefault();
      const here = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (here < 0) {
        buttons[0].focus();
        return;
      }
      const base = buttons[here];
      const dx = e.code === "ArrowRight" ? 1 : e.code === "ArrowLeft" ? -1 : 0,
        dy = e.code === "ArrowUp" ? -1 : e.code === "ArrowDown" ? 1 : 0;
      let closest = Infinity,
        target = base;
      for (const b of buttons) {
        const x = b.offsetLeft - base.offsetLeft,
          y = b.offsetTop - base.offsetTop;
        const diff = x * dx + y * dy,
          score = diff + Math.abs(x * dy - y * dx) * 4;
        if (diff > 0 && score < closest) {
          target = b;
          closest = score;
        }
      }
      target.focus();
    },
    opts,
  );
  const off = host.world.subscribeEvents((e) => {
    if (!creating && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      panel.hidden = true;
      dialog.close();
    }
  });
  document.title = "Duo · Dominus";
  load(!replay);
  const frames = host.subscribeFrame(step);
  const state = () => ({
    id: "duo",
    deck: deck.id,
    duel,
    preview,
    ready: !foreign && phase === "ready",
    phase: foreign ? "foreign" : phase,
    best,
    ...round.state(),
    cards: buttons.map((b, i) => ({
      index: i,
      face: b.dataset.face,
      label: b.dataset.face === "back" ? null : pieces[i].label,
    })),
  });
  return {
    state,
    advanceTime(ms: number) {
      step(ms / 1000);
      return state();
    },
    dispose() {
      off();
      frames();
      events.abort();
      host.setOrbitEnabled(orbit);
      document.title = oldTitle;
      panel.remove();
    },
  };
}
