import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldVector3 } from "./agent-world-runtime";
import {
  buildGateStudy, GATE_STUDIES, GATE_STUDY_MOVER, gateStudyWorldId, type GateStudy,
} from "./archive-gate-studies";
import { visibleSceneBounds } from "./visible-scene-bounds";
import "./archive-prototypes.css";

const tuple = (value: Vector3) => value.toArray() as AgentWorldVector3;

export function mountGateStudies(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void) {
  const { api } = host;
  const previous = { title: document.title, fov: host.camera.fov, near: host.camera.near, far: host.camera.far, orbit: host.orbitEnabled };
  const requested = new URLSearchParams(location.search).get("study");
  let study = GATE_STUDIES.find(item => item.id === requested) ?? GATE_STUDIES[2];
  let disposed = false, loaded = false, ready = false, foreign = false, creating = false, sourceView = false, resumeOnReady = false, error = "";
  const surface = document.createElement("main");
  surface.className = "gx-prototypes gx-gate-studies";
  surface.innerHTML = `<header class="gx-prototypes-header"><button data-gate-home>← Accueil</button><span>Archives / Études Blender</span><button data-gate-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-prototypes-card"><h1>Les portes de Suzanne</h1><p>Trois maquettes Blender retrouvées, avec leurs objets, leur caméra et les mouvements de GateBlock.</p>
    <label>Étude d’origine<select data-gate-study aria-label="Étude Blender"></select></label>
    <div class="gx-prototypes-actions"><button data-gate-play>Lire l’animation</button><button data-gate-restart>Rejouer</button><button data-gate-frame>Tout voir</button><button data-gate-camera>Caméra Blender</button></div>
    <p data-gate-info></p><p data-gate-status role="status">Chargement…</p>
    <details><summary>Origine et adaptation</summary><p>Les objets conservent leurs pivots et matériaux. Les trajectoires proviennent de la lecture des courbes Blender à 24 images/s. Les collisions et l’éclairage de lecture utilisent le moteur Web.</p></details></section>`;
  root.append(surface);
  document.title = "Les portes de Suzanne · GraphysX";
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => surface.querySelector<T>(selector)!;
  const picker = el<HTMLSelectElement>("[data-gate-study]");
  for (const item of GATE_STUDIES) picker.append(new Option(item.label, item.id));
  const owned = () => loaded && !foreign && host.world.getClock().worldId === gateStudyWorldId(study);
  const active = () => owned() && ready && !disposed;
  const lens = (fov: number, near: number, far: number) => {
    host.camera.fov = fov; host.camera.near = near; host.camera.far = far;
    host.camera.updateProjectionMatrix();
  };
  const render = () => {
    if (disposed) return;
    picker.value = study.id;
    picker.disabled = !owned();
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-gate-studio],[data-gate-play],[data-gate-restart],[data-gate-frame],[data-gate-camera]")) button.disabled = !active();
    el("[data-gate-play]").textContent = host.world.getClock().paused ? "Lire l’animation" : "Pause";
    el("[data-gate-info]").textContent = `${study.objects.length} modèles · ${study.animation.owner} · ${study.animation.positions.length} images à ${study.fps} Hz`;
    el("[data-gate-status]").textContent = foreign ? "La scène active a été remplacée." : error || (ready ? study.animation.sourceAction.name : "Chargement des modèles…");
  };
  const frame = () => {
    if (!active()) return;
    sourceView = false; lens(45, .05, 150);
    const objects = api.query({tag: "source-object"}).flatMap(entity => {
      const object = host.world.getEntityObject(entity.id); return object ? [object] : [];
    });
    const bounds = visibleSceneBounds(objects);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const direction = new Vector3(1, .9, 1).normalize(), right = new Vector3(direction.z, 0, -direction.x).normalize(), up = new Vector3().crossVectors(direction, right);
    const card = el(".gx-prototypes-card").getBoundingClientRect(), top = el(".gx-prototypes-header").getBoundingClientRect().bottom + 12;
    const compact = innerWidth <= 740;
    const safe = compact ? {left: 14, top, width: innerWidth - 28, height: Math.max(90, card.top - top - 12)}
      : {left: card.right + 20, top, width: Math.max(140, innerWidth - card.right - 42), height: innerHeight - top - 24};
    const tangent = Math.tan(host.camera.fov * Math.PI / 360), aspect = host.camera.aspect;
    const extent = (axis: Vector3) => Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z;
    const distance = Math.max(8, extent(right) / (tangent * aspect * safe.width / innerWidth), extent(up) / (tangent * safe.height / innerHeight)) * 1.08 + extent(direction);
    const x = (safe.left + safe.width / 2) / innerWidth * 2 - 1, y = 1 - (safe.top + safe.height / 2) / innerHeight * 2;
    const target = center.clone().addScaledVector(right, -x * distance * tangent * aspect).addScaledVector(up, -y * distance * tangent);
    host.frameView(tuple(target.clone().addScaledVector(direction, distance)), tuple(target), 0);
  };
  const nativeCamera = () => {
    if (!active()) return;
    sourceView = true;
    lens(study.camera.fov, study.camera.near, study.camera.far);
    const position = new Vector3(...study.camera.position), forward = new Vector3(...study.camera.forward);
    host.frameView(tuple(position), tuple(position.clone().addScaledVector(forward, 8)), 0);
  };
  const open = (next: GateStudy) => {
    if (disposed || (loaded && !owned())) return;
    api.pause(true); creating = true;
    try {
      const result = api.create(buildGateStudy(next));
      if (!result.ok) throw Error(result.error);
      study = next; ready = false; loaded = true; error = ""; sourceView = false; resumeOnReady = false;
      host.setMode("scene"); host.setOrbitEnabled(true); host.applyEnvironment(); api.pause(true);
      const url = new URL(location.href); url.searchParams.set("study", study.id); history.replaceState(null, "", url);
    } catch (cause) { error = String(cause); }
    finally { creating = false; render(); }
  };
  picker.onchange = () => { const next = GATE_STUDIES.find(item => item.id === picker.value); if (next) open(next); };
  el("[data-gate-home]").onclick = onHome;
  el("[data-gate-studio]").onclick = () => { if (active()) { api.pause(true); onStudio(); } };
  el("[data-gate-frame]").onclick = frame;
  el("[data-gate-camera]").onclick = nativeCamera;
  el("[data-gate-play]").onclick = () => { if (active()) { api.pause(!host.world.getClock().paused); render(); } };
  el("[data-gate-restart]").onclick = () => {
    if (!active()) return;
    const document = api.exportDocument();
    if (!document) return;
    api.pause(true); creating = true;
    try {
      const result = api.load(document);
      if (!result.ok) throw Error(result.error);
      ready = false; resumeOnReady = true;
      api.pause(true);
    } catch (cause) { error = String(cause); }
    finally { creating = false; render(); }
  };
  const unsubscribe = host.world.subscribeEvents(event => {
    if (!creating && event.type === "world.loaded" && event.data.reason === "replace") { foreign = true; ready = false; render(); }
  });
  const frames = host.subscribeFrame(() => {
    if (!owned() || ready) return;
    const models = api.query({tag: "source-object"});
    if (models.some(model => model.asset?.status === "error" || model.physics?.collider?.error)) {
      error = "Un modèle d’origine n’a pas pu être chargé."; render(); return;
    }
    if (models.length === study.objects.length && models.every(model => model.asset?.status === "ready" && model.physics?.collider?.effective === (model.id === GATE_STUDY_MOVER ? "convex-hull" : "trimesh"))) {
      ready = true;
      if (sourceView) nativeCamera(); else frame();
      if (resumeOnReady) { resumeOnReady = false; api.pause(false); }
      render();
    }
  });
  const resize = () => { if (!sourceView) frame(); };
  window.addEventListener("resize", resize);
  open(study);
  return {
    state: () => ({id: "gate-studies", selected: study.id, ready: active(), paused: host.world.getClock().paused, sourceView}),
    advanceTime: (milliseconds: number) => { if (active() && Number.isFinite(milliseconds) && milliseconds >= 0) api.step(Math.min(30, milliseconds / 1000)); },
    dispose: () => {
      if (disposed) return;
      if (owned()) { api.pause(true); host.setOrbitEnabled(previous.orbit); lens(previous.fov, previous.near, previous.far); }
      disposed = true; unsubscribe(); frames(); window.removeEventListener("resize", resize);
      surface.remove(); document.title = previous.title;
    },
  };
}
