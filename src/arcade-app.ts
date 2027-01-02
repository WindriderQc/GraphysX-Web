import type { PlatformHost } from "./platform-host";
import { mountSillage } from "./sillage-app";
import { mountRebond } from "./rebond-app";
import { mountDuo } from "./duo-app";
import { mountDecale } from "./decale-app";
import { mountImpact } from "./impact-app";
import { mountHarbor } from "./harbor-app";
import { mountOrbitalShot } from "./orbital-shot-app";
import { board, cups, legs, qualifies, recordId, marginKey, type Stage } from "./arcade-tour";
import { createSceneThumbnail } from "./shelf-thumbnails";
import "./arcade.css";

const games = {
  sillage: [mountSillage, "sl"],
  rebond: [mountRebond, "rb"],
  duo: [mountDuo, "du"],
  decale: [mountDecale, "dc"],
  impact: [mountImpact, "ip"],
  harbor: [mountHarbor, "sea"],
  fronde: [mountOrbitalShot, "os"],
} as const;

export function mountArcade(root: HTMLElement, host: PlatformHost, home: () => void, studio: () => void) {
  const oldTitle = document.title;
  const panel = document.createElement("main");
  panel.className = "gx-arcade";
  panel.innerHTML = `<div class="ar-track">
 <header><button data-ar-home>← Accueil</button><strong>TOUR ARCADE</strong><span class="ar-count"></span></header>
 <nav aria-label="Coupes"></nav>
 <section class="ar-run"><div><h2></h2><p role="status"></p></div><button data-ar-go></button></section>
 <div class="ar-legs"></div>
 <p class="ar-note">Un défi par jeu, dans l’ordre de ton choix. Tes records locaux comptent. Les essais Studio restent hors compétition.</p>
 </div>`;
  root.append(panel);
  const el = (q: string) => panel.querySelector<HTMLElement>(q)!;
  const session = new Map<string, string>();
  let offline = false;
  function results() {
    return board((key) => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(key);
      } catch {
        offline = true;
      }
      const memory = session.get(key);
      if (memory === undefined) return stored;
      if (key === marginKey && Number(stored) <= 5 && Number(stored) > Number(memory)) return stored;
      return memory;
    });
  }
  const params = new URLSearchParams(location.search);
  const selected = Number(params.get("cup")) - 1;
  let progress = results();
  const pending = progress.findIndex((c) => !c.won);
  let cup = cups[selected] ? selected : Math.max(0, pending);
  let game: ReturnType<(typeof games)[Stage["id"]][0]> | null = null;
  let stage: Stage | undefined,
    foreign = false,
    creating = false;
  const link = (item?: Stage) => {
    const url = new URL(location.href);
    for (const leg of legs) if (leg.param) url.searchParams.delete(leg.param);
    url.searchParams.delete("duel");
    url.searchParams.set("cup", String(cup + 1));
    if (item) {
      url.searchParams.set("leg", item.id);
      if (item.param) url.searchParams.set(item.param, item.values[cup]);
    } else url.searchParams.delete("leg");
    history.replaceState(null, "", url.pathname + url.search);
  };
  const go = el("[data-ar-go]");
  const tabs = cups.map((_, index) => {
    const b = document.createElement("button");
    b.type = "button";
    b.onclick = () => {
      cup = index;
      draw();
    };
    el("nav").append(b);
    return b;
  });
  const cards = legs.map((item, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.arLeg = item.id;
    b.append(createSceneThumbnail("archive-" + item.id, item.name));
    const label = document.createElement("strong");
    label.textContent = item.name;
    b.append(label, document.createElement("small"), document.createElement("span"));
    b.onclick = () => play(item);
    el(".ar-legs").append(b);
    b.querySelector("img")!.alt = "";
    b.querySelector("span")!.textContent = String(i + 1);
    return b;
  });
  function draw(message = "") {
    panel.hidden = false;
    document.title = "Tour arcade · GraphysX";
    link();
    progress = results();
    const scores = progress,
      current = scores[cup];
    const trophies = scores.filter((c) => c.won).length;
    el(".ar-count").textContent = trophies + " / 3 coupes";
    tabs.forEach((b, i) => {
      b.textContent = scores[i].name + " " + scores[i].count + "/7";
      b.setAttribute("aria-pressed", String(cup === i));
    });
    cards.forEach((b, i) => {
      const done = current.completed[i];
      b.querySelector("small")!.textContent = legs[i].goals[cup];
      b.querySelector("span")!.textContent = done ? "✓" : String(i + 1);
      b.dataset.done = String(done);
      b.setAttribute("aria-label", legs[i].name + " · " + legs[i].goals[cup] + (done ? " · réussi" : ""));
    });
    const next = scores.findIndex((c) => !c.won);
    el("h2").textContent =
      trophies === 3
        ? "Les trois coupes sont à toi !"
        : current.won
          ? "Coupe " + current.name + " remportée !"
          : current.count === 0
            ? "Sept jeux, une coupe"
            : current.count + " défis réussis sur 7";
    el("[role=status]").textContent =
      message || (current.won ? "Rejoue pour améliorer tes records." : legs[current.next].goals[cup] + ".");
    go.textContent = current.won
      ? next < 0
        ? "Rejouer"
        : "Coupe suivante"
      : (current.count ? "Continuer · " : "Jouer · ") + legs[current.next].name;
    go.onclick = () => {
      if (current.won && next >= 0) {
        cup = next;
        draw();
        return;
      }
      play(legs[current.won ? 0 : current.next]);
    };
    if (offline)
      el(".ar-note").textContent = "Stockage indisponible. Les résultats de cette session restent en mémoire.";
  }
  function finish() {
    if (!game || !stage || foreign) return;
    const s = game.state();
    const key = recordId(stage, cup);
    const variant = stage.values[cup];
    const before = progress[cup].completed[legs.indexOf(stage)];
    // Only the game's official personal best counts. A changed course or a Studio test cannot stand in for the selected leg.
    if (
      ("level" in s && String(s.level) === variant && stage.id === "sillage") ||
      ("deck" in s && s.deck === variant && !s.duel && stage.id === "duo") ||
      ("board" in s && String(s.board) === variant && stage.id === "decale") ||
      ("route" in s && s.route === variant && stage.id === "fronde") ||
      ("voyage" in s && s.voyage === variant && stage.id === "harbor") ||
      ("table" in s && s.table === variant && stage.id === "impact")
    ) {
      if (qualifies(stage, cup, Number(s.best))) session.set(key, String(s.best));
    }
    if ("score" in s && "duel" in s && stage.id === "rebond" && !s.duel && s.done && s.score[0] === 5) {
      const margin = s.score[0] - s.score[1];
      if (margin > 0) session.set(key, String(Math.max(margin, Number(session.get(key) ?? 0))));
    }
    const cleared = !before && results()[cup].completed[legs.indexOf(stage)];
    const name = stage.name;
    game.dispose();
    game = null;
    stage = undefined;
    host.api.pause(true);
    draw(cleared ? name + " · défi réussi !" : "");
    go.focus();
  }
  function play(item: Stage) {
    if (game || foreign) return;
    link(item);
    stage = item;
    panel.hidden = true;
    creating = true;
    try {
      const [mount, tag] = games[item.id];
      game = mount(root, host, finish, studio);
      const back = root.querySelector<HTMLButtonElement>("[data-" + tag + "-home]");
      if (back) {
        back.textContent = "← Tour";
        back.title = "Retour au Tour arcade";
      }
    } finally {
      creating = false;
    }
  }
  el("[data-ar-home]").onclick = home;
  const off = host.world.subscribeEvents((e) => {
    if (!game && !creating && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      panel.hidden = true;
    }
  });
  host.api.pause(true);
  draw();
  const initial = legs.find((item) => item.id === params.get("leg"));
  if (initial) play(initial);
  const state = () => ({
    id: "arcade",
    ready: !foreign && !game,
    cup: cup + 1,
    progress,
    stage: stage?.id ?? null,
    game: game?.state() ?? null,
  });
  return {
    state,
    advanceTime(ms: number) {
      game?.advanceTime(ms);
      return state();
    },
    dispose() {
      off();
      game?.dispose();
      game = null;
      panel.remove();
      document.title = oldTitle;
    },
  };
}
