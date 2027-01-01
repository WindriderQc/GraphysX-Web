import { Box3, Mesh, Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldVector3 } from "./agent-world-runtime";
import type { ArchiveRevivalApplication } from "./archive-revival-app";
import { ATMEL_MARKERS, buildBallzTracks, trackViewCommands, TRACKS_SOURCE_URL, TRACKS_WORLD_ID, type TrackSource, type TrackView } from "./archive-ballz-tracks-scene";
import { buildLegacyBallzHost, buildRacinxPhysics, isLegacyHostTrack } from "./archive-legacy-ballz-hosts";
import { buildDescent, descentLabel, descentOrder, nextDescent } from "./ballz-descents";
import "./archive-revival.css";
const vec = (v: Vector3) => v.toArray() as AgentWorldVector3;

/** Source models remain authored objects; the optional drop uses the shared physics API. */
export function mountArchiveTracks(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void): ArchiveRevivalApplication {
  const { api } = host, previous = { title: document.title, orbit: host.orbitEnabled };
  let disposed = false, creating = false, loaded = false, foreign = false, framed = false, ready = false, pendingDrop = false, resumeDrop = false, notice = "", sampled = 0;
  let source: TrackSource | null = null, selected = "slide1-atmel-active", view: TrackView = "source";
  let descent: string | undefined, preparing = false;
  let unbindRestart: (() => void) | undefined, unbindStudio: (() => void) | undefined;
  let unbindRace: (() => void) | undefined;
  const ephemeralEntities = new Set<string>();
  let authored = false, inReset = false;
  const unbindPlay = () => { unbindRestart?.(); unbindStudio?.(); unbindRace?.(); };
  let markerFocus = false, following = false, followInitialized = false;
  const followCenter = new Vector3(), ballPosition = new Vector3(), chaseOffset = new Vector3();
  const requestedTrack = new URLSearchParams(location.search).get("track");
  const abort = new AbortController(), compact = matchMedia("(max-width:740px)");
  document.title = "BallZ · pistes retrouvées · GraphysX"; host.setOrbitEnabled(true); host.cancelCameraMove();
  const surface = document.createElement("div"); surface.className = "gx-revival";
  surface.innerHTML = `<header class="gx-revival-header"><button type="button" data-tracks-home>← Accueil</button><span>Archives / Pistes BallZ</span><button type="button" data-tracks-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-revival-card" aria-labelledby="tracks-title"><p class="gx-revival-eyebrow">MODÈLES ET COMPOSITIONS D’ORIGINE</p><h1 id="tracks-title">Les pistes BallZ</h1><p class="gx-revival-lead">Neuf tracés jouables. Choisis une descente ou commence la série par les terrasses.</p>
    <label class="gx-revival-model-picker">Choisir une maquette<select data-tracks-select aria-label="Maquette BallZ"></select></label>
    <button type="button" data-descent-first hidden>Voir le départ de la série ↗</button>
    <div data-descent-row hidden>
      <div class="gx-revival-actions"><button type="button" data-descent-play></button></div>
      <p class="gx-revival-status">Défi Web · trois anneaux puis la cible turquoise. ↑ avance, ↓ freine, ← → dirigent.</p>
    </div>
    <div class="gx-revival-views"><button type="button" data-tracks-source>Vue source</button><button type="button" data-tracks-compare>Comparer Slide 1</button><button type="button" data-tracks-markers>Repères Atmel</button></div>
    <div class="gx-revival-actions" data-tracks-host-row hidden><button type="button" data-tracks-host>Assemblage d’époque ↗ Studio</button><button type="button" data-tracks-physics hidden>Banc physique ↗ Studio</button></div>
    <div class="gx-revival-actions"><button type="button" data-tracks-frame>Tout cadrer</button><button type="button" data-tracks-drop>Lâcher la balle</button></div>
    <div class="gx-revival-actions" data-tracks-trial-actions hidden><button type="button" data-tracks-pause>Pause</button><button type="button" data-tracks-step>Un pas</button><button type="button" data-tracks-reset>Recommencer</button><button type="button" data-tracks-follow>Suivre la bille</button></div>
    <p class="gx-revival-status" data-tracks-status role="status">Chargement des maquettes…</p><p class="gx-revival-status" data-tracks-speed hidden></p>
    <details data-tracks-evidence><summary>Origine et reprise</summary><div data-tracks-evidence-list></div></details></section>`;
  root.append(surface);
  const el = <T extends HTMLElement>(selector: string) => surface.querySelector<T>(selector)!;
  const select = el<HTMLSelectElement>("[data-tracks-select]"), status = el<HTMLElement>("[data-tracks-status]");
  const owned = () => loaded && !foreign && host.world.getClock().worldId === TRACKS_WORLD_ID;
  const inRun = () => !disposed && !foreign && descent && host.world.getClock().worldId === descent;
  const displayScale = () => source?.models.find(m => m.id === source?.ids[0])?.normalization?.displayScale;
  const markerIds = () => api.query({ tag: "atmel-debug-marker" }).map(entity => entity.id);
  const setFollowing = (active: boolean) => {
    if (following === active) return;
    following = active; followInitialized = false;
    host.cancelCameraMove(); host.setOrbitEnabled(!active);
  };
  const updateFollow = (delta: number) => {
    if (!following || !owned() || pendingDrop || view !== "trial") return;
    const camera = source?.assembly.camera, scale = displayScale();
    const ball = host.world.getEntityObject("tracks-trial-ball");
    if (!camera || !scale || !ball) return;
    ball.getWorldPosition(ballPosition);
    if (followInitialized && followCenter.distanceToSquared(ballPosition) < 1e-8) return;
    if (followInitialized) followCenter.lerp(ballPosition, 1 - Math.exp(-8 * Math.max(0, delta)));
    else { followCenter.copy(ballPosition); followInitialized = true; }
    chaseOffset.set(camera.offset[0], camera.offset[1], -camera.offset[2]).multiplyScalar(scale);
    host.frameView(vec(ballPosition.copy(followCenter).add(chaseOffset)), vec(followCenter), 0);
  };
  const nativeVelocity = () => {
    const velocity = api.query({ ids: ["tracks-trial-ball"] })[0]?.physics?.linearVelocity, scale = displayScale();
    return velocity && scale ? [velocity[0] / scale, velocity[1] / scale, -velocity[2] / scale] : null;
  };
  const frame = (ids?: string[]) => {
    if (!owned() || !ready) return;
    const entities = api.query(), byId = new Map(entities.map(e => [e.id, e])), bounds = new Box3();
    for (const e of entities) {
      if (!(ids ? ids.includes(e.id) : ["model", "mesh", "box", "sphere", "plane"].includes(e.type))) continue;
      let p: typeof e | undefined = e, visible = true;
      while (p) { if (!p.visible) { visible = false; break; } p = p.parentId ? byId.get(p.parentId) : undefined; }
      if (!visible) continue;
      const object = host.world.getEntityObject(e.id); if (!object) continue; object.updateWorldMatrix(true, true);
      object.traverseVisible(child => { if (child instanceof Mesh) { child.geometry.computeBoundingBox(); if (child.geometry.boundingBox) bounds.union(child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld)); } });
    }
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const direction = new Vector3(1, .7, 1).normalize(), right = new Vector3(direction.z, 0, -direction.x).normalize(), up = new Vector3().crossVectors(direction, right).normalize();
    const card = el<HTMLElement>(".gx-revival-card").getBoundingClientRect(), top = el<HTMLElement>(".gx-revival-header").getBoundingClientRect().bottom + 14;
    const safe = compact.matches ? { left: 16, top, width: innerWidth - 32, height: Math.max(80, card.top - top - 14) } : { left: card.right + 20, top, width: Math.max(160, innerWidth - card.right - 44), height: innerHeight - top - 28 };
    const extent = (axis: Vector3) => Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z;
    const tangent = Math.tan(host.camera.fov * Math.PI / 360), aspect = host.camera.aspect;
    const distance = Math.max(2, extent(right) / (tangent * aspect * safe.width / innerWidth), extent(up) / (tangent * safe.height / innerHeight)) * 1.12 + extent(direction);
    const x = (safe.left + safe.width / 2) / innerWidth * 2 - 1, y = 1 - (safe.top + safe.height / 2) / innerHeight * 2;
    const target = center.clone().addScaledVector(right, -x * distance * tangent * aspect).addScaledVector(up, -y * distance * tangent);
    host.frameView(vec(target.clone().addScaledVector(direction, distance)), vec(target), 0);
  };
  const change = (next: TrackView, id = selected, play = false) => {
    if (!owned() || !ready || !source) return;
    const doc = api.exportDocument(); if (!doc) return; api.pause(true);
    creating = true;
    let result;
    try { result = api.transaction(trackViewCommands(source, doc, id, next)); } finally { creating = false; }
    if (!result.ok) { notice = result.error ?? "La scène est conservée."; render(); return; }
    setFollowing(false); markerFocus = next === "markers";
    notice = ""; pendingDrop = next === "trial"; resumeDrop = play; view = next; selected = id; render(); frame(markerFocus ? markerIds() : undefined);
  };
  const render = () => {
    if (disposed) return;
    if (inRun()) {
      if (preparing) {
        const models = api.query({ type: "model" });
        const collision = models.find(m => m.id === "slope")?.physics?.collider.effective;
        if (models.some(m => m.asset?.status === "error") || collision === "error") {
          preparing = false;
          status.textContent = "Chargement impossible. Le Studio peut conserver la scène.";
        } else if ((collision === "trimesh" || (selected === "level-steps" &&
          api.query({ tag: "descent-step" }).filter(e => e.physics?.mode === "static").length === 10)) && models.every(m => m.asset?.status === "ready")) {
          preparing = false;
          surface.hidden = true;
          host.setMode("play");
          api.pause(false);
        }
      }
      return;
    }
    if (owned()) {
      const models = api.query({ type: "model" }); ready = models.every(m => m.asset?.status === "ready");
      const error = models.find(m => m.asset?.status === "error"); if (error) notice = error.asset?.error ?? "Un modèle n’a pas pu être chargé.";
      const tags = api.query({ ids: ["tracks-selection"] })[0]?.tags ?? [];
      view = (tags.find(t => t.startsWith("tracks-view:"))?.slice(12) ?? view) as TrackView;
      selected = tags.find(t => t.startsWith("tracks-asset:"))?.slice(13) ?? selected;
      if (view !== "trial") setFollowing(false);
      if (view !== "markers") markerFocus = false;
      if (select.value !== selected) select.value = selected;
      if (pendingDrop) {
        const bodies = api.query({ ids: ["tracks-trial-ball", "tracks-trial-slide"] });
        if (bodies.some(e => e.physics?.collider.effective === "error")) { pendingDrop = false; notice = "Collision indisponible. La scène est conservée dans le Studio."; }
        else if (bodies.length === 2 && bodies.every(e => e.physics && !["pending", "error"].includes(e.physics.collider.effective))) { pendingDrop = false; if (resumeDrop) api.pause(false); }
      }
    }
    const disabled = !owned() || !ready;
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-tracks-source],[data-tracks-compare],[data-tracks-frame],[data-tracks-drop]")) button.disabled = disabled;
    el<HTMLButtonElement>("[data-tracks-markers]").disabled = disabled || !source?.assembly.rings?.geometry;
    el<HTMLElement>("[data-tracks-host-row]").hidden = view !== "source" || !isLegacyHostTrack(selected);
    el<HTMLButtonElement>("[data-tracks-host]").disabled = disabled;
    el<HTMLButtonElement>("[data-tracks-physics]").hidden = selected !== "ballz-track1";
    el<HTMLButtonElement>("[data-tracks-physics]").disabled = disabled;
    const label = descentLabel(selected);
    el<HTMLButtonElement>("[data-descent-first]").disabled = disabled;
    el<HTMLButtonElement>("[data-descent-first]").hidden = disabled || view !== "source" || selected === "level-slides";
    el<HTMLElement>("[data-descent-row]").hidden = view !== "source" || !label;
    const launch = el<HTMLButtonElement>("[data-descent-play]");
    launch.disabled = disabled || !label;
    launch.textContent = "Jouer · " + (label ?? "");
    select.disabled = disabled;
    el<HTMLElement>("[data-tracks-trial-actions]").hidden = view !== "trial";
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-tracks-pause],[data-tracks-step],[data-tracks-reset],[data-tracks-follow]")) button.disabled = disabled || view !== "trial" || pendingDrop;
    el<HTMLButtonElement>("[data-tracks-follow]").disabled ||= !source?.assembly.camera;
    el<HTMLElement>("[data-tracks-follow]").setAttribute("aria-pressed", String(following));
    el<HTMLButtonElement>("[data-tracks-step]").disabled ||= !host.world.getClock().paused;
    el<HTMLButtonElement>("[data-tracks-pause]").textContent = host.world.getClock().paused ? "Animer" : "Pause";
    el<HTMLElement>("[data-tracks-source]").setAttribute("aria-pressed", String(view === "source")); el<HTMLElement>("[data-tracks-compare]").setAttribute("aria-pressed", String(view === "compare"));
    el<HTMLElement>("[data-tracks-markers]").setAttribute("aria-pressed", String(view === "markers"));
    const speed = el<HTMLElement>("[data-tracks-speed]"), velocity = view === "trial" && !disabled && !pendingDrop ? nativeVelocity() : null;
    speed.hidden = velocity === null;
    if (velocity) speed.textContent = `Vitesse X / Y / Z · ${velocity.map(value => Math.trunc(value) || 0).join(" / ")} (unités source/s Web)`;
    const current = source?.models.find(m => m.id === selected);
    status.textContent = foreign ? "Une autre scène est ouverte. Le Studio la conservera." : notice || (!ready ? "Chargement des maquettes…" : pendingDrop ? "Préparation des collisions…" : view === "compare" ? "Deux fichiers Slide 1 différents : 566 et 282 sommets. Échelles de comparaison adaptées." : view === "trial" ? "Essai actuel · collisions des modèles d’origine · chute accélérée à l’échelle de présentation" : view === "markers" ? "100 sphères de débogage d’Atmel · position d’origine, bien au-dessus de la piste · Tout cadrer montre leur disposition complète." : `${current?.vertices} sommets · ${current?.triangles} triangles · ${current?.materialGroups} groupes de matériaux`);
  };
  function startDescent() {
    if (!source || !owned() || !ready || view !== "source" || !descentLabel(selected)) return;
    if (authored) { notice = "Conserve tes modifications dans le Studio avant de jouer."; render(); return; }
    openCourse(selected);
  }
  function openCourse(id: string) {
    if (!source || foreign || disposed) return;
    const course = buildDescent(source, id);
    unbindPlay();
    host.setMode("scene");
    api.pause(true);
    creating = true;
    try {
      const result = api.create(course);
      if (!result.ok) { notice = result.error ?? "Défi indisponible."; render(); return; }
    } finally { creating = false; }
    ephemeralEntities.clear();
    selected = id;
    descent = course.id;
    unbindStudio = host.bindPresentationStudio(() => {
      if (!inRun()) return;
      resetDescent();
      const spawn = api.rules.get()?.spawn?.position;
      if (spawn) api.update("runner", { transform: { position: spawn } });
      onStudio();
    });
    unbindRace = host.bindRaceActions(() => {
      if (!inRun()) return undefined;
      const next = nextDescent(selected);
      return { home: returnToGallery, ...(!authored && next && { next: () => openCourse(next) }) };
    });
    unbindRestart = host.bindPresentationRestart(() => {
      if (!inRun()) return;
      host.setMode("scene");
      api.pause(true);
      resetDescent();
      host.setMode("play");
      api.pause(false);
    });
    surface.hidden = false;
    host.setMode("scene");
    api.pause(true);
    host.applyEnvironment();
    preparing = true;
    for (const control of surface.querySelectorAll<HTMLButtonElement | HTMLSelectElement>("button,select")) {
      control.disabled = !control.matches("[data-tracks-home],[data-tracks-studio]");
    }
    status.textContent = "Préparation de la descente…";
    render();
  }
  function returnToGallery() {
    if (!inRun() || !source) return;
    if (authored) { onStudio(); return; }
    unbindPlay();
    host.setMode("scene");
    creating = true;
    try {
      const result = api.create(buildBallzTracks(source, selected));
      if (!result.ok) { onStudio(); return; }
    } finally { creating = false; }
    api.pause(true);
    descent = undefined;
    ready = framed = false;
    surface.hidden = false;
    render();
  }
  function resetDescent() {
    inReset = true;
    try {
      api.steer("runner", { thrust: 0, turn: 0, headingDegrees: 0 });
      for (const ring of api.query({ tag: "collectible" })) if (!ring.visible) api.update(ring.id, { visible: true });
      api.rules.reset();
    } finally { inReset = false; }
  }
  el<HTMLElement>("[data-descent-first]").addEventListener("click", () => change("source", "level-slides"));
  el<HTMLElement>("[data-descent-play]").addEventListener("click", startDescent);
  el<HTMLElement>("[data-tracks-home]").addEventListener("click", onHome);
  el<HTMLElement>("[data-tracks-studio]").addEventListener("click", () => { if (owned()) api.pause(true); onStudio(); });
  select.addEventListener("change", () => change("source", select.value));
  el<HTMLElement>("[data-tracks-source]").addEventListener("click", () => change("source"));
  el<HTMLElement>("[data-tracks-compare]").addEventListener("click", () => change("compare"));
  el<HTMLElement>("[data-tracks-markers]").addEventListener("click", () => change("markers", source?.ids[0]));
  const openHost = (physical: boolean) => {
    if (!owned() || !ready || !source || view !== "source" || !isLegacyHostTrack(selected)) return;
    if (physical && selected !== "ballz-track1") return;
    const definition = physical ? buildRacinxPhysics(source) : buildLegacyBallzHost(source, selected);
    api.pause(true); creating = true;
    let result;
    try { result = api.create(definition); } finally { creating = false; }
    if (!result.ok) { notice = result.error ?? "L’assemblage n’a pas pu être ouvert."; render(); return; }
    host.applyEnvironment(); api.pause(true); onStudio();
    if (physical) void host.editorReady().then(editor => {
      if (host.mode === "editor" && api.state()?.world.id === definition.id) { editor?.showViewport(); host.frameLoadedStudio(); }
    });
  };
  el<HTMLElement>("[data-tracks-host]").addEventListener("click", () => openHost(false));
  el<HTMLElement>("[data-tracks-physics]").addEventListener("click", () => openHost(true));
  el<HTMLElement>("[data-tracks-drop]").addEventListener("click", () => change("trial", "slide1-atmel-active", true));
  el<HTMLElement>("[data-tracks-reset]").addEventListener("click", () => change("trial", "slide1-atmel-active"));
  el<HTMLElement>("[data-tracks-pause]").addEventListener("click", () => { if (owned() && view === "trial") api.pause(!host.world.getClock().paused); render(); });
  el<HTMLElement>("[data-tracks-step]").addEventListener("click", () => { if (owned() && view === "trial" && host.world.getClock().paused) api.step(1 / 60); render(); });
  el<HTMLElement>("[data-tracks-follow]").addEventListener("click", () => { if (owned() && view === "trial" && !pendingDrop) { setFollowing(!following); updateFollow(0); render(); } });
  el<HTMLElement>("[data-tracks-frame]").addEventListener("click", () => { setFollowing(false); markerFocus = false; frame(); render(); });
  const resize = () => { if (!following) frame(markerFocus ? markerIds() : undefined); }; window.addEventListener("resize", resize);
  el<HTMLDetailsElement>("[data-tracks-evidence]").addEventListener("toggle", resize);
  const unsubscribe = host.world.subscribeEvents(event => {
    if (creating || inReset || disposed) return;
    if (event.type === "world.loaded" && event.data.reason === "replace") {
      foreign = true; ready = false; surface.hidden = false; unbindPlay();
      pendingDrop = false; setFollowing(false); host.cancelCameraMove(); render();
    }
    if ((owned() || inRun()) && ["entity.spawned", "entity.removed", "entity.updated"].includes(event.type)) {
      if (event.type === "entity.spawned" && event.data.ephemeral === true) {
        for (const id of event.entityIds) ephemeralEntities.add(id);
        return;
      }
      if (event.type === "entity.removed") {
        const allEphemeral = event.entityIds.every(id => ephemeralEntities.has(id));
        for (const id of event.entityIds) ephemeralEntities.delete(id);
        if (allEphemeral) return;
      }
      if (event.type === "entity.updated" && event.entityIds.every(id => ephemeralEntities.has(id)
        && api.query({ ids: [id] })[0]?.ephemeral)) return;
      const fields = event.data.fields as string[] | undefined;
      if (event.type === "entity.updated" && fields?.every(f => f === "visible") &&
          event.entityIds.every(id => id.startsWith("hoop-"))) return;
      authored = true;
    }
  });
  const stopFrames = host.subscribeFrame(delta => { if (disposed) return;
    if (inRun() && !preparing) return;
    updateFollow(delta); if (performance.now() - sampled < 200) return; sampled = performance.now(); render(); if (ready && owned() && !framed) { framed = true; frame(); } });
  void fetch(TRACKS_SOURCE_URL, { signal: abort.signal }).then(async r => { if (!r.ok) throw Error("Source HTTP " + r.status); return await r.json() as TrackSource; }).then(data => {
    if (disposed || foreign) return;
    source = data;
    if (requestedTrack && [...data.ids, "slide1-stockroom-revision"].includes(requestedTrack)) selected = requestedTrack;
    creating = true; let result; try { result = api.create(buildBallzTracks(data, selected)); } finally { creating = false; }
    if (!result.ok) throw Error(result.error); loaded = true; host.applyEnvironment(); api.pause(true);
    for (const [index, id] of descentOrder.entries()) {
      const model = data.models.find(m => m.id === id)!;
      const option = document.createElement("option");
      option.value = id;
      option.textContent = (index + 1) + " · " + descentLabel(id) + " — " + model.label;
      select.append(option);
    }
    const list = el<HTMLElement>("[data-tracks-evidence-list]");
    for (const [label, lines] of [["Retrouvé", data.evidence.faithful], ["Adapté", data.evidence.adapted], ["Recherche ouverte", data.evidence.unestablished]] as const) { const title = document.createElement("strong"), ul = document.createElement("ul"); title.textContent = label; for (const line of lines) { const li = document.createElement("li"); li.textContent = line; ul.append(li); } list.append(title, ul); }
    render();
  }).catch((error: unknown) => { if (!disposed && !foreign) { notice = error instanceof Error ? error.message : String(error); render(); } });
  const state = () => inRun() ? {
    id: "ballz-tracks", selected, view: "descent", ready: !preparing && host.mode === "play",
    coordinates: "Y up, -Z down-course", paused: host.world.getClock().paused, run: api.rules.status(),
    ball: api.query({ ids: ["runner"] })[0]?.position, camera: host.camera.position.toArray(),
  } : ({ id: "ballz-tracks", ready: owned() && ready, framed, foreign, selected, view, pendingDrop, notice, sourceViews: source?.ids.length ?? 0, models: api.query({ type: "model" }).map(m => ({ id: m.id, status: m.asset?.status })), markers: { count: markerIds().length, visible: api.query({ ids: [ATMEL_MARKERS] })[0]?.visible ?? false }, ball: api.query({ ids: ["tracks-trial-ball"] })[0]?.position, nativeVelocity: view === "trial" ? nativeVelocity() : null, camera: { following, position: host.camera.position.toArray(), target: host.orbitTarget.toArray() } });
  render();
  return { state, advanceTime: ms => { if (!Number.isFinite(ms) || ms < 0) throw Error("Non-negative milliseconds required"); if (((owned() && view === "trial" && !pendingDrop) || (inRun() && !preparing)) && !host.world.getClock().paused) api.step(Math.min(ms, 60000) / 1000); render(); return state(); }, dispose: () => { if (disposed) return; disposed = true; unbindPlay(); abort.abort(); unsubscribe(); stopFrames(); window.removeEventListener("resize", resize); host.cancelCameraMove(); host.setOrbitEnabled(previous.orbit); document.title = previous.title; surface.remove(); } };
}
