import { Box3, Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import { PROTOTYPES_SOURCE_URL, validatePrototypesSource, type ArchivePrototypesSource, type PrototypeKind, type PrototypeVector } from "./archive-prototypes-source";
import { buildPrototypeScene, PROTOTYPE_CARRIER, prototypePathLength, prototypeWorldId, restartSplinePhase } from "./archive-prototypes-scene";
import { visibleSceneBounds } from "./visible-scene-bounds";
import "./archive-prototypes.css";

export function mountArchivePrototypes(root: HTMLElement, host: PlatformHost, kind: PrototypeKind, onHome: () => void, onStudio: () => void) {
  const { api } = host, abort = new AbortController(), reduced = matchMedia("(prefers-reduced-motion:reduce)"), compact = matchMedia("(max-width:740px)");
  const previous = { title: document.title, orbit: host.orbitEnabled, fov: host.camera.fov, near: host.camera.near, far: host.camera.far };
  const initial = { id: host.world.getClock().worldId, revision: api.state()?.revision }, flight = kind === "spline-flight";
  let source: ArchivePrototypesSource | null = null, disposed = false, loaded = false, ready = false, foreign = false, creating = false, follow = false, manual = false, native = false, error = "", lastUi = 0;
  const owned = () => loaded && !foreign && host.world.getClock().worldId === prototypeWorldId(kind);
  const surface = document.createElement("main"); surface.className = "gx-prototypes";
  surface.innerHTML = `<header class="gx-prototypes-header"><button data-prototype-home>← Accueil</button><span>Archives / ${flight ? "Trajet spline" : "Blender Level1"}</span><button data-prototype-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-prototypes-card"><p class="gx-prototypes-kicker">${flight ? "LE TRAJET RETROUVÉ" : "UNE SURFACE RETROUVÉE"}</p><h1>${flight ? "Sept points. Un envol." : "Dans les plis de Level1."}</h1>
    <p>${flight ? "L’avion du formulaire BallZ2015 reprend les sept points de son trajet C++. Lance le vol, suis l’avion puis conserve ta version dans le Studio." : "Explore la surface Blender avec tous ses détails évalués, retrouve sa caméra d’origine puis transforme cette maquette dans le Studio."}</p>
    <div class="gx-prototypes-actions"><button data-prototype-frame>Tout voir</button>${flight ? '<button data-prototype-follow>Suivre l’avion</button><button data-prototype-pause>Lancer le vol</button><button data-prototype-restart>Repartir du début</button><button data-prototype-lines aria-pressed="true">Repères d’origine : visibles</button>' : '<button data-prototype-native>Caméra d’origine</button>'}</div>
    <details><summary>Origine et adaptations</summary><p>${flight ? "Les sept positions XML sont conservées. Le jaune montre les six segments droits de Spline3D; le turquoise montre la boucle lissée actuelle. Le contrôleur C++ demande une boucle, une orientation et une vitesse constante de 4." : "Le fichier Level1.blend est retrouvé et vérifié : 356 sommets d’édition, 11 328 triangles après les modificateurs de l’export FBX. La géométrie garde ses coordonnées, la lampe sa position et la caméra sa pose."}</p>
    <p>${flight ? "Le formulaire BallZ2015 charge Suzanne1.xml et lance le contrôleur sur Airplane.x. Le vol utilise la corde avant de 0,1 nœud mesurée dans TV3D. La caméra de suivi est adaptée au Web." : "La surface conserve la matière unie du fichier Blender. Le logement Tex est vide. Le rendu Web utilise un éclairage et un matériau Phong adaptés, avec l’opacité d’origine."}</p>
    <p>Glisser : tourner autour · molette : zoomer · F : tout voir${flight ? " · Espace : pause" : ""}. Les objets et comportements restent modifiables dans le Studio.</p></details><p data-prototype-notice role="status">Chargement des médias d’origine…</p></section>`;
  root.append(surface); document.title = `${flight ? "Trajet spline" : "Blender Level1"} · GraphysX`;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => surface.querySelector<T>(selector)!;
  const tuple = (v: Vector3) => v.toArray() as PrototypeVector;
  const lens = (fov = 45, near = .1, far = 1500) => { host.camera.fov = fov; host.camera.near = near; host.camera.far = far; host.camera.updateProjectionMatrix(); };
  const render = () => {
    const active = owned() && ready;
    for (const b of surface.querySelectorAll<HTMLButtonElement>(".gx-prototypes-actions button")) b.disabled = !active;
    if (flight) { el("[data-prototype-pause]").textContent = host.world.getClock().paused ? "Lancer le vol" : "Pause du vol"; el("[data-prototype-follow]").textContent = follow ? "Vue d’ensemble" : "Suivre l’avion"; }
    el("[data-prototype-notice]").textContent = foreign ? "Une autre scène est active. Ouvre-la dans le Studio pour la conserver." : error ? `Ouverture impossible : ${error}. Tu peux conserver la scène active dans le Studio.` : !active ? "Chargement des médias d’origine…" : flight ? `${host.world.getClock().paused ? "Vol en pause" : "Vol en boucle"} · 7 points d’origine · Airplane.x` : "Surface complète · 11 328 triangles · maquette Blender";
  };
  /** Place the subject inside the viewport left clear by the actual responsive card. */
  const fitted = (bounds: Box3, direction: Vector3, minimum: number) => {
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const right = new Vector3(direction.z, 0, -direction.x).normalize(), up = new Vector3().crossVectors(direction, right).normalize();
    const card = el(".gx-prototypes-card").getBoundingClientRect(), top = el(".gx-prototypes-header").getBoundingClientRect().bottom + 12;
    const safe = compact.matches ? { left: 14, top, width: innerWidth - 28, height: Math.max(90, card.top - top - 12) } : { left: card.right + 20, top, width: Math.max(140, innerWidth - card.right - 42), height: innerHeight - top - 24 };
    const tangent = Math.tan(host.camera.fov * Math.PI / 360), aspect = host.camera.aspect;
    const extent = (a: Vector3) => Math.abs(a.x) * half.x + Math.abs(a.y) * half.y + Math.abs(a.z) * half.z;
    const distance = Math.max(minimum, extent(right) / (tangent * aspect * safe.width / innerWidth), extent(up) / (tangent * safe.height / innerHeight)) * 1.13 + extent(direction);
    const x = (safe.left + safe.width / 2) / innerWidth * 2 - 1, y = 1 - (safe.top + safe.height / 2) / innerHeight * 2;
    const target = center.clone().addScaledVector(right, -x * distance * tangent * aspect).addScaledVector(up, -y * distance * tangent);
    return { position: target.clone().addScaledVector(direction, distance), target };
  };
  const frame = () => {
    if (!owned() || !ready) return;
    follow = false; manual = false; native = false; lens(); host.setOrbitEnabled(true);
    const roots = api.query({ tag: "prototype-subject" }).filter(e => !e.parentId).flatMap(e => { const object = host.world.getEntityObject(e.id); return object ? [object] : []; });
    const bounds = visibleSceneBounds(roots); if (bounds.isEmpty()) return;
    const pose = fitted(bounds, new Vector3(flight ? 1 : .65, .85, 1).normalize(), 10); host.frameView(tuple(pose.position), tuple(pose.target), 0); render();
  };
  const cameraTick = (delta: number, immediate = false) => {
    if (!owned() || !ready || !follow) return;
    const carrier = host.world.getEntityObject(PROTOTYPE_CARRIER), plane = host.world.getEntityObject("spline-airplane"); if (!carrier || !plane) return;
    carrier.updateWorldMatrix(true, true);
    const direction = carrier.getWorldDirection(new Vector3()).multiplyScalar(-1); direction.y = Math.max(.35, direction.y + .65); direction.normalize();
    const bounds = visibleSceneBounds([plane]); if (bounds.isEmpty()) return;
    const pose = fitted(bounds, direction, 12), mix = immediate ? 1 : 1 - Math.exp(-9 * Math.min(delta, .1));
    const position = host.camera.position.clone().lerp(pose.position, mix), target = host.orbitTarget.clone().lerp(pose.target, mix); host.frameView(tuple(position), tuple(target), 0);
  };
  el("[data-prototype-home]").onclick = onHome;
  el("[data-prototype-studio]").onclick = () => { if (owned()) api.pause(true); onStudio(); };
  el("[data-prototype-frame]").onclick = frame;
  if (flight) {
    el("[data-prototype-pause]").onclick = () => { if (owned() && ready) { api.pause(!host.world.getClock().paused); render(); } };
    el("[data-prototype-follow]").onclick = () => { if (!owned() || !ready) return; if (follow) frame(); else { follow = true; native = false; manual = true; lens(); host.setOrbitEnabled(false); cameraTick(0, true); render(); } };
    el("[data-prototype-restart]").onclick = () => {
      if (!owned() || !ready) return;
      const entities = api.exportDocument()?.entities ?? [];
      const flight = entities.find(entity => entity.id === PROTOTYPE_CARRIER)?.behaviors?.find(b => b.id === "source-spline-follow");
      const path = flight?.type === "follow-spline" ? entities.find(e => e.id === flight.splineId)?.path : null;
      if (flight?.type !== "follow-spline" || !path || flight.loop === false) {
        error = "La boucle de vol est indisponible."; render(); return;
      }
      const step = 1 / 60;
      const phase = restartSplinePhase(host.world.getClock().elapsedSeconds + step, flight.speed ?? 2, prototypePathLength(path, flight.lookAheadNodes));
      const result = api.transaction([{ op: "detach-behavior", id: PROTOTYPE_CARRIER, behaviorId: "source-spline-follow" }, { op: "attach-behavior", id: PROTOTYPE_CARRIER, behavior: { ...flight, phase } }]);
      if (!result.ok) error = result.error ?? "Redémarrage impossible"; else { error = ""; api.step(step); cameraTick(0, true); } render();
    };
    el("[data-prototype-lines]").onclick = () => {
      if (!owned() || !ready) return;
      const visible = !api.query({ tag: "source-polyline" })[0]?.visible;
      const r = api.transaction(api.query({ tag: "source-polyline" }).map(e => ({ op: "update" as const, id: e.id, patch: { visible } })));
      if (!r.ok) error = r.error ?? "Repères indisponibles"; else { el("[data-prototype-lines]").textContent = `Repères d’origine : ${visible ? "visibles" : "masqués"}`; el("[data-prototype-lines]").setAttribute("aria-pressed", String(visible)); } render();
    };
  } else el("[data-prototype-native]").onclick = () => {
    if (!owned() || !ready || !source) return;
    native = true; manual = true; follow = false; const c = source.level1.camera; lens(c.fov, c.near, c.far); host.setOrbitEnabled(true); host.frameView(c.position, tuple(new Vector3(...c.position).addScaledVector(new Vector3(...c.forward), 10)), 0); render();
  };
  const pointer = () => { if (owned() && ready) { follow = false; manual = true; host.setOrbitEnabled(true); render(); } };
  const keyboard = (event: KeyboardEvent) => {
    if (!owned() || !ready || event.repeat || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY)$/.test((event.target as HTMLElement)?.tagName)) return;
    if (event.code === "KeyF") { event.preventDefault(); frame(); }
    if (flight && event.code === "Space") { event.preventDefault(); api.pause(!host.world.getClock().paused); render(); }
  };
  const resize = () => { if (follow) cameraTick(0, true); else if (!manual) frame(); };
  const blur = () => { if (owned()) { api.pause(true); render(); } };
  host.renderer.domElement.addEventListener("pointerdown", pointer); host.renderer.domElement.addEventListener("wheel", pointer, { passive: true }); window.addEventListener("keydown", keyboard); window.addEventListener("resize", resize); window.addEventListener("blur", blur);
  const unsubscribe = host.world.subscribeEvents(event => { if (event.type === "world.loaded" && !creating && event.data.reason === "replace") { foreign = true; ready = false; follow = false; render(); } });
  const frames = host.subscribeFrame(delta => {
    if (disposed || !owned()) return;
    if (!ready) {
      const models = api.query({ ids: [flight ? "spline-airplane" : "blender-level1-surface"] }), failed = models.find(e => e.asset?.status === "error");
      if (failed) { error = failed.asset?.error ?? "Modèle indisponible"; render(); return; }
      if (models.length === 1 && models[0].asset?.status === "ready") { ready = true; frame(); if (flight && !reduced.matches) api.pause(false); render(); }
    }
    cameraTick(delta); if (performance.now() - lastUi > 100) { lastUi = performance.now(); render(); }
  });
  void fetch(import.meta.env.BASE_URL + PROTOTYPES_SOURCE_URL.slice(1), { signal: abort.signal }).then(async response => { if (!response.ok) throw Error("Sources HTTP " + response.status); return await response.json() as ArchivePrototypesSource; }).then(value => {
    if (disposed || foreign) return;
    if (host.world.getClock().worldId !== initial.id || api.state()?.revision !== initial.revision) { foreign = true; render(); return; }
    validatePrototypesSource(value); source = value; creating = true;
    try { const r = api.create(buildPrototypeScene(source, kind)); if (!r.ok) throw Error(r.error); } finally { creating = false; }
    loaded = true; api.pause(true); host.setMode("scene"); host.setOrbitEnabled(true); host.applyEnvironment(); lens(); render();
  }).catch((cause: unknown) => { if (!disposed && !foreign) { error = cause instanceof Error ? cause.message : String(cause); render(); } });
  render();
  return {
    state: () => ({ id: kind, ready: owned() && ready, phase: foreign ? "foreign" : error ? "error" : !ready ? "loading" : follow ? "follow" : native ? "native-camera" : "overview", notice: error, paused: host.world.getClock().paused, follow, camera: { position: host.camera.position.toArray(), target: host.orbitTarget.toArray(), fov: host.camera.fov }, entities: owned() ? api.query({ tag: "archive-prototype" }) : [] }),
    advanceTime: (milliseconds: number) => { if (!Number.isFinite(milliseconds) || milliseconds < 0) throw Error("Non-negative milliseconds required"); if (owned() && ready) { api.step(Math.min(milliseconds / 1000, 30)); cameraTick(milliseconds / 1000, true); render(); } },
    dispose: () => {
      if (disposed) return; const restore = owned(); if (restore) api.pause(true); disposed = true; follow = false; abort.abort(); unsubscribe(); frames();
      host.renderer.domElement.removeEventListener("pointerdown", pointer); host.renderer.domElement.removeEventListener("wheel", pointer); window.removeEventListener("keydown", keyboard); window.removeEventListener("resize", resize); window.removeEventListener("blur", blur);
      if (restore) { host.setOrbitEnabled(previous.orbit); lens(previous.fov, previous.near, previous.far); } document.title = previous.title; surface.remove();
    },
  };
}
