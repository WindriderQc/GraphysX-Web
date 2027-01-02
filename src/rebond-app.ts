import type { PlatformHost } from "./platform-host";
import type { AgentWorldEntityState as Piece, AgentWorldHostPose } from "./agent-world-runtime";
import { buildRebond, match, target, tick, type Control } from "./rebond-scene";
import { recordMargin } from "./arcade-tour";
import "./rebond.css";

export function mountRebond(
  root: HTMLElement,
  host: PlatformHost,
  home: () => void,
  studio: () => void,
  replay = false,
) {
  const { api } = host,
    orbit = host.orbitEnabled,
    oldTitle = document.title;
  const recordKey = "graphysx.rebond.v1";
  let duel = false,
    foreign = false,
    creating = false,
    best = 0,
    elapsed = 0,
    unit = 1;
  let phase: "loading" | "error" | "ready" | "play" | "pause" | "end" = "loading";
  let game = match(false),
    pieces: Piece[] = [];
  const controls: Control[] = [{ axis: 0 }, { axis: 0 }],
    keys = new Set<string>(),
    pointers = new Map<number, number>();
  const panel = document.createElement("main");
  panel.className = "gx-rebond";
  panel.innerHTML = `
 <header><button data-rb-home>← Accueil</button><strong>REBOND <small>UNITY ARENA</small></strong><button data-rb-studio>Studio ↗</button></header>
 <div class="rb-score"><span>J1</span><b></b><small>5 BUTS</small><b></b><span></span></div>
 <div class="rb-court"></div>
 <footer><div role="status"></div><div class="rb-actions"><button data-rb-mode></button><button data-rb-start></button><button data-rb-help>Règles</button></div></footer>
 <dialog><h2>Rebond</h2><p>Défends ta ligne en bas de l’écran. Marque cinq buts en envoyant le palet au-delà de la ligne adverse. Vise avec les bords de ta raquette pour contourner le pilier. Le palet accélère à chaque frappe.</p>
 <p><b>J1 · turquoise</b> ← → ou glisse en bas.<br><b>J2 · corail</b> A / D ou Q / D ou glisse en haut.</p><p>Espace pour jouer ou faire pause. R pour recommencer. F pour le plein écran.</p>
 <p>Jeu Web dans le décor Unity d’origine. Le Studio conserve le mode et la position de départ en X des raquettes. Les essais ne changent pas le record solo.</p><button data-rb-close>Compris</button></dialog>`;
  root.append(panel);
  const el = (selector: string) => panel.querySelector<HTMLElement>(selector)!;
  const dialog = panel.querySelector("dialog")!,
    launch = panel.querySelector<HTMLButtonElement>("[data-rb-start]")!,
    mode = panel.querySelector<HTMLButtonElement>("[data-rb-mode]")!,
    court = el(".rb-court");
  function paint() {
    const { score, hits, hold, goalBy, longest } = game.state();
    const foe = duel ? "J2" : "Ordi";
    el(".rb-score span:last-child").textContent = foe;
    el(".rb-score b").textContent = String(score[0]);
    el(".rb-score b:last-of-type").textContent = String(score[1]);
    mode.hidden = replay;
    mode.textContent = duel ? "À deux ⇄" : "Solo ⇄";
    mode.setAttribute("aria-label", duel ? "À deux · passer en solo" : "Solo · jouer à deux");
    mode.disabled = phase === "play" || phase === "loading";
    launch.disabled = phase === "loading" || phase === "error";
    launch.textContent =
      phase === "play" ? "Pause" : phase === "pause" ? "Reprendre" : phase === "end" ? "Rejouer" : "Jouer";
    panel.dataset.phase = phase;
    const winner = score[0] === target ? "J1" : foe;
    el("[role=status]").textContent =
      phase === "loading"
        ? "Préparation du terrain…"
        : phase === "error"
          ? "Vérifie le terrain, le palet et les deux raquettes dans le Studio."
          : phase === "ready"
            ? duel
              ? "J1 en bas ← →   ·   J2 en haut A / D ou Q / D"
              : "En bas, glisse ou utilise ← → pour défendre ta ligne."
            : phase === "pause"
              ? "Match en pause"
              : phase === "end"
                ? winner + " gagne ! · Meilleur échange " + longest
                : hold
                  ? "But de " + (goalBy === 0 ? "J1" : foe) + " !"
                  : "Échange " + hits + (!duel && !replay ? "   ·   Record " + best : "");
  }
  function frame() {
    if (foreign) return;
    const short = innerHeight < 520 && innerWidth > innerHeight;
    unit = Math.max(1, Math.min(innerWidth - (short ? 320 : 10), innerHeight - (short ? 10 : 205))) / 42;
    const distance = innerHeight / (2 * unit * Math.tan((host.camera.fov * Math.PI) / 360));
    host.frameView([0, distance, 0.01], [0, 0, 0], 0);
  }
  function pose() {
    if (!pieces.length || foreign) return;
    const { pads, puck } = game.state();
    const poses: AgentWorldHostPose[] = pieces.map((p, i) => ({
      id: p.id,
      position: [i === 2 ? puck.x : pads[i], p.position[1], i === 2 ? puck.z : p.position[2]],
      quaternion: [0, 0, 0, 1],
    }));
    host.world.applyHostPoses(poses);
  }
  function clear() {
    keys.clear();
    pointers.clear();
    for (const c of controls) {
      c.axis = 0;
      delete c.aim;
    }
  }
  function reset() {
    clear();
    elapsed = 0;
    game = match(
      duel,
      pieces.slice(0, 2).map((p) => ({ x: p.position[0], half: (p.geometry.width * p.scale[0]) / 2 })),
    );
    phase = "ready";
    pose();
    paint();
  }
  function refresh() {
    const surface = api.query({ ids: ["rb-court"] })[0];
    if (surface?.asset?.status === "loading") return;
    const actors = ["rb-pad-0", "rb-pad-1", "rb-puck"].map((id) => api.query({ ids: [id] })[0]);
    if (
      surface?.asset?.status !== "ready" ||
      !surface.visible ||
      actors.some(
        (p, i) =>
          !p?.visible ||
          p.parentId ||
          p.rotationDegrees.some((n) => Math.abs(n) > 0.001) ||
          (i === 2
            ? p.type !== "sphere"
            : p.type !== "box" ||
              p.position[2] !== 12 * (1 - i * 2) ||
              p.geometry.width * p.scale[0] < 1 ||
              p.geometry.width * p.scale[0] > 12 ||
              Math.abs(p.position[0]) + (p.geometry.width * p.scale[0]) / 2 > 12.81),
      )
    ) {
      phase = "error";
      paint();
      return;
    }
    pieces = actors;
    duel = pieces[2].tags.includes("rebond-local");
    reset();
  }
  function load() {
    phase = "loading";
    pieces = [];
    if (!replay) {
      creating = true;
      try {
        const res = api.create(buildRebond(duel));
        if (!res.ok) throw Error(res.error);
      } finally {
        creating = false;
      }
    }
    api.pause(true);
    host.setOrbitEnabled(false);
    frame();
    paint();
    refresh();
  }
  function step(seconds: number) {
    if (foreign || dialog.open || document.hidden) return;
    if (phase === "loading") return refresh();
    if (phase !== "play" || seconds <= 0) return;
    const prev = game.state();
    elapsed += seconds;
    while (elapsed >= tick) {
      game.step(controls);
      elapsed -= tick;
      if (game.finished()) {
        elapsed = 0;
        break;
      }
    }
    pose();
    const s = game.state();
    if (s.done) {
      phase = "end";
      if (!duel && !replay && s.score[0] === target) recordMargin(target - s.score[1]);
      if (!duel && !replay && s.longest > best) {
        best = s.longest;
        try {
          localStorage.setItem(recordKey, String(best));
        } catch {
          /* Optional storage. */
        }
      }
    }
    if (s.done || s.hits !== prev.hits || !!s.hold !== !!prev.hold) paint();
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
    if (foreign || dialog.open || launch.disabled) return;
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
    if (foreign || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
    const down = e.type === "keydown";
    if (!["ArrowLeft", "ArrowRight", "KeyQ", "KeyA", "KeyD", "Space", "KeyR", "KeyF"].includes(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (down && e.code === "Space") return toggle();
    if (down && e.code === "KeyR" && pieces.length) return reset();
    if (down && e.code === "KeyF") {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.().catch(() => {});
      return;
    }
    if (down) keys.add(e.code);
    else keys.delete(e.code);
    controls[0].axis = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
    controls[1].axis = Number(keys.has("KeyD")) - Number(keys.has("KeyQ") || keys.has("KeyA"));
    for (const c of controls) if (c.axis) delete c.aim;
  }
  window.addEventListener("keydown", key, opts);
  window.addEventListener("keyup", key, opts);
  court.onpointerdown = (e) => {
    if (phase !== "play") return;
    const i = duel && e.clientY < innerHeight / 2 ? 1 : 0;
    court.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, i);
    controls[i].aim = (e.clientX - innerWidth / 2) / unit;
  };
  court.onpointermove = (e) => {
    const i = pointers.get(e.pointerId);
    if (i !== undefined) controls[i].aim = (e.clientX - innerWidth / 2) / unit;
  };
  court.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
  };
  el("[data-rb-home]").hidden = replay;
  if (replay) el("[data-rb-studio]").textContent = "← Studio";
  el("[data-rb-home]").onclick = home;
  el("[data-rb-studio]").onclick = studio;
  el("[data-rb-help]").onclick = () => {
    pause();
    dialog.showModal();
  };
  el("[data-rb-close]").onclick = () => dialog.close();
  mode.onclick = () => {
    if (!replay && !foreign) {
      duel = !duel;
      load();
    }
  };
  launch.onclick = toggle;
  const off = host.world.subscribeEvents((e) => {
    if (!creating && e.type === "world.loaded" && e.data.reason === "replace") {
      foreign = true;
      panel.hidden = true;
      dialog.close();
    }
  });
  try {
    const n = Number(localStorage.getItem(recordKey));
    if (Number.isSafeInteger(n) && n > 0) best = n;
  } catch {
    /* Optional storage. */
  }
  document.title = "Rebond · Unity Arena";
  load();
  const frames = host.subscribeFrame(step);
  const state = () => ({
    id: "rebond",
    ready: phase === "ready",
    phase,
    duel,
    best,
    axes: "X right, Z down",
    ...game.state(),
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
      if (!foreign && pieces.length)
        host.world.applyHostPoses(
          pieces.map((p) => ({ id: p.id, position: p.position, quaternion: [0, 0, 0, 1] })),
        );
      host.setOrbitEnabled(orbit);
      document.title = oldTitle;
      panel.remove();
    },
  };
}
