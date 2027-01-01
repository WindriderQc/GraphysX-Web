import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import { buildZombieKiller, hunts, huntId, huntMap, bestRescue, type HuntMap, type Rescue, ZOMBIE_PLAYER, ZOMBIE_SOURCE, type ZombieSource } from "./zombiekiller-scene";
import { fireHuntShot, keepHuntPoses } from "./hunt-controls";
import "./zombiekiller.css";

export function mountZombieKiller(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void) {
  const { api } = host, abort = new AbortController(), oldOrbit = host.orbitEnabled, oldTitle = document.title;
  let disposed = false, creating = false, loaded = false, foreign = false, ready = false, playing = false, following = false, sampled = 0, error = "";
  let map = huntMap(new URLSearchParams(location.search).get("hunt"));
  let source: ZombieSource | undefined, recorded = false;
  const records = new Map<HuntMap, Rescue>();
  const storageKey = () => "graphysx.zombiekiller.v1." + map;
  const score = (r: Rescue) => r.saved + "/" + hunts[map].humans + " sauvés · " + r.seconds.toFixed(1).replace(".", ",") + " s";
  const held = new Set<string>(), forward = new Vector3(), right = new Vector3(), move = new Vector3();
  const surface = document.createElement("main"); surface.className = "gx-zk";
  surface.innerHTML = `<header class="gx-zk-header"><button data-zk-home>← Accueil</button><span>Archives / ZombieKiller</span><button data-zk-menu hidden>Chasses</button><button data-zk-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-zk-menu"><p class="gx-zk-kicker">LA CHASSE RETROUVÉE</p><h1>Roule.<br> Vise.<br> Protège.</h1><p>Élimine les infectés avec ta bille ou tes tirs. Sauve le plus d’humains possible, puis améliore ton temps.</p>
      <nav class="gx-zk-choices" aria-label="Choisir une chasse">
        <button data-zk-map="classic">Les cryptes</button><button data-zk-map="breach">La percée</button><button data-zk-map="siege">Le siège</button>
      </nav><p data-zk-mission></p><button class="gx-zk-primary" data-zk-start disabled>Chargement…</button><p class="gx-zk-note"></p><details><summary>Commandes et origine</summary><p>Flèches / WASD : rouler · Espace : sauter · B : tirer · P / Échap : pause · R : recommencer. Les boutons à l’écran fonctionnent aussi au toucher.</p><p>La cage SuperCage.x, les textures FireArrow800 et metal13, les sphères humaines et le contrôleur sont attestés dans le C++.</p><p>Les cryptes et l’infection viennent de la première reprise Web. La percée et Le siège sont deux créations Web dans le décor Unity. Les départs, la physique et les records sont adaptés. Les flammes utilisent les 50 images TV3D.</p></details><p data-zk-notice role="status"></p></section>
    <section class="gx-zk-hud" hidden><div><span>HUMAINS <b data-zk-humans>14</b></span><span>INFECTÉS <b data-zk-zombies>10</b></span><span>ÉLIMINÉS <b data-zk-defeated>0</b></span></div><p data-zk-result role="status">Élimine les infectés · B pour tirer</p><nav><button data-zk-pause>Pause</button><button data-zk-fire>Tirer · B</button><button data-zk-restart>Repartir</button><button data-zk-camera>Tout voir</button></nav></section>
    <nav class="gx-zk-touch" aria-label="Déplacer la bille" hidden><button data-zk-dir="up" aria-label="Rouler vers le haut">↑</button><div><button data-zk-dir="left" aria-label="Rouler à gauche">←</button><button data-zk-dir="down" aria-label="Rouler vers le bas">↓</button><button data-zk-dir="right" aria-label="Rouler à droite">→</button></div><button data-zk-jump>Sauter</button></nav>`;
  root.append(surface); document.title = "ZombieKiller · La chasse retrouvée · GraphysX";
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => surface.querySelector<T>(selector)!;
  const owned = () => loaded && !foreign && host.world.getClock().worldId === huntId(map);
  const active = () => owned() && playing && !host.world.getClock().paused && api.rules.status()?.phase === "running";
  const send = () => {
    if (!owned() || !ready) return;
    move.set(0, 0, 0);
    if (active()) {
      const up = Number(held.has("ArrowUp") || held.has("KeyW") || held.has("up")) - Number(held.has("ArrowDown") || held.has("KeyS") || held.has("down"));
      const side = Number(held.has("ArrowRight") || held.has("KeyD") || held.has("right")) - Number(held.has("ArrowLeft") || held.has("KeyA") || held.has("left"));
      host.camera.getWorldDirection(forward); forward.y = 0; forward.normalize(); right.crossVectors(forward, host.camera.up).normalize(); move.addScaledVector(forward, up).addScaledVector(right, side);
    }
    api.steerLive(ZOMBIE_PLAYER, move.lengthSq() > 1e-8 ? { headingDegrees: Math.atan2(move.x, -move.z) * 180 / Math.PI, thrust: 1, turn: 0 } : { thrust: 0, turn: 0 });
  };
  const release = () => { held.clear(); send(); };
  const frame = () => {
    if (!owned()) return;
    if (following) { const p = api.query({ ids: [ZOMBIE_PLAYER] })[0]; if (p) host.frameView([p.position[0], p.position[1] + 18, p.position[2] + 22], [p.position[0], 0, p.position[2] - 3], 0); }
    else if (matchMedia("(max-width:740px)").matches) host.frameView([0, 49, 46], [0, 0, 5], 0);
    else host.frameView([25, 27, 30], [-5, 0, 0], 0);
  };
  const render = () => {
    const run = api.rules.status(), counts = run?.hunt;
    const mission = hunts[map];
    if (owned() && ready && playing && !recorded && counts && run?.phase === "complete" && !run.desynced) {
      recorded = true;
      const best = bestRescue(map, records.get(map) ?? null, {saved:counts.humans, seconds:run.elapsedSeconds});
      if (best) {
        records.set(map,best);
        try { localStorage.setItem(storageKey(), JSON.stringify(best)); } catch { /* Session only. */ }
      }
    }
    const best = records.get(map);
    el("[data-zk-menu]").hidden = !playing || foreign;
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-zk-map]")) {
      button.disabled = !source || foreign;
      button.setAttribute("aria-pressed",String(button.dataset.zkMap === map));
    }
    el("[data-zk-mission]").textContent = mission.hint;
    el(".gx-zk-note").textContent = (map === "classic" ? "Cour" : "Octogone Unity · défi Web") +
      ` · ${mission.humans} humains · ${mission.zombies} infectés · ${mission.grace} s avant contagion` + (best ? " · Record " + score(best) : "");
    el(".gx-zk-menu").hidden = playing; el(".gx-zk-hud").hidden = !playing; el(".gx-zk-touch").hidden = !playing || !active();
    el<HTMLButtonElement>("[data-zk-start]").disabled = !owned() || !ready;
    el("[data-zk-start]").textContent = ready ? "Jouer · " + mission.title : "Chargement…";
    el("[data-zk-notice]").textContent = error || (foreign ? "Une autre scène est ouverte. Le Studio la conservera." : ready ? "Prêt · cage et textures d’origine chargées." : "Chargement de la cage et des textures…");
    for (const [key, value] of [["humans", counts?.humans ?? 14], ["zombies", counts?.zombies ?? 10], ["defeated", counts?.defeated ?? 0]] as const) el(`[data-zk-${key}]`).textContent = String(value);
    el("[data-zk-result]").textContent = run?.phase === "complete" ?
      "Arène libérée ! " + score({saved:counts?.humans ?? 0,seconds:run.elapsedSeconds}) + (best ? " · Record " + score(best) : "") :
      host.world.getClock().paused ? "Pause · ta scène reste en place" :
      mission.title + " · " + (run?.elapsedSeconds ?? 0).toFixed(1).replace(".", ",") + " s · " +
      ((run?.elapsedSeconds ?? 0) < mission.grace ? "Contagion dans " + Math.ceil(mission.grace - (run?.elapsedSeconds ?? 0)) + " s" : "Contagion active");
    el("[data-zk-pause]").textContent = host.world.getClock().paused ? "Reprendre" : "Pause";
    el<HTMLButtonElement>("[data-zk-pause]").disabled = run?.phase !== "running";
    el<HTMLButtonElement>("[data-zk-fire]").disabled = !active();
    el("[data-zk-camera]").textContent = following ? "Tout voir" : "Suivre ma bille";
  };
  const start = () => { if (!owned() || !ready) return; release(); recorded = false; api.rules.reset(); playing = true; following = true; host.setOrbitEnabled(false); api.pause(false); frame(); render(); };
  const pause = () => { if (!owned() || !playing || api.rules.status()?.phase !== "running") return; release(); api.pause(!host.world.getClock().paused); render(); };
  const jump = () => { if (active()) api.steer(ZOMBIE_PLAYER, { jump: 1 }); };
  const studio = () => { if (owned()) { release(); keepHuntPoses(api); } onStudio(); };
  el("[data-zk-home]").onclick = onHome; el("[data-zk-studio]").onclick = studio;
  el("[data-zk-start]").onclick = start; el("[data-zk-restart]").onclick = start; el("[data-zk-pause]").onclick = pause;
  el("[data-zk-fire]").onclick = () => { if (active()) fireHuntShot(api); }; el("[data-zk-jump]").onclick = jump;
  el("[data-zk-camera]").onclick = () => { release(); following = !following; host.setOrbitEnabled(!following); frame(); render(); };
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-zk-dir]")) {
    button.onpointerdown = e => { e.preventDefault(); button.setPointerCapture(e.pointerId); held.add(button.dataset.zkDir!); send(); };
    const up = () => { held.delete(button.dataset.zkDir!); send(); };
    button.onpointerup = up; button.onpointercancel = up; button.onlostpointercapture = up;
  }
  const keydown = (event: KeyboardEvent) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((event.target as HTMLElement)?.tagName) || !owned() || !playing) return;
    if (/^Arrow/.test(event.code) || /^Key[WASD]$/.test(event.code)) { event.preventDefault(); held.add(event.code); send(); }
    else if (!event.repeat) {
      if (event.code === "Space") { event.preventDefault(); jump(); }
      if (event.code === "KeyB" && active()) fireHuntShot(api);
      if (event.code === "KeyP" || event.code === "Escape") { event.preventDefault(); pause(); }
      if (event.code === "KeyR") start();
    }
  };
  const keyup = (event: KeyboardEvent) => { if (held.delete(event.code)) send(); };
  window.addEventListener("keydown", keydown); window.addEventListener("keyup", keyup); window.addEventListener("blur", release); window.addEventListener("resize", frame);
  const unsubscribe = host.world.subscribeEvents(event => { if (event.type === "world.loaded" && !creating && event.data.reason === "replace") { foreign = true; ready = false; held.clear(); render(); } });
  const frames = host.subscribeFrame(() => {
    if (disposed || !owned()) return;
    if (!ready) {
      const models = api.query({ type: "model" }), failed = models.find(m => m.asset?.status === "error");
      if (failed) { error = failed.asset?.error ?? "Modèle indisponible"; render(); return; }
      if (models.length === (map === "classic" ? 2 : 3) && models.every(m => m.asset?.status === "ready")) { ready = true; api.step(.5); api.rules.reset(); api.pause(true); frame(); render(); }
    }
    // The camera follows the same physics pose rendered in this host frame. Only the
    // DOM HUD is sampled at 10 Hz; sharing that throttle made movement visibly jump.
    if (following) frame();
    if (performance.now() - sampled > 100) { sampled = performance.now(); if (api.rules.status()?.phase === "complete" && playing && !host.world.getClock().paused) { release(); api.pause(true); } render(); }
  });
  const choose = (next: HuntMap) => {
    if (disposed || foreign || !source) return;
    release(); api.pause(true);
    ready = loaded = playing = following = recorded = false;
    map = next; error = "";
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey()) ?? "null");
      const best = saved && bestRescue(map,records.get(map) ?? null,saved);
      if (best) records.set(map,best);
    } catch { /* Ignore unavailable or malformed storage. */ }
    creating = true;
    try {
      const result = api.create(buildZombieKiller(source,map));
      if (!result.ok) { error = result.error ?? "Arène indisponible"; render(); return; }
    } finally { creating = false; }
    loaded = true; api.pause(true); host.setMode("scene"); host.setOrbitEnabled(oldOrbit);
    host.applyEnvironment(); frame(); render();
    const url = new URL(location.href);
    if (map === "classic") url.searchParams.delete("hunt");
    else url.searchParams.set("hunt",map);
    history.replaceState(null,"",url.pathname + url.search);
  };
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-zk-map]")) {
    button.onclick = () => choose(huntMap(button.dataset.zkMap ?? null));
  }
  el("[data-zk-menu]").onclick = () => choose(map);
  void fetch(ZOMBIE_SOURCE, { signal: abort.signal }).then(async response => { if (!response.ok) throw Error("Source HTTP " + response.status); return await response.json() as ZombieSource; }).then(record => {
    source = record;
    choose(map);
  }).catch((cause: unknown) => { if (!disposed && !foreign) { error = cause instanceof Error ? cause.message : String(cause); render(); } });
  render();
  const state = () => ({ id: "zombiekiller", map, best: records.get(map) ?? null, ready: owned() && ready, foreign, phase: foreign ? "foreign" : error ? "error" : !ready ? "loading" : !playing ? "menu" : api.rules.status()?.phase === "complete" ? "complete" : "running", paused: host.world.getClock().paused, following, notice: error, run: api.rules.status(), player: api.query({ ids: [ZOMBIE_PLAYER] })[0], actors: api.query({ tag: "hunt-actor" }) });
  return { state, advanceTime: (ms: number) => { if (!Number.isFinite(ms) || ms < 0) throw Error("Non-negative milliseconds required"); if (active() && ms) api.step(Math.min(ms / 1000, 30)); if (following) frame(); render(); return state(); }, dispose: () => {
    if (disposed) return; release(); if (owned()) api.pause(true); disposed = true; abort.abort(); unsubscribe(); frames();
    window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); window.removeEventListener("blur", release); window.removeEventListener("resize", frame); host.setOrbitEnabled(oldOrbit); document.title = oldTitle; surface.remove();
  } };
}
