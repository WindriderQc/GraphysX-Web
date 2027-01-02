import { buildArchiveWorld, commonSky, ARCHIVE_WORLD_LABELS, MAISON_VIEWS, maisonSourceView, type ArchiveWorldId, type MaisonView } from "./archive-worlds";
import { frameWorld1Station, WORLD1_TVM_ID } from "./archive-world1-scene";
import type { PlatformHost } from "./platform-host";
import { playCubzTrack } from "./archive-world-motion";
import type { CubzRotationSelection } from "./cubz-tva-animation";
import { Vector3 } from "three";
import { applyFlightxPose, FLIGHTX_CHASE, FLIGHTX_START } from "./flightx-revival";
import { earlyChaseFov, earlyChaseOffset, earlyRingEntity, earlyRingIndex, encodeEarlyRingXml, frameBallz2015Early } from "./ballz2015-early-scene";
import { BALLZ2015_LIFT_TEST_DRIVER } from "./ballz2015-slider";
import { RACINX_CHASE, RACINX_SHELL } from "./archive-legacy-ballz-hosts";

/** Views and source interactions use normal scene commands; the panel owns no world state. */
export function mountArchiveWorkbench(container: HTMLElement, host: PlatformHost, id: ArchiveWorldId | "racinx-physics" | "world1", initialView: "visit" | "keep" | "atmel" = "visit"): () => void {
  const worldId = host.api.state()?.world.id;
  const panel = document.createElement("details");
  panel.className = "gx-archive-workbench" + (id === "ballz2015-early" ? " gx-archive-workbench--early" : id === "racinx-physics" ? " gx-archive-workbench--racinx" : "");
  panel.open = innerWidth > 760;
  const summary = document.createElement("summary"); summary.textContent = `${id === "world1" ? "World1 · ascenseur" : id === "racinx-physics" ? "RacinX · banc physique" : ARCHIVE_WORLD_LABELS[id]} · vues et provenance`;
  const controls = document.createElement("div"); controls.className = "gx-archive-controls";
  const note = document.createElement("p"); note.className = "gx-archive-evidence"; note.setAttribute("role", "status");
  const cleanups: (() => void)[] = [];
  let stopBallFollow = () => {};
  const button = (label: string, action: () => void, key: string): HTMLButtonElement => {
    const element = document.createElement("button"); element.type = "button"; element.textContent = label; element.dataset.archiveAction = key;
    element.addEventListener("click", action); controls.append(element); return element;
  };
  const view = (): MaisonView => MAISON_VIEWS.find((candidate) => host.api.query({ ids: [`maison-${candidate}`] })[0]?.visible) ?? "house";
  const commonView = () => {
    const [shell] = host.api.query({ ids: ["common-room-shell"] });
    const [dome] = host.api.query({ ids: ["common-sky"] });
    return !dome?.visible ? "room" : shell?.visible ? "together" : "sky";
  };
  const showCommon = (mode: "room" | "sky" | "together") => {
    const shell = host.api.query({ ids: ["common-room-shell"] })[0];
    const dome = host.api.query({ ids: ["common-sky"] })[0];
    if (!shell) return;
    const sky = mode !== "room", room = mode !== "sky";
    if (shell.visible !== room || Boolean(dome?.visible) !== sky) {
      const result = host.api.transaction([
        { op: "update", id: shell.id, patch: { visible: room } },
        ...(dome ? [{ op: "update" as const, id: dome.id, patch: { visible: sky } }]
          : sky ? [{ op: "spawn" as const, entity: commonSky() }] : []),
      ]);
      if (!result.ok) { note.textContent = result.error ?? "Impossible de changer de vue."; return; }
    }
    sourceCamera();
  };
  const sourceCamera = (): void => {
    stopBallFollow();
    if (id === "maison") { const camera = maisonSourceView(view()); host.frameView(camera.position, camera.target, 0); }
    if (id === "arena") host.frameView([0, 1, -10], [0, 1, 0], 0);
    if (id === "ballz2015-early") frameBallz2015Early(host, "bench");
    if (id === "racinx-physics") {
      const ball = host.world.getEntityObject(RACINX_SHELL);
      if (ball) host.frameView(RACINX_CHASE.initial, ball.getWorldPosition(new Vector3()).toArray(), 0);
    }
    if (id === "common-room") {
      const dome = host.api.query({ ids: ["common-sky"] })[0];
      if (dome?.visible) {
        const [x, y, z] = dome.position;
        if (commonView() === "together") {
          // Look through the opening from just below the rim, where the
          // sky's side panels are visible above the wall instead of only the pole.
          const shell = host.api.query({ ids: ["common-room-shell"] })[0];
          const eye = shell.position[1] + 20.5 * shell.scale[1];
          host.frameView([x, eye, z], [x, eye + .36, z - 1], 0);
        } else host.frameView([x, y, z], [x, y, z - 1], 0);
      } else host.frameView([0, 11, 8], [0, 10, -8], 0);
    }
    if (id === "world1") frameWorld1Station(host, "low");
    if (id === "notes") host.frameView([3, 2, 4], [0.9, -0.5, -0.6], 0);
    if (id === "cubz") host.frameView(host.camera.aspect < 0.8 ? [20, 18, 33] : [12, 10, 17], [0, 3.5, 0], 0);
    if (id === "flightx") host.frameView([-16, 23, 15], [0, 16, host.camera.aspect < 0.8 ? 0 : -6], 0);
  };
  let startView = sourceCamera;
  if (id === "maison") for (const choice of MAISON_VIEWS) button(choice === "house" ? "Maison" : choice === "kitchen" ? "Cuisine" : "Étude de volumes", () => {
    const result = host.api.transaction(MAISON_VIEWS.map((candidate) => ({ op: "update" as const, id: `maison-${candidate}`, patch: { visible: candidate === choice } })));
    if (result.ok) sourceCamera(); else note.textContent = result.error ?? "Impossible de changer de vue.";
  }, choice);
  if (id === "common-room") {
    button("Salle · room.tvm", () => showCommon("room"), "room");
    button("Salle + ciel", () => showCommon("together"), "together");
    button("Ciel · sky.tvm", () => showCommon("sky"), "sky");
  }
  if (id === "world1") {
    button("Départ TVM", sourceCamera, "source-camera");
    if (worldId !== WORLD1_TVM_ID) button("Quai", () => frameWorld1Station(host, "dock"), "dock");
  } else button(["common-room", "notes", "cubz", "flightx", "ballz2015-early"].includes(id) ? "Vue de visite" : "Caméra source", sourceCamera, "source-camera");
  button("Vue d’ensemble", () => {
    stopBallFollow();
    if (id === "maison") {
      if (view() === "kitchen") host.frameView([8, 7, 3], [2, 1, -4], 0);
      else if (view() === "massing") host.frameView([0, 24, 34], [0, 3, 0], 0);
      else host.frameView([17, 12, 22], [-2.8, 2, -0.7], 0);
    } else if (id === "arena") host.frameView([35, 32, 35], [1.4, 0.7, -1.65], 0);
    else if (id === "common-room" && commonView() !== "room") {
      const [x, y, z] = host.api.query({ ids: ["common-sky"] })[0].position;
      host.frameView([x, y, z], [x, y + 1, z - .01], 0);
    }
    else if (id === "common-room") host.frameView([0, 21, 10], [0, 8, -8], 0);
    else if (id === "world1") host.editor?.frameVisibleWorld();
    else if (id === "ballz2015-early") frameBallz2015Early(host);
    else if (id === "racinx-physics") host.editor?.frameVisibleWorld();
    else sourceCamera();
  }, "overview");
  if (id === "ballz2015-early") button("Planètes", () => { stopBallFollow(); frameBallz2015Early(host, "planets"); }, "early-planets");
  if (id === "world1" || id === "common-room") {
    panel.hidden = host.mode !== "editor";
    cleanups.push(host.subscribeFrame(() => {
      if (panel.hidden === (host.mode === "editor")) panel.hidden = host.mode !== "editor";
    }));
  }
  if (id === "ballz2015-early" || id === "racinx-physics") {
    const early = id === "ballz2015-early", ballId = early ? BALLZ2015_LIFT_TEST_DRIVER : RACINX_SHELL;
    const target = new Vector3(), smoothed = new Vector3(), offset = new Vector3(...(early ? earlyChaseOffset : RACINX_CHASE.offset)), eye = new Vector3();
    let following = false;
    let previousFov = host.camera.fov;
    const follow = button("Suivre la bille", () => {
      if (following) { stopBallFollow(); return; }
      const ball = host.world.getEntityObject(ballId);
      if (!ball) return;
      following = true;
      previousFov = host.camera.fov;
      host.camera.fov = early ? earlyChaseFov : RACINX_CHASE.fov;
      host.camera.updateProjectionMatrix();
      host.editor?.showViewport();
      host.api.select([ballId]);
      ball.getWorldPosition(smoothed);
      host.frameView(eye.copy(smoothed).add(offset).toArray(), smoothed.toArray(), 0);
      follow.setAttribute("aria-pressed", "true");
    }, early ? "early-follow" : "racinx-follow");
    follow.setAttribute("aria-pressed", "false");
    stopBallFollow = () => {
      if (following) { host.camera.fov = previousFov; host.camera.updateProjectionMatrix(); }
      following = false; follow.setAttribute("aria-pressed", "false");
    };
    cleanups.push(stopBallFollow);
    panel.addEventListener("toggle", () => { if (!panel.open) stopBallFollow(); });
    panel.hidden = host.mode !== "editor";
    cleanups.push(host.subscribeFrame(delta => {
      const studio = host.mode === "editor";
      if (panel.hidden !== !studio) panel.hidden = !studio;
      if (!studio) { if (following) stopBallFollow(); return; }
      if (!following) return;
      const ball = host.world.getEntityObject(ballId);
      if (!ball) { stopBallFollow(); return; }
      ball.getWorldPosition(target);
      // The source camera follows a translation-only aim mesh. Smooth with elapsed seconds on Web.
      smoothed.lerp(target, 1 - Math.exp(-Math.max(0, delta) * 15));
      host.frameView(eye.copy(smoothed).add(offset).toArray(), smoothed.toArray(), 0);
    }));
  }
  if (id === "ballz2015-early") {
    const capture = button("Marquer un anneau · R", () => {
      const ball = host.world.getEntityObject(BALLZ2015_LIFT_TEST_DRIVER);
      if (!ball) return;
      const index = Math.max(-1, ...host.api.query().map(entity => earlyRingIndex(entity.id) ?? -1)) + 1;
      if (!Number.isSafeInteger(index)) { note.textContent = "Index d’anneau invalide."; return; }
      const ring = earlyRingEntity(index, ball.getWorldPosition(new Vector3()).toArray(), true);
      // A newly spawned entity can only refer to itself once its id is registered.
      const { interactions, ...entity } = ring;
      const result = host.api.rules.get()?.presentation?.sourceId === "ballz2015-early"
        ? host.api.transaction([{ op: "spawn", entity }, { op: "update", id: entity.id!, patch: { interactions } }])
        : host.api.spawn({ ...entity, physics: undefined });
      if (!result.ok) note.textContent = result.error ?? "Impossible d’enregistrer l’anneau.";
    }, "early-capture");
    const recordKey = (event: KeyboardEvent): void => {
      if (event.code !== "KeyR" || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (host.mode !== "editor" || panel.hidden || capture.disabled || event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]")) return;
      event.preventDefault();
      capture.click();
    };
    window.addEventListener("keydown", recordKey);
    cleanups.push(() => window.removeEventListener("keydown", recordKey));
    button("Exporter Anneaux.xml", () => {
      const ordered = host.api.query({ type: "sphere" }).flatMap(entity => {
        const index = earlyRingIndex(entity.id), object = host.world.getEntityObject(entity.id);
        return index === null || !object ? [] : [{ index, position: object.getWorldPosition(new Vector3()).toArray() }];
      }).sort((a,b) => a.index - b.index);
      if (!ordered.length) return;
      const url = URL.createObjectURL(new Blob([encodeEarlyRingXml(ordered.map(row => row.position))], { type: "application/xml" }));
      const link = document.createElement("a"); link.href = url; link.download = "Anneaux.xml"; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }, "early-export");
  }
  if (id === "notes") {
    button("Ajouter une plaque", () => {
      const add = host.api.query({ tag: "note-add" }).find((entity) => entity.visible && entity.interactions.length);
      if (add) host.api.interact(add.id, "add-note");
    }, "add-note");
    button("Recommencer le bloc", () => {
      const result = host.api.create(buildArchiveWorld("notes"));
      if (!result.ok) note.textContent = result.error ?? "Impossible de recommencer.";
    }, "reset-notes");
  }
  if (id === "cubz") {
    const label = document.createElement("label"); label.textContent = "Piste de rotation ";
    const select = document.createElement("select"); select.setAttribute("aria-label", "Piste de rotation CubZ");
    for (let index = 1; index <= 7; index++) { const option = document.createElement("option"); option.value = String(index); option.textContent = String(index); select.append(option); }
    label.append(select); controls.append(label);
    const play = (kind: "rotation" | "open", reverse = false): void => {
      try { playCubzTrack(host.api, kind, Number(select.value) as CubzRotationSelection, reverse); }
      catch (error) { note.textContent = String(error); }
    };
    button("Tourner", () => play("rotation"), "rotate");
    button("Retour de rotation", () => play("rotation", true), "unrotate");
    button("Ouvrir les faces", () => play("open"), "open-panels");
    button("Fermer les faces", () => play("open", true), "close-panels");
  }
  if (id === "flightx") {
    const held = new Set<string>();
    const pilot = (): void => {
      host.api.pilotLive("flight-plane", { roll: held.has("ArrowLeft") ? 1 : held.has("ArrowRight") ? -1 : 0,
        pitch: held.has("ArrowUp") ? 1 : held.has("ArrowDown") ? -1 : 0,
        thrust: held.has("KeyW") ? 1 : held.has("KeyS") ? -1 : 0, airbrake: held.has("Space") });
    };
    const clear = (): void => { held.clear(); pilot(); };
    const resetFlight = (): void => {
      clear();
      host.api.update("flight-plane", { transform: { position: [...FLIGHTX_START], rotationDegrees: [0, 0, 0] } });
    };
    const validKeys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyS", "Space", "KeyR"]);
    const key = (event: KeyboardEvent): void => {
      if (!validKeys.has(event.code)) return;
      const target = event.target as HTMLElement | null;
      if (event.type === "keydown" && (target?.closest("input,textarea,select,[contenteditable=true]") || event.ctrlKey || event.altKey || event.metaKey)) return;
      // A focused control keeps its native Space/arrow interaction; the viewport owns flight keys.
      if (event.type === "keydown" && target?.closest("button,summary") && !event.code.startsWith("Key")) return;
      event.preventDefault();
      if (event.code === "KeyR") { if (event.type === "keydown" && !event.repeat) resetFlight(); return; }
      if (event.type === "keydown") held.add(event.code); else held.delete(event.code);
      pilot();
    };
    const visibility = (): void => { if (document.hidden) clear(); };
    window.addEventListener("keydown", key); window.addEventListener("keyup", key); window.addEventListener("blur", clear); document.addEventListener("visibilitychange", visibility);
    cleanups.push(() => { clear(); window.removeEventListener("keydown", key); window.removeEventListener("keyup", key); window.removeEventListener("blur", clear); document.removeEventListener("visibilitychange", visibility); });
    for (const [text, code] of [["W · avancer", "KeyW"], ["S · reculer", "KeyS"], ["←", "ArrowLeft"], ["→", "ArrowRight"], ["↑", "ArrowUp"], ["↓", "ArrowDown"], ["Espace · piqué", "Space"]]) {
      const control = button(text, () => {}, code); control.style.touchAction = "none";
      control.setAttribute("aria-label", `Maintenir ${text}`);
      control.addEventListener("pointerdown", event => { event.preventDefault(); control.setPointerCapture(event.pointerId); held.add(code); pilot(); });
      const release = (): void => { held.delete(code); pilot(); };
      control.addEventListener("pointerup", release); control.addEventListener("pointercancel", release); control.addEventListener("lostpointercapture", release);
      control.addEventListener("keydown", event => { if (event.code === "Space" || event.code === "Enter") { event.preventDefault(); held.add(code); pilot(); } });
      control.addEventListener("keyup", event => { if (event.code === "Space" || event.code === "Enter") { event.preventDefault(); release(); } });
      control.addEventListener("blur", release);
    }
    button("Redresser sur place", () => host.api.pilotLive("flight-plane", { reset: true }), "reset-attitude");
    button("R · retour au départ", resetFlight, "reset-flight");
    const revealViewport = (): void => { void host.editorReady().then(editor => {
      if (host.mode === "editor" && host.world.getClock().worldId === worldId) editor?.showViewport();
    }); };
    let following: "visit" | "atmel" | null = null;
    const setFollow = (mode: typeof following): void => {
      following = mode;
      follow.setAttribute("aria-pressed", String(mode === "visit"));
      chase.setAttribute("aria-pressed", String(mode === "atmel"));
      if (mode) revealViewport();
    };
    const follow = button("Suivre l’avion", () => setFollow(following === "visit" ? null : "visit"), "follow");
    const chase = button("Poursuite Atmel", () => setFollow(following === "atmel" ? null : "atmel"), "atmel-chase");
    stopBallFollow = () => setFollow(null);
    stopBallFollow();
    button("Pose C++ · Atmel", () => {
      clear(); stopBallFollow(); host.api.pause(true);
      const result = applyFlightxPose(host.api, true);
      if (!result.ok) { note.textContent = result.error ?? "Impossible d’ouvrir la pose source."; return; }
      revealViewport();
      host.frameView(host.camera.aspect < .8 ? [25, 70, 180] : [12, 43, 68], host.camera.aspect < .8 ? [26, 20, 0] : [22, 23, 0], 0);
    }, "native-pose");
    button("Pose C++ · 2011", () => {
      clear(); stopBallFollow(); host.api.pause(true);
      const result = applyFlightxPose(host.api, true, "ballz2011");
      if (!result.ok) { note.textContent = result.error ?? "Impossible d’ouvrir la pose 2011."; return; }
      revealViewport(); host.frameView([-1.8, 16.9, 2.2], [0, 16, 0], 0);
    }, "native-pose-2011");
    button("Pose de vol · piloter", () => {
      clear(); const result = applyFlightxPose(host.api, false);
      if (!result.ok) { note.textContent = result.error ?? "Impossible d’ouvrir la pose de vol."; return; }
      setFollow("visit"); host.api.pause(false);
    }, "flight-pose");
    const viewport = host.renderer.domElement;
    const previousTabIndex = viewport.getAttribute("tabindex");
    cleanups.push(() => {
      if (previousTabIndex === null) viewport.removeAttribute("tabindex");
      else viewport.setAttribute("tabindex", previousTabIndex);
    });
    const flyAtmel = (phase: number): void => {
      clear();
      const result = applyFlightxPose(host.api, true, "atmel", phase);
      if (!result.ok) { note.textContent = result.error ?? "Impossible d’ouvrir le vol Atmel."; return; }
      panel.open = false;
      summary.textContent = "FlightX · W/S · Flèches · R · Commandes";
      host.editor?.selectEntity(null);
      viewport.tabIndex = -1;
      // Studio queues its toolbar focus when it selects the editor experience.
      queueMicrotask(() => {
        if (panel.isConnected && host.mode === "editor" && host.world.getClock().worldId === worldId) {
          viewport.focus({ preventScroll: true });
        }
      });
      setFollow("atmel");
      host.api.pause(false);
    };
    button("Piloter · Atmel", () => flyAtmel(0), "atmel-flight");
    if (initialView === "atmel") startView = () => {
      const phase = Number(new URLSearchParams(location.search).get("atmelPhase"));
      flyAtmel(Number.isFinite(phase) && phase >= 0 && phase <= 1 ? phase : 0);
    };
    const position = new Vector3(), behind = new Vector3(), ahead = new Vector3();
    cleanups.push(host.subscribeFrame(() => {
      if (!following) return;
      const plane = host.world.getEntityObject("flight-plane"); if (!plane) return;
      plane.getWorldPosition(position);
      if (following === "atmel") {
        behind.set(...FLIGHTX_CHASE).multiplyScalar(Math.max(1, .8 / host.camera.aspect));
        ahead.set(0, 0, 0);
      } else {
        behind.set(9, 7, 18);
        ahead.set(0, 0, host.camera.aspect < 0.8 ? 0 : -6);
      }
      behind.applyQuaternion(plane.quaternion).add(position);
      ahead.applyQuaternion(plane.quaternion).add(position);
      host.frameView(behind.toArray(), ahead.toArray(), 0);
    }));
  }
  let disposed = false;
  const refresh = (): void => {
    if (host.api.state()?.world.id !== worldId) { dispose(); return; }
    if (id === "maison") {
      const selected = view();
      for (const element of controls.querySelectorAll<HTMLButtonElement>("button")) if (MAISON_VIEWS.includes(element.dataset.archiveAction as MaisonView)) element.setAttribute("aria-pressed", String(element.dataset.archiveAction === selected));
      note.textContent = selected === "kitchen" ? "76 maillages sources. Photo de référence dans la visite Cuisine. Éclairage adapté."
        : selected === "house" ? "24 maillages sources. La maison et la cuisine gardent leurs propres compositions et caméras."
          : "Étude de volumes adaptée conservée pour comparaison. Les deux vues sources restent disponibles.";
    } else if (id === "arena") note.textContent = "Géométrie OBJ et atlas d’origine. Éclairage adapté ; aucun jeu n’est inventé pour cette scène sans scripts.";
    else if (id === "common-room") {
      const mode = commonView();
      for (const key of ["room", "sky", "together"]) {
        controls.querySelector(`[data-archive-action="${key}"]`)!.setAttribute("aria-pressed", String(key === mode));
      }
      controls.querySelector('[data-archive-action="overview"]')!.textContent = mode === "room" ? "Vue d’ensemble" : "Zénith";
      note.textContent = mode === "together" ? "La salle est ouverte au plafond. Cette vue Web centre le dôme autour des cinq faces."
        : mode === "sky" ? "Six groupes, trois textures DDS. Le dôme est agrandi pour la visite."
        : "Salle et ciel sont deux composants d’origine. La caméra et l’éclairage sont adaptés pour la visite.";
    }
    else if (id === "world1") note.textContent = worldId === WORLD1_TVM_ID
      ? "Les cinq pièces gardent les positions mesurées dans TV3D. Départ TVM cadre le plateau à sa pose d’origine."
      : "Départ dans World1Elevator1.TVM. Quai mesuré sur Level3.TVM. Le trajet et la cadence sont adaptés. Simule pour voir le plateau se déplacer.";
    else if (id === "cubz") note.textContent = "Clés et plages TVA d’origine à 30 images/s. À gauche : rotation de l’ensemble. À droite : étude d’ouverture. Géométrie et pivots adaptés ; menu acteur complet encore incomplet. Retour = même plage lue à l’envers.";
    else if (id === "flightx") note.textContent = "Piloter · Atmel démarre le vol d’origine en vue de poursuite. Les poses C++ et le vol Atmel utilisent 10 unités/s à l’échelle du Studio. La visite avec repères utilise 18 unités/s. Maintiens ↓ et Espace pour accentuer le piqué. R ramène l’avion au départ. La pose 2011 réduit l’avion au dixième.";
    else if (id === "racinx-physics") {
      controls.querySelector<HTMLButtonElement>('[data-archive-action="racinx-follow"]')!.disabled = !host.world.getEntityObject(RACINX_SHELL);
      note.textContent = "RacinX C++ : deux corps de masse 50, 101 enveloppes statiques, gravité et amortissement sources, positions natives. Utilise Simuler pour lâcher les deux corps et observer la piste. Les contacts et la durée sous Rapier sont adaptés.";
    } else if (id === "ballz2015-early") {
      const rows = host.api.query({ type: "sphere" }).filter(entity => earlyRingIndex(entity.id) !== null);
      const ball = Boolean(host.world.getEntityObject(BALLZ2015_LIFT_TEST_DRIVER));
      for (const action of ["early-follow", "early-capture"]) controls.querySelector<HTMLButtonElement>(`[data-archive-action="${action}"]`)!.disabled = !ball;
      controls.querySelector<HTMLButtonElement>('[data-archive-action="early-export"]')!.disabled = rows.length === 0;
      const play = host.api.rules.get()?.presentation?.sourceId === "ballz2015-early";
      note.textContent = `${rows.length} anneaux · brouillon C++ et relevés. ${play ? "Teste le jeu pour piloter la bille ou essayer les contacts. " : ""}Marquer ajoute la position de la bille au XML TV3D.`;
    }
    else {
      const total = host.api.query({ tag: "note-plate" }).filter((entity) => entity.visible).length;
      note.textContent = `${total} / 50 plaques · composition spatiale retrouvée. Aucun éditeur de texte ni sauvegarde native n’est prétendu restauré.`;
      const add = controls.querySelector<HTMLButtonElement>('[data-archive-action="add-note"]'); if (add) add.disabled = total >= 50;
    }
  };
  const style = document.createElement("style");
  style.textContent = `.gx-archive-workbench{position:fixed;z-index:35;top:78px;left:260px;width:min(620px,calc(100vw - 590px));box-sizing:border-box;padding:9px 12px;border:1px solid #9dc6cf66;border-radius:12px;background:#0b1e2ded;color:#e0ebef;font:12px/1.45 var(--gx-font)}.gx-archive-workbench--early,.gx-archive-workbench--racinx{top:170px;width:min(480px,calc(100vw - 590px))}.gx-archive-workbench summary{cursor:pointer;min-height:28px;font-weight:700}.gx-archive-controls{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}.gx-archive-controls button{min-height:38px;border:1px solid #8ebbbf66;border-radius:7px;padding:6px 10px;background:#183746;color:#e0f5f1;font:inherit;cursor:pointer}.gx-archive-controls button[aria-pressed=true]{background:#b0e9d7;color:#143233}.gx-archive-controls button:disabled{opacity:.4}.gx-archive-controls button:focus-visible{outline:2px solid white}.gx-archive-evidence{margin:8px 0 0;color:#b8cbd0}@media(max-width:900px){.gx-archive-controls button{min-height:44px;min-width:44px}.gx-archive-workbench{left:12px;right:12px;top:76px;width:auto;max-height:32dvh;overflow:auto}.gx-archive-workbench--early,.gx-archive-workbench--racinx{top:152px}}`;
  if (id === "world1" || id === "common-room") style.textContent += `
    html[data-gx-studio=simple] .gx-archive-workbench {top:170px}
    @media(max-width:1000px) {
      html[data-gx-studio=simple] .gx-archive-workbench {top:195px;left:228px;width:calc(100vw - 516px)}
    }
    @media(max-width:760px) {
      html[data-gx-studio=simple] .gx-archive-workbench {top:220px;left:12px;width:auto}
      html:has(.gx-studio-simple:not([hidden])[data-pane]:not([data-pane="viewport"])) .gx-archive-workbench {display:none}
    }
    @media(max-width:1000px) and (max-height:540px) {
      html[data-gx-studio=simple] .gx-archive-workbench {top:126px;left:12px;right:12px;width:auto;max-height:calc(100dvh - 200px);overflow:auto}
    }
  `;
  const dispose = (): void => { if (disposed) return; disposed = true; unsubscribe(); cleanups.forEach(cleanup => cleanup()); panel.remove(); style.remove(); };
  const unsubscribe = host.world.subscribeEvents(refresh);
  panel.append(summary, controls, note); container.append(style, panel); refresh(); if (initialView !== "keep") startView();
  return dispose;
}
