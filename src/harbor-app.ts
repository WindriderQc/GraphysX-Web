import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import { buildHarbor, tug, voyages, type Voyage } from "./harbor-scene";

const routes = Object.keys(voyages) as Voyage[];
const time = (n: number) => n.toFixed(2).replace(".", ",") + " s";
export function mountHarbor(
  root: HTMLElement,
  host: PlatformHost,
  home: () => void,
  studio: () => void,
  replay?: { voyage: Voyage; reload: () => ReturnType<PlatformHost["api"]["create"]> },
) {
  const { api } = host,
    orbit = host.orbitEnabled,
    title = document.title;
  const panel = document.createElement("main");
  panel.className = "gx-impact gx-harbor";
  panel.innerHTML = `
 <header><button data-sea-home>← Accueil</button><strong>DOMINUS · COURRIER DU PORT</strong><button data-sea-studio>Studio ↗</button></header>
 <section class="sea-menu ip-menu">
 <small>DOMINUS / LIVRAISONS</small>
 <h1>Courrier <br>du port</h1>
 <p>Dirige le bateau orange vers la balise active. Passe par chaque escale puis rentre au quai avant la fin du chrono.</p>
 <nav>${routes.map((key, i) => `<button data-voyage="${key}"><small>0${i + 1}</small>${voyages[key].title}<span>${voyages[key].seconds} s</span></button>`).join("")}</nav>
 <p data-sea-tip></p><b data-sea-best></b>
 <button class="sea-go ip-go" data-sea-start>Lever l’ancre →</button>
 <details><summary>Pilotage et archives</summary><p>Flèches ou WASD pour naviguer. Relâche pour ralentir. Maintiens Espace pour accélérer. P pour la pause, R pour repartir.</p><p>Les bâtiments, pontons et épaves viennent de Dominus Art. La baie, les navettes et les tournées sont des créations Web.</p></details>
 </section>
 <section class="sea-hud ip-hud" hidden>
 <div><small data-sea-progress></small><time></time></div>
 <b data-sea-target></b>
 <nav><button data-sea-pause>Pause</button><button data-sea-retry>Rejouer</button><button data-sea-menu>Tournées</button></nav></section>
 <div class="sea-marker" hidden></div>
 <section class="sea-end ip-end" role="status" hidden><small></small><h2></h2><p></p><button class="sea-go ip-go" data-sea-next></button></section>
 <div class="sea-pad ip-pad" hidden><nav aria-label="Direction"><button data-sail="up" aria-label="Haut">↑</button><button data-sail="left" aria-label="Gauche">←</button><button data-sail="down" aria-label="Bas">↓</button><button data-sail="right" aria-label="Droite">→</button></nav><button data-sail="boost">Turbo</button></div>`;
  root.append(panel);
  const el = (key: string) => panel.querySelector<HTMLElement>(key)!;
  const marker = el(".sea-marker");
  const param = new URLSearchParams(location.search).get("voyage");
  let route = replay?.voyage ?? routes.find((v) => v === param) ?? "bay";
  let loading = false,
    foreign = false,
    playing = false,
    finished = false,
    best: number | null = null;
  const clock = () => host.world.getClock();
  const active = () => playing && !finished && !foreign && !clock().paused;
  const held = new Map<string, string>();
  const key = () => "graphysx.harbor.v1." + route;
  const records = new Map<Voyage, number>();
  const target = new Vector3();
  let stops: { label: string; id: string; point: number[] }[] = [];
  let seconds: number = 0;
  function steer() {
    if (foreign || !playing) return;
    const dirs = [...held.values()];
    const x = +dirs.includes("right") - +dirs.includes("left");
    const z = +dirs.includes("up") - +dirs.includes("down");
    api.steerLive(
      tug,
      active() && (x || z)
        ? { headingDegrees: (Math.atan2(x, z) * 180) / Math.PI, thrust: dirs.includes("boost") ? 1 : 0.32 }
        : { thrust: 0 },
    );
    for (const b of panel.querySelectorAll<HTMLElement>("[data-sail]"))
      b.classList.toggle("held", dirs.includes(b.dataset.sail!));
  }
  const release = () => {
    held.clear();
    steer();
  };
  function frame() {
    if (foreign) return;
    const tall = host.camera.aspect < 1,
      menu = !playing;
    const dist =
      Math.max(23, (menu && !tall ? 40 : 25) / host.camera.aspect) / Math.tan((host.camera.fov * Math.PI) / 360);
    const x = menu && !tall ? -dist * 0.245 : 0,
      z = menu && tall ? dist * 0.31 : playing && tall ? dist * 0.018 : 0;
    host.frameView([x, dist * 0.85, z + dist * 0.53], [x, 0, z], 0);
  }
  function draw() {
    if (!playing || foreign || finished) return;
    const run = api.rules.status();
    if (!run) return;
    const stop = stops[run.checkpointIndex];
    const won = run.phase === "complete";
    finished = won || run.phase === "expired";
    el("[data-sea-progress]").textContent =
      voyages[route].title + " · " + run.checkpointIndex + "/" + run.checkpointCount;
    el("time").textContent = Math.max(0, Math.ceil(seconds - run.elapsedSeconds)) + " s";
    el("[data-sea-target]").textContent = won
      ? "À quai"
      : (run.nextCheckpointId ? "Cap sur " : "Retour · ") + (stop?.label ?? "Quai");
    marker.hidden = finished || !stop;
    if (!marker.hidden) {
      target.fromArray(stop.point);
      target.y += 0.45;
      target.project(host.camera);
      marker.style.left = (target.x + 1) * 50 + "%";
      marker.style.top = (1 - target.y) * 50 + "%";
      marker.textContent = stop.label;
    }
    if (finished) {
      release();
      api.pause(true);
      if (!replay && won && !run.desynced && run.elapsedSeconds > 0 && run.elapsedSeconds < (best ?? Infinity)) {
        best = run.elapsedSeconds;
        records.set(route, best);
        try {
          localStorage.setItem(key(), String(best));
        } catch {
          /* Keep in memory. */
        }
      }
      el(".sea-end small").textContent = voyages[route].title;
      el(".sea-end h2").textContent = won ? "Livraison réussie !" : "Temps écoulé";
      el(".sea-end p").textContent =
        run.checkpointIndex +
        " / " +
        run.checkpointCount +
        " escales · " +
        time(run.elapsedSeconds) +
        (best ? " · Record " + time(best) : "");
      el("[data-sea-next]").textContent =
        won && !replay && route !== "convoy" ? "Tournée suivante →" : "Rejouer →";
      el(".sea-end").hidden = false;
    }
    el(".sea-pad").hidden = !active();
    el("[data-sea-pause]").hidden = finished;
    el("[data-sea-pause]").textContent = clock().paused ? "Reprendre" : "Pause";
  }
  function choose(next: Voyage, play = false) {
    if (foreign) return;
    release();
    route = next;
    playing = play;
    finished = false;
    loading = true;
    try {
      const result = replay ? replay.reload() : api.create(buildHarbor(next));
      if (!result.ok) throw Error(result.error);
    } finally {
      loading = false;
    }
    api.pause(!playing);
    host.setOrbitEnabled(false);
    host.applyEnvironment();
    const rules = api.rules.get()!;
    seconds = rules.timer?.limitSeconds ?? voyages[next].seconds;
    stops = [...(rules.checkpoints ?? []), { triggerId: rules.finish!.triggerId, label: "Entrepôt" }].map(
      (cp) => ({
        label: cp.label ?? cp.triggerId,
        id: cp.triggerId,
        point: api.query({ ids: [cp.triggerId] })[0].position,
      }),
    );
    if (!replay) {
      const url = new URL(location.href);
      url.searchParams.set("voyage", route);
      history.replaceState(null, "", url.pathname + url.search);
      best = records.get(route) ?? null;
      try {
        const saved = Number(localStorage.getItem(key()));
        if (saved > 0 && saved <= seconds) best = saved;
      } catch {
        /* Storage denied. */
      }
    }
    for (const b of panel.querySelectorAll<HTMLElement>("[data-voyage]"))
      b.setAttribute("aria-pressed", String(b.dataset.voyage === route));
    el("[data-sea-best]").textContent = best
      ? "Record · " + time(best)
      : voyages[route].stops.length + " escales + retour";
    el("[data-sea-tip]").textContent = voyages[route].tip;
    el(".sea-menu").hidden = playing;
    el(".sea-end").hidden = marker.hidden = el(".sea-pad").hidden = true;
    el(".sea-hud").hidden = !playing;
    frame();
    draw();
  }
  function pause() {
    if (!playing || foreign || finished) return;
    release();
    api.pause(!clock().paused);
    draw();
  }
  const dirs: Record<string, string> = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowRight: "right",
    ArrowLeft: "left",
    KeyW: "up",
    KeyA: "left",
    KeyD: "right",
    KeyS: "down",
    Space: "boost",
  };
  const events = new AbortController(),
    opts = { signal: events.signal };
  window.addEventListener(
    "keydown",
    (e) => {
      if (foreign || !playing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (dirs[e.code] && active()) {
        e.preventDefault();
        held.set(e.code, dirs[e.code]);
        steer();
      }
      if (e.repeat) return;
      if (e.code === "KeyP" || e.code === "Escape") pause();
      if (e.code === "KeyR") choose(route, true);
    },
    opts,
  );
  window.addEventListener(
    "keyup",
    (e) => {
      if (held.delete(e.code)) steer();
    },
    opts,
  );
  window.addEventListener("resize", frame, opts);
  const blur = () => {
    if (active()) pause();
  };
  window.addEventListener("blur", blur, opts);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) blur();
    },
    opts,
  );
  for (const b of panel.querySelectorAll<HTMLElement>("[data-sail]")) {
    b.onpointerdown = (e) => {
      if (!active() || e.button !== 0) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.set(String(e.pointerId), b.dataset.sail!);
      steer();
    };
    b.onpointerup =
      b.onlostpointercapture =
      b.onpointercancel =
        (e: PointerEvent) => {
          if (held.delete(String(e.pointerId))) steer();
        };
  }
  for (const b of panel.querySelectorAll<HTMLElement>("[data-voyage]"))
    b.onclick = () => choose(b.dataset.voyage as Voyage);
  el("[data-sea-home]").onclick = home;
  el("[data-sea-menu]").onclick = () => choose(route);
  el("[data-sea-start]").onclick = el("[data-sea-retry]").onclick = () => choose(route, true);
  el("[data-sea-pause]").onclick = pause;
  el("[data-sea-next]").onclick = () =>
    choose(
      !replay && api.rules.status()?.phase === "complete" ? (routes[routes.indexOf(route) + 1] ?? route) : route,
      true,
    );
  el("[data-sea-studio]").onclick = () => {
    if (!foreign) {
      choose(route);
      playing = true;
      frame();
      api.select([tug]);
    }
    studio();
  };
  if (replay) {
    el("[data-sea-home]").hidden = el("[data-sea-menu]").hidden = true;
    el("[data-sea-studio]").textContent = "← Studio";
  }
  document.title = "Courrier du port · Dominus";
  const unsubscribe = host.world.subscribeEvents((e) => {
    if (!loading && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      held.clear();
      playing = false;
      for (const part of panel.querySelectorAll<HTMLElement>("section,.sea-marker,.sea-pad")) part.hidden = true;
    }
  });
  choose(route, !!replay);
  const frames = host.subscribeFrame(draw);
  function state() {
    const run = foreign ? null : api.rules.status();
    return {
      id: "harbor",
      ready: !foreign,
      voyage: route,
      phase: foreign ? "foreign" : playing ? run?.phase : "menu",
      paused: clock().paused,
      held: [...held.values()],
      best,
      run,
      stops,
      player: foreign ? null : api.query({ ids: [tug] })[0],
    };
  }
  return {
    state,
    advanceTime(ms: number) {
      if (active() && ms > 0) api.step(Math.min(30, ms / 1000));
      draw();
      return state();
    },
    dispose() {
      if (!foreign && !replay) {
        release();
        api.pause(true);
      }
      events.abort();
      frames();
      unsubscribe();
      host.setOrbitEnabled(orbit);
      document.title = title;
      panel.remove();
    },
  };
}
