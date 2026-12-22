import { AudioContext, Box3, Vector3 } from "three";
import { BALLZ2015_PICKUP_PRESET } from "./agent-world-native-particles";
import { nativeParticleTravelBounds, resolveAgentWorldEmitter } from "./agent-world-particles";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { ArchiveRevivalApplication } from "./archive-revival-app";
import { buildBallz2015Course } from "./ballz2015-course";
import { buildBallz2015Early, frameBallz2015Early } from "./ballz2015-early-scene";
import { mountBallz2015Course } from "./ballz2015-course-app";
import sources from "./content/ballz-ring-field.json";
import type { PlatformHost } from "./platform-host";
import "./archive-revival.css";

const labels: Record<string, string> = {
  ballz2015: "BallZ2015 · tracé OBJ actif",
  stockroom: "StockRoom · table XML",
  draft: "Sauvegarde · brouillon XML",
};
const radius = .05;
const tag = "ballz-ring-field";
const idFor = (index: number) => `ring-${index + 1}`;
const tuple = (v: Vector3) => v.toArray() as AgentWorldVector3;
const pickupId = "ring-pickup";

function ringEntities(entry: typeof sources[number]): AgentWorldEntityDefinition[] {
  return entry.points.map(([x, y, z], index) => ({
    id: idFor(index), type: "sphere", label: `Anneau ${index + 1}`,
    transform: { position: [x, y, -z] }, geometry: { radius, radialSegments: 24 },
    material: { color: "#ffff00", roughness: .33, emissive: "#9e7a00", emissiveIntensity: .42 },
    physics: { mode: "static" }, tags: [tag, `ring-source-${entry.id}`],
  }));
}

export function mountRingField(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void): ArchiveRevivalApplication {
  const { api } = host;
  const previous = { title: document.title, orbit: host.orbitEnabled };
  const requested = new URL(location.href).searchParams.get("field");
  let source = sources.find(entry => entry.id === requested) ?? sources[0];
  let replacing = false;
  let owned = false;
  let replaying = false;
  let courseActive = false;
  document.title = "Anneaux de BallZ · GraphysX";
  host.setOrbitEnabled(true);
  host.cancelCameraMove();

  const surface = document.createElement("div");
  surface.className = "gx-revival gx-ring-field";
  surface.innerHTML = `<header class="gx-revival-header">
    <button type="button" data-ring-home>← Accueil</button><span>Archives / BallZ</span>
    <button type="button" data-ring-studio>Ouvrir dans le Studio ↗</button>
  </header>
  <section class="gx-revival-card" aria-labelledby="ring-field-title">
    <h1 id="ring-field-title">Les anneaux de BallZ</h1>
    <label class="gx-revival-model-picker">Tracé d’origine<select data-ring-source></select></label>
    <label class="gx-revival-model-picker">Cadrage<select data-ring-focus></select></label>
    <div class="gx-revival-actions" data-ring-pickup-controls hidden>
      <button type="button" data-ring-play>Jouer BallZ2015</button><button type="button" data-ring-records>Records</button>
      <button type="button" data-ring-host>Explorer la scène</button>
      <button type="button" data-ring-pickup>Rejouer l’effet de ramassage</button>
    </div>
    <div class="gx-revival-actions" data-ring-early-controls hidden><button type="button" data-ring-early>Ouvrir le premier banc C++ dans le Studio ↗</button></div>
    <p class="gx-revival-status" data-ring-status role="status"></p>
    <details><summary>Origine et adaptations</summary>
      <p class="gx-revival-help">BallZ2015 lit les sommets de Suzanne1.obj et place une sphère jaune à chaque point. L’ancienne classe lit Anneaux.xml. Les deux tables retrouvées restent distinctes.</p>
      <p class="gx-revival-help">Le Studio reprend les positions et le rayon de 0,05 unité. Les vues, l’éclairage et le fond servent à l’inspection.</p>
      <p class="gx-revival-help" data-ring-pickup-note hidden>Le tracé BallZ2015 permet de rejouer l’éclat rouge et le son de pièce sur l’anneau choisi. Dans le Studio, l’émetteur peut être modifié et relancé avec Simuler.</p>
      <p class="gx-revival-help" data-ring-course-note hidden>Joue sur le maillage Suzanne de la sauvegarde. Maintiens le clic vers un anneau ou utilise les flèches. Deux contacts ouvrent la fiche des records.</p>
    </details>
  </section>`;
  root.append(surface);
  const header = surface.querySelector("header")!;
  const card = surface.querySelector<HTMLElement>(".gx-revival-card")!;
  const picker = surface.querySelector<HTMLSelectElement>("[data-ring-source]")!;
  const focus = surface.querySelector<HTMLSelectElement>("[data-ring-focus]")!;
  const status = surface.querySelector<HTMLElement>("[data-ring-status]")!;
  const pickupButton = surface.querySelector<HTMLButtonElement>("[data-ring-pickup]")!;
  const playButton = surface.querySelector<HTMLButtonElement>("[data-ring-play]")!;
  const hostButton = surface.querySelector<HTMLButtonElement>("[data-ring-host]")!;
  const earlyButton = surface.querySelector<HTMLButtonElement>("[data-ring-early]")!;
  picker.replaceChildren(...sources.map(entry => new Option(labels[entry.id], entry.id)));

  const frame = (fullViewport = false) => {
    if (!owned || courseActive) return;
    const points = api.query({ tag, ids: focus.value ? [focus.value] : undefined });
    const bounds = new Box3();
    for (const entity of points) bounds.expandByPoint(new Vector3(...entity.position));
    if (bounds.isEmpty()) return;
    bounds.expandByScalar(radius);
    if (replaying) {
      const effect = api.query({ ids: [pickupId] })[0];
      if (effect?.emitter) {
        bounds.union(nativeParticleTravelBounds(resolveAgentWorldEmitter(effect.emitter)).translate(new Vector3(...effect.position)));
      }
    }
    const center = bounds.getCenter(new Vector3());
    const half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const direction = new Vector3(.85, .55, 1).normalize();
    const right = new Vector3(direction.z, 0, -direction.x).normalize();
    const up = direction.clone().cross(right);
    const extent = (axis: Vector3) => Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z;
    const cardRect = card.getBoundingClientRect();
    const top = header.getBoundingClientRect().bottom + 12;
    const mobile = matchMedia("(max-width:740px)").matches;
    const region = fullViewport ? { left: 0, top: 0, width: innerWidth, height: innerHeight }
      : mobile ? { left: 12, top, width: innerWidth - 24, height: Math.max(40, cardRect.top - top - 12) }
      : { left: cardRect.right + 20, top, width: Math.max(80, innerWidth - cardRect.right - 44), height: Math.max(40, innerHeight - top - 24) };
    const tangent = Math.tan(host.camera.fov * Math.PI / 360);
    const aspect = host.camera.aspect;
    const distance = Math.max(.6, 1.18 * Math.max(extent(right) / (tangent * aspect * region.width / innerWidth),
      extent(up) / (tangent * region.height / innerHeight)) + extent(direction));
    const x = (region.left + region.width / 2) / innerWidth * 2 - 1;
    const y = 1 - (region.top + region.height / 2) / innerHeight * 2;
    const target = center.clone().addScaledVector(right, -x * distance * tangent * aspect).addScaledVector(up, -y * distance * tangent);
    host.frameView(tuple(target.clone().addScaledVector(direction, distance)), tuple(target), 0);
    host.requestRender();
  };

  const replace = (definition: AgentWorldDefinition) => {
    replacing = true;
    try {
      const result = api.create(definition);
      if (!result.ok) status.textContent = result.error ?? "Impossible d’ouvrir cette scène.";
      return result.ok;
    } finally { replacing = false; }
  };
  const course = mountBallz2015Course(surface, host, {
    replace, onStudio,
    showInspector(visible) {
      courseActive = !visible;
      header.hidden = card.hidden = !visible;
      if (visible && owned && api.state()?.world.id === `archive-ring-field-${source.id}`) {
        host.setOrbitEnabled(true);
        status.textContent = `${source.points.length} anneaux · ${source.file.split("/").at(-1)}`;
        frame();
      }
    },
  });
  const show = (entry: typeof source) => {
    const entities = ringEntities(entry);
    const hasPickup = entry.id === "ballz2015";
    if (hasPickup) entities.push({
      id: pickupId, type: "emitter", label: "Ramassage · BallZ2015",
      transform: entities[0].transform,
      emitter: { preset: BALLZ2015_PICKUP_PRESET },
      interactions: [{ id: "coin", label: "Son de pièce", type: "play-sound", sound: "coin", positional: false }],
    });
    if (!replace({
        schema: "graphysx.agent-world/v2", id: `archive-ring-field-${entry.id}`, label: labels[entry.id],
        environment: {
          background: "#101f2c", ground: { visible: false, grid: false, size: 8, color: "#233c50", gridColor: "#53708a" },
          lighting: { source: "studio", intensity: .65, yawDegrees: 0, backgroundIntensity: 0, backgroundBlur: 0 },
        },
        entities,
    })) {
      picker.value = source.id;
      return;
    }
    source = entry;
    owned = true;
    replaying = false;
    picker.value = entry.id;
    focus.replaceChildren(new Option("Vue d’ensemble", ""), ...entry.points.map((_, index) => new Option(`Anneau ${index + 1}`, idFor(index))));
    focus.disabled = false;
    surface.querySelector<HTMLElement>("[data-ring-pickup-controls]")!.hidden = !hasPickup;
    surface.querySelector<HTMLElement>("[data-ring-early-controls]")!.hidden = entry.id !== "draft";
    surface.querySelector<HTMLElement>("[data-ring-pickup-note]")!.hidden = !hasPickup;
    surface.querySelector<HTMLElement>("[data-ring-course-note]")!.hidden = !hasPickup;
    pickupButton.disabled = playButton.disabled = hostButton.disabled = !hasPickup;
    status.textContent = `${entry.points.length} anneaux · ${entry.file.split("/").at(-1)}`;
    host.applyEnvironment();
    api.pause(true);
    frame();
  };
  const resize = () => frame();
  const unsubscribe = host.world.subscribeEvents(event => {
    if (event.type !== "world.loaded" || event.data.reason !== "replace" || replacing) return;
    owned = false;
    replaying = false;
    course.abandon();
    picker.disabled = focus.disabled = pickupButton.disabled = playButton.disabled = hostButton.disabled = earlyButton.disabled = true;
    status.textContent = "Une autre scène est ouverte. Le Studio la conservera.";
    host.cancelCameraMove();
  });
  const launchCourse = (explore: boolean) => {
    if (!owned || source.id !== "ballz2015") return;
    replaying = false;
    course.start(buildBallz2015Course(ringEntities(source)), explore);
  };
  playButton.addEventListener("click", () => launchCourse(false));
  hostButton.addEventListener("click", () => launchCourse(true));
  earlyButton.addEventListener("click", () => {
    if (!owned || source.id !== "draft") return;
    api.pause(true);
    if (!replace(buildBallz2015Early())) return;
    api.pause(true);
    host.applyEnvironment();
    frameBallz2015Early(host);
    onStudio();
  });
  surface.querySelector("[data-ring-records]")!.addEventListener("click", course.showRecords);
  const stopReplay = host.subscribeFrame(() => {
    if (!replaying || !owned) return;
    const emitter = api.query({ ids: [pickupId] })[0]?.emitter;
    if (!emitter || emitter.completed) {
      replaying = false;
      api.pause(true);
      status.textContent = `${source.points.length} anneaux · Effet terminé`;
    }
  });
  pickupButton.addEventListener("click", () => {
    if (!owned || source.id !== "ballz2015") return;
    const targetId = focus.value || idFor(0);
    const target = host.world.getEntityObject(targetId);
    const emitter = api.query({ ids: [pickupId] })[0]?.emitter;
    if (!target || !emitter) return;
    const result = api.update(pickupId, {
      transform: { position: tuple(target.getWorldPosition(new Vector3())) },
      emitter: { preset: emitter.preset, seed: emitter.seed % 2147483646 + 1 },
    });
    if (!result.ok) {
      status.textContent = result.error ?? "Impossible de relancer l’effet.";
      return;
    }
    focus.value = targetId;
    replaying = true;
    status.textContent = `${source.points.length} anneaux · Effet en cours`;
    const audio = AudioContext.getContext();
    const playCoin = () => {
      if (owned && host.world.getEntityObject(targetId) === target) {
        api.interact(pickupId, "coin");
      }
    };
    // The host's audio unlock can still be pending when the first click arrives.
    if (audio.state === "running") playCoin();
    else void audio.resume().then(playCoin).catch(() => undefined);
    frame();
    api.pause(false);
  });
  picker.addEventListener("change", () => {
    const entry = sources.find(candidate => candidate.id === picker.value);
    if (!entry || !owned) return;
    show(entry);
    const location = new URL(window.location.href);
    location.searchParams.set("field", source.id);
    history.replaceState(history.state, "", location);
  });
  focus.addEventListener("change", resize);
  surface.querySelector("details")!.addEventListener("toggle", resize);
  window.addEventListener("resize", resize);
  surface.querySelector("[data-ring-home]")!.addEventListener("click", onHome);
  surface.querySelector("[data-ring-studio]")!.addEventListener("click", () => { frame(true); if (owned && replaying) api.pause(true); onStudio(); });
  show(source);
  const state = () => ({ id: "ring-field", ready: owned, source: source.id, points: source.points.length });
  return {
    state, advanceTime: state,
    dispose: () => {
      window.removeEventListener("resize", resize);
      stopReplay();
      unsubscribe();
      if (owned) {
        if (replaying || courseActive) api.pause(true);
        host.cancelCameraMove();
      }
      owned = false;
      course.dispose();
      host.setOrbitEnabled(previous.orbit);
      document.title = previous.title;
      surface.remove();
    },
  };
}
