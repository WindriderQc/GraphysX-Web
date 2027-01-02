import type { PlatformHost } from "./platform-host";
import { Raycaster, Vector2, Vector3, type Object3D } from "three";
import { visibleSceneBounds } from "./visible-scene-bounds";
import { mountReplay } from "./device-replay-panel";
import { cubxProgram } from "./device-replay";
import { rtcAgenda } from "./atmel-rtc";
import { InputDeviceLab, DEVICE_PROFILES, type DeviceProfileId, type RobotCommand, type ServoId } from "./input-device-lab";
import { ATMEL_IO_STRIP, atmelIoImageId, buildDeviceBench, deviceBenchCommands, DEVICE_IMAGES, DEVICE_SOURCE, DEVICE_SOURCE_PREVIOUS, DEVICE_WORLD } from "./device-lab-scene";
import { labInput, type LabInput } from "./device-lab-input";
import { deviceViewLinks, mountUnityDeviceScene, type DeviceView } from "./device-lab-unity-app";
import "./device-lab.css";

export function mountDeviceLab(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void) {
  let view: DeviceView = "bench";
  let current: ReturnType<typeof mountDeviceBench> | ReturnType<typeof mountUnityDeviceScene>;
  const change = (next: DeviceView) => { if (next === view || !current.canLeave()) return; current.dispose(); view = next; current = mount(); };
  const mount = () => view === "bench" ? mountDeviceBench(root, host, onHome, onStudio, change) : mountUnityDeviceScene(root, host, view, onHome, onStudio, change);
  current = mount();
  return { state: () => ({ ...current.state(), view }), advanceTime: (ms: number) => current.advanceTime(ms), dispose: () => current.dispose() };
}

function mountDeviceBench(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void, onView: (view: DeviceView) => void) {
  const { api } = host, lab = new InputDeviceLab(), abort = new AbortController(), keys = new Set<string>(), mouse = new Set<number>();
  const initialProfile = new URLSearchParams(location.search).get("profile");
  if (initialProfile === "atmel-rtc" || initialProfile === "atmel-cubx") lab.setProfile(initialProfile);
  const initialRtc = lab.getState().rtc;
  const initial = { id: host.world.getClock().worldId, revision: host.world.getClock().revision }, previous = { title: document.title, orbit: host.orbitEnabled };
  let ready = false, foreign = false, creating = false, disposed = false, authored = false, expectedRevision: number | undefined, error = "", lastUi = 0, input: LabInput = labInput(keys, mouse, []);
  const owned = () => ready && !foreign && host.world.getClock().worldId === DEVICE_WORLD;
  const atmelInputsVisible = () => owned() && lab.getState().profile === "atmel-cubx";
  const atmelImagesReady = () => {
    const images = api.query({ tag: "atmel-source-image" });
    return images.length > 0 && images.every(image => image.asset?.status === "ready");
  };
  const markEdits = () => { if (owned() && expectedRevision !== host.world.getClock().revision) authored = true; };
  const url = (path: string) => import.meta.env.BASE_URL + path.slice(1);
  const surface = document.createElement("main"); surface.className = "gx-device-lab";
  surface.innerHTML = `<header class="gx-device-header"><button data-device-home>← Accueil</button><span>Archives / Laboratoire</span><button data-device-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-device-panel"><p class="gx-device-kicker">LES COMMANDES RETROUVÉES</p>${deviceViewLinks("bench")}<h1>Laboratoire d’entrées</h1><p>Explore les protocoles retrouvés et les deux scènes Unity. Le Studio conserve ton instantané du banc.</p>
    <p class="gx-device-badge">SIMULATION · aucun appareil connecté</p><label class="gx-device-profile">Profil <select data-device-profile>${DEVICE_PROFILES.map(p => `<option value="${p.id}">${p.label}</option>`).join("")}</select></label><p data-device-wire class="gx-device-wire"></p>
    <div class="gx-device-actions"><button data-device-identify>Identifier</button><button data-device-arm aria-pressed="false">Armer la simulation</button><button data-device-frame>Recentrer le banc</button></div>
<fieldset data-device-robot><legend>Robot et sonar</legend><div class="gx-device-dpad"><button data-device-command="8">↑ Avancer</button><button data-device-command="4">← Gauche</button><button data-device-command="2">■ STOP</button><button data-device-command="6">Droite →</button></div><div class="gx-device-actions"><button data-device-pin aria-pressed="false">A5 · OFF</button><button data-device-sonar>Lire le sonar</button><button data-device-sweep>Balayer 0° → 180° → 0°</button></div><label class="gx-device-servo" data-sonar-controls>Sonar<input type="range" min="0" max="180" step="1" value="90" data-sonar-angle aria-label="Angle du sonar"><output data-sonar-degrees>90°</output></label><p data-device-distance>Distance simulée : 64 cm</p><svg data-device-radar viewBox="0 0 240 125" role="img" aria-label="Balayage sonar simulé"><path d="M10 120 A110 110 0 0 1 230 120 M120 10 V120 M10 120 H230" fill="none" stroke="#506b8b"/><polyline fill="none" stroke="#58f1bb" stroke-width="2"/></svg></fieldset>
    <fieldset data-device-mearm hidden><legend>MeArm · quatre servos</legend><p>Angles simulés de 0° à 180°. A/a commande la lampe, pas le mouvement du bras.</p>${([['middle','Centre'],['left','Gauche'],['right','Droite'],['claw','Pince']] as const).map(([id,label]) => `<label class="gx-device-servo">${label}<input type="range" min="0" max="180" value="${id === 'claw' ? 25 : 90}" data-device-servo="${id}"><output data-device-angle="${id}">${id === 'claw' ? 25 : 90}°</output></label>`).join("")}<button data-device-led aria-pressed="false">Lampe MeArm : OFF</button></fieldset>
    <fieldset data-device-atmel hidden><legend>AtmelCubx · huit sorties</legend><p>Clique sur une commande 3D de 2003 ou utilise les boutons ci-dessous.</p><div class="gx-device-io">${Array.from({ length: 8 }, (_, i) => `<button data-device-io="${i}" aria-pressed="false"><img alt="" src="${url(DEVICE_IMAGES.closed)}">IO ${i}<span>OFF</span></button>`).join("")}</div><div class="gx-device-clock"><label>Horloge <input type="time" data-device-clock value="12:00"></label><button data-device-time>Envoyer l’heure</button></div><p>Quatre paires d’alarmes du prototype Web, adresses 0 / 2 / 4 / 6.</p>${lab.getState().schedules.map((s, i) => `<div class="gx-device-schedule"><span>${s.label}</span><label>Début<input aria-label="${s.label} début" data-device-start="${i}" type="time" value="${s.start.slice(0,2)}:${s.start.slice(2)}"></label><label>Fin<input aria-label="${s.label} fin" data-device-stop="${i}" type="time" value="${s.stop.slice(0,2)}:${s.stop.slice(2)}"></label><button data-device-schedule="${i}" aria-pressed="false">Activer</button></div>`).join("")}</fieldset>
    <fieldset data-device-rtc hidden>
      <legend>Carte RTC de mars 2003</legend>
      <output data-rtc-display class="gx-device-rtc-display" aria-live="polite"></output>
      <div class="gx-device-io gx-device-pins">${initialRtc.outputs.map((_, i) => `<span data-rtc-pin="${i}"></span>`).join("")}</div>
      <details class="gx-replay"></details>
      <details><summary>Aller à une alarme · prochaines 24 h</summary><div data-rtc-agenda class="gx-device-actions"></div></details>
      <div class="gx-device-clock"><label>Heure de la carte <input type="time" data-rtc-clock value="18:00"></label><button data-rtc-set>Régler</button></div>
      <div class="gx-device-actions"><button data-rtc-step="1">+1 min</button><button data-rtc-step="60">+1 h</button></div>
      <div class="gx-device-schedule">
        <label class="gx-device-rtc-slot">Alarme <select data-rtc-slot>${initialRtc.alarms.map((_, i) => `<option value="${i}">P1.${i}</option>`).join("")}</select></label>
        <label>Début <input type="time" data-rtc-start></label>
        <label>Fin <input type="time" data-rtc-stop></label>
        <label class="gx-device-rtc-slot gx-device-rtc-enabled"><input type="checkbox" data-rtc-enabled> Active</label>
        <button data-rtc-program>Programmer l’alarme</button>
      </div>
      <details><summary>Essayer les trames D et E</summary><p>Cette révision change les sorties à l’heure des alarmes. D et E laissent le registre intact.</p>
        <div class="gx-device-actions"><button data-rtc-io="on">Envoyer D</button><button data-rtc-io="off">Envoyer E</button></div>
      </details>
    </fieldset>
    <details open><summary>Moniteur d’entrées</summary><div class="gx-device-monitor" tabindex="0" aria-label="Zone du moniteur clavier souris"><div class="gx-device-target"><img src="${url(DEVICE_IMAGES.ring)}" alt=""><img data-device-pointer src="${url(DEVICE_IMAGES.target)}" alt="Position des axes"></div><p data-device-input></p></div><p>Manette : axes + boutons 1–4. Clavier : flèches/WASD, Ctrl, Alt, Shift, Espace. Clique ou place le focus dans le moniteur pour les boutons de souris. Les entrées restent séparées des commandes du robot.</p></details>
    <details><summary>Traces TX / RX simulées · 9600 bauds</summary><p>Les traces viennent du banc dans le navigateur. Le profil RTC rejoue les réponses définies par le firmware retrouvé.</p><ol class="gx-device-log" data-device-log></ol></details>
    <details><summary>Origine et adaptations</summary><p>PhysX Robot : trames de quatre octets. Scene3D : cinq octets avec terminaison 04. BallZ18 : détection COMOK et lecture CSV. MeArm : H/A/a/z/x/c/v. AtmelCubx : D/E, S et C retrouvés dans le RAR historique.</p><p>Le banc 3D est une présentation actuelle du laboratoire 2D. Il montre les angles et les sorties; il ne prédit pas la mécanique ou l’électronique. Les corrections MeArm et les valeurs initiales du prototype Web sont documentées. PhysX Robot utilise A5 pour la sortie de test et le code 11 pour le servo du sonar. Les commandes gauche et droite appellent le même virage dans le firmware. Le banc utilise le brochage Uno.</p><p>Le Studio reçoit un instantané visuel modifiable et sauvegardable. Les traces, entrées et connexions ne font pas partie de cette scène.</p><p><a href="${url(DEVICE_SOURCE)}" target="_blank" rel="noopener">Consulter les sources et empreintes actuelles</a></p><p><a data-device-provenance-previous href="${url(DEVICE_SOURCE_PREVIOUS)}" target="_blank" rel="noopener">Provenance publiée initialement · conservée à l’identique</a></p></details><p data-device-notice role="status">Chargement des références…</p></section>`;
  root.append(surface); document.title = "Laboratoire d’entrées · GraphysX";
  const el = <T extends HTMLElement = HTMLElement>(s: string) => surface.querySelector<T>(s)!;
  const frame = () => {
    if (!owned()) return;
    const card = el(".gx-device-panel").getBoundingClientRect(), header = el(".gx-device-header").getBoundingClientRect(), compact = innerWidth <= 740;
    const safe = compact ? { x: innerWidth / 2, y: (header.bottom + card.top) / 2, w: innerWidth - 24, h: Math.max(90, card.top - header.bottom - 20) } : { x: (card.right + innerWidth) / 2, y: (header.bottom + innerHeight) / 2, w: innerWidth - card.right - 32, h: innerHeight - header.bottom - 30 };
    const sourceView = atmelInputsVisible();
    if (sourceView && !atmelImagesReady()) return;
    const ids = sourceView ? [ATMEL_IO_STRIP] : api.query({ tag: "device-bench" }).filter(entity => !entity.parentId).map(entity => entity.id);
    const roots = ids.flatMap(id => {
      const object = host.world.getEntityObject(id);
      return object ? [object] : [];
    });
    const bounds = visibleSceneBounds(roots);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const direction = sourceView ? new Vector3(0, 0, 1) : new Vector3(1, 1.08, 1.5).normalize();
    const right = new Vector3(direction.z, 0, -direction.x).normalize(), up = new Vector3().crossVectors(direction, right).normalize();
    const extent = (a: Vector3) => Math.abs(a.x) * half.x + Math.abs(a.y) * half.y + Math.abs(a.z) * half.z;
    const tangent = Math.tan(host.camera.fov * Math.PI / 360), distance = Math.max(8, extent(right) / (tangent * host.camera.aspect * safe.w / innerWidth), extent(up) / (tangent * safe.h / innerHeight)) * 1.13 + extent(direction);
    const dx = (safe.x / innerWidth * 2 - 1) * distance * tangent * host.camera.aspect, dy = (1 - safe.y / innerHeight * 2) * distance * tangent;
    const target = center.addScaledVector(right, -dx).addScaledVector(up, -dy);
    host.setOrbitEnabled(true); host.frameView(target.clone().addScaledVector(direction, distance).toArray() as [number, number, number], target.toArray() as [number, number, number], 0);
  };
  const renderInput = () => {
    el("[data-device-pointer]").style.transform = `translate(${input.horizontal * 50}px,${-input.vertical * 50}px)`;
    el("[data-device-input]").textContent = `${input.gamepad ?? "Clavier / souris"}\nX ${input.horizontal.toFixed(2)} · Y ${input.vertical.toFixed(2)}\nFeu ${input.fire.map(v => v ? "●" : "○").join(" ")} · Saut ${input.jump ? "●" : "○"}`;
  };
  const render = () => {
    const s = lab.getState(), robot = ["physx-robot", "ballz18-comok", "scene3d"].includes(s.profile);
    el("[data-device-robot]").hidden = !robot; el("[data-device-mearm]").hidden = s.profile !== "mearm"; el("[data-device-atmel]").hidden = s.profile !== "atmel-cubx";
    el("[data-device-rtc]").hidden = s.profile !== "atmel-rtc";
    el<HTMLSelectElement>("[data-device-profile]").value = s.profile;
    el("[data-device-wire]").textContent = DEVICE_PROFILES.find(p => p.id === s.profile)!.wire;
    for (const control of surface.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>("button,input,select")) if (!control.matches("[data-device-home],[data-device-studio]")) control.disabled = !owned();
    el<HTMLButtonElement>("[data-device-identify]").disabled = !owned() || s.profile === "atmel-cubx";
    el("[data-device-arm]").hidden = s.profile === "atmel-rtc";
    el("[data-device-arm]").textContent = s.armed ? "Désarmer · STOP" : "Armer la simulation"; el("[data-device-arm]").setAttribute("aria-pressed", String(s.armed));
    const physx = s.profile === "physx-robot";
    el("[data-device-pin]").textContent = `${physx ? "A5" : "Broche 8"} · ${s.pinOn ? "ON" : "OFF"}`;
    el("[data-device-pin]").setAttribute("aria-pressed", String(s.pinOn));
    el("[data-sonar-controls]").hidden = !physx;
    const sonar = el<HTMLInputElement>("[data-sonar-angle]");
    sonar.disabled = !owned() || !s.armed;
    sonar.value = String(s.sonarAngle);
    el("[data-sonar-degrees]").textContent = s.sonarAngle + "°";
    el("[data-device-command='6']").title = physx ? "Les commandes 4 et 6 appellent le même virage dans Robot.h" : "";
    el("[data-device-led]").textContent = `Lampe MeArm : ${s.meArm.started ? "ON" : "OFF"}`; el("[data-device-led]").setAttribute("aria-pressed", String(s.meArm.started));
    el("[data-device-distance]").textContent = `Distance simulée : ${s.sonarDistanceCm} cm · ${s.radar.length} points de balayage`;
    el("[data-device-radar] polyline").setAttribute("points", s.radar.map(p => `${120 + Math.cos(p.angle * Math.PI / 180) * p.radius},${120 - Math.sin(p.angle * Math.PI / 180) * p.radius}`).join(" "));
    for (const [i, on] of s.io.entries()) { const b = el<HTMLButtonElement>(`[data-device-io="${i}"]`); b.setAttribute("aria-pressed", String(on)); b.querySelector("span")!.textContent = on ? "ON" : "OFF"; b.querySelector("img")!.src = url(on ? DEVICE_IMAGES.opened : DEVICE_IMAGES.closed); }
    for (const [i, schedule] of s.schedules.entries()) { const b = el(`[data-device-schedule="${i}"]`); b.textContent = schedule.enabled ? "Désactiver" : "Activer"; b.setAttribute("aria-pressed", String(schedule.enabled)); }
    const clock = s.rtc.clock;
    if (s.profile === "atmel-rtc") {
      const agenda = el("[data-rtc-agenda]");
      agenda.replaceChildren(...rtcAgenda(clock, s.rtc.alarms).map(({ minutes, label }) => {
        const button = document.createElement("button");
        button.textContent = label;
        button.disabled = !owned();
        button.onclick = () => act(() => lab.advanceRtc(minutes));
        return button;
      }));
      if (!agenda.childElementCount) agenda.textContent = "Aucune alarme active.";
    }
    el("[data-rtc-display]").textContent = `${clock.slice(0, 2)}:${clock.slice(2)} · P1 0x${s.rtc.portP1.toString(16).padStart(2, "0").toUpperCase()}`;
    for (const [i, on] of s.rtc.outputs.entries()) {
      const pin = el(`[data-rtc-pin="${i}"]`);
      pin.textContent = `P1.${i} ${on ? "ON" : "OFF"}`;
      pin.classList.toggle("gx-device-pin-on", on);
    }
    for (const id of ["middle", "left", "right", "claw"] as const) { el<HTMLOutputElement>(`[data-device-angle="${id}"]`).value = s.meArm[id] + "°"; el<HTMLInputElement>(`[data-device-servo="${id}"]`).value = String(s.meArm[id]); }
    const log = el("[data-device-log]"); log.replaceChildren(...s.log.map(entry => { const li = document.createElement("li"), text = document.createElement("span"), code = document.createElement("code"); text.textContent = `${entry.at} ${entry.direction} · ${entry.text.slice(0, 240)}`; code.textContent = entry.hex.length > 400 ? entry.hex.slice(0, 400) + "…" : entry.hex; li.append(text, code); return li; }));
    el("[data-device-notice]").textContent = foreign ? "Une autre scène est active. Tu peux la conserver dans le Studio." : error || (!ready ? "Chargement des références…" : "Simulation prête · instantané visuel disponible dans le Studio"); renderInput();
  };
  const act = (fn: () => unknown) => { if (!owned()) return; markEdits(); fn(); const commands = deviceBenchCommands(lab.getState()).filter(c => "id" in c && api.query({ ids: [c.id] })[0]?.tags.includes("device-indicator")); const result = api.transaction(commands); expectedRevision = host.world.getClock().revision; if (!result.ok) error = result.error ?? "Mise à jour impossible"; render(); };
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-device-view]")) button.onclick = () => onView(button.dataset.deviceView as DeviceView);
  el("[data-device-home]").onclick = onHome; el("[data-device-studio]").onclick = onStudio; el("[data-device-frame]").onclick = frame;
  el<HTMLSelectElement>("[data-device-profile]").onchange = e => {
    const previousView = atmelInputsVisible();
    act(() => lab.setProfile((e.target as HTMLSelectElement).value as DeviceProfileId));
    if (previousView !== atmelInputsVisible()) frame();
  };
  el("[data-device-arm]").onclick = () => act(() => lab.setArmed(!lab.getState().armed)); el("[data-device-identify]").onclick = () => act(() => lab.identify());
  for (const b of surface.querySelectorAll<HTMLButtonElement>("[data-device-command]")) b.onclick = () => act(() => lab.sendRobot(Number(b.dataset.deviceCommand) as RobotCommand));
  el("[data-device-pin]").onclick = () => act(() => lab.setPin(!lab.getState().pinOn)); el("[data-device-sonar]").onclick = () => act(() => lab.readSonar()); el("[data-device-sweep]").onclick = () => act(() => lab.sweepSonar());
  const sonar = el<HTMLInputElement>("[data-sonar-angle]");
  sonar.oninput = () => act(() => lab.setSonarAngle(sonar.valueAsNumber));
  for (const b of surface.querySelectorAll<HTMLButtonElement>("[data-device-io]")) b.onclick = () => act(() => lab.toggleIo(Number(b.dataset.deviceIo)));
  const canvas = host.renderer.domElement;
  const raycaster = new Raycaster(), pointer = new Vector2();
  let pressed: { id: number; x: number; y: number } | undefined;
  const cancelAtmelPress = () => { pressed = undefined; };
  const atmelPress = (event: PointerEvent) => {
    if (event.button === 0 && atmelInputsVisible()) pressed = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const atmelRelease = (event: PointerEvent) => {
    const start = pressed;
    cancelAtmelPress();
    if (!start || start.id !== event.pointerId || event.button !== 0 || !atmelInputsVisible()) return;
    if (Math.hypot(start.x - event.clientX, start.y - event.clientY) > 7 || !atmelImagesReady()) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(pointer, host.camera);
    const hits = lab.getState().io.flatMap((open, index) => {
      const object = host.world.getEntityObject(atmelIoImageId(index, open));
      if (!object) return [];
      for (let parent: Object3D | null = object; parent; parent = parent.parent) {
        if (!parent.visible) return [];
      }
      const hit = raycaster.intersectObject(object, true)[0];
      return hit ? [{ index, distance: hit.point.distanceToSquared(object.getWorldPosition(new Vector3())) }] : [];
    });
    // The source quads overlap. Choose the closest centre when a click hits both.
    hits.sort((first, second) => first.distance - second.distance);
    if (hits[0]) act(() => lab.toggleIo(hits[0].index));
  };
  canvas.addEventListener("pointerdown", atmelPress);
  canvas.addEventListener("pointerup", atmelRelease);
  canvas.addEventListener("pointercancel", cancelAtmelPress);
  for (const b of surface.querySelectorAll<HTMLButtonElement>("[data-device-schedule]")) b.onclick = () => act(() => { const i = Number(b.dataset.deviceSchedule); if (lab.setSchedule(i, el<HTMLInputElement>(`[data-device-start="${i}"]`).value.replace(":", ""), el<HTMLInputElement>(`[data-device-stop="${i}"]`).value.replace(":", ""))) lab.toggleSchedule(i); });
  el("[data-device-time]").onclick = () => act(() => { const [h, m] = el<HTMLInputElement>("[data-device-clock]").value.split(":").map(Number); lab.setTime(h, m); });
  const rtcSlot = el<HTMLSelectElement>("[data-rtc-slot]");
  const rtcStart = el<HTMLInputElement>("[data-rtc-start]"), rtcStop = el<HTMLInputElement>("[data-rtc-stop]"), rtcEnabled = el<HTMLInputElement>("[data-rtc-enabled]");
  const loadRtcAlarm = () => {
    const alarm = lab.getState().rtc.alarms[Number(rtcSlot.value)];
    rtcStart.value = alarm.start.slice(0, 2) + ":" + alarm.start.slice(2);
    rtcStop.value = alarm.stop.slice(0, 2) + ":" + alarm.stop.slice(2);
    rtcEnabled.checked = alarm.enabled;
  };
  loadRtcAlarm();
  rtcSlot.onchange = loadRtcAlarm;
  mountReplay(el<HTMLDetailsElement>(".gx-replay"), "atmel-rtc", () => owned() && lab.getState().profile === "atmel-rtc",
    result => act(() => {
      lab.loadReplay(result.rtc);
      loadRtcAlarm();
      const time = result.rtc.getState().clock;
      el<HTMLInputElement>("[data-rtc-clock]").value = time.slice(0, 2) + ":" + time.slice(2);
    }), cubxProgram(location.hash));
  el("[data-rtc-program]").onclick = () => act(() => lab.programRtcAlarm(Number(rtcSlot.value), rtcStart.value.replace(":", ""), rtcStop.value.replace(":", ""), rtcEnabled.checked));
  el("[data-rtc-set]").onclick = () => act(() => {
    const [hours, minutes] = el<HTMLInputElement>("[data-rtc-clock]").value.split(":").map(Number);
    lab.setTime(hours, minutes);
  });
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-rtc-step]")) button.onclick = () => act(() => lab.advanceRtc(Number(button.dataset.rtcStep)));
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-rtc-io]")) button.onclick = () => act(() => lab.testRtcOutput(Number(rtcSlot.value), button.dataset.rtcIo === "on"));
  for (const slider of surface.querySelectorAll<HTMLInputElement>("[data-device-servo]")) slider.oninput = () => act(() => lab.setServo(slider.dataset.deviceServo as ServoId, Number(slider.value)));
  el("[data-device-led]").onclick = () => act(() => lab.setMeArmStarted(!lab.getState().meArm.started));
  const clear = () => { cancelAtmelPress(); keys.clear(); mouse.clear(); input = labInput(keys, mouse, []); if (owned()) { lab.setArmed(false); render(); } };
  const keydown = (e: KeyboardEvent) => { if (!owned() || /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY)$/.test((e.target as HTMLElement)?.tagName) || e.metaKey) return; keys.add(e.code); if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault(); };
  const keyup = (e: KeyboardEvent) => { keys.delete(e.code); };
  const pointerdown = (e: PointerEvent) => { if (owned()) { mouse.add(e.button); el(".gx-device-monitor").setPointerCapture(e.pointerId); } };
  const pointerup = (e: PointerEvent) => { mouse.delete(e.button); };
  const contextmenu = (e: Event) => e.preventDefault();
  const visibility = () => { if (document.hidden) clear(); };
  window.addEventListener("keydown", keydown); window.addEventListener("keyup", keyup); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", visibility);
  el(".gx-device-monitor").addEventListener("pointerdown", pointerdown); el(".gx-device-monitor").addEventListener("contextmenu", contextmenu); window.addEventListener("pointerup", pointerup); window.addEventListener("pointercancel", clear); window.addEventListener("resize", frame);
  const unsubscribe = host.world.subscribeEvents(e => {
    if (e.type === "asset.ready" && e.entityIds.some(id => id.startsWith("lab-atmel-io-")) && atmelInputsVisible()) frame();
    if (e.type === "world.loaded" && !creating && e.data.reason === "replace") { foreign = true; clear(); render(); }
  });
  const frames = host.subscribeFrame(() => { if (disposed || !owned()) return; input = labInput(keys, mouse, navigator.getGamepads?.() ?? []); if (performance.now() - lastUi > 100) { lastUi = performance.now(); renderInput(); } });
  void fetch(url(DEVICE_SOURCE), { signal: abort.signal }).then(async r => { if (!r.ok) throw Error(`Sources HTTP ${r.status}`); return await r.json() as { schema: string }; }).then(source => {
    if (disposed || foreign) return;
    if (host.world.getClock().worldId !== initial.id || host.world.getClock().revision !== initial.revision) { foreign = true; render(); return; }
    if (source.schema !== "graphysx.device-lab-source/v1") throw Error("Références invalides"); creating = true;
    try { const result = api.create(buildDeviceBench()); if (!result.ok) throw Error(result.error); } finally { creating = false; }
    ready = true; api.pause(true); expectedRevision = host.world.getClock().revision; host.setMode("scene"); host.applyEnvironment(); act(() => {}); frame(); render();
  }).catch((cause: unknown) => { if (!disposed && !foreign) { error = cause instanceof Error ? cause.message : String(cause); render(); } });
  render();
  return { state: () => ({ id: "device-lab", ready: owned(), phase: foreign ? "foreign" : error ? "error" : ready ? "simulation" : "loading", notice: error, coordinateSystem: "Y up; input Y up; current bench in metres", ...lab.getState(), input, entities: owned() ? api.query({ tag: "device-bench" }) : [] }), canLeave: () => { markEdits(); if (!owned() || authored) { error = "Ouvre la scène dans le Studio pour conserver tes modifications avant de changer de composition."; render(); return false; } return true; }, advanceTime: (ms: number) => { if (!Number.isFinite(ms) || ms < 0) throw Error("Non-negative milliseconds required"); if (owned()) { markEdits(); input = labInput(keys, mouse, navigator.getGamepads?.() ?? []); api.step(Math.min(ms / 1000, 30)); expectedRevision = host.world.getClock().revision; renderInput(); } }, dispose: () => {
    canvas.removeEventListener("pointerdown", atmelPress);
    canvas.removeEventListener("pointerup", atmelRelease);
    canvas.removeEventListener("pointercancel", cancelAtmelPress);
    if (disposed) return; const restore = owned(); clear(); disposed = true; abort.abort(); unsubscribe(); frames(); window.removeEventListener("keydown", keydown); window.removeEventListener("keyup", keyup); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("pointerup", pointerup); window.removeEventListener("pointercancel", clear); window.removeEventListener("resize", frame); if (restore) host.setOrbitEnabled(previous.orbit); surface.remove(); document.title = previous.title;
  } };
}
