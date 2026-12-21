import { Box3, Raycaster, Vector2, Vector3, type Object3D } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldEntityDefinition } from "./agent-world-runtime";
import { mountReplay } from "./device-replay-panel";
import { InputDeviceLab } from "./input-device-lab";
import { labInput, type LabInput } from "./device-lab-input";
import { DEVICE_IMAGES, UNITY_DEVICE_SOURCE } from "./device-lab-scene";
import { buildUnityDeviceScene, unityCamera, unityEntityId, type UnityDeviceKey, type UnityDeviceSources, type UnityDeviceScene } from "./device-lab-unity-scene";
import { UnityDeviceBindings } from "./device-lab-unity-bindings";

export type DeviceView = "bench" | UnityDeviceKey;
export const deviceViewLinks = (view: DeviceView) => `<nav class="gx-device-views" aria-label="Compositions du laboratoire">${([["bench", "Banc actuel"], ["serialcomm", "SerialComm · Unity"], ["arduinoctrl", "ArduinoCtrl · Unity"]] as const).map(([id, label]) => `<button data-device-view="${id}" aria-pressed="${view === id}">${label}</button>`).join("")}</nav>`;
export function mountUnityDeviceScene(root: HTMLElement, host: PlatformHost, key: UnityDeviceKey, onHome: () => void, onStudio: () => void, onView: (view: DeviceView) => void) {
  const { api } = host, abort = new AbortController(), lab = new InputDeviceLab(), keys = new Set<string>(), mouse = new Set<number>(), touch = new Map<number, string>(), clickHistory = new Set<string>();
  const initial = { id: host.world.getClock().worldId, revision: host.world.getClock().revision }, previous = { title: document.title, orbit: host.orbitEnabled, fov: host.camera.fov, near: host.camera.near, far: host.camera.far };
  const worldId = `archive-unity-${key}`, label = key === "serialcomm" ? "SerialComm" : "ArduinoCtrl", canvas = host.renderer.domElement;
  let ready = false, foreign = false, creating = false, disposed = false, authored = false, connected = false, activeInput = true, freeCamera = false, error = "", notice = "", expectedRevision: number | undefined, lastUi = 0;
  let scene: UnityDeviceScene | undefined, bindings: UnityDeviceBindings | undefined, clickedId: string | null = null, clickedPointer: number | null = null, input: LabInput = labInput(keys, mouse, []);
  let snapshotRevision: number | undefined, snapshots: AgentWorldEntityDefinition[] = [];
  const snapshot = () => { const revision = host.world.getClock().revision; if (revision !== snapshotRevision) { snapshots = api.exportDocument()!.entities.filter(e => e.tags?.includes("unity-device")); snapshotRevision = revision; } return snapshots; };
  const owned = () => ready && !foreign && !disposed && host.world.getClock().worldId === worldId;
  const markEdits = () => { if (owned() && host.world.getClock().revision !== expectedRevision) authored = true; };
  const url = (path: string) => import.meta.env.BASE_URL + path.slice(1);
  const surface = document.createElement("main"); surface.className = "gx-device-lab gx-device-unity";
  surface.innerHTML = `<header class="gx-device-header"><button data-device-home>← Accueil</button><span>Archives / Unity / ${label}</span><button data-device-studio>Ouvrir dans le Studio ↗</button></header>
  <section class="gx-device-panel"><p class="gx-device-kicker">LES SCÈNES UNITY RETROUVÉES</p>${deviceViewLinks(key)}<h1>${key === "serialcomm" ? "Arduino Comm" : "ArduinoCtrl"}</h1><p>${key === "serialcomm" ? "Le cube et la sphère à leurs emplacements d’origine. Maintiens le cube : il devient bleu et émet sa demande sonar simulée. Relâche : il devient rouge." : "Quatre cubes apparaissent pendant Fire1, Fire2, Fire3 et Jump. La sphère de gauche suit les axes du joystick, autour de sa position d’origine."}</p>
  <p class="gx-device-badge">SIMULATION · aucun appareil connecté</p><div class="gx-device-actions"><button data-unity-connect aria-pressed="false">Simuler la connexion</button>${key === "arduinoctrl" ? '<button data-unity-led aria-pressed="false">Lampe simulée : OFF</button>' : ""}</div><p data-unity-connection role="status"></p>
  <details class="gx-replay"></details>
  <div class="gx-device-actions"><button data-device-frame>Cadrer tous les objets</button><button data-unity-camera>Caméra Unity d’origine</button><button data-unity-orbit aria-pressed="false">Explorer la caméra</button></div>
  ${key === "arduinoctrl" ? `<fieldset><legend>Manette · clavier · commandes tactiles</legend><div class="gx-device-native-buttons">${[["ControlLeft", "Fire1 · Ctrl"], ["AltLeft", "Fire2 · Alt"], ["ShiftLeft", "Fire3 · Shift"], ["Space", "Jump · Espace"]].map(([code, text]) => `<button data-unity-hold="${code}">${text}</button>`).join("")}</div><div class="gx-device-dpad"><button data-unity-hold="ArrowUp" aria-label="Joystick haut">↑</button><button data-unity-hold="ArrowLeft" aria-label="Joystick gauche">←</button><button data-unity-hold="ArrowDown" aria-label="Joystick bas">↓</button><button data-unity-hold="ArrowRight" aria-label="Joystick droite">→</button></div><div class="gx-device-monitor" tabindex="0" aria-label="Moniteur Unity clavier souris"><div class="gx-device-target"><img src="${url(DEVICE_IMAGES.ring)}" alt="Anneau d’origine"><img data-device-pointer src="${url(DEVICE_IMAGES.target)}" alt="Pointeur d’origine"></div><p data-device-input></p></div><p>Axes manette : zone morte 0,19, Y inversé. Flèches/WASD et boutons tactiles ajoutés pour explorer sans manette. Souris dans le moniteur : gauche / milieu / droite = Fire1 / Fire2 / Fire3.</p></fieldset>` : ""}
  <details><summary>Traces simulées</summary><p>9600 bauds dans les scripts. Aucun port COM n’est ouvert. Les valeurs et réponses sont synthétiques.</p><ol class="gx-device-log" data-device-log></ol></details>
  <details><summary>Objets d’origine et adaptations</summary><p>${key === "serialcomm" ? "6 GameObjects, dont le cube, la sphère, ArduinoComm et le texte Arduino Comm. Le cube envoie 10 81 00 00; la sphère affiche l’état connecté simulé." : "16 GameObjects : 4 cubes, 2 sphères, caméra, lumière et interface Canvas. CommCheck conserve ses quatre angles à −1 : aucune commande de servo n’est inventée. La sphère CommCheck n’a pas d’action de clic dans le script retrouvé."}</p><p>Les primitives, poses, hiérarchies, couleurs et directions de caméra proviennent des fichiers Unity. L’interface Canvas/TextMeshPro est adaptée ici; ses repères restent dans le Studio. Éclairage ambiant, skybox et shaders sont adaptés au moteur actuel. Les colliders servent au clic; ces scènes n’ont aucun Rigidbody.</p><p>Le Studio conserve l’instantané visuel exact, y compris les boutons visibles. Les commandes, traces et connexions restent dans cette visite. Les champs modifiés par l’utilisateur quittent le contrôle de la simulation.</p><a href="${url(UNITY_DEVICE_SOURCE)}" target="_blank" rel="noopener">Sources, empreintes et limites</a></details><p data-device-notice role="status">Chargement de la scène Unity…</p></section>`;
  root.append(surface); document.title = `${label} · Unity retrouvée · GraphysX`;
  const el = <T extends HTMLElement = HTMLElement>(s: string) => surface.querySelector<T>(s)!;
  const poll = () => { const held = new Set([...keys, ...touch.values()]); input = activeInput && !document.hidden ? labInput(held, mouse, navigator.getGamepads?.() ?? []) : labInput(new Set(), new Set(), []); };
  const update = () => {
    if (!owned() || !bindings) return; markEdits(); poll();
    const commands = bindings.commands(snapshot(), input, connected, clickedId, clickHistory);
    if (commands.length) { const result = api.transaction(commands); if (!result.ok) error = result.error ?? "Mise à jour impossible"; expectedRevision = host.world.getClock().revision; }
  };
  const renderInput = () => {
    if (key !== "arduinoctrl") return;
    el("[data-device-pointer]").style.transform = `translate(${input.horizontal * 50}px,${-input.vertical * 50}px)`;
    el("[data-device-input]").textContent = `${input.gamepad ?? "Clavier / souris / tactile"}\n${(input.horizontal * 100).toFixed(0)}, ${(input.vertical * 100).toFixed(0)}\nFire ${input.fire.map(v => v ? "●" : "○").join(" ")} · Jump ${input.jump ? "●" : "○"}`;
  };
  const render = () => {
    const s = lab.getState();
    for (const control of surface.querySelectorAll<HTMLButtonElement>("button")) if (!control.matches("[data-device-home],[data-device-studio]")) control.disabled = !owned();
    el("[data-unity-connect]").textContent = connected ? "Déconnecter la simulation" : "Simuler la connexion"; el("[data-unity-connect]").setAttribute("aria-pressed", String(connected));
    el("[data-unity-connection]").textContent = connected ? `Connexion simulée · ${key === "serialcomm" ? "COMOK" : "Hello"}` : "Déconnecté · simulation seulement";
    if (key === "arduinoctrl") { el("[data-unity-led]").textContent = `Lampe simulée : ${s.meArm.started ? "ON" : "OFF"}`; el("[data-unity-led]").setAttribute("aria-pressed", String(s.meArm.started)); }
    el("[data-unity-orbit]").setAttribute("aria-pressed", String(freeCamera)); el("[data-unity-orbit]").textContent = freeCamera ? "Fixer la caméra" : "Explorer la caméra";
    el("[data-device-log]").replaceChildren(...s.log.map(entry => { const li = document.createElement("li"), text = document.createElement("span"), code = document.createElement("code"); text.textContent = `${entry.direction} · ${entry.text}`; code.textContent = entry.hex; li.append(text, code); return li; }));
    el("[data-device-notice]").textContent = foreign ? "Une autre scène est active. Conserve-la dans le Studio." : error || notice || (ready ? `${scene!.objects.length} objets Unity retrouvés · instantané disponible dans le Studio` : "Chargement de la scène Unity…"); renderInput();
  };
  mountReplay(el<HTMLDetailsElement>(".gx-replay"), key, owned, result => {
    connected = result.connected;
    lab.loadReplay(undefined, result.lamp);
    update();
    render();
  });
  const projection = () => { const c = unityCamera(scene!); host.camera.fov = c.fov; host.camera.near = c.near; host.camera.far = c.far; host.camera.updateProjectionMatrix(); return c; };
  const setView = (position: Vector3, target: Vector3) => { host.setOrbitEnabled(false); freeCamera = false; host.frameView(position.toArray() as [number, number, number], target.toArray() as [number, number, number], 0); render(); };
  const frame = () => {
    if (!owned() || !scene) return;
    const c = projection(), bounds = new Box3();
    for (const e of api.query({ tag: "unity-mesh" })) { const o = host.world.getEntityObject(e.id); if (o) { o.updateWorldMatrix(true, true); bounds.union(new Box3().setFromObject(o)); } }
    if (bounds.isEmpty()) return;
    if (key === "arduinoctrl") bounds.expandByScalar(1); // Hidden buttons and the full joystick travel.
    const card = el(".gx-device-panel").getBoundingClientRect(), header = el(".gx-device-header").getBoundingClientRect(), compact = innerWidth <= 740;
    const safe = compact ? { x: innerWidth / 2, y: (header.bottom + card.top) / 2, w: innerWidth - 24, h: Math.max(90, card.top - header.bottom - 20) } : { x: (card.right + innerWidth) / 2, y: (header.bottom + innerHeight) / 2, w: innerWidth - card.right - 32, h: innerHeight - header.bottom - 30 };
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5), direction = c.forward.clone().negate(), right = new Vector3().crossVectors(c.forward, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, c.forward).normalize();
    const extent = (a: Vector3) => Math.abs(a.x) * half.x + Math.abs(a.y) * half.y + Math.abs(a.z) * half.z;
    const tangent = Math.tan(c.fov * Math.PI / 360), distance = Math.max(3, extent(right) / (tangent * host.camera.aspect * safe.w / innerWidth), extent(up) / (tangent * safe.h / innerHeight)) * 1.13 + extent(direction);
    const target = center.addScaledVector(right, -(safe.x / innerWidth * 2 - 1) * distance * tangent * host.camera.aspect).addScaledVector(up, -(1 - safe.y / innerHeight * 2) * distance * tangent);
    setView(target.clone().addScaledVector(direction, distance), target);
  };
  const clear = () => { keys.clear(); mouse.clear(); touch.clear(); clickedId = null; clickedPointer = null; activeInput = false; input = labInput(keys, mouse, []); if (owned()) { update(); renderInput(); } };
  const keydown = (e: KeyboardEvent) => { if (!owned() || e.metaKey || /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY)$/.test((e.target as HTMLElement)?.tagName)) return; activeInput = true; keys.add(e.code); if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault(); };
  const keyup = (e: KeyboardEvent) => { keys.delete(e.code); };
  const raycaster = new Raycaster(), point = new Vector2();
  const pick = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect(); point.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1); raycaster.setFromCamera(point, host.camera);
    for (const hit of raycaster.intersectObject(host.world.group, true)) { let visible = true; for (let o: Object3D | null = hit.object; o; o = o.parent) if (!o.visible) visible = false; if (!visible) continue; return host.world.findEntityId(hit.object); }
    return null;
  };
  const canvasDown = (e: PointerEvent) => {
    if (!owned() || freeCamera || e.button !== 0 || clickedPointer !== null) return;
    const id = pick(e), object = scene?.objects.find(o => unityEntityId(key, o.id) === id); if (!object?.scripts.some(s => s.name === "changeColorOnClick")) return;
    activeInput = true; clickedId = id; clickedPointer = e.pointerId; clickHistory.add(id!); canvas.setPointerCapture(e.pointerId);
    if (object.scripts.some(s => s.name === "commandOnClick")) lab.readSonar(); update(); render();
  };
  const pointerup = (e: PointerEvent) => { touch.delete(e.pointerId); mouse.delete(e.button); if (clickedPointer === e.pointerId) { clickedId = null; clickedPointer = null; if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } update(); renderInput(); };
  const visibility = () => { if (document.hidden) clear(); };
  const focus = () => { activeInput = true; };
  el("[data-device-home]").onclick = onHome; el("[data-device-studio]").onclick = onStudio; el("[data-device-frame]").onclick = frame;
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-device-view]")) button.onclick = () => onView(button.dataset.deviceView as DeviceView);
  el("[data-unity-camera]").onclick = () => { if (owned() && scene) { const c = projection(); setView(c.position, c.position.clone().add(c.forward)); } };
  el("[data-unity-orbit]").onclick = () => { if (owned()) { freeCamera = !freeCamera; host.setOrbitEnabled(freeCamera); render(); } };
  el("[data-unity-connect]").onclick = () => { if (!owned()) return; markEdits(); if (connected) lab.setProfile(key === "serialcomm" ? "ballz18-comok" : "mearm"); else lab.identify(); connected = !connected; update(); render(); };
  if (key === "arduinoctrl") el("[data-unity-led]").onclick = () => { if (owned()) { lab.setArmed(true); lab.setMeArmStarted(!lab.getState().meArm.started); render(); } };
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-unity-hold]")) button.onpointerdown = e => { if (!owned()) return; e.preventDefault(); activeInput = true; touch.set(e.pointerId, button.dataset.unityHold!); button.setPointerCapture(e.pointerId); update(); renderInput(); };
  const monitor = surface.querySelector<HTMLElement>(".gx-device-monitor");
  if (monitor) { monitor.onpointerdown = e => { if (owned()) { activeInput = true; mouse.add(e.button); monitor.setPointerCapture(e.pointerId); update(); renderInput(); } }; monitor.oncontextmenu = e => e.preventDefault(); }
  window.addEventListener("keydown", keydown); window.addEventListener("keyup", keyup); window.addEventListener("blur", clear); window.addEventListener("focus", focus); window.addEventListener("pointerup", pointerup); window.addEventListener("pointercancel", pointerup); window.addEventListener("resize", frame); document.addEventListener("visibilitychange", visibility); canvas.addEventListener("pointerdown", canvasDown);
  const unsubscribe = host.world.subscribeEvents(e => { if (e.type === "world.loaded" && !creating && e.data.reason === "replace") { foreign = true; clear(); render(); } });
  const frames = host.subscribeFrame(() => { if (!owned()) return; update(); if (performance.now() - lastUi > 100) { lastUi = performance.now(); renderInput(); } });
  void fetch(url(UNITY_DEVICE_SOURCE), { signal: abort.signal }).then(async r => { if (!r.ok) throw Error(`Sources Unity HTTP ${r.status}`); return await r.json() as UnityDeviceSources; }).then(source => {
    if (disposed || foreign) return; if (host.world.getClock().worldId !== initial.id || host.world.getClock().revision !== initial.revision) { foreign = true; render(); return; }
    const definition = buildUnityDeviceScene(source, key); scene = source.scenes.find(s => s.key === key)!; creating = true;
    try { const result = api.create(definition); if (!result.ok) throw Error(result.error); } finally { creating = false; }
    ready = true; expectedRevision = host.world.getClock().revision; lab.setProfile(key === "serialcomm" ? "ballz18-comok" : "mearm"); bindings = new UnityDeviceBindings(scene, snapshot()); api.pause(true); expectedRevision = host.world.getClock().revision; host.setMode("scene"); host.applyEnvironment(); update(); frame(); render();
  }).catch((cause: unknown) => { if (!disposed && !foreign) { error = cause instanceof Error ? cause.message : String(cause); render(); } });
  render();
  return { state: () => ({ id: "device-lab", view: key, ready: owned(), phase: foreign ? "foreign" : error ? "error" : ready ? "simulation" : "loading", notice: error || notice, coordinateSystem: "Y up, Unity Z reflected; native scene units", ...lab.getState(), connected, input, bindings: bindings?.state() ?? [], entities: owned() ? api.query({ tag: "unity-device" }) : [] }),
    canLeave: () => { markEdits(); if (!owned() || authored) { notice = "Ouvre la scène dans le Studio pour conserver tes modifications avant de changer de composition."; render(); return false; } return true; },
    advanceTime: (ms: number) => { if (!Number.isFinite(ms) || ms < 0) throw Error("Non-negative milliseconds required"); if (owned()) { update(); api.step(Math.min(ms / 1000, 30)); expectedRevision = host.world.getClock().revision; renderInput(); } },
    dispose: () => { if (disposed) return; const restore = owned(); if (clickedPointer !== null && canvas.hasPointerCapture(clickedPointer)) canvas.releasePointerCapture(clickedPointer); disposed = true; abort.abort(); unsubscribe(); frames(); keys.clear(); mouse.clear(); touch.clear(); window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); window.removeEventListener("blur", clear); window.removeEventListener("focus", focus); window.removeEventListener("pointerup", pointerup); window.removeEventListener("pointercancel", pointerup); window.removeEventListener("resize", frame); document.removeEventListener("visibilitychange", visibility); canvas.removeEventListener("pointerdown", canvasDown); if (restore) { host.setOrbitEnabled(previous.orbit); host.camera.fov = previous.fov; host.camera.near = previous.near; host.camera.far = previous.far; host.camera.updateProjectionMatrix(); } surface.remove(); document.title = previous.title; } };
}
