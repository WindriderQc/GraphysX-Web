import { Box3, Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import type { AgentWorldVector3 } from "./agent-world-runtime";
import { fromTV3D } from "./ballz-2011-scene";
import type { Suzanne2GateMode } from "./archive-suzanne2-scene";
import { keepPresentationPoses } from "./game-presentation";
import { visibleSceneBounds } from "./visible-scene-bounds";
import { composeNativeGame, NATIVE_GAMES_SOURCE, type NativeGameProfile, type NativeGamesSource } from "./native-games-scene";
import { ARDUINO_CONTROLS_SOURCE, ARDUINO_MATERIALS_SOURCE, ARDUINO_METAL03_TAG, ARDUINO_METAL03_VARIANTS, ARDUINO_METAL03_VARIANTS_SOURCE } from "./arduino-native-scene";
import { BALLZ18_SOURCE, type Ballz18Source } from "./ballz18-scene";
import { SUZANNE_AIRPLANE_ID, SUZANNE_FLIGHT_TAG, suzanneAirplaneEvidence } from "./suzanne-airplane-scene";
import arduinoEvidence from "./content/arduino-native.json";
import arenas from "./content/arduino-arenas.json";
import { ARDUINO_PROFILES, arduinoProfile } from "./arduino-profiles";
import { ARDUINO_INTRO, mountArduinoPicker } from "./arduino-intro-picker";
import { NATIVE_INTRO_ID, composeArchiveRevival } from "./archive-revival-scenes";
import { arduinoRecord, arduinoRecordLabel, refreshArduinoRecord } from "./arduino-records";
import { isScene3dSuzanne } from "./scene3d-gameplay-extras";
import { SCENE3D_RACE_OPTIONS, scene3dRaceOption, scene3dRaceRules } from "./scene3d-race-options";
import { SCENE3D_PLANET_TAG } from "./scene3d-host-scene";
import { SCENE3D_CUBX_TAG, suzanneCubxEvidence } from "./scene3d-cubx-scene";
import "./native-games.css";

export function mountNativeGames(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void) {
  const api = host.api, abort = new AbortController(), initialRevision = host.world.getClock().revision;
  let source: NativeGamesSource | null = null, unity: Ballz18Source | undefined, selected = new URLSearchParams(location.search).get("profile") ?? "scene3d-suzanne1", creating = false, foreign = false, authored = false, disposed = false, busy = true, generation = 0, notice = "Chargement des sources…", created = false, ready = false, wasPlaying = false, lastPhase: string | undefined;
  const ephemeralEntities = new Set<string>();
  const previous = { title: document.title, orbit: host.orbitEnabled };
  let flightView = false, cubxView: number | null = null, playAfterLoad = false;
  const requestedGate = new URLSearchParams(location.search).get("gate");
  let gateMode: Suzanne2GateMode = requestedGate === "animated" || requestedGate === "xml" ? requestedGate : "source";
  const surface = document.createElement("section"); surface.className = "gx-native-games"; surface.setAttribute("aria-label", "Petits jeux d’origine");
  surface.innerHTML = `<header class="gx-ng-header"><button data-ng-home>← Accueil</button><span>Archives / Jeux d’origine</span><button data-ng-intro hidden>Retour à ArduinoGUI</button><button data-ng-studio>Ouvrir dans le Studio ↗</button></header>
    <article class="gx-ng-card">
    <section class="gx-ng-intro" hidden></section>
    <section data-ng-profiles><p class="gx-ng-kicker">LES COMPORTEMENTS RETROUVÉS</p><h1>Rejoue les sources.</h1><p>Choisis une version, explore ses règles et sa caméra, puis conserve ta scène dans le Studio.</p>
    <label>Version retrouvée<select data-ng-profile aria-label="Version d’origine"></select></label>
    <label data-ng-race hidden>Défi<select data-ng-race-option>${SCENE3D_RACE_OPTIONS.map(option => `<option value="${option.id}">${option.label}</option>`).join("")}</select></label>
    <label data-ng-gate hidden>BonedGate<select data-ng-gate-mode aria-label="Mouvement de BonedGate"><option value="source">Chargeur V1_3 · porte fixe</option><option value="xml">Masse XML · chute libre</option><option value="animated">Animation X · cadence TV3D</option></select></label>
    <button data-ng-arena hidden title="Jouer la source" aria-label="Jouer depuis la capture d’origine">
      <img alt="" width="784" height="562"><span><b></b><span data-ng-counts></span><span data-ng-archived-record></span></span>
    </button>
    <p data-ng-summary></p><p data-ng-record hidden></p><button class="gx-ng-primary" data-ng-play>Jouer la source</button>
    <div class="gx-ng-views"><button data-ng-frame>Vue d’ensemble</button><button data-ng-entry hidden>Caméra de départ</button><button data-ng-flight hidden>Vue du trajet</button><button data-ng-cubx hidden>Voir CubX</button></div>
    <label data-ng-metal03-controls hidden>Relief des blocs<select data-ng-metal03 aria-label="Relief des blocs"><option value="">Texture seule</option>${ARDUINO_METAL03_VARIANTS.map(variant=>`<option value="${variant.id}">${variant.label}</option>`).join("")}</select></label>
    <div data-ng-math hidden><label>Formule<select data-ng-formula aria-label="Formule source"><option value="parabola">Parabole · ax² + bx + c</option><option value="slope">Pente · mx + b</option></select></label><div class="gx-ng-parameters"></div><p>X reste sans effet, comme dans les équations retrouvées.</p></div>
    <p data-ng-notice role="status"></p><details><summary>Origine et adaptations</summary><p data-ng-camera></p><p>Les règles et la caméra sont enregistrées dans le document. Les variantes Suzanne du sélecteur CEGUI retrouvé utilisent les règles Web sur la composition source. Le code C++ lançait son épreuve de deux anneaux.</p><a href="${NATIVE_GAMES_SOURCE}" target="_blank" rel="noopener">Voir les sources et leurs empreintes ↗</a>
    <div data-ng-arduino-sources hidden>
      <p>Le sélecteur affichait trois tours. La partie continue après le troisième. Les jetons et BallZ! viennent du jeu. Le Web ajoute le chrono, les tours et les scores à l’écran. Best Score indique les points de l’archive.</p>
      <p><a href="${ARDUINO_MATERIALS_SOURCE}" target="_blank" rel="noopener">Matériaux d’origine et adaptations TV3D ↗</a></p>
      <p data-ng-metal03-source hidden><a href="${ARDUINO_METAL03_VARIANTS_SOURCE}" target="_blank" rel="noopener">Provenance des variantes Metal03 ↗</a></p>
      <p><a href="${ARDUINO_CONTROLS_SOURCE}" target="_blank" rel="noopener">Commandes d’origine ↗</a></p>
      <p><a href="?app=device-lab&amp;intro=0" target="_blank" rel="noopener">Simuler le robot Arduino au laboratoire ↗</a></p>
    </div><pre data-ng-evidence></pre></details></section>
    <button data-ng-retry hidden>Réessayer le chargement</button></article>
    <div class="gx-ng-playbar" hidden><button data-ng-menu>Sources</button></div>`;
  root.append(surface); document.title = "GraphysX · Jeux d’origine";
  const el = <T extends HTMLElement = HTMLElement>(s: string) => surface.querySelector<T>(s)!;
  const profile = (): NativeGameProfile | undefined => source?.profiles.find(p => p.id === selected);
  const intro = () => selected === ARDUINO_INTRO;
  let fromIntro = intro();
  const owned = () => created && !foreign && api.state()?.world.id === (intro() ? NATIVE_INTRO_ID : "native-gameplay-" + selected);
  const picker = mountArduinoPicker(el(".gx-ng-intro"), id => { void choose(id, "source", Boolean(arduinoProfile(id))); });
  const studio = () => { if (owned()) { try { keepPresentationPoses(api); } catch (error) { notice = String(error); render(); return; } } onStudio(); };
  const json = async <T,>(url: string): Promise<T> => { const response = await fetch(url, { signal: abort.signal }); if (!response.ok) throw Error("Référence indisponible : " + response.status); return response.json() as Promise<T>; };
  let beforeEntryFov: number | null = null;
  const leaveEntry = () => {
    if (beforeEntryFov === null) return;
    host.camera.fov = beforeEntryFov;
    host.camera.updateProjectionMatrix();
    beforeEntryFov = null;
  };
  const frame = () => {
    if (!owned()) return;
    if (intro() && innerWidth >= 1050) {
      host.frameView([0, 10, -10], [10, 5, 10], 0);
      return;
    }
    if (beforeEntryFov !== null && source) {
      const { position, target } = source.ballz2011.entryCamera;
      host.frameView(fromTV3D(position), fromTV3D(target), 0);
      return;
    }
    // Keep the board large beside the card. Include the outlying flight on request.
    const subjects = cubxView === null
      ? api.query({}).filter(e => e.parentId === null && e.type !== "terrain" && (!intro() || e.type === "cylinder" || e.id === "intro-sprite") && !e.tags.includes("reference-ring") && !e.tags.includes(SCENE3D_PLANET_TAG)
        && (flightView || !e.tags.some(tag => tag === SUZANNE_FLIGHT_TAG || tag === "arduino-airfield")))
      : api.query({ tag: SCENE3D_CUBX_TAG, ids: ["scene3d-cubx-" + (cubxView + 1)] });
    const objects = subjects.map(e => host.world.getEntityObject(e.id)).filter((o): o is NonNullable<typeof o> => Boolean(o));
    const bounds = visibleSceneBounds(objects); if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3()), compact = innerWidth < 740, panel = el(".gx-ng-card").getBoundingClientRect(), header = el(".gx-ng-header").getBoundingClientRect();
    const left = compact ? 16 : panel.right + 16, rightEdge = innerWidth - 24, top = header.bottom + 16, bottom = compact ? panel.top - 16 : innerHeight - 24;
    const l = 2 * left / innerWidth - 1, r = 2 * rightEdge / innerWidth - 1, t = 1 - 2 * top / innerHeight, b = 1 - 2 * bottom / innerHeight, cx = (l + r) / 2, cy = (t + b) / 2;
    const halfW = Math.max(.05, (r - l) / 2), halfH = Math.max(.05, (t - b) / 2), tanV = Math.tan(host.camera.fov * Math.PI / 360), tanH = tanV * innerWidth / innerHeight;
    const normal = (intro() ? new Vector3(-10, 5, -20) : compact ? new Vector3(0, 1, 1.5) : new Vector3(.9, .9, 1.2)).normalize();
    const cameraRight = new Vector3(0, 1, 0).cross(normal).normalize(), cameraUp = normal.clone().cross(cameraRight).normalize();
    let distance = 8;
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const corner = new Vector3(x, y, z).sub(center), depth = corner.dot(normal);
      distance = Math.max(distance, depth + Math.abs(corner.dot(cameraRight) + cx * tanH * depth) / (halfW * tanH), depth + Math.abs(corner.dot(cameraUp) + cy * tanV * depth) / (halfH * tanV));
    }
    distance *= 1.08;
    const target = center.clone().addScaledVector(cameraRight, -cx * tanH * distance).addScaledVector(cameraUp, -cy * tanV * distance);
    host.frameView(target.clone().addScaledVector(normal, distance).toArray() as AgentWorldVector3, target.toArray() as AgentWorldVector3, 0);
  };
  const render = () => {
    if (disposed) return;
    const p = profile(), playing = host.mode === "play" && owned(); surface.dataset.playing = String(playing);
    el(".gx-ng-card").hidden = playing;
    el("[data-ng-profiles]").hidden = intro();
    el(".gx-ng-intro").hidden = !intro();
    el(".gx-ng-header").hidden = playing; el(".gx-ng-playbar").hidden = !playing || api.rules.status()?.phase === "complete";
    const back = el<HTMLButtonElement>("[data-ng-intro]");
    back.hidden = !fromIntro || intro();
    back.disabled = !ready || !owned() || authored;
    if (intro()) {
      picker.render(ready && owned() && !authored, foreign || authored ? "Conserve cette scène dans le Studio." : notice);
      return;
    }
    el<HTMLSelectElement>("[data-ng-profile]").value = selected;
    el<HTMLSelectElement>("[data-ng-profile]").disabled = busy || foreign || authored;
    const race = el<HTMLSelectElement>("[data-ng-race-option]");
    const raceOption = scene3dRaceOption(owned() ? api.rules.get() : null);
    el("[data-ng-race]").hidden = p?.kind !== "collection";
    race.disabled = !owned() || !ready || authored;
    race.value = raceOption;
    const gateSelect = el<HTMLSelectElement>("[data-ng-gate-mode]");
    el("[data-ng-gate]").hidden = p?.base !== "suzanne2";
    gateSelect.disabled = !owned() || !ready || authored;
    gateSelect.value = gateMode;
    let summary = p?.summary ?? "Les sources sont en cours de lecture.";
    if (p?.base === "ballz18") summary += " Ethan retrouve sa marche et le trajet de navigation d’origine. Sa capsule peut déclencher le repère BallAI.";
    if (p?.kind === "collection") {
      summary = cubxView !== null
        ? "CubX " + (cubxView + 1) + " sur 2. Le cycle d’origine de 25 secondes s’anime pendant la partie."
        : flightView ? "Les sept points du trajet d’AirplaneLP sont reliés en jaune."
        : raceOption === "source" ? "Maintiens le clic pour rouler vers le pointeur. Deux anneaux terminent le niveau. Après un tour valide, le trajet de ta bille s’affiche."
        : "Variante Web du sélecteur CEGUI retrouvé. La scène et les zones de passage proviennent de Suzanne.";
    }
    if (p?.base === "suzanne2") summary += {
      source: " Le chargeur V1_3 lit une masse de zéro. La porte et l’avion du XML restent fixes.",
      xml: " Cette variante lit la masse de 1 inscrite dans le XML. La porte et l’avion tombent sous la gravité.",
      animated: " BonedGate joue ses 200 clés à 24 i/s, déclenchées au départ par le Web.",
    }[gateMode];
    el("[data-ng-summary]").textContent = summary;
    const entry = el<HTMLButtonElement>("[data-ng-entry]");
    entry.hidden = p?.base !== "level0";
    entry.disabled = !ready || !owned();
    entry.setAttribute("aria-pressed", String(beforeEntryFov !== null));
    const localProfile = arduinoProfile(p?.id);
    el("[data-ng-arduino-sources]").hidden = !localProfile;
    const usesMetal03 = localProfile === "arduino-level3";
    const metal03Select = el<HTMLSelectElement>("[data-ng-metal03]");
    el("[data-ng-metal03-controls]").hidden = !usesMetal03;
    el("[data-ng-metal03-source]").hidden = !usesMetal03;
    metal03Select.disabled = !usesMetal03 || !ready || !owned();
    if (!metal03Select.disabled) {
      metal03Select.value = api.query({tag:ARDUINO_METAL03_TAG})[0]?.material?.normalTexture?.id ?? "";
    }
    const record = el("[data-ng-record]"), arena = el<HTMLButtonElement>("[data-ng-arena]");
    record.hidden = arena.hidden = !localProfile;
    arena.disabled = !ready || !owned();
    el("[data-ng-menu]").textContent = fromIntro && !authored ? "ArduinoGUI · N"
      : selected === "math-csharp" ? "Paramètres · N" : localProfile ? "Sources · N" : "Sources";
    if (localProfile) {
      record.textContent = arduinoRecordLabel(localProfile);
      const index = ARDUINO_PROFILES.indexOf(localProfile);
      const { sky, laps, screenshot } = arenas.levels[index];
      const { humanCount, archivedBest } = arduinoEvidence.levels[index];
      const image = el<HTMLImageElement>("[data-ng-arena] img");
      if (image.getAttribute("src") !== screenshot.url) image.src = screenshot.url;
      el("[data-ng-arena] b").textContent = `Archive · ${sky}`;
      el("[data-ng-counts]").textContent = `Nbr Lap: ${laps} · Nbr Human: ${humanCount}`;
      el("[data-ng-archived-record]").textContent = `Best Score: ${archivedBest}`;
    }
    el("[data-ng-camera]").textContent = p?.id === "math-csharp"
      ? "C active la caméra libre. Utilise les flèches pour te déplacer, Maj et Ctrl de droite pour monter et descendre. Glisse pour regarder autour de toi."
      : p?.cameraNote ?? "";
    el("[data-ng-evidence]").textContent = p ? JSON.stringify({
      ...(p.base === "level0" && { ballz2011: source?.ballz2011 }),
      sources: p.sources, rules: api.rules.get(), archiveFindings: source?.findings,
      ...(p.kind === "collection" ? { airplane: suzanneAirplaneEvidence, cubx: suzanneCubxEvidence } : {}),
      ...(localProfile ? { revision: arduinoEvidence.revision, files: [...arduinoEvidence.sources, ...arenas.sources], capture: arenas.levels[ARDUINO_PROFILES.indexOf(localProfile)].screenshot } : {}),
    }, null, 2) : "";
    el("[data-ng-notice]").textContent = foreign ? "Une autre scène est ouverte. Le Studio la conservera." : notice || (authored ? "Scène modifiée. Garde tes changements dans le Studio avant de choisir une autre source." : "Les paramètres, objets masqués et modifications restent éditables et sauvegardables.");
    el<HTMLButtonElement>("[data-ng-play]").disabled = !ready || !owned();
    el("[data-ng-play]").textContent = p?.kind === "formula" ? "Explorer la formule"
      : p?.base === "level0" ? "Lancer l’essai C++"
      : p?.kind === "collection" && raceOption !== "source" ? "Jouer ce défi" : "Jouer la source";
    el<HTMLButtonElement>("[data-ng-frame]").disabled = !owned();
    el("[data-ng-frame]").setAttribute("aria-pressed", String(!flightView && cubxView === null && beforeEntryFov === null));
    const flightButton = el<HTMLButtonElement>("[data-ng-flight]");
    flightButton.hidden = p?.kind !== "collection" || !owned();
    flightButton.disabled = !ready;
    flightButton.setAttribute("aria-pressed", String(flightView));
    const cubxButton = el<HTMLButtonElement>("[data-ng-cubx]");
    cubxButton.hidden = flightButton.hidden;
    cubxButton.disabled = !ready;
    const cubxLabel = cubxView === null ? "Voir CubX" : "Autre CubX";
    if (cubxButton.textContent !== cubxLabel) cubxButton.textContent = cubxLabel;
    el("[data-ng-math]").hidden = p?.kind !== "formula" || !owned();
  };
  const startRound = () => {
    leaveEntry();
    notice = "";
    host.setMode("play");
    api.pause(false);
    render();
  };
  const choose = async (id: string, raceOption = "source", startWhenReady = false, gate: Suzanne2GateMode = id === selected ? gateMode : "source") => {
    if (!source || disposed || foreign || authored) return render();
    const p = source.profiles.find(p => p.id === id);
    if (!p && id !== ARDUINO_INTRO) return;
    leaveEntry();
    const ticket = ++generation, revision = host.world.getClock().revision; busy = true; ready = false; notice = "Préparation de la composition…"; render();
    try {
      if (p?.base === "ballz18" && !unity) unity = await json<Ballz18Source>(BALLZ18_SOURCE);
      if (disposed || ticket !== generation) return;
      if (foreign || authored || host.world.getClock().revision !== revision) { foreign = true; busy = false; return render(); }
      creating = true;
      try {
        if (p) composeNativeGame(api, source, p, unity, gate);
        else composeArchiveRevival(api, "native-intro");
        const current = api.rules.get();
        if (current && p?.kind === "collection" && raceOption !== "source") {
          const rules = scene3dRaceRules(current, raceOption);
          if (rules) {
            const result = api.rules.set(rules);
            if (!result.ok) throw Error(result.error);
          }
        }
      } finally { creating = false; }
      selected = id; gateMode = p?.base === "suzanne2" ? gate : "source"; flightView = false; cubxView = null; created = true; authored = false; busy = false; notice = ""; ephemeralEntities.clear(); el("[data-ng-retry]").hidden = true;
      fromIntro = fromIntro && (intro() || Boolean(arduinoProfile(id)) || id === "math-csharp");
      playAfterLoad = startWhenReady;
      host.setMode("scene"); host.setOrbitEnabled(!intro());
      api.pause(!intro() || matchMedia("(prefers-reduced-motion: reduce)").matches);
      const url = new URL(location.href); url.searchParams.set("profile", id);
      if (gateMode !== "source") url.searchParams.set("gate", gateMode); else url.searchParams.delete("gate");
      history.replaceState(null, "", url.pathname + url.search);
      render(); frame();
      const localProfile = arduinoProfile(id);
      if (localProfile) void refreshArduinoRecord(localProfile).then(render);
    } catch (error) { creating = false; if (disposed) return; busy = false; notice = String(error); el("[data-ng-retry]").hidden = false; render(); }
  };
  for (const [selector, callback] of [["[data-ng-home]", onHome], ["[data-ng-studio]", studio]] as const) el(selector).onclick = callback;
  el("[data-ng-intro]").onclick = () => { void choose(ARDUINO_INTRO); };
  el("[data-ng-frame]").onclick = () => { leaveEntry(); flightView = false; cubxView = null; frame(); render(); };
  el("[data-ng-entry]").onclick = () => {
    if (!source || !ready || !owned() || profile()?.base !== "level0") return;
    beforeEntryFov ??= host.camera.fov;
    host.camera.fov = source.ballz2011.chase.fov;
    host.camera.updateProjectionMatrix();
    frame();
    render();
  };
  el("[data-ng-flight]").onclick = () => { flightView = true; cubxView = null; frame(); render(); };
  el("[data-ng-cubx]").onclick = () => {
    if (!owned() || !ready) return;
    cubxView = cubxView === 0 ? 1 : 0;
    flightView = false;
    frame();
    render();
  };
  el("[data-ng-play]").onclick = () => {
    if (!owned() || !ready) return;
    if (api.rules.status()?.phase === "expired") {
      if (!authored) {
        void choose(selected, scene3dRaceOption(api.rules.get()), true);
        return;
      }
      const reset = api.rules.reset();
      if (!reset.ok) { notice = reset.error ?? "Impossible de relancer le chrono."; render(); return; }
    }
    startRound();
  };
  el("[data-ng-arena]").onclick = () => el<HTMLButtonElement>("[data-ng-play]").click();
  el("[data-ng-menu]").onclick = () => {
    if (!owned()) return;
    if (fromIntro && !authored) { void choose(ARDUINO_INTRO); return; }
    if ((arduinoProfile(selected) || profile()?.base === "level0") && !authored) {
      void choose(selected);
      return;
    }
    host.setMode("scene"); api.pause(true); frame(); render();
  };
  window.addEventListener("keydown", event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || !owned()) return;
    if (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable],[role=dialog]") && !event.target.closest(".gx-ng-math-live")) return;
    if (event.key === "z" && intro()) { picker.toggle(); return; }
    if (event.key !== "n" || host.mode !== "play" || (!arduinoProfile(selected) && selected !== "math-csharp")) return;
    el<HTMLButtonElement>("[data-ng-menu]").click();
  }, { signal: abort.signal });
  el("[data-ng-retry]").onclick = () => { el("[data-ng-retry]").hidden = true; if (source) void choose(selected); else void loadSource(); };
  el<HTMLSelectElement>("[data-ng-profile]").onchange = e => { void choose((e.target as HTMLSelectElement).value); };
  el<HTMLSelectElement>("[data-ng-race-option]").onchange = e => {
    if (!owned() || !ready || authored || profile()?.kind !== "collection") return;
    void choose(selected, (e.target as HTMLSelectElement).value);
  };
  el<HTMLSelectElement>("[data-ng-gate-mode]").onchange = e => {
    if (!owned() || !ready || authored || profile()?.base !== "suzanne2") return;
    const gate = (e.target as HTMLSelectElement).value;
    if (gate === "source" || gate === "xml" || gate === "animated") void choose(selected, scene3dRaceOption(api.rules.get()), false, gate);
  };
  el<HTMLSelectElement>("[data-ng-metal03]").onchange = e => {
    if (!owned() || !ready || selected !== "arduino-level3") return;
    const id = (e.target as HTMLSelectElement).value;
    if (id && !ARDUINO_METAL03_VARIANTS.some(variant=>variant.id===id)) return;
    const scene = api.exportDocument();
    const commands = scene?.entities.filter(entity=>entity.id&&entity.tags?.includes(ARDUINO_METAL03_TAG)).map(entity=>({
      op: "update" as const,
      id: entity.id!,
      patch: { material: { ...entity.material, normalTexture: id ? { id } : null } },
    }));
    if (!commands?.length) return;
    const result = api.transaction(commands);
    notice = result.ok ? "" : result.error ?? "Le changement de relief a échoué.";
    render();
  };
  const syncFormula = () => {
    const formula = api.query({ ids: ["native-molecules"] })[0]?.formula;
    if (!formula) return;
    el<HTMLSelectElement>("[data-ng-formula]").value = formula.kind;
    const csharp = selected === "math-csharp";
    for (const key of ["a", "b", "c", "m", "xOffset"] as const) {
      const input = el<HTMLInputElement>(`[aria-label="Paramètre source ${key}"]`);
      const limit = csharp ? key === "a" ? .1 : key === "b" ? 1 : 10 : 5;
      input.value = String(formula[key]);
      input.min = String(-limit);
      input.max = String(limit);
      input.step = csharp ? key === "a" ? ".01" : key === "b" ? ".1" : "1" : ".01";
      input.parentElement!.hidden = csharp && key === "m";
    }
  };
  const patchFormula = (patch: Record<string, unknown>) => { if (owned()) { const current = api.exportDocument()?.entities.find(e => e.id === "native-molecules")?.formula; const result = api.update("native-molecules", { formula: { ...current, ...patch } }); if (!result.ok) notice = result.error ?? "Modification refusée"; render(); } };
  el<HTMLSelectElement>("[data-ng-formula]").onchange = e => patchFormula({ kind: (e.target as HTMLSelectElement).value });
  for (const key of ["a", "b", "c", "m", "xOffset"]) {
    const label = document.createElement("label"), input = document.createElement("input"); label.textContent = key === "xOffset" ? "X · lu, sans effet" : key.toUpperCase(); input.type = "number"; input.min = "-5"; input.max = "5"; input.step = ".01"; input.value = "0"; input.setAttribute("aria-label", "Paramètre source " + key); input.onchange = () => patchFormula({ [key]: Number(input.value) }); label.append(input); el(".gx-ng-parameters").append(label);
  }
  const unsubscribe = host.world.subscribeEvents(e => {
    if (disposed || creating) return;
    if (e.type === "world.loaded" && e.data.reason === "replace") { leaveEntry(); foreign = true; ready = false; generation++; render(); }
    if (created && ["entity.spawned", "entity.removed", "entity.updated"].includes(e.type)) {
      if (e.type === "entity.spawned" && e.data.ephemeral === true) {
        for (const id of e.entityIds) ephemeralEntities.add(id);
        return;
      }
      if (e.type === "entity.removed") {
        const allEphemeral = e.entityIds.every(id => ephemeralEntities.has(id));
        for (const id of e.entityIds) ephemeralEntities.delete(id);
        if (allEphemeral) return;
      }
      if (e.type === "entity.updated" && e.entityIds.every(id => ephemeralEntities.has(id)
        && api.query({ ids: [id] })[0]?.ephemeral)) return;
      const fields = e.data.fields as string[] | undefined;
      const pickup = e.entityIds.every(id => api.query({ ids: [id] })[0]?.tags.includes("collectible"));
      if (!(e.type === "entity.updated" && pickup && fields?.every(f => f === "visible"))) authored = true;
      if (authored && selected === "math-csharp" && host.mode === "play") render();
    }
  });
  const frames = host.subscribeFrame(() => {
    if (!owned()) return;
    if (!ready && !busy) {
      const models = api.query({}).filter(e => e.type === "model");
      if (models.some(e => e.asset?.status === "error")) { notice = "Un modèle n’a pas pu être chargé. Réessaie pour retrouver la composition complète."; el("[data-ng-retry]").hidden = false; render(); return; }
      ready = models.every(e => { const o = host.world.getEntityObject(e.id); return e.asset?.status === "ready" && Boolean(o && !new Box3().setFromObject(o).isEmpty()); });
      if (ready && playAfterLoad) {
        playAfterLoad = false;
        startRound();
        return;
      }
      if (ready) { frame(); syncFormula(); render(); }
    }
    const playing = host.mode === "play", run = api.rules.status(), phase = run?.phase;
    if (playing && run?.phase === "expired" && profile()?.kind === "collection") {
      api.pause(true);
      host.setMode("scene");
      notice = `Temps écoulé · ${run.collected.length} / ${run.collectibleCount} anneaux.`;
      frame();
      render();
      return;
    }
    const localProfile = !playing && arduinoProfile(selected);
    const recordChanged = localProfile && el("[data-ng-record]").textContent !== arduinoRecordLabel(localProfile);
    if (playing !== wasPlaying || phase !== lastPhase || recordChanged) {
      if (!playing && wasPlaying && profile()?.kind === "formula") syncFormula();
      wasPlaying = playing; lastPhase = phase; render();
    }
  });
  const resize = () => { if (host.mode !== "play") frame(); }; window.addEventListener("resize", resize);
  const unbindRestart = host.bindPresentationRestart(() => {
    if (authored || foreign) { notice = "Garde tes modifications dans le Studio avant de recommencer la source."; host.setMode("scene"); api.pause(true); render(); return; }
    void choose(selected, scene3dRaceOption(api.rules.get()));
  });
  const unbindStudio = host.bindPresentationStudio(onStudio);
  const unbindRaceActions = host.bindRaceActions(() => {
    const next = profile()?.next;
    if (!owned() || !isScene3dSuzanne(selected)) return undefined;
    const home = async () => {
      if (authored) {
        host.setMode("scene");
        api.pause(true);
        frame();
        render();
        el<HTMLButtonElement>("[data-ng-studio]").focus();
        return;
      }
      await choose(selected);
      if (!disposed) el<HTMLSelectElement>("[data-ng-profile]").focus();
    };
    return { home, ...(!authored && next && { next: () => { void choose(next); } }) };
  });
  const loadSource = () => json<NativeGamesSource>(NATIVE_GAMES_SOURCE).then(s => {
    if (disposed) return;
    if (s.schema !== "graphysx.native-gameplay/v1" || s.profiles.length !== 9 || !s.ballz2011 || host.world.getClock().revision !== initialRevision || foreign) { foreign = true; busy = false; notice = "La scène active est conservée."; return render(); }
    source = s; for (const p of s.profiles) el<HTMLSelectElement>("[data-ng-profile]").append(new Option(p.label, p.id));
    if (!intro() && !s.profiles.some(p => p.id === selected)) selected = s.profiles[0].id;
    void choose(selected);
  }).catch(error => { if (!disposed) { busy = false; notice = String(error); el("[data-ng-retry]").hidden = false; render(); } }); void loadSource(); render();
  const state = () => {
    const active = owned();
    const localProfile = arduinoProfile(selected);
    const plane = active ? host.world.getEntityObject(SUZANNE_AIRPLANE_ID) : null;
    return {
      id: "native-games", ready: ready && active, selected, phase: foreign ? "foreign" : busy ? "loading" : host.mode === "play" ? "playing" : "menu",
      authored, run: active ? api.rules.status() : null, sourceProfiles: source?.profiles.length ?? 0,
      ...(localProfile ? { record: arduinoRecord(localProfile) } : {}),
      ...(plane ? { airplane: { position: plane.getWorldPosition(new Vector3()).toArray(), flightView } } : {}),
    };
  };
  return { state, advanceTime: (ms: number) => { if (!Number.isFinite(ms) || ms < 0) throw Error("Non-negative milliseconds required"); if (owned()) { api.step(Math.min(30, ms / 1000)); render(); } }, dispose: () => { if (disposed) return; disposed = true; leaveEntry(); generation++; abort.abort(); unbindRestart(); unbindStudio(); unbindRaceActions(); frames(); unsubscribe(); window.removeEventListener("resize", resize); host.setOrbitEnabled(previous.orbit); surface.remove(); document.title = previous.title; } };
}
