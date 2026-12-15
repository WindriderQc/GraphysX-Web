import { Box3, Ray, Raycaster, Vector2, Vector3, type Object3D } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldCommand } from "./agent-world-runtime";
import { imprezaWebPosition, type ImprezaVector } from "./impreza-source";
import {
  SELECTORS_SOURCE_URL, SELECTOR_TV3D_TERRAIN_URL, isSelectorSky, selectorTv3dHeights, validateSelectorsSource,
  type ArchiveSelectorsSource, type SelectorKind, type SelectorSkyId,
} from "./archive-selectors-source";
import { buildSelectorScene, SELECTOR_CAR, SELECTOR_LIFT, selectorCarPoses, selectorClearCamera, selectorWorldId } from "./archive-selectors-scene";
import { visibleSceneBounds } from "./visible-scene-bounds";
import "./archive-selectors.css";

export function mountArchiveSelectors(root: HTMLElement, host: PlatformHost, kind: SelectorKind, onHome: () => void, onStudio: () => void) {
  const { api } = host, abort = new AbortController(), compact = matchMedia("(max-width:740px)"), reduced = matchMedia("(prefers-reduced-motion:reduce)");
  const previous = { title: document.title, orbit: host.orbitEnabled, fov: host.camera.fov, near: host.camera.near, far: host.camera.far };
  const initial = { id: host.world.getClock().worldId, revision: api.state()?.revision };
  const skyMode = kind === "sky-selector", canvas = host.renderer.domElement;
  const params = new URLSearchParams(location.search);
  const tv3dTerrain = !skyMode && params.get("terrain") === "tv3d";
  const title = skyMode ? "Les cinq ciels" : tv3dTerrain ? "Impreza · Relief TV3D" : "Garage Impreza";
  const comparison = new URLSearchParams({ app: "car-selector", intro: "0" });
  const requested = params.get("sky");
  if (isSelectorSky(requested)) comparison.set("sky", requested);
  if (!tv3dTerrain) comparison.set("terrain", "tv3d");
  const worldId = selectorWorldId(kind, tv3dTerrain);
  let source: ArchiveSelectorsSource | null = null, disposed = false, loaded = false, creating = false, foreign = false, ready = false;
  let phase: "icons" | "zooming" | "panorama" | "inspect" | "drop" = skyMode ? "icons" : "inspect";
  let pending: SelectorSkyId | null = null, zoomElapsed = 0, panoramaElapsed = 0, orbiting = !reduced.matches, selectionWasPaused = false;
  let dropPending = false, followDrop = false, freeCamera = false, manualView = false, createdRevision: number | undefined, lastUi = 0, error = "", inspectedId: string | null = null;
  const held = new Set<string>(), forward = new Vector3(), rightward = new Vector3(), movement = new Vector3();
  const from = new Vector3(), fromTarget = new Vector3(), destination = new Vector3(), aim = new Vector3(), position = new Vector3(), target = new Vector3();
  const tuple = (v: Vector3): ImprezaVector => [v.x, v.y, v.z];
  const owned = () => loaded && !foreign && host.world.getClock().worldId === worldId;
  const surface = document.createElement("main"); surface.className = "gx-selectors";
  surface.innerHTML = `<header class="gx-selectors-header"><button data-selector-home>← Accueil</button><span>Archives / ${title}</span><button data-selector-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-selectors-card"><p class="gx-selectors-kicker">${skyMode ? "LES CIELS RETROUVÉS" : "LE GARAGE RETROUVÉ"}</p><h1>${skyMode ? "Choisis ton horizon." : tv3dTerrain ? "Le relief TV3D." : "Une Impreza. Son terrain."}</h1>
    <p>${skyMode ? "Cinq cubes, cinq ambiances d’origine. Choisis un ciel, explore son panorama puis garde ta scène dans le Studio." : tv3dTerrain ? "Parcours le terrain de 25 600 unités relevé dans le moteur d’origine. La caméra C++ et la chute de l’Impreza permettent de retrouver son échelle." : "Retrouve le châssis, les quatre roues et le paysage d’origine. Inspecte la voiture ou rejoue sa chute avant de conserver ta version."}</p>
    <div data-selector-choices class="gx-selectors-choices"></div>
    <div class="gx-selectors-actions"><button data-selector-frame>Tout voir</button><button data-selector-native>Vue d’origine</button><button data-selector-pause>Animer</button>${skyMode ? "" : '<button data-selector-drop>Rejouer la chute</button><button data-selector-water>Eau Web</button><button data-selector-free>Caméra libre</button>'}</div>
    <details><summary>Origine et adaptations</summary><p>${skyMode ? "Le C++ dispose cinq cubes de 50 unités sur un cercle de rayon 125. Un clic arrête leur rotation, rapproche la caméra puis active le panorama. Le ciel choisi appartient à cette scène." : "Le sélecteur C++ présentait une seule Impreza. Son clic de confirmation était vide : les commandes d’inspection et l’accès au Studio sont actuels. La chute part de 100,2 unités."}</p><p>${skyMode ? "Le mapping TV3D, les faces polaires et la correction historique de Lost Valley sont conservés. La durée du zoom, le cadrage adapté aux écrans et la balade à 6°/s sont des adaptations." : tv3dTerrain ? "Le maillage reprend les 10 201 hauteurs et les diagonales mesurées dans TV3D. Le plan d’eau suit les cotes du C++. La lumière et la physique sont adaptées au Web." : "La grille de présentation place l’eau près de la voiture. Animer lance les rides à partir de la carte de distorsion du moteur TV3D. La lumière, la physique et le mélange de l’eau sont adaptés au Web."}</p>${skyMode ? "" : '<a data-selector-terrain target="_blank" rel="noopener"></a>'}<p>Espace : pause · F : cadrer · Échap : arrêter la balade. Les modifications et le ciel sont conservés dans le document du Studio.</p></details>
    <p data-selector-notice role="status">Ouverture des médias d’origine…</p></section>
    <nav class="gx-selectors-panorama" hidden aria-label="Explorer le ciel"><strong data-selector-current></strong><button data-selector-icons>Changer de ciel</button><button data-selector-orbit>Pause de la balade</button><button data-selector-garage>Voir le garage avec ce ciel ↗</button></nav>
    <nav class="gx-selectors-free-bar" hidden><span>Caméra libre · WASD / flèches · Q/E : hauteur · glisser : regarder</span><button data-selector-inspect>Revenir à l’Impreza</button></nav>
    <nav class="gx-selectors-free-controls" hidden aria-label="Déplacer la caméra"><button data-selector-move="KeyW" aria-label="Avancer">↑</button><div><button data-selector-move="KeyA" aria-label="Aller à gauche">←</button><button data-selector-move="KeyS" aria-label="Reculer">↓</button><button data-selector-move="KeyD" aria-label="Aller à droite">→</button></div><div><button data-selector-move="KeyQ" aria-label="Descendre">−</button><button data-selector-move="KeyE" aria-label="Monter">+</button></div></nav>`;
  root.append(surface); document.title = `${title} · GraphysX`;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => surface.querySelector<T>(selector)!;
  if (!skyMode) {
    const link = el<HTMLAnchorElement>("[data-selector-terrain]");
    link.href = `?${comparison}`;
    link.textContent = tv3dTerrain ? "Retour au Garage de présentation ↗" : "Explorer le relief TV3D ↗";
  }
  const sourceModels = () => skyMode ? source?.skies.map(s => `selector-icon-${s.id}`) ?? [] : [SELECTOR_CAR, ...source?.car.vehicle.wheels.map(w => `${SELECTOR_CAR}-${w.id}`) ?? []];
  const draw = (p: Vector3, t: Vector3) => host.frameView(tuple(p), tuple(t), 0);
  const clearTerrain = (subject = target) => { if (source && !skyMode) position.set(...selectorClearCamera(source, tuple(position), tuple(subject))); };
  const lens = (far: number) => { host.camera.fov = 45; host.camera.near = .1; host.camera.far = far; host.camera.updateProjectionMatrix(); };
  const apply = (commands: AgentWorldCommand[]): boolean => { const result = api.transaction(commands); if (!result.ok) { error = result.error ?? "Modification impossible"; render(); } return result.ok; };

  const frame = () => {
    if (!owned() || !ready) return;
    manualView = false;
    lens(skyMode ? 4000 : 2500);
    const bounds = visibleSceneBounds(sourceModels().flatMap(id => { const object = host.world.getEntityObject(id); return object ? [object] : []; }));
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const direction = new Vector3(...(skyMode ? [150, 200, -500] : [1, .55, -1])).normalize();
    const right = new Vector3(direction.z, 0, -direction.x).normalize(), up = new Vector3().crossVectors(direction, right).normalize();
    const card = el(".gx-selectors-card").getBoundingClientRect(), top = el(".gx-selectors-header").getBoundingClientRect().bottom + 12;
    const safe = compact.matches ? { left: 14, top, width: innerWidth - 28, height: Math.max(90, card.top - top - 12) }
      : { left: card.right + 20, top, width: Math.max(140, innerWidth - card.right - 42), height: innerHeight - top - 24 };
    const tangent = Math.tan(host.camera.fov * Math.PI / 360), aspect = host.camera.aspect;
    const extent = (axis: Vector3) => Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z;
    const distance = Math.max(skyMode ? 60 : 7, extent(right) / (tangent * aspect * safe.width / innerWidth), extent(up) / (tangent * safe.height / innerHeight)) * 1.14 + extent(direction);
    const x = (safe.left + safe.width / 2) / innerWidth * 2 - 1, y = 1 - (safe.top + safe.height / 2) / innerHeight * 2;
    target.copy(center).addScaledVector(right, -x * distance * tangent * aspect).addScaledVector(up, -y * distance * tangent);
    position.copy(target).addScaledVector(direction, distance); clearTerrain(center); draw(position, target);
  };
  const nativeView = () => {
    if (!source || !owned() || !ready) return;
    held.clear(); freeCamera = false; followDrop = false; orbiting = false; host.setOrbitEnabled(true); render();
    const camera = skyMode ? source.sky.camera : source.car.camera;
    const p = imprezaWebPosition(camera.position), t = imprezaWebPosition(camera.target);
    if (!skyMode) { p[1] += SELECTOR_LIFT; t[1] += SELECTOR_LIFT; }
    manualView = true; lens(camera.far); host.frameView(p, t, reduced.matches ? 0 : .7);
  };
  const finishSelection = () => {
    if (!pending || !source || !owned()) return;
    const chosen = pending; pending = null;
    if (!apply([{ op: "set-environment", environment: { sky: chosen } }])) return;
    phase = "panorama"; panoramaElapsed = 0; orbiting = !reduced.matches; api.pause(selectionWasPaused);
    host.applyEnvironment(); host.setOrbitEnabled(!orbiting); lens(1800);
    host.frameView(imprezaWebPosition(source.sky.panorama.position), imprezaWebPosition(source.sky.panorama.target), 0); render();
  };
  const choose = (id: SelectorSkyId) => {
    if (!source || !owned() || !ready || phase === "zooming") return;
    const object = host.world.getEntityObject(`selector-icon-${id}`); if (!object) return;
    const bounds = new Box3().setFromObject(object); if (bounds.isEmpty()) return;
    selectionWasPaused = host.world.getClock().paused; api.pause(true); host.setOrbitEnabled(false);
    pending = id; phase = "zooming"; zoomElapsed = 0; from.copy(host.camera.position); fromTarget.copy(host.orbitTarget); bounds.getCenter(aim);
    const ray = new Ray(from.clone(), aim.clone().sub(from).normalize()); ray.intersectBox(bounds, destination) ?? destination.copy(aim);
    if (reduced.matches) finishSelection(); render();
  };
  const icons = () => {
    if (!owned() || !ready || !skyMode) return;
    if (pending) api.pause(selectionWasPaused); pending = null; phase = "icons"; orbiting = false; host.setOrbitEnabled(true); render(); frame();
  };
  const keepCarPoses = () => {
    if (skyMode || !owned()) return;
    const ids = new Set(sourceModels());
    apply(api.query().filter(e => ids.has(e.id)).map(e => ({ op: "update" as const, id: e.id, patch: { transform: { position: e.position.map(Math.fround) as ImprezaVector, rotationDegrees: e.rotationDegrees } } })));
  };
  const drop = () => {
    if (!source || !owned() || !ready) return;
    const definition = api.export(); if (!definition) return;
    const poses = selectorCarPoses(source, true);
    for (const entity of definition.entities) if (entity.id && poses[entity.id]) entity.transform = { ...entity.transform, position: poses[entity.id], rotationDegrees: [0, 0, 0] };
    creating = true;
    try { const result = api.create(definition); if (!result.ok) throw Error(result.error); } finally { creating = false; }
    held.clear(); freeCamera = false; dropPending = true; followDrop = true; ready = false; phase = "drop"; api.pause(true); createdRevision = api.state()?.revision; render();
  };
  const inspect = () => { if (!owned() || !ready) return; held.clear(); freeCamera = false; followDrop = false; phase = skyMode ? "icons" : "inspect"; if (!skyMode) api.pause(true); host.setOrbitEnabled(true); render(); frame(); };
  const startFreeCamera = () => { if (skyMode || !owned() || !ready) return; freeCamera = true; followDrop = false; host.setOrbitEnabled(false); host.frameView(tuple(host.camera.position), tuple(host.orbitTarget), 0); render(); };
  const cameraTick = (delta: number) => {
    if (!owned() || !ready || !source) return;
    if (phase === "zooming" && pending) {
      zoomElapsed += delta; const t = Math.min(1, zoomElapsed / .85), blend = t * t * (3 - 2 * t);
      position.copy(from).lerp(destination, blend); target.copy(fromTarget).lerp(aim, blend); draw(position, target);
      if (t === 1) finishSelection();
    } else if (skyMode && phase === "panorama" && orbiting && !host.world.getClock().paused) {
      panoramaElapsed += delta; const p = source.sky.panorama, a = panoramaElapsed * p.adaptedDegreesPerSecond * Math.PI / 180;
      const radius = p.radius + (Math.hypot(p.position[0] - p.aim[0], p.position[2] - p.aim[2]) - p.radius) * Math.exp(-4 * panoramaElapsed);
      position.set(p.aim[0] + Math.cos(a) * radius, p.position[1], -p.aim[2] - Math.sin(a) * radius); target.set(p.aim[0], p.aim[1], -p.aim[2]); draw(position, target);
    } else if (!skyMode && freeCamera && held.size) {
      host.camera.getWorldDirection(forward); rightward.crossVectors(forward, host.camera.up).normalize(); movement.set(0, 0, 0);
      const vertical = Number(held.has("KeyW") || held.has("ArrowUp")) - Number(held.has("KeyS") || held.has("ArrowDown"));
      const side = Number(held.has("KeyD") || held.has("ArrowRight")) - Number(held.has("KeyA") || held.has("ArrowLeft"));
      movement.addScaledVector(forward, vertical).addScaledVector(rightward, side); movement.y += Number(held.has("KeyE")) - Number(held.has("KeyQ"));
      if (movement.lengthSq()) { movement.normalize().multiplyScalar(12 * Math.min(delta, .05)); position.copy(host.camera.position).add(movement); target.copy(host.orbitTarget).add(movement); draw(position, target); }
    } else if (!skyMode && followDrop) {
      const p = api.query({ ids: [SELECTOR_CAR] })[0]; if (p) { target.set(...p.position); position.copy(target).add(new Vector3(9, 5, -12)); clearTerrain(); draw(position, target); }
    }
  };
  const render = () => {
    const usable = owned() && ready, environment = api.state()?.environment, sky = source?.skies.find(s => s.id === environment?.sky);
    el(".gx-selectors-card").hidden = !foreign && (skyMode ? phase === "panorama" : freeCamera);
    el(".gx-selectors-panorama").hidden = !skyMode || phase !== "panorama" || foreign;
    el(".gx-selectors-free-bar").hidden = skyMode || !freeCamera || foreign; el(".gx-selectors-free-controls").hidden = skyMode || !freeCamera || foreign;
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-sky-id],.gx-selectors-actions button")) button.disabled = !usable || phase === "zooming";
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-sky-id]")) button.setAttribute("aria-pressed", String(button.dataset.skyId === environment?.sky));
    el("[data-selector-pause]").textContent = host.world.getClock().paused ? "Animer" : "Pause";
    el("[data-selector-current]").textContent = sky?.label ?? "Panorama";
    el("[data-selector-orbit]").textContent = orbiting ? "Pause de la balade" : "Balade automatique";
    if (!skyMode) el("[data-selector-water]").textContent = api.query({ ids: ["selector-native-water"] })[0]?.visible ? "Eau Web" : "Eau d’origine";
    el("[data-selector-notice]").textContent = error || (foreign ? "Une autre scène est ouverte. Le Studio conservera ses modifications." : !ready ? "Ouverture des médias d’origine…" : phase === "zooming" ? "Entrée dans le ciel…" : skyMode ? "Clique un cube ou choisis un ciel dans la liste." : "Une Impreza d’origine · quatre roues · scène modifiable.");
  };
  el("[data-selector-home]").onclick = onHome;
  el("[data-selector-studio]").onclick = () => { if (owned()) { held.clear(); freeCamera = false; if (pending) finishSelection(); api.pause(true); keepCarPoses(); followDrop = false; if (ready) { if (skyMode) phase = "icons"; render(); frame(); } } onStudio(); };
  el("[data-selector-frame]").onclick = skyMode ? icons : inspect;
  el("[data-selector-native]").onclick = nativeView;
  el("[data-selector-pause]").onclick = () => { if (owned() && ready) { api.pause(!host.world.getClock().paused); render(); } };
  el("[data-selector-icons]").onclick = icons;
  el("[data-selector-orbit]").onclick = () => { if (owned() && phase === "panorama") { orbiting = !orbiting; host.setOrbitEnabled(!orbiting); render(); } };
  el("[data-selector-garage]").onclick = () => { const sky = api.state()?.environment.sky; if (!owned() || !isSelectorSky(sky)) return; const url = new URL(import.meta.env.BASE_URL, location.href); url.searchParams.set("app", "car-selector"); url.searchParams.set("sky", sky); const store = new URLSearchParams(location.search).get("store"); if (store) url.searchParams.set("store", store); location.assign(url.href); };
  if (!skyMode) {
    el("[data-selector-frame]").textContent = "Voir l’Impreza"; el("[data-selector-drop]").onclick = drop;
    el("[data-selector-free]").onclick = startFreeCamera; el("[data-selector-inspect]").onclick = inspect;
    el("[data-selector-water]").onclick = () => { if (!owned() || !ready) return; const visible = !api.query({ ids: ["selector-native-water"] })[0]?.visible; apply([{ op: "update", id: "selector-native-water", patch: { visible } }, { op: "update", id: "selector-modern-water", patch: { visible: !visible } }]); render(); };
  }
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-selector-move]")) {
    button.onpointerdown = event => { if (!owned() || !ready) return; event.preventDefault(); button.setPointerCapture(event.pointerId); held.add(button.dataset.selectorMove!); };
    const release = () => held.delete(button.dataset.selectorMove!); button.onpointerup = release; button.onpointercancel = release; button.onlostpointercapture = release;
    button.onclick = event => { if (event.detail === 0 && owned() && freeCamera) { held.add(button.dataset.selectorMove!); cameraTick(.05); held.delete(button.dataset.selectorMove!); } };
  }
  const raycaster = new Raycaster(), pointer = new Vector2(); let down: { id: number; x: number; y: number } | null = null;
  let lookX = 0, lookY = 0;
  const pointerDown = (event: PointerEvent) => { if (!event.isPrimary || event.button !== 0) { down = null; return; } down = { id: event.pointerId, x: event.clientX, y: event.clientY }; lookX = event.clientX; lookY = event.clientY; if (owned()) { manualView = true; orbiting = false; followDrop = false; if (phase !== "zooming") host.setOrbitEnabled(!freeCamera); if (freeCamera) canvas.setPointerCapture(event.pointerId); } };
  const pointerMove = (event: PointerEvent) => {
    if (!down || down.id !== event.pointerId || !owned() || !freeCamera) return;
    host.camera.getWorldDirection(forward); const yaw = Math.atan2(forward.x, -forward.z) + (event.clientX - lookX) * .003;
    const pitch = Math.max(-1.45, Math.min(1.45, Math.asin(forward.y) - (event.clientY - lookY) * .003)); lookX = event.clientX; lookY = event.clientY;
    forward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); position.copy(host.camera.position); target.copy(position).addScaledVector(forward, 10); draw(position, target);
  };
  const pointerCancel = () => { down = null; };
  const pointerUp = (event: PointerEvent) => {
    const start = down; down = null; if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); if (!start || event.pointerId !== start.id || event.button !== 0 || freeCamera || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 7 || !owned() || !ready) return;
    const rect = canvas.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1); raycaster.setFromCamera(pointer, host.camera);
    for (const hit of raycaster.intersectObject(host.world.group, true)) {
      let visible = true; for (let o: Object3D | null = hit.object; o; o = o.parent) if (!o.visible) visible = false;
      if (!visible) continue; const id = host.world.findEntityId(hit.object);
      if (id?.startsWith("selector-icon-")) { const sky = id.slice(14); if (isSelectorSky(sky)) choose(sky); return; }
      if (id?.startsWith(SELECTOR_CAR)) { inspectedId = id; api.select([id]); inspect(); return; }
      if (hit.object.type === "Mesh") return;
    }
  };
  canvas.addEventListener("pointerdown", pointerDown); canvas.addEventListener("pointermove", pointerMove); canvas.addEventListener("pointerup", pointerUp); canvas.addEventListener("pointercancel", pointerCancel);
  const keydown = (event: KeyboardEvent) => {
    const tag = (event.target as HTMLElement)?.tagName;
    if (!owned() || !ready || event.altKey || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || event.repeat) return;
    if (!skyMode && (/^Arrow/.test(event.code) || /^Key[WASDQE]$/.test(event.code))) { event.preventDefault(); if (!freeCamera) startFreeCamera(); held.add(event.code); return; }
    if (event.code === "Space" && !/^(BUTTON|SUMMARY)$/.test(tag)) { event.preventDefault(); if (phase !== "zooming") { api.pause(!host.world.getClock().paused); render(); } }
    if (event.code === "KeyF") { event.preventDefault(); skyMode ? icons() : inspect(); }
    if (event.code === "Escape") { if (skyMode) icons(); else inspect(); }
  };
  const keyup = (event: KeyboardEvent) => { held.delete(event.code); };
  const blur = () => { held.clear(); down = null; if (owned()) { api.pause(true); orbiting = false; followDrop = false; render(); } };
  const resize = () => { if (!manualView && !freeCamera && !followDrop && phase !== "zooming" && phase !== "panorama") frame(); };
  window.addEventListener("keydown", keydown); window.addEventListener("keyup", keyup); window.addEventListener("blur", blur); window.addEventListener("resize", resize);
  const unsubscribe = host.world.subscribeEvents(event => { if (event.type === "world.loaded" && !creating && event.data.reason === "replace") { foreign = true; ready = false; pending = null; held.clear(); freeCamera = false; orbiting = false; followDrop = false; render(); } });
  const frames = host.subscribeFrame(delta => {
    if (disposed || !owned()) return;
    if (!ready) {
      const ids = sourceModels();
      if (tv3dTerrain) ids.push("selector-terrain");
      const models = api.query({ ids }), failed = models.find(m => m.asset?.status === "error");
      if (failed) { error = failed.asset?.error ?? "Modèle indisponible"; render(); return; }
      if (models.length === ids.length && models.every(m => m.asset?.status === "ready")) {
        ready = true;
        if (dropPending) { dropPending = false; api.pause(false); host.setOrbitEnabled(false); }
        else { if (!skyMode && api.state()?.revision === createdRevision && host.world.getClock().paused) api.step(.8); if (skyMode) api.pause(reduced.matches); render(); frame(); }
      }
    }
    cameraTick(delta); if (performance.now() - lastUi > 100) { lastUi = performance.now(); render(); }
  });
  const readSource = async (url: string): Promise<unknown> => {
    const response = await fetch(import.meta.env.BASE_URL + url.slice(1), { signal: abort.signal });
    if (!response.ok) throw Error("Sources HTTP " + response.status);
    return response.json();
  };
  void Promise.all([readSource(SELECTORS_SOURCE_URL), tv3dTerrain ? readSource(SELECTOR_TV3D_TERRAIN_URL) : null]).then(([manifest, terrain]) => {
    const value = manifest as ArchiveSelectorsSource;
    if (disposed || foreign) return;
    if (host.world.getClock().worldId !== initial.id || api.state()?.revision !== initial.revision) { foreign = true; render(); return; }
    validateSelectorsSource(value);
    if (tv3dTerrain) value.car.tv3dHeights = selectorTv3dHeights(terrain);
    source = value;
    creating = true;
    try { const result = api.create(buildSelectorScene(source, kind, isSelectorSky(requested) ? requested : "clearblue")); if (!result.ok) throw Error(result.error); } finally { creating = false; }
    loaded = true; api.pause(true); createdRevision = api.state()?.revision; host.setMode("scene"); host.setOrbitEnabled(true); host.applyEnvironment(); lens(skyMode ? 4000 : 2500);
    if (skyMode) for (const sky of source.skies) {
      const button = document.createElement("button"); button.type = "button"; button.dataset.skyId = sky.id; button.disabled = true;
      const image = document.createElement("img"); image.src = import.meta.env.BASE_URL + sky.faces[4].slice(1); image.alt = ""; const label = document.createElement("span"); label.textContent = sky.label;
      button.append(image, label); button.onclick = () => choose(sky.id); el("[data-selector-choices]").append(button);
    }
    render();
  }).catch((cause: unknown) => { if (!disposed && !foreign) { error = cause instanceof Error ? cause.message : String(cause); render(); } });
  render();
  return {
    state: () => ({ id: kind, ready: owned() && ready, foreign, phase: foreign ? "foreign" : error ? "error" : !ready ? "loading" : phase, pendingSky: pending, activeSky: api.state()?.environment.sky, paused: host.world.getClock().paused, orbiting, followDrop, freeCamera, held: [...held], inspectedId, nativeCarConfirmation: false, notice: error, camera: { position: host.camera.position.toArray(), target: host.orbitTarget.toArray(), fov: host.camera.fov }, entities: api.query({ tag: "archive-selector" }) }),
    advanceTime: (milliseconds: number) => { if (!Number.isFinite(milliseconds) || milliseconds < 0) throw Error("Non-negative milliseconds required"); if (owned() && ready) { if (phase !== "zooming") api.step(Math.min(milliseconds / 1000, 30)); cameraTick(milliseconds / 1000); render(); } },
    dispose: () => { if (disposed) return; const restore = owned(); if (restore) api.pause(true); disposed = true; held.clear(); abort.abort(); unsubscribe(); frames(); canvas.removeEventListener("pointerdown", pointerDown); canvas.removeEventListener("pointermove", pointerMove); canvas.removeEventListener("pointerup", pointerUp); canvas.removeEventListener("pointercancel", pointerCancel); window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); window.removeEventListener("blur", blur); window.removeEventListener("resize", resize); if (restore) { host.setOrbitEnabled(previous.orbit); host.camera.fov = previous.fov; host.camera.near = previous.near; host.camera.far = previous.far; host.camera.updateProjectionMatrix(); } document.title = previous.title; surface.remove(); },
  };
}
