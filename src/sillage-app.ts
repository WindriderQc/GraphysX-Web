import { Euler, Quaternion } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldHostPose as Pose } from "./agent-world-runtime";
import { buildSillage, flight, readGates, routes, step } from "./sillage-scene";
import "./sillage.css";

export function mountSillage(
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
  panel.className = "gx-sillage";
  panel.innerHTML = `
 <div class="sl-sky"></div>
 <header><button data-sl-home>← Accueil</button><strong>SILLAGE</strong><button data-sl-studio>Studio ↗</button></header>
 <section class="sl-stats"><span></span><b></b><em></em></section>
 <div class="sl-target" aria-hidden="true"></div><div class="sl-sight" aria-hidden="true"></div><div class="sl-stick" hidden><i></i></div>
 <footer>
 <div role="status"></div>
 <div class="sl-actions">
 <select aria-label="Parcours" data-sl-route>${routes.map(({ title, points }, i) => '<option value="' + i + '">' + title + " · " + points.length + "</option>").join("")}</select>
 <button data-sl-boost hidden>Turbo ↑</button>
 <button data-sl-next hidden>Suivant →</button>
 <button data-sl-start></button><button data-sl-help aria-label="Règles">?</button></div></footer>
 <dialog><h2>Sillage</h2><p>Place la croix dans la cible en pointillé au centre des portes. Suis la flèche si la cible sort de l’écran. Le rose indique une porte mobile et l’or marque l’arrivée. Trois portes manquées mettent fin au vol.</p><p>Dirige l’avion avec les flèches ou glisse sur le ciel comme sur un joystick. Maintiens Maj ou Turbo pour accélérer. Espace pour jouer ou faire pause, R pour revenir au départ, F pour le plein écran.</p><p>Une porte vaut 100 points. Vise le centre pour 50 de plus. Chaque passage consécutif ajoute 20 points, jusqu’à 100. Chaque seconde gagnée rapporte 100 points à l’arrivée.</p><p>Jeu Web avec l’avion et le ciel du Playground. Déplace les portes dans le Studio pour inventer ton parcours. Les vols d’essai ne changent pas tes records.</p><button data-sl-close>Compris</button></dialog>`;
  root.append(panel);
  const el = (q: string) => panel.querySelector<HTMLElement>(q)!;
  const start = panel.querySelector<HTMLButtonElement>("[data-sl-start]")!,
    select = panel.querySelector("select")!,
    dialog = panel.querySelector("dialog")!;
  const sky = el(".sl-sky"),
    sight = el(".sl-sight"),
    marker = el(".sl-target"),
    stick = el(".sl-stick"),
    turbo = el("[data-sl-boost]"),
    next = el("[data-sl-next]");
  let level = Number(new URLSearchParams(location.search).get("flight")) - 1;
  if (!routes[level]) level = 0;
  let phase: "loading" | "error" | "ready" | "play" | "pause" | "end" = "loading";
  let best = 0,
    elapsed = 0,
    foreign = false,
    creating = false,
    boost = false;
  let course: ReturnType<typeof readGates> = [],
    poses: Pose[] = [],
    game = flight(level);
  const keys = new Set<string>();
  let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  const record = () => "graphysx.sillage.v1." + level;
  const boosted = () => boost || keys.has("ShiftRight") || keys.has("ShiftLeft");
  function paint() {
    const s = game.state(),
      playing = phase === "play";
    panel.dataset.phase = phase;
    panel.classList.toggle("sl-fast", playing && boosted());
    start.disabled = phase === "error" || phase === "loading";
    start.textContent = playing
      ? "Pause"
      : phase === "pause"
        ? "Reprendre"
        : phase === "end"
          ? "Rejouer"
          : "Décoller";
    next.hidden = replay || phase !== "end" || !s.won || level === routes.length - 1;
    select.hidden = replay || playing || !next.hidden;
    turbo.hidden = !playing;
    marker.hidden = sight.hidden = !s.next || start.disabled;
    el(".sl-stats span").textContent = "Portes " + s.passed + " / " + s.total;
    el(".sl-stats b").textContent = s.score + " pts";
    el(".sl-stats em").textContent = "◆".repeat(3 - s.misses) + "◇".repeat(s.misses);
    el(".sl-stats em").setAttribute("aria-label", 3 - s.misses + " vies");
    const info = el("[role=status]");
    const label = routes[level].title;
    const high = best && !replay ? " · Record " + best : "";
    info.textContent =
      phase === "error"
        ? "Vérifie les portes et l’avion dans le Studio."
        : phase === "loading"
          ? "Préparation du vol…"
          : phase === "ready"
            ? replay
              ? label + " · Essai Studio"
              : "Flèches ou glissé · Vise avec la croix" + high
            : phase === "pause"
              ? label + " · Pause"
              : phase === "end"
                ? (s.won ? "Arrivée ! " + (s.passed - s.misses) + "/" + s.total + " réussies" : "Vol terminé") +
                  high
                : (s.flash > 0
                    ? s.last === "miss"
                      ? "Porte manquée"
                      : s.last === "perfect"
                        ? "Plein centre !"
                        : "Porte franchie"
                    : "Série " + s.combo) +
                  " · " +
                  Math.ceil(s.position[2] - s.next!.z) +
                  " m";
  }
  function frame() {
    if (foreign || !poses.length) return;
    const s = game.state(),
      [x, y, z] = s.position;
    const depth = Math.max(12, 9 / host.camera.aspect);
    const lift = depth * 0.145;
    host.frameView([x, y + lift, z + depth], [x, y + lift, z], 0);
    const rotation = new Quaternion()
      .setFromEuler(new Euler(s.vy * 0.021, 0, -s.vx * 0.043, "ZXY"))
      .multiply(new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0)));
    const moving: Pose[] = [{ id: "sl-plane", position: [x, y, z], quaternion: rotation.toArray() }];
    course.forEach((g, i) => {
      const p = game.gateAt(i);
      moving.push({
        id: g.id,
        position: [p.x, p.y, i < s.passed ? z + depth + 5 : g.z],
        quaternion: [0, 0, 0, 1],
      });
    });
    host.world.applyHostPoses(moving);
    if (s.next) {
      const screen = innerHeight / (2 * Math.tan((host.camera.fov * Math.PI) / 360));
      const pixels = screen / (depth + z - s.next.z);
      const dx = s.next.x - x,
        dy = s.next.y - y;
      const px = innerWidth / 2 + pixels * dx,
        py = innerHeight / 2 + pixels * (lift - dy);
      sight.style.top = innerHeight / 2 + pixels * lift + "px";
      const cx = Math.max(20, Math.min(innerWidth - 20, px)),
        cy = Math.max(90, Math.min(innerHeight - 90, py));
      marker.style.left = cx + "px";
      marker.style.top = cy + "px";
      const outside = px !== cx || py !== cy;
      marker.classList.toggle("sl-outside", outside);
      marker.style.setProperty("--size", Math.max(14, pixels * s.next.radius * 0.64) + "px");
      marker.style.setProperty("--angle", Math.atan2(py - cy, px - cx) + "rad");
      const aim = Math.hypot(x - s.next.x, y - s.next.y);
      sight.classList.toggle("sl-hit", aim <= s.next.radius);
    }
  }
  function clear() {
    keys.clear();
    boost = false;
    drag = null;
    stick.hidden = true;
  }
  function reset() {
    clear();
    elapsed = 0;
    game = flight(level, course);
    phase = "ready";
    frame();
    paint();
  }
  function refresh() {
    const plane = api.query({ ids: ["sl-plane"] })[0];
    if (plane?.asset?.status === "loading") return;
    try {
      if (plane?.asset?.status !== "ready" || !plane.visible || plane.parentId) throw Error("Missing plane");
      level = routes.findIndex((_, i) => plane.tags.includes("sillage-route-" + i));
      if (level < 0) {
        level = 0;
        throw Error("Missing route");
      }
      const pieces = api.query({ tag: "sillage-gate" });
      course = readGates(pieces);
      poses = [plane, ...pieces].map((p) => ({
        id: p.id,
        position: p.position,
        quaternion: new Quaternion()
          .setFromEuler(new Euler(...p.rotationDegrees.map((n) => (n * Math.PI) / 180)))
          .toArray(),
      }));
    } catch {
      phase = "error";
      paint();
      return;
    }
    reset();
  }
  function load() {
    poses = [];
    phase = "loading";
    best = 0;
    if (!replay) {
      const url = new URL(location.href);
      url.searchParams.set("flight", String(level + 1));
      history.replaceState(null, "", url.pathname + url.search);
      select.value = String(level);
      try {
        const n = Number(localStorage.getItem(record()));
        if (Number.isSafeInteger(n) && n > 0) best = n;
      } catch {
        /* Optional storage. */
      }
      creating = true;
      try {
        const res = api.create(buildSillage(level));
        if (!res.ok) throw Error(res.error);
      } finally {
        creating = false;
      }
    }
    host.setOrbitEnabled(false);
    api.pause(true);
    paint();
    refresh();
  }
  function advance(seconds: number) {
    if (foreign || dialog.open || document.hidden) return;
    if (phase === "loading") return refresh();
    if (phase !== "play" || seconds <= 0) return;
    const control = {
      x: drag?.dx ?? Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft")),
      y: drag?.dy ?? Number(keys.has("ArrowUp")) - Number(keys.has("ArrowDown")),
      boost: boosted(),
    };
    elapsed += seconds;
    while (elapsed >= step && !game.done()) {
      game.tick(control);
      elapsed -= step;
    }
    if (game.done()) {
      phase = "end";
      clear();
      const s = game.state();
      if (s.won && !replay && s.score > best) {
        best = s.score;
        try {
          localStorage.setItem(record(), String(best));
        } catch {
          /* Optional storage. */
        }
      }
    }
    frame();
    paint();
  }
  function pause() {
    if (foreign) return;
    clear();
    if (phase === "play") {
      phase = "pause";
      paint();
    }
  }
  function toggle() {
    if (foreign || dialog.open || start.disabled) return;
    if (phase === "play") return pause();
    if (phase === "end") reset();
    phase = "play";
    paint();
  }
  const events = new AbortController(),
    opts = { signal: events.signal };
  window.addEventListener("resize", frame, opts);
  window.addEventListener("blur", pause, opts);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) pause();
    },
    opts,
  );
  function key(e: KeyboardEvent) {
    if (foreign || dialog.open || e.altKey || e.ctrlKey || e.metaKey || e.target === select) return;
    const down = e.type === "keydown";
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "ShiftLeft",
        "ShiftRight",
        "Space",
        "KeyR",
        "KeyF",
      ].includes(e.code)
    )
      return;
    e.preventDefault();
    if (e.repeat) return;
    if (down && e.code === "Space") return toggle();
    if (down && e.code === "KeyR" && poses.length) return reset();
    if (down && e.code === "KeyF") {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.().catch(() => {});
      return;
    }
    if (down) keys.add(e.code);
    else keys.delete(e.code);
  }
  window.addEventListener("keydown", key, opts);
  window.addEventListener("keyup", key, opts);
  sky.onpointerdown = (e) => {
    if (phase !== "play" || drag) return;
    sky.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    stick.hidden = false;
    stick.style.left = e.clientX + "px";
    stick.style.top = e.clientY + "px";
    el(".sl-stick i").style.transform = "";
  };
  sky.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    const m = Math.max(45, Math.hypot(x, y));
    drag.dx = x / m;
    drag.dy = -y / m;
    el(".sl-stick i").style.transform = "translate(" + (x / m) * 38 + "px," + (y / m) * 38 + "px)";
  };
  sky.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) {
      drag = null;
      stick.hidden = true;
    }
  };
  turbo.onpointerdown = (e) => {
    turbo.setPointerCapture(e.pointerId);
    boost = true;
  };
  turbo.onlostpointercapture = () => {
    boost = false;
  };
  el("[data-sl-home]").hidden = replay;
  if (replay) el("[data-sl-studio]").textContent = "← Studio";
  el("[data-sl-home]").onclick = home;
  el("[data-sl-studio]").onclick = () => {
    if (!replay && !foreign) host.frameView([4, 14, 10], [0, 10, -12], 0);
    studio();
  };
  el("[data-sl-help]").onclick = () => {
    pause();
    dialog.showModal();
  };
  el("[data-sl-close]").onclick = () => dialog.close();
  select.onchange = () => {
    if (!replay && !foreign) {
      level = Number(select.value);
      select.blur();
      load();
    }
  };
  next.onclick = () => {
    if (!replay && !foreign && level < routes.length - 1) {
      level++;
      load();
    }
  };
  start.onclick = toggle;
  const off = host.world.subscribeEvents((e) => {
    if (!creating && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      panel.hidden = true;
      dialog.close();
    }
  });
  document.title = "Sillage · Playground";
  load();
  const frames = host.subscribeFrame(advance);
  const state = () => ({
    id: "sillage",
    phase,
    ready: phase === "ready",
    level: level + 1,
    best,
    boost: boosted(),
    axes: "X right, Y up, flight toward -Z",
    ...game.state(),
  });
  return {
    state,
    advanceTime(ms: number) {
      advance(ms / 1000);
      return state();
    },
    dispose() {
      off();
      frames();
      events.abort();
      if (!foreign && poses.length) host.world.applyHostPoses(poses);
      host.setOrbitEnabled(orbit);
      document.title = oldTitle;
      panel.remove();
    },
  };
}
