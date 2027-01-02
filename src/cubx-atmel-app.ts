import { Raycaster, Vector2, Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldCommand } from "./agent-world-runtime";
import { atmelAtmosphere } from "./atmel-atmosphere";
import { clockActions, clockDigit, dialId, moveClockDigit, stepClockDigit, type ClockAction, type ScheduleClock } from "./cubx-clock-controls";
import { ATMEL_SCALE, ATMEL_IDLE_SECONDS, atmelIdleCamera, ATMEL_CLOCKS, ATMEL_MACHINE, atmelClock, atmelSequence, atmelState, atmelStudioPose, buildCubxAtmel, loadCubxAtmelSource, resetAtmel, atmelAutomatic, atmelPanelCommands, atmelExplosionCommands, ATMEL_EXPLOSION, type AtmelClockId } from "./cubx-atmel-scene";
import "./cubz-menu.css";
import "./cubx-atmel.css";

const localTime = () => { const now = new Date(); return [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, "0")).join(":"); };
export async function mountCubxAtmel(root: HTMLElement, host: PlatformHost, onExit: () => void, onStudio: () => void, canNavigate: () => boolean = () => true) {
  const surface = document.createElement("main"); surface.className = "gx-cubz gx-atmel";
  surface.setAttribute("aria-label", "CubX · accueil Atmel retrouvé");
  surface.innerHTML = '<div class="gx-cubz-loading" role="status">Ouverture de la scène d’accueil Atmel…</div>'; root.append(surface);
  const initialWorld = host.api.state();
  const data = await loadCubxAtmelSource().catch(error => { surface.remove(); throw error; });
  if (!canNavigate() || host.api.state()?.world.id !== initialWorld?.world.id || host.api.state()?.revision !== initialWorld?.revision) { surface.remove(); throw new DOMException("The world changed while loading the archive", "AbortError"); }
  let live = true, lastMinute = localTime();
  const { api } = host, created = api.create(buildCubxAtmel(data, lastMinute));
  if (!created.ok) { surface.remove(); throw new Error(created.error ?? "Cannot open the native Atmel scene"); }
  api.pause(true); host.applyEnvironment();
  const previousTitle = document.title, previousLanguage = document.documentElement.lang;
  document.title = "CubX · l’accueil Atmel retrouvé · GraphysX"; document.documentElement.lang = "fr";
  let snapshot = api.exportDocument()!, revision = api.state()?.revision, disposed = false, notice = "", lastPhase = "", view: "menu" | "overview" | "panel" | "notes" = "menu";
  let playingEffect = false;
  const schedules = ATMEL_CLOCKS.filter(id => id !== "main");
  const activeDial = () => schedules.find(id => snapshot.entities.find(e => e.id === dialId(id))?.visible);
  const compact = matchMedia("(max-width: 740px)"), reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const route = (app: string, sourceView?: string) => { const url = new URL(import.meta.env.BASE_URL, location.href); url.searchParams.set("app", app); if (sourceView) url.searchParams.set("view", sourceView); const store = new URLSearchParams(location.search).get("store"); if (store) url.searchParams.set("store", store); return url.pathname + url.search; };
  const rtcRoute = route("device-lab") + "&profile=atmel-rtc";
  const ioRoute = route("device-lab") + "&profile=atmel-cubx";
  surface.innerHTML = `
    <header class="gx-cubz-header"><button type="button" data-atmel-exit>← Accueil</button><span>GraphysX <i>/</i> Archives <i>/</i> CubX Atmel</span><button type="button" data-atmel-frame>Recentrer</button></header>
    <div class="gx-cubz-caption" aria-hidden="true"><span>UN ACCUEIL RETROUVÉ</span><b>Les pièces. Les gestes. Le monde autour.</b></div>
    <section class="gx-cubz-card" aria-labelledby="gx-atmel-title">
      <h1 id="gx-atmel-title">Accueil CubX Atmel</h1>
      <p class="gx-cubz-intro">Ouvre un cube, déclenche l’explosion de SYSTEM dans l’accueil complet ou ajoute une plaque au bloc-notes.</p>
      <a class="gx-cubz-atmel-link" data-atmel-destination href="${route("cubx","atelier")}">Atelier · 16 animations et texte 3D →</a>
      <nav class="gx-atmel-views" aria-label="Explorer l’accueil Atmel">
        <button type="button" data-atmel-view="menu" aria-pressed="true">Les huit cubes</button>
        <button type="button" data-atmel-view="overview" aria-pressed="false">L’accueil complet</button>
        <button type="button" data-atmel-view="panel" aria-pressed="false">Le panneau Atmel</button>
        <button type="button" data-atmel-view="notes" aria-pressed="false">Bloc-notes</button>
      </nav>
      <section class="gx-atmel-notes" data-atmel-notes hidden>
        <p role="status" data-atmel-note-count></p>
        <button type="button" data-atmel-add-note>Ajouter une plaque</button>
        <p>Clique sur le cube en marbre ou utilise le bouton. Les plaques se rangent par colonnes de dix.</p>
      </section>
      <div class="gx-atmel-actions">
        <button type="button" data-atmel-system hidden>Déclencher l’explosion · SYSTEM</button>
        <button type="button" data-atmel-flight hidden>Soleil · FlightX ↗</button>
      </div>
      <div class="gx-atmel-sky" data-atmel-sky hidden>
        <button type="button" data-atmel-phase="0">Minuit</button>
        <button type="button" data-atmel-phase="0.5">Midi</button>
        <button type="button" data-atmel-cycle>Cycle · 43,2 s</button>
      </div>
      <fieldset class="gx-cubz-choices"><legend>Quel cube veux-tu ouvrir ?</legend><div>${Array.from({ length: 8 }, (_, i) => `<button type="button" data-atmel-choice="${i + 1}" aria-label="Ouvrir le cube ${i + 1}" aria-pressed="false"><small>CUBE</small><b>0${i + 1}</b></button>`).join("")}</div></fieldset>
      <div class="gx-cubz-status"><span data-atmel-status role="status"></span><div class="gx-cubz-progress" aria-hidden="true"><i></i></div></div>
      <section class="gx-cubz-inside" data-atmel-inside hidden aria-labelledby="gx-atmel-open"><h2 id="gx-atmel-open">Le menu est ouvert.</h2><p>Ces destinations actuelles prolongent la reprise.</p><div><button type="button" data-atmel-panel>Régler les afficheurs</button><a data-atmel-destination href="${route("impreza")}">Retrouver l’Impreza ↗</a><a data-atmel-destination href="${route("flightx")}">Voler dans FlightX ↗</a><button type="button" data-atmel-studio>Modifier dans le Studio ↗</button></div></section>
      <div class="gx-cubz-controls"><button type="button" data-atmel-close disabled>Refermer</button><button type="button" data-atmel-pause disabled>Pause</button><button type="button" data-atmel-skip disabled>Aller au résultat</button></div>
      <div class="gx-cubz-secondary"><button type="button" data-atmel-saver>Rotation d’attente</button><button type="button" data-atmel-reset>Revenir aux huit cubes</button></div>
      <label class="gx-atmel-idle">Économiseur
        <select data-atmel-idle>
          <option value="0">Désactivé</option>
          <optgroup label="Vue d’origine">${ATMEL_IDLE_SECONDS.map(t => `<option value="${t}">Vue fixe · ${t} s</option>`).join("")}</optgroup>
          <optgroup label="Balade Web">${ATMEL_IDLE_SECONDS.map(t => `<option value="web-${t}">Balade · ${t} s</option>`).join("")}</optgroup>
        </select>
      </label>
      <section class="gx-atmel-panel" data-atmel-clock-panel hidden aria-labelledby="gx-atmel-clocks"><h2 id="gx-atmel-clocks">Les afficheurs d’origine</h2><p>Choisis un afficheur dans la scène ou règle son heure ici. Des heures identiques désactivent la plage.</p>
      <div class="gx-atmel-preview"><label>Heure à essayer<input type="time" data-atmel-preview step="60"></label>
      <button type="button" data-atmel-clock-refresh>Figer l’heure</button></div>
      <div data-atmel-schedules>${schedules.map(id => `<div><label>${{ "light-on": "Lumière · démarrage", "light-off": "Lumière · arrêt", "fan-on": "Ventilateur · démarrage", "fan-off": "Ventilateur · arrêt" }[id]}<input type="time" data-atmel-time="${id}" value="11:11" step="60"></label>
        <button type="button" data-atmel-edit="${id}" aria-label="Régler ${id} en 3D">Régler en 3D</button></div>`).join("")}</div>
      <div data-atmel-dial hidden>
        <output data-atmel-digit aria-live="polite"></output>
        <button type="button" data-atmel-action="left" aria-label="Chiffre précédent">←</button>
        <button type="button" data-atmel-action="right" aria-label="Chiffre suivant">→</button>
        <button type="button" data-atmel-action="minus" aria-label="Diminuer le chiffre">−</button>
        <button type="button" data-atmel-action="plus" aria-label="Augmenter le chiffre">+</button>
        <button type="button" data-atmel-action="accept">Valider</button>
      </div>
      <button type="button" class="gx-atmel-clock-refresh" data-atmel-auto>Appliquer les horaires</button><div class="gx-atmel-indicators"><button type="button" data-atmel-indicator="light">Lumière · aperçu</button><button type="button" data-atmel-indicator="fan">Ventilateur · aperçu</button></div><a data-atmel-destination href="${ioRoute}">Ouvrir les huit commandes 3D de 2003 ↗</a><a data-atmel-destination href="${rtcRoute}">Essayer le firmware de l’horloge ↗</a><a data-atmel-destination data-atmel-transfer href="${rtcRoute}">Rejouer ces horaires sur la carte simulée ↗</a></section>
      <button type="button" class="gx-cubz-studio" data-atmel-studio>Emporter cette scène dans le Studio ↗</button>
      <p class="gx-cubz-note" data-atmel-note role="status"></p>
      <details class="gx-cubz-source"><summary>Les sources et les adaptations</summary><p><b>Retrouvé :</b> l’assemblage fermé, les huit volumes de sélection, les sept rotations Get, l’ouverture, le terrain et les modèles de l’accueil, le panneau Atmel et les chiffres 3D. Les autres études Rot et l’ouverture isolée restent conservées dans les données sources.</p><p><b>Corrigé :</b> le premier cube est déjà devant ; les autres utilisent Get2 à Get8. Les quaternions passifs sont convertis au même endroit que ceux de CubZ. Fermer inverse les mêmes pistes. La rotation d’attente déplace l’ensemble solidaire. L’économiseur retrouve la vue fixe de TV3D à 5°. La balade Web tourne à 5° par seconde.</p><p><b>Adapté :</b> éclairage, matériaux PBR, caméra et navigation. L’horloge suit l’heure locale. Les horaires agissent sur les voyants de cet aperçu. Le Studio conserve l’heure et les voyants au moment du transfert. Le terrain est rééchantillonné et l’envoi matériel des anciens contrôles n’est pas raccordé.</p><p>Les huit volumes de sélection de cette famille sont distincts des 32 boutons internes CubZ encore non retrouvés. Les destinations affichées ici sont actuelles.</p><a href="${route("cubx")}" data-atmel-destination>Revoir le menu mécanique CubZ →</a></details>
      <p class="gx-cubz-help">Glisse pour explorer · molette pour zoomer.</p>
    </section>`;
  const find = <T extends HTMLElement = HTMLElement>(selector: string): T => surface.querySelector<T>(selector)!;
  const observe = (clock = api.state()) => { const next = clock?.revision; if (next !== revision) { const current = api.exportDocument(); if (current) snapshot = current; revision = next; } };
  const state = (clock = api.state()) => atmelState(clock ? snapshot : null, clock?.elapsedSeconds ?? 0);
  const delay = find<HTMLSelectElement>("[data-atmel-idle]");
  let idle = 0, idleView: "fixed" | "tour" | null = null;
  const frame = (arrival = false, orbit: ReturnType<typeof atmelIdleCamera> = null) => {
    observe(); if (disposed || state().phase === "unavailable") return;
    const camera = orbit ?? (view === "notes"
      ? { position: [14, 5, compact.matches ? 38 : 16] as [number, number, number], target: [4.5, -2.8, -2.7] as [number, number, number] }
      : view === "panel" ? { position: [-24, 14, compact.matches ? 145 : 85] as [number, number, number], target: [-24, 12, 0] as [number, number, number] } : view === "overview"
      ? { position: [-42, compact.matches ? 70 : 55, compact.matches ? 180 : 100] as [number, number, number], target: [0, 15, 0] as [number, number, number] }
      : { position: [-6, 20, 9] as [number, number, number], target: [-12, 15, 0] as [number, number, number] });
    // Frame the subject in the exposed canvas, keeping authored geometry clear of the card.
    const width = innerWidth, height = innerHeight, card = find(".gx-cubz-card").getBoundingClientRect();
    const stacked = card.left < width * .15 && card.top > height * .3;
    const top = stacked ? find(".gx-cubz-caption").getBoundingClientRect().bottom + 16 : 85;
    const focusX = stacked ? width / 2 : (24 + card.left - 20) / 2, focusY = (top + (stacked ? card.top - 16 : height - 100)) / 2;
    const position = new Vector3(...camera.position), target = new Vector3(...camera.target), forward = target.clone().sub(position).normalize();
    const dial = view === "panel" ? activeDial() : undefined;
    const controls = dial && host.world.getEntityObject(dialId(dial));
    if (controls) {
      // Preserve the C++ eye direction and allow space for the accept button to the right.
      const extent = Math.min(stacked ? width - 32 : card.left - 48, stacked ? (card.top - top - 32) * 2 : height - 200);
      const distance = Math.max(750 * ATMEL_SCALE, 20 * height / (2 * Math.max(1, extent) * Math.tan(host.camera.fov * Math.PI / 360)));
      controls.getWorldPosition(target).add(new Vector3(235 * ATMEL_SCALE, 60 * ATMEL_SCALE, 0));
      forward.set(50, -50, -750).normalize();
      position.copy(target).addScaledVector(forward, -distance);
    }
    const right = forward.clone().cross(new Vector3(0, 1, 0)).normalize(), up = right.clone().cross(forward);
    const unit = 2 * position.distanceTo(target) * Math.tan(host.camera.fov * Math.PI / 360) / height;
    const shift = right.multiplyScalar((width / 2 - focusX) * unit).add(up.multiplyScalar((focusY - height / 2) * unit));
    camera.position = position.add(shift).toArray(); camera.target = target.add(shift).toArray();
    if (arrival && !reduced.matches) host.framePath([{ position: [-16, 25, 16], target: [-12, 15, 0] }, camera], 1.4);
    else host.frameView(camera.position, camera.target, 0);
  };
  const refresh = () => {
    const clock = api.state(); observe(clock); const current = state(clock), unavailable = current.phase === "unavailable", paused = clock?.paused ?? true;
    const busy = ["aligning", "rotating", "opening", "closing", "returning"].includes(current.phase);
    surface.dataset.phase = current.phase; surface.dataset.view = view;
    const phaseLabel: Partial<Record<typeof current.phase, string>> = { aligning: "mise en place", rotating: "rotation", opening: "ouverture", opened: "menu ouvert", closing: "fermeture", returning: "retour" };
    delay.disabled = unavailable;
    delay.parentElement!.hidden = view !== "menu" || current.phase !== "idle";
    const text = idleView ? "Économiseur actif · bouge la souris ou touche l’écran pour revenir." : unavailable ? "La scène a changé. Continue dans le Studio." : current.phase === "idle" ? "Choisis un cube, ou explore l’accueil complet." : current.phase === "saver" ? "Rotation d’attente · toutes les pièces restent solidaires." : `Cube ${current.choice} · ${phaseLabel[current.phase]}${busy && paused ? " · en pause" : ""}.`;
    if (find("[data-atmel-status]").textContent !== text) find("[data-atmel-status]").textContent = text;
    find(".gx-cubz-progress i").style.width = `${current.progress * 100}%`;
    surface.querySelectorAll<HTMLButtonElement>("[data-atmel-choice]").forEach(button => { button.disabled = unavailable || view === "panel" || !["idle", "saver"].includes(current.phase); button.setAttribute("aria-pressed", String(Number(button.dataset.atmelChoice) === current.choice)); });
    surface.querySelectorAll<HTMLButtonElement>("[data-atmel-view]").forEach(button => { button.disabled = unavailable; button.setAttribute("aria-pressed", String(button.dataset.atmelView === view)); });
    const notes = snapshot.entities.filter(entity => entity.tags?.includes("note-plate"));
    const total = notes.filter(entity => entity.visible).length;
    find("[data-atmel-notes]").hidden = view !== "notes" || unavailable;
    const count = find("[data-atmel-note-count]");
    const caption = total === notes.length ? `Bloc complet · ${total} plaques` : `${total} / ${notes.length} plaques`;
    if (count.textContent !== caption) count.textContent = caption;
    find<HTMLButtonElement>("[data-atmel-add-note]").disabled = !snapshot.entities.some(entity => entity.tags?.includes("note-add") && entity.visible && entity.interactions?.length);
    const system = find<HTMLButtonElement>("[data-atmel-system]");
    system.hidden = view !== "overview" || unavailable;
    system.disabled = current.phase !== "idle";
    find("[data-atmel-flight]").hidden = system.hidden;
    const sky = find("[data-atmel-sky]");
    sky.hidden = system.hidden || !snapshot.environment?.dayNight || current.phase !== "idle" || playingEffect;
    const cycle = find("[data-atmel-cycle]");
    const cycleLabel = paused ? "Cycle · 43,2 s" : "Figer le ciel";
    if (cycle.textContent !== cycleLabel) cycle.textContent = cycleLabel;
    const action = playingEffect ? "Rejouer l’explosion · SYSTEM" : "Déclencher l’explosion · SYSTEM";
    if (system.textContent !== action) system.textContent = action;
    find("[data-atmel-inside]").hidden = current.phase !== "opened" || view === "panel" || view === "notes";
    find("[data-atmel-clock-panel]").hidden = view !== "panel" || unavailable;
    const dial = view === "panel" && !unavailable ? activeDial() : undefined;
    find("[data-atmel-dial]").hidden = !dial;
    find("[data-atmel-schedules]").hidden = !!dial;
    if (dial) {
      const digit = clockDigit(snapshot, dial);
      const label = find("[data-atmel-digit]");
      const text = `${atmelClock(snapshot, dial)} · chiffre ${digit + 1} sur 4`;
      if (label.textContent !== text) label.textContent = text;
      find<HTMLButtonElement>('[data-atmel-action="left"]').disabled = digit === 0;
      find<HTMLButtonElement>('[data-atmel-action="right"]').disabled = digit === 3;
    }
    find<HTMLButtonElement>("[data-atmel-frame]").disabled = unavailable;
    find<HTMLButtonElement>("[data-atmel-close]").disabled = current.phase !== "opened";
    find<HTMLButtonElement>("[data-atmel-pause]").disabled = !busy && current.phase !== "saver";
    find("[data-atmel-pause]").textContent = paused ? "Reprendre" : "Pause";
    find<HTMLButtonElement>("[data-atmel-skip]").disabled = !busy;
    find<HTMLButtonElement>("[data-atmel-saver]").disabled = unavailable || !["idle", "saver"].includes(current.phase);
    find<HTMLButtonElement>("[data-atmel-reset]").disabled = unavailable;
    const refreshClock = find<HTMLButtonElement>("[data-atmel-clock-refresh]"), auto = find<HTMLButtonElement>("[data-atmel-auto]");
    refreshClock.disabled = auto.disabled = unavailable;
    refreshClock.textContent = live ? "Figer l’heure" : "Heure locale";
    const preview = find<HTMLInputElement>("[data-atmel-preview]");
    if (!unavailable && document.activeElement !== preview) preview.value = atmelClock(snapshot, "main");
    const automatic = atmelAutomatic(snapshot);
    auto.setAttribute("aria-pressed", String(automatic));
    auto.textContent = automatic ? "Horaires actifs · revenir au mode manuel" : "Appliquer les horaires";
    for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-atmel-indicator]")) {
      const indicator = clock?.entities.find(entity => entity.id === `atmel-${button.dataset.atmelIndicator}-indicator`);
      const active = indicator?.materialSlots?.some(slot => slot.color === "#63d3a2") ?? false;
      button.disabled = unavailable || indicator?.asset?.status !== "ready";
      button.setAttribute("aria-pressed", String(active));
      button.textContent = `${button.dataset.atmelIndicator === "light" ? "Lumière" : "Ventilateur"} · ${active ? "actif" : "inactif"}`;
    }
    if (!unavailable) {
      const times = ATMEL_CLOCKS.map(id => atmelClock(snapshot, id).replace(":", ""));
      find<HTMLAnchorElement>("[data-atmel-transfer]").href = rtcRoute + "#cubx=" + times.join(",");
    }
    for (const input of surface.querySelectorAll<HTMLInputElement>("[data-atmel-time]")) if (document.activeElement !== input) input.value = atmelClock(snapshot, input.dataset.atmelTime as AtmelClockId);
    if (find("[data-atmel-note]").textContent !== notice) find("[data-atmel-note]").textContent = notice;
    if (current.phase === "opened" && lastPhase !== "opened" && view !== "panel" && view !== "notes") find("[data-atmel-inside]").scrollIntoView({ block: "nearest" });
    lastPhase = current.phase;
  };
  const apply = (commands: AgentWorldCommand[]) => { const result = api.transaction(commands); notice = result.ok ? "" : "La commande n’a pas pu s’appliquer. La scène est conservée."; observe(); refresh(); return result.ok; };
  const setView = (next: typeof view) => {
    observe(); if (state().phase === "unavailable") return;
    const dial = activeDial();
    if (apply([
      ...(dial ? [{ op: "update" as const, id: dialId(dial), patch: { visible: false } }] : []),
      { op: "update", id: "atmel-main", patch: { visible: next === "menu" || next === "overview" } },
      { op: "update", id: "atmel-controls", patch: { visible: next === "panel" } },
      { op: "update", id: "atmel-notes", patch: { visible: next !== "panel" } },
    ])) {
      if (playingEffect) { playingEffect = false; api.pause(true); }
      view = next;
      if (state().phase === "idle") api.pause(next !== "overview" || reduced.matches);
      refresh(); frame();
      if (next === "panel") find("[data-atmel-clock-panel]").scrollIntoView({ block: "nearest" });
      if (next === "notes") find("[data-atmel-add-note]").scrollIntoView({ block: "nearest" });
    }
  };
  const addNote = () => {
    observe();
    if (state().phase === "unavailable" || view !== "notes") return;
    const add = snapshot.entities.find(entity => entity.visible && entity.tags?.includes("note-add") && entity.interactions?.length);
    if (add?.id && api.interact(add.id, "add-note").ok) refresh();
  };
  const openDial = (clock: ScheduleClock) => {
    observe();
    if (view !== "panel" || activeDial() || state().phase === "unavailable") return;
    if (apply([{ op: "update", id: dialId(clock), patch: { visible: true } }])) {
      frame();
      find("[data-atmel-dial]").scrollIntoView({ block: "nearest" });
    }
  };
  const operateDial = (action: ClockAction) => {
    observe();
    const clock = activeDial();
    if (!clock || view !== "panel" || state().phase === "unavailable") return;
    if (action === "accept") {
      if (apply([{ op: "update", id: dialId(clock), patch: { visible: false } }])) frame();
      return;
    }
    if (action === "left" || action === "right") {
      const commands = moveClockDigit(snapshot, clock, action === "left" ? -1 : 1, ATMEL_SCALE);
      if (commands.length) apply(commands);
      return;
    }
    const value = stepClockDigit(atmelClock(snapshot, clock), clockDigit(snapshot, clock), action === "plus" ? 1 : -1);
    apply(atmelPanelCommands(data, snapshot, { clock, value }));
  };
  for (const clock of schedules) find(`[data-atmel-edit="${clock}"]`).addEventListener("click", () => openDial(clock));
  for (const action of clockActions) find(`[data-atmel-action="${action}"]`).addEventListener("click", () => operateDial(action));
  const explode = () => {
    observe();
    if (state().phase !== "idle") return;
    const center = host.world.getEntityObject(ATMEL_EXPLOSION)?.getWorldPosition(new Vector3());
    if (!center) return;
    const commands = atmelExplosionCommands(snapshot);
    if (!commands.length || !apply(commands)) return;
    playingEffect = true;
    const target = center.add(new Vector3(0, 1, 0));
    frame(false, { position: target.clone().add(new Vector3(1, 1, compact.matches ? 10 : 4.5)).toArray(), target: target.toArray() });
    api.pause(false);
  };
  const play = (mode: "open" | "return" | "saver", choice: number) => {
    observe(); if (state().phase === "unavailable") return;
    playingEffect = false;
    if (view !== "menu") setView("menu");
    const rotation = api.query({ ids: [ATMEL_MACHINE] })[0]?.rotationDegrees;
    if (apply(atmelSequence(data, snapshot, mode, choice, api.state()?.elapsedSeconds ?? 0, rotation))) api.pause(false);
    refresh();
  };
  const studio = () => {
    api.pause(true); observe(); const current = api.exportDocument(); if (!current) { onStudio(); return; }
    if (atmelState(current, api.state()?.elapsedSeconds ?? 0).phase !== "unavailable") {
      const copy = api.create(atmelStudioPose(current, api.state()?.elapsedSeconds ?? 0));
      if (!copy.ok) { notice = "La copie n’a pas pu s’ouvrir. La scène est conservée."; refresh(); return; }
    }
    api.pause(true); onStudio();
  };
  const setTime = (value: string) => {
    observe(); lastMinute = value;
    if (state().phase === "unavailable") return;
    if (![0,1,2,3].every(i => snapshot.entities.some(e => e.id === `atmel-time-main-${i}`))) { live = false; return; }
    if (atmelClock(snapshot, "main") !== value) apply(atmelPanelCommands(data, snapshot, { clock: "main", value }));
  };
  const toggleIndicator = (channel: string) => {
    observe(); if (state().phase === "unavailable" || (channel !== "light" && channel !== "fan")) return;
    apply(atmelPanelCommands(data, snapshot, { toggle: channel }));
  };
  surface.querySelectorAll<HTMLButtonElement>("[data-atmel-choice]").forEach(button => button.addEventListener("click", () => { if (["idle", "saver"].includes(state().phase)) play("open", Number(button.dataset.atmelChoice)); }));
  surface.querySelectorAll<HTMLButtonElement>("[data-atmel-view]").forEach(button => button.addEventListener("click", () => setView(button.dataset.atmelView as typeof view)));
  surface.querySelectorAll<HTMLButtonElement>("[data-atmel-studio]").forEach(button => button.addEventListener("click", studio));
  surface.querySelectorAll<HTMLButtonElement>("[data-atmel-indicator]").forEach(button => button.addEventListener("click", () => toggleIndicator(button.dataset.atmelIndicator!)));
  surface.querySelectorAll<HTMLAnchorElement>("[data-atmel-destination]").forEach(link => link.addEventListener("click", event => { observe(); if (state().phase === "unavailable" && !event.ctrlKey && !event.metaKey) { event.preventDefault(); notice = "Conserve cette scène dans le Studio avant de changer d’expérience."; refresh(); } }));
  surface.querySelectorAll<HTMLInputElement>("[data-atmel-time]").forEach(input => input.addEventListener("change", () => { observe(); if (input.validity.valid && input.value && state().phase !== "unavailable") apply(atmelPanelCommands(data, snapshot, { clock: input.dataset.atmelTime as AtmelClockId, value: input.value })); }));
  find("[data-atmel-panel]").addEventListener("click", () => setView("panel"));
  find("[data-atmel-system]").addEventListener("click", explode);
  for (const button of surface.querySelectorAll<HTMLButtonElement>("[data-atmel-phase]")) {
    button.addEventListener("click", () => {
      const clock = api.state();
      observe(clock);
      if (!clock || state(clock).phase !== "idle" || playingEffect) return;
      const dayNight = atmelAtmosphere(Number(button.dataset.atmelPhase), clock.elapsedSeconds);
      if (apply([{ op: "set-environment", environment: { dayNight } }])) api.pause(true);
      refresh();
    });
  }
  find("[data-atmel-cycle]").addEventListener("click", () => {
    if (state().phase === "idle" && !playingEffect) api.pause(!api.state()?.paused);
    refresh();
  });
  const fly = (): void => {
    observe();
    if (state().phase !== "unavailable") {
      const phase = host.dayNightState?.phase ?? 0;
      location.assign(route("flightx", "source") + "&pilot=atmel&atmelPhase=" + phase);
    }
  };
  find("[data-atmel-flight]").addEventListener("click", fly);
  find("[data-atmel-add-note]").addEventListener("click", addNote);
  find("[data-atmel-clock-refresh]").addEventListener("click", () => {
    live = !live;
    if (live) setTime(localTime());
    refresh();
  });
  find<HTMLInputElement>("[data-atmel-preview]").addEventListener("change", event => {
    const input = event.currentTarget as HTMLInputElement;
    if (input.value && input.validity.valid) { live = false; setTime(input.value); }
  });
  find("[data-atmel-auto]").addEventListener("click", () => {
    observe(); if (state().phase !== "unavailable") apply(atmelPanelCommands(data, snapshot, { automatic: !atmelAutomatic(snapshot) }));
  });
  find("[data-atmel-exit]").addEventListener("click", () => { observe(); if (state().phase === "unavailable") studio(); else onExit(); });
  find("[data-atmel-frame]").addEventListener("click", () => frame());
  find("[data-atmel-close]").addEventListener("click", () => { const current = state(); if (current.phase === "opened") play("return", current.choice!); });
  find("[data-atmel-saver]").addEventListener("click", () => { if (["idle", "saver"].includes(state().phase)) play("saver", 1); });
  find("[data-atmel-pause]").addEventListener("click", () => { api.pause(!api.state()?.paused); refresh(); });
  find("[data-atmel-reset]").addEventListener("click", () => { observe(); if (state().phase === "unavailable") return; api.pause(true); if (apply(resetAtmel(snapshot))) { api.select([]); setView("menu"); } });
  find("[data-atmel-skip]").addEventListener("click", () => {
    const program = snapshot.entities.find(e => e.id === ATMEL_MACHINE)?.behaviors?.find(b => b.id?.startsWith("atmel-program-"));
    if (program?.type !== "keyframes" || !["aligning", "rotating", "opening", "closing", "returning"].includes(state().phase)) return;
    api.pause(true); api.step(Math.max(0, (program.startSeconds ?? 0) + program.durationSeconds - (api.state()?.elapsedSeconds ?? 0)) + 1 / 60); refresh();
  });
  const raycaster = new Raycaster(), pointer = new Vector2(), canvas = host.renderer.domElement;
  let down: { id: number; x: number; y: number } | null = null;
  const pointerDown = (event: PointerEvent) => { if (event.button === 0) down = { id: event.pointerId, x: event.clientX, y: event.clientY }; };
  const pointerCancel = () => { down = null; };
  const pointerUp = (event: PointerEvent) => {
    const start = down; down = null;
    if (!start || start.id !== event.pointerId || event.button !== 0 || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 7) return;
    observe(); const current = state(); if (current.phase === "unavailable") return;
    const rect = canvas.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1); raycaster.setFromCamera(pointer, host.camera);
    if (view === "notes") {
      const add = snapshot.entities.find(entity => entity.visible && entity.tags?.includes("note-add"));
      const button = add?.id && host.world.getEntityObject(add.id);
      if (button && raycaster.intersectObject(button, true).length) addNote();
      return;
    }
    if (view !== "panel" && ["idle", "saver"].includes(current.phase)) {
      // These are the native hidden selection volumes, not visible proxy boxes.
      // Explicitly intersect only the owned eight while their closed rig is active.
      const choices = Array.from({ length: 8 }, (_, i) => ({ choice: i + 1, object: host.world.getEntityObject(`atmel-click-${i + 1}`) })).filter(item => item.object);
      const hits = choices.flatMap(item => raycaster.intersectObject(item.object!, true).map(hit => ({ choice: item.choice, distance: hit.distance }))).sort((a, b) => a.distance - b.distance);
      if (hits[0]) { play("open", hits[0].choice); return; }
    }
    const hit = (id: string) => {
      const object = host.world.getEntityObject(id);
      return object ? raycaster.intersectObject(object, true)[0] : undefined;
    };
    if (view === "panel") {
      const dial = activeDial();
      if (dial) {
        const action = clockActions.find(key => hit(dialId(dial) + "-" + key));
        if (action) operateDial(action);
        return;
      }
      const selected = schedules.find(key => hit(dialId(key) + "-select"));
      if (selected) { openDial(selected); return; }
    }
    const portals = (view === "panel" ? ["atmel-light-indicator", "atmel-fan-indicator"] : ["atmel-system", "atmel-tools", "atmel-earth", "atmel-sun", "atmel-arrow"]).flatMap(id => {
      const intersection = hit(id);
      return intersection ? [{ id, distance: intersection.distance }] : [];
    }).sort((a, b) => a.distance - b.distance);
    const id = portals[0]?.id;
    if (id === "atmel-arrow") setView("overview");
    else if (id === "atmel-earth") { api.select([id]); notice = "La Terre et sa grille utilisent les modèles et textures d’origine."; refresh(); }
    else if (id === "atmel-system") explode();
    else if (id === "atmel-tools") location.assign(route("impreza") + "&world=atmel&launch=carx");
    else if (id === "atmel-sun") fly();
    else if (id === "atmel-light-indicator") toggleIndicator("light");
    else if (id === "atmel-fan-indicator") toggleIndicator("fan");
  };
  const reframe = () => frame(); compact.addEventListener("change", reframe); reduced.addEventListener("change", reframe); window.addEventListener("resize", reframe);
  canvas.addEventListener("pointerdown", pointerDown); canvas.addEventListener("pointerup", pointerUp); canvas.addEventListener("pointercancel", pointerCancel); window.addEventListener("blur", pointerCancel);
  const wake = () => {
    idle = 0;
    if (idleView) { idleView = null; frame(); }
  };
  const wakeEvents = ["pointerdown", "pointermove", "keydown", "wheel", "blur"] as const;
  for (const event of wakeEvents) window.addEventListener(event, wake, true);
  delay.addEventListener("change", wake);
  const unsubscribeWorld = host.world.subscribeEvents(event => {
    // Relinquish the old view synchronously, before the replacement's owner starts a move.
    if (event.type === "world.loaded") {
      playingEffect = false;
      idle = 0; idleView = null;
      // A timer transaction after undo would discard the user's redo stack.
      if (["replace", "undo", "redo"].includes(String(event.data.reason))) live = false;
      if (event.data.reason === "replace") delay.value = "0";
      if (atmelState(api.exportDocument(), 0).phase === "unavailable") host.cancelCameraMove();
    }
  });
  // The civil clock is independent of the paused actor timeline.
  const timer = window.setInterval(() => {
    if (disposed || !live || document.hidden) return;
    const minute = localTime();
    if (minute !== lastMinute) setTime(minute);
  }, 1000);
  const unsubscribe = host.subscribeFrame(delta => {
    if (disposed) return;
    refresh();
    if (playingEffect && api.query({ tag: "atmel-system-effect" }).every(entity => entity.emitter?.completed)) {
      playingEffect = false;
      api.pause(true);
    }
    if (delay.value === "0" || delay.disabled || document.hidden || view !== "menu" || lastPhase !== "idle") {
      idle = 0; idleView = null; return;
    }
    idle += delta;
    const tour = delay.value.startsWith("web-");
    const seconds = Number(delay.value.replace("web-", ""));
    if (idle <= seconds) return;
    const machine = host.world.getEntityObject(ATMEL_MACHINE);
    if (!machine) return;
    const orbit = atmelIdleCamera(seconds, idle, machine.getWorldPosition(new Vector3()).toArray(), tour);
    if (orbit) { idleView = tour ? "tour" : "fixed"; frame(false, orbit); }
  }); frame(true); refresh();
  return {
    state: () => {
      const clock = api.state(); observe(clock);
      const models = clock?.entities.filter(e => e.type === "model") ?? [];
      const plates = snapshot.entities.filter(e => e.tags?.includes("note-plate"));
      return { application: "cubx-atmel", ready: models.length > 0 && models.every(e => e.asset?.status === "ready"),
        ...state(clock), view, idleView, orbiting: idleView === "tour", paused: clock?.paused,
        notes: { active: plates.filter(e => e.visible).length, capacity: plates.length },
        playingEffect, dial: activeDial(), clocks: Object.fromEntries(ATMEL_CLOCKS.map(key => [key, atmelClock(snapshot, key)])), sourceChoices: 8, notice };
    },
    advanceTime(milliseconds: number) { if (!Number.isFinite(milliseconds) || milliseconds < 0 || milliseconds > 60_000 || api.state()?.paused) return; let remaining = milliseconds / 1000; while (remaining > 1e-8 && !api.state()?.paused) { const step = Math.min(1 / 60, remaining); api.step(step); remaining -= step; } refresh(); },
    dispose() { disposed = true; window.clearInterval(timer); for (const event of wakeEvents) window.removeEventListener(event, wake, true); unsubscribeWorld(); unsubscribe(); host.cancelCameraMove(); compact.removeEventListener("change", reframe); reduced.removeEventListener("change", reframe); window.removeEventListener("resize", reframe); canvas.removeEventListener("pointerdown", pointerDown); canvas.removeEventListener("pointerup", pointerUp); canvas.removeEventListener("pointercancel", pointerCancel); window.removeEventListener("blur", pointerCancel); surface.remove(); document.title = previousTitle; document.documentElement.lang = previousLanguage; },
  };
}
