import type { PlatformHost } from "./platform-host";
import { buildImpact, center, impactScore, PLAYER, tableFor, tableId, tables, type Table } from "./impact-scene";

const format = (t: number) => t.toFixed(2).replace(".", ",") + " s";
const order = Object.keys(tables) as Table[];
export function mountImpact(
  root: HTMLElement,
  host: PlatformHost,
  home: () => void,
  studio: () => void,
  replay?: { table: Table; reload: () => ReturnType<PlatformHost["api"]["create"]> },
) {
  const { api } = host,
    oldTitle = document.title,
    orbit = host.orbitEnabled;
  const panel = document.createElement("main");
  panel.className = "gx-impact";
  panel.innerHTML = `
    <header><button data-ip-home>← Accueil</button><strong>IMPACT <i>/</i> ARDUINOGUI</strong><button data-ip-studio>Studio ↗</button></header>
    <section class="ip-menu">
      <small>ARDUINOGUI / DÉFI PHYSIQUE</small><h1>Impact<span>.</span></h1>
      <p>Éjecte les cylindres avec ta bille bleue. Si tu tombes, la manche est finie.</p>
      <nav aria-label="Plateaux">${order.map((key, i) => `<button data-ip-map="${key}"><i>0${i + 1}</i>${tables[key].title}<span>${tables[key].goal} / 20</span></button>`).join("")}</nav>
      <p data-ip-tip></p><b data-ip-best></b>
      <button class="ip-go" data-ip-start>Jouer →</button>
      <details><summary>Commandes et origine</summary><p>Flèches ou WASD pour rouler, espace pour foncer, P pour la pause et R pour rejouer. Le choc accélère dans la dernière direction choisie.</p>
      <p>Les vingt cylindres et le sol Alien viennent de l’intro C# d’ArduinoGUI. Les tours gardent leurs positions de départ. Les trois défis, la bille, les plateaux et les scores sont des créations Web.</p></details>
    </section>
    <section class="ip-hud" hidden><div><small data-ip-title></small><b data-ip-progress></b><time></time></div>
      <progress aria-label="Pièces sorties"></progress>
      <nav><button data-ip-pause>Pause</button><button data-ip-reset>Rejouer</button><button data-ip-menu>Plateaux</button></nav>
    </section>
    <section class="ip-end" role="status" hidden><small data-ip-end></small><h2></h2><p data-ip-score></p><button class="ip-go" data-ip-again></button></section>
    <div class="ip-pad" hidden><nav aria-label="Rouler"><button data-dir="up" aria-label="Haut">↑</button><button data-dir="left" aria-label="Gauche">←</button><button data-dir="down" aria-label="Bas">↓</button><button data-dir="right" aria-label="Droite">→</button></nav><button data-ip-kick>Choc</button></div>`;
  root.append(panel);
  const el = <T extends HTMLElement = HTMLElement>(key: string) => panel.querySelector<T>(key)!;
  const clock = () => host.world.getClock();
  const held = new Map<string, string>(),
    records = new Map<Table, number>();
  let table = replay?.table ?? tableFor(new URLSearchParams(location.search).get("table"));
  let playing = false,
    loading = false,
    foreign = false,
    finished = false,
    kickReady = 0;
  const worldId = clock().worldId;
  const owned = () => !foreign && clock().worldId === (replay ? worldId : tableId(table));
  const seconds = replay ? api.rules.get()?.timer?.limitSeconds : undefined;
  const active = () => owned() && playing && !finished && !clock().paused;
  const score = () =>
    impactScore(api.rules.standings() ?? [], tables[table].goal, seconds ?? tables[table].seconds);
  const recordKey = () => "graphysx.impact.v1." + table;
  function best() {
    if (replay) return undefined;
    if (!records.has(table)) {
      try {
        const n = Number(localStorage.getItem(recordKey()));
        if (n > 0 && n <= tables[table].seconds) records.set(table, n);
      } catch {
        /* Private browsing. */
      }
    }
    return records.get(table);
  }
  function aim() {
    if (!owned()) return;
    const dirs = [...held.values()];
    const x = Number(dirs.includes("right")) - Number(dirs.includes("left"));
    const z = Number(dirs.includes("up")) - Number(dirs.includes("down"));
    api.steerLive(
      PLAYER,
      active() && (x || z) ? { headingDegrees: (Math.atan2(x, z) * 180) / Math.PI, thrust: 1 } : { thrust: 0 },
    );
  }
  const release = () => {
    held.clear();
    aim();
  };
  function frame() {
    if (!owned()) return;
    const aspect = host.camera.aspect,
      small = innerWidth < 740 && aspect <= 1,
      menu = !playing;
    const distance = Math.max(10.5, 10 / aspect) / Math.tan((host.camera.fov * Math.PI) / 360);
    const x = center[0] - (menu && !small ? distance * 0.24 : 0);
    const z = center[2] + (menu && small ? distance * 0.33 : playing && small ? distance * 0.035 : 0);
    host.frameView([x, distance * 0.86, z + distance * 0.51], [x, 0, z], 0);
  }
  function draw() {
    if (!owned() || !playing || finished) return;
    const s = score(),
      limit = tables[table].goal;
    el("[data-ip-progress]").textContent = s.count + " / " + limit;
    el("time").textContent = Math.ceil(s.remaining) + " s";
    const bar = el<HTMLProgressElement>("progress");
    bar.max = limit;
    bar.value = s.count;
    const wait = kickReady - clock().elapsedSeconds;
    const kick = el<HTMLButtonElement>("[data-ip-kick]");
    kick.disabled = wait > 0;
    kick.textContent = wait > 0 ? wait.toFixed(1) + " s" : "Choc";
    finished = s.result !== "running";
    if (finished) {
      release();
      api.pause(true);
      const won = s.result === "won";
      if (!replay && won && s.clean && s.elapsed > 0 && s.elapsed < (best() ?? Infinity)) {
        records.set(table, s.elapsed);
        try {
          localStorage.setItem(recordKey(), String(s.elapsed));
        } catch {
          /* Session record. */
        }
      }
      el("[data-ip-end]").textContent = tables[table].title;
      el("h2").textContent = won ? "Défi réussi !" : s.result === "fell" ? "Hors du plateau" : "Temps écoulé";
      el("[data-ip-score]").textContent =
        s.count + " pièces en " + format(s.elapsed) + (best() ? " · Record " + format(best()!) : "");
      el("[data-ip-again]").textContent = won && !replay && table !== "bridge" ? "Plateau suivant →" : "Rejouer →";
      el(".ip-end").hidden = false;
    }
    el<HTMLButtonElement>("[data-ip-pause]").disabled = finished;
    el("[data-ip-pause]").textContent = clock().paused && !finished ? "Reprendre" : "Pause";
    el(".ip-pad").hidden = !active();
  }
  function choose(next: Table, play = false) {
    if (foreign) return;
    release();
    table = next;
    playing = play;
    finished = false;
    kickReady = 0;
    loading = true;
    try {
      const result = replay ? replay.reload() : api.create(buildImpact(table));
      if (!result.ok) throw Error(result.error);
    } finally {
      loading = false;
    }
    api.pause(!playing);
    host.setOrbitEnabled(false);
    host.applyEnvironment();
    const level = tables[table];
    for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-ip-map]"))
      b.setAttribute("aria-pressed", String(b.dataset.ipMap === table));
    el(".ip-menu").hidden = playing;
    el(".ip-hud").hidden = !playing;
    el(".ip-end").hidden = true;
    el(".ip-pad").hidden = !playing;
    el("[data-ip-title]").textContent = level.title;
    el("[data-ip-tip]").textContent = level.tip;
    el("[data-ip-best]").textContent =
      level.goal + " pièces en " + level.seconds + " s" + (best() ? " · Record " + format(best()!) : "");
    const url = new URL(location.href);
    url.searchParams.set("table", table);
    if (!replay) history.replaceState(null, "", url.pathname + url.search);
    frame();
    draw();
  }
  function pause() {
    if (!owned() || !playing || finished) return;
    release();
    api.pause(!clock().paused);
    draw();
  }
  function burst() {
    if (active() && clock().elapsedSeconds >= kickReady && api.steer(PLAYER, { kick: 1 }).ok) {
      kickReady = clock().elapsedSeconds + 1.4;
      draw();
    }
  }
  const directions: Record<string, string> = {
    ArrowUp: "up",
    ArrowLeft: "left",
    ArrowDown: "down",
    ArrowRight: "right",
    KeyW: "up",
    KeyA: "left",
    KeyS: "down",
    KeyD: "right",
  };
  function down(e: KeyboardEvent) {
    if (!owned() || !playing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (directions[e.code] && active()) {
      e.preventDefault();
      held.set(e.code, directions[e.code]);
      aim();
    }
    if (e.repeat) return;
    if (e.code === "Space" && active()) {
      e.preventDefault();
      burst();
    }
    if (e.code === "KeyP" || e.code === "Escape") pause();
    if (e.code === "KeyR") choose(table, true);
  }
  const up = (e: KeyboardEvent) => {
    if (held.delete(e.code)) aim();
  };
  const blur = () => {
    if (active()) pause();
  };
  const hidden = () => {
    if (document.hidden) blur();
  };
  for (const button of panel.querySelectorAll<HTMLButtonElement>("[data-dir]")) {
    button.onpointerdown = (e) => {
      if (!active() || e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      held.set(String(e.pointerId), button.dataset.dir!);
      aim();
    };
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        (e: PointerEvent) => {
          if (held.delete(String(e.pointerId))) aim();
        };
  }
  for (const b of panel.querySelectorAll<HTMLButtonElement>("[data-ip-map]"))
    b.onclick = () => choose(tableFor(b.dataset.ipMap ?? null));
  el("[data-ip-home]").onclick = home;
  el("[data-ip-menu]").onclick = () => choose(table);
  el("[data-ip-start]").onclick = el("[data-ip-reset]").onclick = () => choose(table, true);
  el("[data-ip-pause]").onclick = pause;
  el("[data-ip-kick]").onclick = burst;
  el("[data-ip-again]").onclick = () =>
    choose(!replay && score().result === "won" ? (order[order.indexOf(table) + 1] ?? table) : table, true);
  el("[data-ip-studio]").onclick = () => {
    if (replay) {
      choose(table);
      studio();
      return;
    }
    if (owned()) {
      release();
      api.pause(true);
      const doc = api.exportDocument();
      if (!doc) return;
      loading = true;
      try {
        if (!api.create(doc).ok) return;
      } finally {
        loading = false;
      }
      api.pause(true);
      playing = true;
      frame();
      api.select([PLAYER]);
    }
    studio();
  };
  document.title = "Impact · GraphysX";
  const unsubscribe = host.world.subscribeEvents((event) => {
    if (!loading && event.type === "world.loaded" && event.data.reason === "replace") {
      foreign = true;
      held.clear();
      playing = false;
      for (const section of panel.querySelectorAll<HTMLElement>("section,.ip-pad")) section.hidden = true;
    }
  });
  if (replay) {
    el("[data-ip-menu]").hidden = true;
    el("[data-ip-home]").hidden = true;
    el("[data-ip-studio]").textContent = "← Studio";
  }
  choose(table, Boolean(replay));
  const frames = host.subscribeFrame(draw);
  const events = new AbortController(),
    options = { signal: events.signal };
  window.addEventListener("keydown", down, options);
  window.addEventListener("keyup", up, options);
  window.addEventListener("blur", blur, options);
  window.addEventListener("resize", frame, options);
  document.addEventListener("visibilitychange", hidden, options);
  const state = () => ({
    id: "impact",
    table,
    ready: owned(),
    phase: foreign ? "foreign" : playing ? score().result : "menu",
    score: owned() ? score() : null,
    paused: clock().paused,
    best: best() ?? null,
    goal: tables[table].goal,
    player: owned() ? api.query({ ids: [PLAYER] })[0] : null,
    held: [...held.values()],
    kickReady,
  });
  return {
    state,
    advanceTime: (ms: number) => {
      if (active() && ms > 0) api.step(Math.min(ms / 1000, 30));
      draw();
      return state();
    },
    dispose: () => {
      if (owned() && !replay) {
        release();
        api.pause(true);
      }
      events.abort();
      frames();
      unsubscribe();
      host.setOrbitEnabled(orbit);
      document.title = oldTitle;
      panel.remove();
    },
  };
}
