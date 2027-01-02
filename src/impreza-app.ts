import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import { buildImprezaWorld, IMPREZA_PLAYER, IMPREZA_PRESENTATION_LIFT } from "./impreza-scene";
import { loadImprezaSource, type ImprezaWorldId } from "./impreza-source";
import { buildMotorPark, isPark, parkId, vehicleFor, vehicles, type ParkWorld } from "./motor-park";
import { garageRecords } from "./garage-records";
import { buildRacinxOval } from "./racinx-oval";
import { mountRacinxLink } from "./racinx-link";
import { addGarageRival, duelResult } from "./garage-duel";
import { driveGarageRival, duelId, HEAD_START_SECONDS, RIVAL } from "./garage-driver";
import "./impreza.css";

export type ImprezaApplication = { state: () => unknown; advanceTime: (milliseconds: number) => unknown; dispose: () => void };
export async function mountImpreza(root: HTMLElement, host: PlatformHost, onExit: () => void, onStudio: () => void): Promise<ImprezaApplication> {
  const surface = document.createElement("main"); surface.className = "gx-impreza"; surface.setAttribute("aria-label", "Impreza · les mondes retrouvés");
  surface.innerHTML = '<p class="gx-impreza-loading" role="status">Ouverture des modèles TVM…</p>'; root.append(surface);
  // A replacement can reuse a world id, even during the source fetch.
  let foreign = false, composing = false;
  const watchWorld = host.world.subscribeEvents(event => {
    if (event.type === "world.loaded" && event.data.reason === "replace" && !composing) foreign = true;
  });
  const source = await loadImprezaSource().catch(error => { watchWorld(); surface.remove(); throw error; });
  const { api } = host, previousTitle = document.title, previousLanguage = document.documentElement.lang, previousControls = host.orbitEnabled;
  const clock = () => host.world.getClock();
  document.title = "Impreza · les mondes retrouvés · GraphysX"; document.documentElement.lang = "fr";
  const previousBodyClass = document.body.classList.contains("gx-impreza-active"); document.body.classList.add("gx-impreza-active");
  const params = new URLSearchParams(location.search), initial = params.get("world") ?? "";
  let world: ImprezaWorldId | ParkWorld | "oval" = isPark(initial) || initial === "oval" || initial === "racinx" ? initial : "atmel";
  const records = garageRecords();
  let best: number | null = null, finished = false;
  let duel = (isPark(world) || world === "oval") && params.get("mode") === "duel";
  let rally = isPark(world) && (duel || params.get("mode") === "rally");
  const worldId = () => duel ? duelId(world) : isPark(world) ? parkId(world,vehicle,rally) : `archive-impreza-${world}`;
  const recordKey = () => duel ? "graphysx.garage.duel.v1." + world + (isPark(world) ? "." + vehicle : "") : world === "oval" ? "graphysx.racinx.oval.v1" : "graphysx.park.rally.v1." + world + "." + vehicle;
  const time = (seconds: number) => seconds.toFixed(2).replace(".", ",") + " s";
  let vehicle = vehicleFor(params.get("vehicle"));
  let mode: "inspect" | "drive" = "inspect", disposed = false, ready = false, pendingDrive = false, notice = "", modelReady = 0, modelTotal = 0;
  let sourceDrop = false, lastUi = "";
  const carScene = () => world === "atmel" || world === "racinx";
  let chase = false;
  let previousLens: { fov: number; near: number; far: number } | undefined;
  const held = new Map<string, string>(), controls = { thrust: 0, turn: 0, brake: 0 };
  const compact = matchMedia("(max-width: 740px)"), position = new Vector3(), look = new Vector3(), desired = new Vector3(), direction = new Vector3();
  surface.innerHTML = `
    <header class="gx-impreza-header"><button type="button" data-impreza-exit>← Accueil</button><span>GraphysX <i>/</i> Archives <i>/</i> Impreza</span><button type="button" data-impreza-studio>Ouvrir dans le Studio ↗</button></header>
    <section class="gx-impreza-card" aria-labelledby="gx-impreza-title">
      <div class="gx-impreza-kicker">ARCHIVES / GARAGE <span>TVM · X · OBJ</span></div>
      <h1 id="gx-impreza-title">Le garage <br>des archives</h1>
      <p class="gx-impreza-intro">Retrouve les deux scènes C++ de l’Impreza et la Piste Ovale. Sur les trois parcours, défie le chrono ou affronte une autre voiture.</p>
      <fieldset class="gx-impreza-worlds"><legend>Quel chapitre explorer ?</legend>
        <button type="button" data-impreza-world="atmel" aria-pressed="false"><small>01 / ATMEL</small><b>Le premier terrain</b><span>Sol plat · quatre voitures</span></button>
        <button type="button" data-impreza-world="racinx" aria-pressed="false"><small>02 / RACINX</small><b>Le relief retrouvé</b><span>RecTrack5 · cent anneaux</span></button>
        <button type="button" data-impreza-world="ramps" aria-pressed="false"><small>03 / DÉPÔT</small><b>Les tremplins</b><span>Saut · 6 portes</span></button>
        <button type="button" data-impreza-world="valley" aria-pressed="false"><small>04 / DÉPÔT</small><b>La vallée</b><span>Boucle · 11 portes</span></button>
        <button type="button" data-impreza-world="oval" aria-pressed="false"><small>05 / RACINX · PROTOTYPE WEB</small><b>Piste Ovale · chrono et duel</b></button>
      </fieldset>
      <label class="gx-park-picker" hidden>Véhicule
        <select data-park-vehicle>${Object.entries(vehicles).map(([key,name]) => `<option value="${key}">${name}</option>`).join("")}</select>
      </label>
      <div class="gx-park-mode" role="group" aria-label="Mode de conduite" hidden>
        <button type="button" data-park-mode="free">Balade</button>
        <button type="button" data-park-mode="rally">Chrono</button>
        <button type="button" data-park-mode="duel">Duel</button>
      </div>
      <p class="gx-impreza-source-caption" data-impreza-caption></p>
      <p data-carx-launch hidden>TOOLS · CarX ouvre le terrain Atmel avec les quatre Impreza.</p>
      <button class="gx-impreza-primary" type="button" data-impreza-drive disabled>Prendre le volant →</button>
      <div class="gx-impreza-secondary"><button type="button" data-impreza-frame>Voir la voiture</button><button type="button" data-impreza-overview>Explorer le terrain</button></div>
      <p class="gx-impreza-status" role="status" data-impreza-status></p>
      <details class="gx-racinx-link" hidden>
        <summary>RacinX · Essai réseau</summary>
        <p>Le client et le serveur de test échangent les octets dans ce navigateur. Le jeu gardait les appels réseau en commentaire.</p>
        <button type="button" data-racinx-text>Envoyer le message d’origine</button>
        <button type="button" data-racinx-matrix>Transmettre la pose de l’Impreza</button>
        <output aria-live="polite"></output>
        <p>SendMatrix est une routine séparée. La dernière ligne donne la position native de la voiture.</p>
      </details>
      <details class="gx-impreza-provenance"><summary>Retrouvé, adapté, encore absent</summary>
        <p><b>Duel Web</b> — Le rival conduit avec les mêmes commandes physiques et passe ses propres portes. La balise rouge, le pilote automatique et ton avance de ${HEAD_START_SECONDS} secondes sont des ajouts Web.</p>
        <p><b>Piste Ovale</b> — PisteOvale.tvm à mi-échelle et départ du prototype Web, avec l’Impreza TVM. Les dix portiques en ordre et le record local sont une adaptation.</p>
        <p><b>Dépôt · adaptation Web</b> — Le fichier terrain.dbo assemble la vallée et les cinq pièces des tremplins. La vallée seule reprend le relief OBJ sans agrandissement. Le camion utilise truck.x et tire.x. La Jeep emprunte ses pneus. FreeCar reprend la Primera. Ses roues et celles de la GT4 proviennent des groupes TVM. Les positions de départ, les véhicules exposés sans collision, les couleurs du terrain, les parcours chronométrés, les records par véhicule et la conduite sont des choix Web. Aucun menu historique pour ces essais n’a été retrouvé.</p>
        <p><b>Retrouvé :</b> chassis.TVM, wheel_l.TVM, wheel_r.TVM et leurs textures. Les deux terrains, les quatre placements de roues et les 100 anneaux de RacinX proviennent du C++.</p>
        <p><b>Adapté :</b> conduite Rapier, suspension, éclairage et caméra. La propulsion arrière et la direction avant suivent le code source; leur réponse physique n’est pas certifiée identique. Tous les objets sont remontés de 400 m ensemble. Le départ courant évite la longue chute native; une commande permet de la rejouer.</p>
        <p>Dans Atmel, le témoin 0 est décalé de 6 m pour éviter son chevauchement natif avec le joueur. Les trois témoins sont sans IA. Dans RacinX, les adversaires étaient commentés. Beaucoup d’anneaux dépassent le terrain : ce tracé n’est pas une course terminée.</p>
        <p><b>Son et réseau</b> — InitSound est vide dans les deux versions de RacinX. Le programme TCP autonome échange un message de test. Le gestionnaire de RacinX laisse les appels réseau en commentaire.</p>
        <p>L’eau native à y=85 se retrouve 485 m au-dessus du terrain. Elle reste masquée et éditable dans le Studio. La conduite utilise Rapier.</p>
        <button type="button" data-impreza-drop>Rejouer la chute du C++</button>
        <p>Le Studio conserve tes modifications et reprend le départ enregistré, avec les pièces et leurs attaches. La conduite en cours ne devient pas une pose figée. L’archive locale reste intacte.</p>
      </details>
      <p class="gx-impreza-help">Glisse pour regarder · molette pour zoomer</p>
    </section>
    <div class="gx-duel-board" hidden><span data-duel-you></span><span data-duel-rival></span></div>
    <section class="gx-impreza-dashboard" aria-label="Conduite" hidden>
      <div><small data-park-name>IMPREZA STi</small><b><span data-impreza-speed>0</span> <em>km/h</em></b><span data-impreza-contact>4 roues au sol</span></div>
      <p>↑ / Z / W : accélérer · ↓ / S : reculer<br>← / Q / A et → / D : tourner · Ctrl droit / Espace : frein<br>
        <span data-impreza-keys></span></p>
      <div class="gx-impreza-drive-actions">
        <button type="button" data-impreza-pause>Pause</button>
        <button type="button" data-impreza-reset aria-label="Revenir au départ">Au départ</button>
        <button type="button" data-impreza-upright>Redresser</button>
        <button type="button" data-impreza-origin>Origine</button>
        <button type="button" data-impreza-chase aria-pressed="false">Caméra C++</button>
        <button type="button" data-impreza-inspect>Regarder le modèle</button>
      </div>
      <p role="status" data-impreza-drive-status></p>
    </section>
    <div class="gx-impreza-touch" aria-label="Commandes tactiles" hidden><div><button type="button" data-impreza-input="left" aria-label="Tourner à gauche">←</button><button type="button" data-impreza-input="right" aria-label="Tourner à droite">→</button></div><div><button type="button" data-impreza-input="brake">Frein</button><button type="button" data-impreza-input="reverse" aria-label="Reculer">↓</button><button type="button" data-impreza-input="forward" aria-label="Accélérer">↑</button></div></div>`;
  const find = <T extends HTMLElement = HTMLElement>(selector: string): T => surface.querySelector<T>(selector)!;
  const picker = find<HTMLSelectElement>("[data-park-vehicle]");
  picker.value = vehicle;
  const player = () => api.query({ ids: [IMPREZA_PLAYER] })[0];
  const link = mountRacinxLink(find(".gx-racinx-link"), () => {
    if (!ready || foreign || world !== "racinx") return;
    const chassis = host.world.getEntityObject(IMPREZA_PLAYER);
    chassis?.updateWorldMatrix(true, false);
    return chassis?.matrixWorld;
  });
  const send = () => {
    // CLVehicule::ManageInput gives acceleration and left steering priority.
    const actions = [...held.values()];
    controls.thrust = actions.includes("forward") ? 1 : actions.includes("reverse") ? -1 : 0;
    controls.turn = actions.includes("left") ? -1 : actions.includes("right") ? 1 : 0;
    controls.brake = Number(actions.includes("brake"));
    if (ready && !foreign) api.steerLive(IMPREZA_PLAYER, controls);
  };
  const release = () => { held.clear(); send(); };
  const frame = () => {
    const car = player(); if (foreign || !car) return;
    const [x, y, z] = car.position;
    if (world === "oval") {
      // The prototype road is recessed. Keep the lens inside its outer wall.
      host.frameView([x + 2.8, y + 2.8, z + 7], compact.matches ? [x, y - 1.1, z] : [x - 1.5, y, z], 0);
      return;
    }
    if (isPark(world)) {
      host.frameView(compact.matches ? [x + 6,y + 4,z - 8] : [x + 5.8,y + 3,z - 6.4],
        compact.matches ? [x,y - 1.6,z] : [x + 1.35,y + .55,z],0);
      return;
    }
    host.frameView(compact.matches ? [x + 6, y + 4.2, z + 8] : [x + 7, y + 3.6, z + 8], compact.matches ? [x, y - 1.9, z] : [x - 1.5, y + .5, z], 0);
  };
  const frameChase = () => {
    if (!previousLens) return;
    // Keep the optical axis on the chassis, above the touch dashboard.
    if (compact.matches) host.camera.setViewOffset(innerWidth, innerHeight, 0, Math.round(innerHeight * .12), innerWidth, innerHeight);
    else host.camera.clearViewOffset();
  };
  const setChase = (enabled: boolean) => {
    const camera = host.camera;
    if (enabled && !previousLens) {
      previousLens = { fov: camera.fov, near: camera.near, far: camera.far };
      Object.assign(camera, { fov: 45, near: .1, far: 1000 });
      frameChase();
    } else if (!enabled && previousLens) {
      camera.clearViewOffset();
      Object.assign(camera, previousLens);
      previousLens = undefined;
    } else return;
    camera.updateProjectionMatrix();
    position.copy(camera.position);
    look.copy(host.orbitTarget);
  };
  const inspect = () => { release(); setChase(false); mode = "inspect"; api.pause(true); host.setOrbitEnabled(previousControls); frame(); refresh(); };
  const recover = (origin: boolean) => {
    if (!ready || foreign || !carScene() || mode !== "drive") return;
    const car = player();
    if (!car) return;
    const [x, y, z] = car.position;
    release();
    if (!host.world.resetVehiclePose(IMPREZA_PLAYER, origin ? [0, 5 + IMPREZA_PRESENTATION_LIFT, 0] : [x, y + .2, z])) return;
    notice = origin ? "Retour à l’origine C++ · chute depuis la hauteur native 5. R pour repartir." : "Voiture redressée sur place.";
    refresh();
  };
  const startDrive = () => {
    if (!ready) return;
    if (finished) { rebuild(world, false, true); return; }
    release(); mode = "drive"; notice = sourceDrop ? "Chute historique : l’impact peut retourner la voiture. Reviens au départ pour repartir." : ""; api.pause(false); host.setOrbitEnabled(false);
    setChase(chase && carScene());
    position.copy(host.camera.position); look.copy(host.orbitTarget); refresh();
  };
  const rebuild = (nextWorld: ImprezaWorldId | ParkWorld | "oval" = world, drop = false, drive = false) => {
    if (foreign) { refresh(); return; }
    link.reset();
    setChase(false);
    if (world !== nextWorld) chase = false;
    release(); world = nextWorld; finished = false; sourceDrop = drop; mode = "inspect"; ready = false; modelReady = 0; pendingDrive = drive; notice = "";
    duel = duel && (isPark(world) || world === "oval");
    rally = (rally || duel) && isPark(world);
    best = rally || world === "oval" ? records.read(recordKey()) : null;
    composing = true;
    try {
      const scene = world === "oval" ? buildRacinxOval(source) : isPark(world) ? buildMotorPark(source, world, vehicle, rally) : buildImprezaWorld(source, world, drop);
      if (duel && (world === "oval" || isPark(world))) addGarageRival(scene, source, world);
      const result = api.create(scene);
      if (!result.ok) throw new Error(result.error ?? "Could not compose Impreza world");
    } finally { composing = false; }
    api.pause(true); host.applyEnvironment(); host.setOrbitEnabled(previousControls);
    modelTotal = api.query({ type: "model" }).length; frame(); refresh();
    const url = new URL(location.href); url.searchParams.set("world", world);
    if (world !== "atmel") url.searchParams.delete("launch");
    if (isPark(world)) url.searchParams.set("vehicle", vehicle);
    else url.searchParams.delete("vehicle");
    if (duel) url.searchParams.set("mode","duel");
    else if (rally) url.searchParams.set("mode","rally");
    else if (["rally","duel"].includes(url.searchParams.get("mode") ?? "")) url.searchParams.delete("mode");
    history.replaceState(null, "", url.pathname + url.search);
  };
  const refresh = () => {
    if (disposed) return;
    const car = player(), paused = clock().paused;
    const changedWorld = foreign || clock().worldId !== worldId();
    if (changedWorld) { setChase(false); held.clear(); Object.assign(controls, { thrust: 0, turn: 0, brake: 0 }); ready = false; pendingDrive = false; mode = "inspect"; host.setOrbitEnabled(previousControls); notice = "La scène a changé. Continue dans le Studio pour la conserver."; }
    if (!ready && !changedWorld) {
      const models = api.query({ type: "model" }); modelReady = models.filter(e => e.asset?.status === "ready").length;
      const failed = models.some(e => e.asset?.status === "error");
      ready = !failed && modelReady === modelTotal && car?.physics?.collider.effective === "convex-hull"
        && (!duel || api.query({ids:[RIVAL]})[0]?.physics?.collider.effective === "convex-hull");
      if (failed) { pendingDrive = false; notice = "Une pièce n’a pas pu être chargée. Rechoisis ce chapitre pour réessayer."; }
      if (ready && pendingDrive) { pendingDrive = false; startDrive(); return; }
    }
    const run = !changedWorld && (world === "oval" || rally) ? api.rules.status() : null;
    const standings = duel && run ? api.rules.standings() : null;
    const rival = standings?.find(entry => entry.subjectId === RIVAL)?.run;
    const result = standings && duelResult(standings);
    if (run && rival && mode === "drive") {
      const gates = (r: typeof run) => (r.phase === "complete" ? r.checkpointCount + 1 : r.checkpointIndex) + "/" + (r.checkpointCount + 1);
      find("[data-duel-you]").textContent = "Toi  " + gates(run);
      find("[data-duel-rival]").textContent = rival.elapsedSeconds < HEAD_START_SECONDS ? "Rival dans " + Math.ceil(HEAD_START_SECONDS - rival.elapsedSeconds) + " s" : "Rival  " + gates(rival);
    }
    if (run && (run.phase === "complete" || result) && !finished) {
      finished = true; release(); api.pause(true);
      notice = `Arrivée · ${run.checkpointCount + 1}/${run.checkpointCount + 1} · ` + time(run.elapsedSeconds);
      if (result) notice = (result.winner === "tie" ? "Égalité" : result.winner === "player" ? "Victoire" : "Le rival gagne") + " · " + time(result.seconds);
      if ((!duel || result?.winner === "player") && !run.desynced && !rival?.desynced && run.elapsedSeconds > 0) {
        if (!records.save(recordKey(), run.elapsedSeconds)) notice += " · session seulement";
        best = records.read(recordKey());
      }
    }
    const ui = JSON.stringify([world, vehicle, rally, duel, mode, ready, paused, notice, modelReady, finished, chase]);
    if (ui !== lastUi) {
      lastUi = ui; surface.dataset.mode = mode; surface.dataset.ready = String(ready);
      surface.querySelectorAll<HTMLButtonElement>("[data-impreza-world]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.imprezaWorld === world)));
      find<HTMLButtonElement>("[data-impreza-drive]").disabled = !ready;
      find<HTMLButtonElement>("[data-impreza-studio]").disabled = !ready && !changedWorld;
      find<HTMLButtonElement>("[data-impreza-drop]").disabled = !ready || isPark(world) || world === "oval";
      find("[data-impreza-drop]").hidden = isPark(world) || world === "oval";
      find<HTMLButtonElement>("[data-impreza-pause]").disabled = finished;
      for (const key of ["upright", "origin", "chase"]) find(`[data-impreza-${key}]`).hidden = !carScene();
      find("[data-impreza-chase]").setAttribute("aria-pressed", String(chase));
      find("[data-impreza-keys]").textContent = carScene()
        ? "P : redresser · O : origine · C : caméra C++ · R : départ · Échap : pause"
        : "R : départ · P / Échap : pause";
      const carx = world === "atmel" && params.get("launch") === "carx";
      find("[data-carx-launch]").hidden = !carx;
      find(".gx-racinx-link").hidden = world !== "racinx" || !ready || changedWorld;
      find("[data-impreza-drive]").textContent = carx ? "Lancer CarX →" : finished ? "Rejouer →" : duel ? "Lancer le duel →" : rally ? "Lancer le chrono →" : "Prendre le volant →";
      find(".gx-park-mode").hidden = !isPark(world) && world !== "oval";
      find('[data-park-mode="free"]').hidden = world === "oval";
      find(".gx-duel-board").hidden = !duel || mode !== "drive";
      surface.querySelectorAll<HTMLButtonElement>("[data-park-mode]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.parkMode === (duel ? "duel" : rally || world === "oval" ? "rally" : "free")));
        button.disabled = changedWorld;
      });
      find(".gx-park-picker").hidden = !isPark(world);
      find("[data-park-name]").textContent = isPark(world) ? vehicles[vehicle] : "IMPREZA STi";
      picker.disabled = changedWorld;
      find<HTMLButtonElement>("[data-impreza-overview]").disabled = changedWorld;
      find<HTMLButtonElement>("[data-impreza-frame]").disabled = changedWorld;
      surface.querySelectorAll<HTMLButtonElement>("[data-impreza-world]").forEach(button => button.disabled = changedWorld);
      find("[data-impreza-caption]").textContent = duel ?
        (world === "ramps" ? "Fonce tout droit vers le saut." : "Boucle à gauche.") + " Passe les portes dans l’ordre avant la voiture à balise rouge. Tu as " + HEAD_START_SECONDS + " s d’avance." + (best ? " Record · " + time(best) : "") :
        world === "oval" ? "Un tour vers la gauche. Passe sous les neuf portiques bleus, puis le doré." + (best ? " Record · " + time(best) : "") :
        rally ? (world === "ramps" ? "Garde le cap à fond. Vise les cinq portes bleues et saute vers la dorée." :
          "Boucle à gauche. Suis les dix portes bleues et reviens sous la dorée.") + (best ? " Record · " + time(best) : "") :
        world === "ramps" ? "terrain.dbo · Descends la grande rampe ou explore les chemins de traverse." :
        world === "valley" ? "terrainbase.obj · Parcours libre sur les 1 922 triangles du relief." : world === "atmel" ? "CarScene / AtmelCubx · le terrain de 512 × 512 m était entièrement plat." : "CarScene / RacinX · le relief RecTrack5 et le tracé diagonal des anneaux.";
      find("[data-impreza-status]").textContent = notice || (ready ? "Les pièces d’origine sont chargées. À toi de conduire." : `Chargement des pièces : ${modelReady} / ${modelTotal}…`);
      find(".gx-impreza-dashboard").hidden = mode !== "drive"; find(".gx-impreza-touch").hidden = mode !== "drive";
      find("[data-impreza-pause]").textContent = paused ? "Reprendre" : "Pause";
      find("[data-impreza-drive-status]").textContent = notice || (paused ? "En pause. Reprends quand tu veux." : "Exploration libre · aucun chronomètre ni adversaire actif.");
    }
    if (run && mode === "drive") {
      let progress = `Portes ${run.checkpointIndex} / ${run.checkpointCount + 1}`;
      if (rally && !finished && car) {
        const next = run.checkpointIndex + 1;
        const target = host.world.getEntityObject("rally-gate-" + next);
        if (target) {
          const dx = target.position.x - car.position[0], dz = target.position.z - car.position[2];
          // Camera direction points backwards from the chassis.
          const angle = Math.atan2(dx * direction.z - dz * direction.x, -dx * direction.x - dz * direction.z);
          const arrow = ["↑","↗","→","↘","↓","↙","←","↖"][(Math.round(angle * 4 / Math.PI) + 8) % 8];
          progress = `Porte ${next}/${run.checkpointCount + 1} · ${arrow} ${Math.round(Math.hypot(dx,dz))} m`;
        }
      }
      find("[data-impreza-drive-status]").textContent = (notice || ((paused ? "Pause · " : "") + progress + " · " + time(run.elapsedSeconds))) + (best ? " · Record " + time(best) : "");
    }
    find("[data-impreza-speed]").textContent = Math.round(Math.abs(car?.steering?.vehicle?.speed ?? 0) * 3.6).toString();
    find("[data-impreza-contact]").textContent = `${car?.steering?.vehicle?.wheels.filter(w => w.contact).length ?? 0} roues au sol`;
  };
  const pause = () => { if (finished) return; release(); api.pause(!clock().paused); refresh(); };
  find("[data-impreza-drive]").addEventListener("click", startDrive);
  find("[data-impreza-pause]").addEventListener("click", pause);
  find("[data-impreza-upright]").onclick = () => recover(false);
  find("[data-impreza-origin]").onclick = () => recover(true);
  const toggleChase = () => {
    if (!ready || foreign || !carScene() || mode !== "drive") return;
    chase = !chase;
    setChase(chase);
    refresh();
  };
  find("[data-impreza-chase]").onclick = toggleChase;
  find("[data-impreza-inspect]").addEventListener("click", inspect);
  find("[data-impreza-frame]").addEventListener("click", frame);
  find("[data-impreza-reset]").addEventListener("click", () => rebuild(world, false, true));
  find("[data-impreza-drop]").addEventListener("click", () => rebuild(world, true, true));
  find("[data-impreza-overview]").addEventListener("click", () => { release(); api.pause(true); if (world === "oval") host.frameView([0, 105, 28], [0, 0, 0], 0); else if (isPark(world)) host.frameView([145, 165, 170], [0,0,0], 0); else host.frameView([180, 170, 180], [world === "racinx" ? 70 : 0, 0, world === "racinx" ? -70 : 0], 0); });
  find("[data-impreza-exit]").addEventListener("click", () => { release(); api.pause(true); onExit(); });
  find("[data-impreza-studio]").addEventListener("click", () => {
    if (foreign || clock().worldId !== worldId()) { release(); api.pause(true); onStudio(); return; }
    if (!ready) return;
    const authored = api.exportDocument(); if (!authored) return;
    release(); api.pause(true);
    composing = true;
    const created = api.create(authored);
    composing = false;
    if (!created.ok) { notice = "La copie n’a pas pu s’ouvrir dans le Studio."; refresh(); return; }
    api.pause(true); frame(); api.select([IMPREZA_PLAYER]); onStudio();
  });
  surface.querySelectorAll<HTMLButtonElement>("[data-impreza-world]").forEach(button => button.addEventListener("click", () => rebuild(button.dataset.imprezaWorld as ImprezaWorldId | ParkWorld | "oval")));
  surface.querySelectorAll<HTMLButtonElement>("[data-park-mode]").forEach(button => button.onclick = () => {
    if (button.disabled || (!isPark(world) && world !== "oval") || button.getAttribute("aria-pressed") === "true") return;
    duel = button.dataset.parkMode === "duel";
    rally = button.dataset.parkMode === "rally";
    rebuild();
  });
  picker.onchange = () => {
    if (isPark(world) && !picker.disabled) { vehicle = vehicleFor(picker.value); rebuild(); }
  };
  const keyAction = (code: string) => ({ ArrowUp: "forward", KeyW: "forward", KeyZ: "forward", ArrowDown: "reverse", KeyS: "reverse", ArrowLeft: "left", KeyA: "left", KeyQ: "left", ArrowRight: "right", KeyD: "right", ControlRight: "brake", Space: "brake" })[code];
  const keyDown = (event: KeyboardEvent) => {
    const handbrake = event.code === "ControlRight" || (held.has("key:ControlRight") && event.code.startsWith("Arrow"));
    if (mode !== "drive" || (event.ctrlKey && !handbrake) || event.altKey || event.metaKey || (event.target instanceof HTMLElement && (event.target.matches("input,textarea,select") || event.target.isContentEditable))) return;
    if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
    const action = keyAction(event.code);
    if (action) { event.preventDefault(); if (!clock().paused) { held.set(`key:${event.code}`, action); send(); } }
    if (!event.repeat && carScene() && ["KeyP", "KeyO", "KeyC"].includes(event.code)) {
      event.preventDefault();
      if (event.code === "KeyC") toggleChase();
      else recover(event.code === "KeyO");
    }
    if (!event.repeat && (event.code === "Escape" || (!carScene() && event.code === "KeyP"))) { event.preventDefault(); pause(); }
    if (!event.repeat && event.code === "KeyR") { event.preventDefault(); rebuild(world, false, true); }
  };
  const keyUp = (event: KeyboardEvent) => { if (held.delete(`key:${event.code}`)) { event.preventDefault(); send(); } };
  const pointerRelease = (event: PointerEvent) => { if (held.delete(`pointer:${event.pointerId}`)) send(); };
  surface.querySelectorAll<HTMLButtonElement>("[data-impreza-input]").forEach(button => {
    button.addEventListener("pointerdown", event => {
      if (mode !== "drive" || clock().paused || event.button !== 0) return;
      event.preventDefault(); button.setPointerCapture(event.pointerId); held.set(`pointer:${event.pointerId}`, button.dataset.imprezaInput!); send();
    });
    button.addEventListener("pointerup", pointerRelease); button.addEventListener("pointercancel", pointerRelease); button.addEventListener("lostpointercapture", pointerRelease);
    button.addEventListener("click", event => {
      if (event.detail !== 0 || clock().paused) return;
      // Keyboard/assistive activation is a short, deterministic tap, never a latched pedal.
      held.set("accessible-tap", button.dataset.imprezaInput!); send(); api.step(.15); held.delete("accessible-tap"); send(); refresh();
    });
  });
  const loseFocus = () => { release(); if (mode === "drive") api.pause(true); refresh(); };
  const visibility = () => { if (document.hidden) loseFocus(); };
  window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp); window.addEventListener("blur", loseFocus); document.addEventListener("visibilitychange", visibility);
  const resize = () => { if (mode === "inspect") frame(); else frameChase(); };
  window.addEventListener("resize", resize);
  const unsubscribe = host.subscribeFrame(delta => {
    if (disposed) return;
    const car = player();
    if (!foreign && mode === "drive" && car) {
      const [x, y, z] = car.position;
      if ((Math.max(Math.abs(x),Math.abs(z)) > (world === "ramps" ? 820 : 253) || y < -30) && !clock().paused) { release(); api.pause(true); notice = "Bord du terrain retrouvé. Reviens au départ pour continuer."; }
      const object = host.world.getEntityObject(IMPREZA_PLAYER);
      if (object && chase && carScene()) {
        // TV3D's mesh-relative (0, 5, -15) faces +Z after the Web reflection.
        position.set(0, 5, 15).applyQuaternion(object.quaternion).add(object.position);
        look.copy(object.position);
        host.frameView(position.toArray(), look.toArray(), 0);
      } else if (object) {
        direction.set(0, 0, 1).applyQuaternion(object.quaternion); direction.y = 0; direction.normalize();
        desired.set(x + direction.x * (compact.matches ? 10 : 11), y + (compact.matches ? 6.5 : 4.8), z + direction.z * (compact.matches ? 10 : 11));
        const blend = 1 - Math.exp(-5 * Math.min(delta, .05)); position.lerp(desired, blend);
        if ((world === "oval" || rally) && compact.matches) look.lerp(desired.set(x - direction.x * 2, y - .35, z - direction.z * 2), blend);
        else look.lerp(compact.matches ? desired.set(x, y - 2.5, z) : desired.set(x - direction.x * 3, y + .65, z - direction.z * 3), blend);
        host.frameView(position.toArray(), look.toArray(), 0);
      }
    }
    refresh();
  });
  rebuild();
  const state = () => ({ id: "impreza", world, mode, ready, sourceDrop, paused: clock().paused, controls: { ...controls }, loadedModels: modelReady, models: modelTotal,
    player: player()?.position, vehicle: player()?.steering?.vehicle, parkVehicle: isPark(world) ? vehicle : null,
    duel: duel && !foreign ? { standings: api.rules.standings(), rival: api.query({ids:[RIVAL]})[0]?.position, best } : null,
    rally: rally ? { run: api.rules.status(), best } : null,
    oval: world === "oval" ? { run: api.rules.status(), best } : null,
    sourceRings: world === "oval" || isPark(world) ? 0 : source.worlds[world].rings?.length ?? 0,
    sourceOpponents: world === "oval" || isPark(world) ? 0 : source.worlds[world].opponents.length,
    adapters: duel ? ["Web duel", "Rapier handling", "separate timing", "computer driver"] : world === "oval" ? ["Web prototype at half scale", "TVM Impreza", "Rapier handling", "ordered timing arches"] : isPark(world) ? ["Web driving composition", "Rapier handling", "parked exhibits without collision"] : ["Rapier handling", "all roots translated +400Y", "settled default spawn", "Atmel opponent0 separated", "source water hidden", "no historic race or AI"], notice });
  return {
    state,
    advanceTime: milliseconds => {
      if (duel && !foreign && ready && mode === "drive") {
        // Sample the same driving inputs during stepped play as on host frames.
        for (let left = Math.min(milliseconds, 30000); left > 0 && !finished; left -= 100) {
          driveGarageRival(host);
          api.step(Math.min(left, 100) / 1000);
          refresh();
        }
      } else api.step(Math.max(0, milliseconds) / 1000);
      refresh(); return state();
    },
    dispose: () => {
      if (disposed) return;
      release(); setChase(false); disposed = true; link.dispose(); watchWorld(); unsubscribe(); window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp); window.removeEventListener("blur", loseFocus); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("resize", resize);
      host.setOrbitEnabled(previousControls); document.title = previousTitle; document.documentElement.lang = previousLanguage; surface.remove();
      document.body.classList.toggle("gx-impreza-active", previousBodyClass);
    },
  };
}
