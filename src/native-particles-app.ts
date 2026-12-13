import { Box3, Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import { visibleSceneBounds } from "./visible-scene-bounds";
import { nativeParticleTravelBounds, resolveAgentWorldEmitter } from "./agent-world-particles";
import { NATIVE_PARTICLE_LIBRARY as library, NATIVE_PARTICLE_SOURCE, NATIVE_PARTICLE_PREVIOUS_SOURCE, hasReconstructedTexture } from "./agent-world-native-particles";
import { buildNativeParticles, selectNativeParticleCommands, nativePresetGroup, NATIVE_PARTICLE_WORLD } from "./native-particles-scene";
import "./native-particles.css";

export function mountNativeParticles(root: HTMLElement, host: PlatformHost, onHome: () => void, onStudio: () => void) {
  const { api } = host, abort = new AbortController(), initial = host.world.getClock(), previous = { title: document.title, orbit: host.orbitEnabled };
  const requested = new URLSearchParams(location.search).get("effect");
  const textureChoices = new Map<string, boolean>();
  const isMissingTexture = (name: string) => hasReconstructedTexture(name)
    && !library.textures.some(texture => texture.name.toLowerCase() === name.toLowerCase());
  const useReconstruction = (id: string) => textureChoices.get(id)
    ?? Boolean(library.readable.find(p => p.id === id)?.emitters.some(e => isMissingTexture(e.textureFile)));
  let selected = library.readable.find(p => p.id === requested)?.id ?? "firetrail_01", ready = false, foreign = false, creating = false, disposed = false, replay = false, error = "", lastUi = 0, expectedRevision = initial.revision, authored = false, seeking = false;
  let reconstructedTextures = useReconstruction(selected);
  const surface = document.createElement("main"); surface.className = "gx-native-particles";
  const url = (p: string) => import.meta.env.BASE_URL + p.slice(1);
  surface.innerHTML = `<header><button data-fx-home>← Accueil</button><span>Archives / Effets TV3D</span><button data-fx-studio>Ouvrir dans le Studio ↗</button></header><section class="gx-fx-panel"><p class="gx-fx-kicker">LA BIBLIOTHÈQUE RETROUVÉE</p><h1>Explosions, traces et éclats.</h1><p>Les réglages et les images d’origine, dans le moteur actuel. Compare le document de l’éditeur et son export compilé, puis garde tes effets dans le Studio.</p><label>Préréglage<select data-fx-preset aria-label="Préréglage TV3D"><optgroup label="Documents de l’éditeur · TVPJ">${library.readable.filter(p => p.availability === "readable-compiled" || p.availability === "readable-source-only").map(p => `<option value="${p.id}">${p.label}</option>`).join("")}</optgroup><optgroup label="Exports compilés · TVP décodés">${library.readable.filter(p => p.availability === "decoded-compiled").map(p => `<option value="${p.id}">${p.label}</option>`).join("")}</optgroup><optgroup label="Étude retrouvée · Émetteur animé">${library.readable.filter(p => p.availability === "emitter-keyframes-source").map(p => `<option value="${p.id}">${p.label}</option>`).join("")}</optgroup></select></label><p data-fx-summary></p><section data-fx-animation class="gx-fx-animation" hidden><p>Du vert au rouge, des particules qui ralentissent. Les nouvelles particules suivent les clés de l’émetteur; celles déjà émises gardent leur trajectoire et leur couleur.</p><label>Explorer l’animation<input data-fx-seek type="range" min="0" max="1" step="0.05" value="0"></label><p><span data-fx-birth-color class="gx-fx-swatch" aria-label="Couleur des nouvelles particules"></span><span data-fx-animation-state></span></p></section><section data-fx-texture-panel class="gx-fx-texture-panel" hidden><label class="gx-fx-check"><input data-fx-reconstructed type="checkbox"> Afficher la reconstruction</label><p data-fx-texture-note></p></section><div class="gx-fx-actions"><button data-fx-play>Pause</button><button data-fx-restart>Rejouer</button><button data-fx-step>+ 0,1 seconde</button><button data-fx-frame>Cadrer l’effet</button></div><label class="gx-fx-check"><input data-fx-replay type="checkbox"> Rejouer automatiquement les effets uniques</label><p data-fx-clock role="status"></p><p data-fx-notice role="status">Chargement des références…</p><details><summary>Paramètres et différences de versions</summary><p>Les variantes TVPJ et TVP restent distinctes : certains exports compilés ont d’autres couleurs, textures ou gravités. Les alias sont identifiés par empreinte.</p><pre data-fx-source></pre></details><details><summary>Les images retrouvées</summary><h3>Sources retrouvées</h3><div class="gx-fx-images gx-fx-source-images">${library.textures.map(t => `<figure><img loading="lazy" alt="${t.name}" src="${url(t.url)}"><figcaption>${t.name}</figcaption></figure>`).join("")}</div><h3>Reconstructions actuelles</h3><p>Trois variantes procédurales restent disponibles pour les sauvegardes et la comparaison.</p><div class="gx-fx-images gx-fx-reconstructed-images">${library.reconstructedTextures.map(t => `<figure><img loading="lazy" alt="${t.label}" src="${url(t.url)}"><figcaption>${t.sourceTextureFile} · ${t.label}</figcaption></figure>`).join("")}</div></details><details><summary>Fidélité et sauvegarde</summary><p>Les paramètres TVPJ et les champs TVP décodés restent conservés. Les trajectoires, le générateur aléatoire et certains mélanges utilisent des adaptations actuelles. La limite de 600 particules par émetteur reste active; les capacités d’origine sont indiquées.</p><p>Une croix magenta indique une texture non retrouvée en mode source. Les trois reconstructions sont nommées séparément et leur choix reste enregistré dans le préréglage du Studio. Les données complémentaires TVP et l’attracteur compilé sont conservés, avec leurs limites de lecture. Aucun fichier opaque n’est exécuté.</p><p>Le Studio conserve les ${library.counts.readable} variantes, leurs réglages, les objets masqués et tes modifications. Les particules reprennent au début de leur simulation lors d’une réouverture : clique Simuler pour les rejouer. Les variantes actuelles restent disponibles dans les choix d’émetteurs du Studio.</p><p>L’étude utilise une interpolation actuelle des clés d’émetteur, leur dernière clé comme durée de boucle et un débit maximal borné pour l’intervalle zéro. La fidélité au solveur TV3D reste distincte.</p><a href="${url(NATIVE_PARTICLE_SOURCE)}" target="_blank" rel="noopener">Sources, empreintes et adaptations actuelles</a><br><a data-fx-previous-source href="${url(NATIVE_PARTICLE_PREVIOUS_SOURCE)}" target="_blank" rel="noopener">Références publiées précédemment · inchangées</a></details></section>`;
  root.append(surface); document.title = "Effets TV3D · GraphysX";
  const el = <T extends HTMLElement = HTMLElement>(s: string) => surface.querySelector<T>(s)!;
  const owned = () => ready && !foreign && !disposed && host.world.getClock().worldId === NATIVE_PARTICLE_WORLD;
  const markEdits = () => { if (owned() && host.world.getClock().revision !== expectedRevision) authored = true; };
  const preset = () => library.readable.find(p => p.id === selected)!;
  const previewLead = () => preset().emitters.some(e => e.emitterKeyframes.length) ? .25 : preset().emitters.some(e => e.looping) ? 1.25 : .35;
  const render = () => {
    const p = preset(), entities = api.query({ tag: `preset:${selected}` }).filter(e => e.type === "emitter"), live = entities.reduce((n, e) => n + (e.emitter?.liveParticles ?? 0), 0), emitted = entities.reduce((n, e) => n + (e.emitter?.emittedParticles ?? 0), 0);
    el<HTMLSelectElement>("[data-fx-preset]").value = selected;
    const animation = entities.find(e => e.emitter?.animation)?.emitter?.animation, textureAlternatives = p.emitters.filter(e => hasReconstructedTexture(e.textureFile));
    const hasUnresolvedTexture = textureAlternatives.some(e => isMissingTexture(e.textureFile));
    el("[data-fx-animation]").hidden = !animation;
    if (animation) {
      const seek = el<HTMLInputElement>("[data-fx-seek]"); seek.max = String(animation.periodSeconds); if (!seeking) seek.value = String(animation.phaseSeconds);
      el("[data-fx-animation-state]").textContent = `${animation.phaseSeconds.toFixed(2)} / ${animation.periodSeconds.toFixed(2)} s · puissance ${animation.power.toFixed(0)} · intervalle source ${animation.generationSpeedMilliseconds.toFixed(0)} ms`;
      el("[data-fx-birth-color]").style.backgroundColor = `rgb(${animation.color.slice(0, 3).map(v => Math.round(v * 255)).join(",")})`;
    }
    el("[data-fx-texture-panel]").hidden = textureAlternatives.length === 0;
    el<HTMLInputElement>("[data-fx-reconstructed]").checked = reconstructedTextures;
    el("[data-fx-texture-note]").textContent = reconstructedTextures
      ? "Reconstruction procédurale. Le Studio conserve ce choix."
      : hasUnresolvedTexture
        ? "La croix magenta signale la texture d’origine encore recherchée."
        : "Texture retrouvée dans le SDK TV3D, édition Particle Editor.";
    el("[data-fx-summary]").textContent = `${p.emitters.length} émetteur${p.emitters.length > 1 ? "s" : ""} · ${p.emitters.every(e => !e.looping) ? "effet unique" : "boucle native"} · ${p.availability === "decoded-compiled" ? "export TVP décodé" : "document TVPJ"}`;
    el("[data-fx-clock]").textContent = `${host.world.getClock().elapsedSeconds.toFixed(1)} s · ${live} particules actives · ${emitted} émises`;
    el("[data-fx-play]").textContent = host.world.getClock().paused ? "Animer" : "Pause";
    el("[data-fx-notice]").textContent = foreign ? "Une autre scène est active. Tu peux la conserver dans le Studio." : error || (ready ? "La simulation et les paramètres restent modifiables dans le Studio." : "Chargement des références…");
    for (const control of surface.querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>("button,select,input")) if (!control.matches("[data-fx-home],[data-fx-studio]")) control.disabled = !owned();
    el("[data-fx-source]").textContent = JSON.stringify({ fichier: p.source.path, sha256: p.source.sha256, capacitesSource: p.emitters.map(e => e.maxParticles), capacitesActuelles: entities.map(e => e.emitter?.maxParticles), textures: p.emitters.map(e => e.textureFile), parametres: p.emitters, attracteurs: p.attractors, ...("unresolvedAttractors" in p ? { attracteursCompilesNonInterpretes: p.unresolvedAttractors } : {}) }, null, 2);
  };
  const frame = () => {
    if (!owned()) return;
    const object = host.world.getEntityObject(nativePresetGroup(selected)), bounds = object ? visibleSceneBounds([object]) : new Box3();
    for (const e of api.query({ tag: `preset:${selected}` }).filter(e => e.type === "emitter" && e.emitter)) {
      const emitter = host.world.getEntityObject(e.id);
      if (emitter) { emitter.updateWorldMatrix(true, false); bounds.union(nativeParticleTravelBounds(resolveAgentWorldEmitter(e.emitter!)).applyMatrix4(emitter.matrixWorld)); }
    }
    if (bounds.isEmpty()) bounds.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    const panel = el(".gx-fx-panel").getBoundingClientRect(), header = el("header").getBoundingClientRect(), compact = innerWidth <= 740;
    const safe = compact ? { x: innerWidth / 2, y: (header.bottom + panel.top) / 2, w: innerWidth - 30, h: Math.max(90, panel.top - header.bottom - 20) } : { x: (panel.right + innerWidth) / 2, y: (header.bottom + innerHeight) / 2, w: innerWidth - panel.right - 36, h: innerHeight - header.bottom - 32 };
    const center = bounds.getCenter(new Vector3()), half = bounds.getSize(new Vector3()).multiplyScalar(.5).max(new Vector3(.02, .02, .02)), direction = new Vector3(.5, .3, 1).normalize(), right = new Vector3(direction.z, 0, -direction.x).normalize(), up = new Vector3().crossVectors(direction, right).normalize(), extent = (a: Vector3) => Math.abs(a.x) * half.x + Math.abs(a.y) * half.y + Math.abs(a.z) * half.z;
    const tangent = Math.tan(host.camera.fov * Math.PI / 360), distance = Math.max(1, extent(right) / (tangent * host.camera.aspect * safe.w / innerWidth), extent(up) / (tangent * safe.h / innerHeight)) * 1.2 + extent(direction);
    const target = center.addScaledVector(right, -(safe.x / innerWidth * 2 - 1) * distance * tangent * host.camera.aspect).addScaledVector(up, -(1 - safe.y / innerHeight * 2) * distance * tangent);
    host.setOrbitEnabled(true); host.frameView(target.clone().addScaledVector(direction, distance).toArray() as [number, number, number], target.toArray() as [number, number, number], 0);
  };
  const restart = (refit = true) => {
    if (!owned()) return; markEdits(); const doc = api.exportDocument()!; creating = true;
    try { const result = api.create(doc); if (!result.ok) throw Error(result.error); } catch (cause) { error = String(cause); } finally { creating = false; }
    expectedRevision = host.world.getClock().revision; api.pause(true); api.step(previewLead()); api.pause(false); if (refit) frame(); render();
  };
  const choose = (id: string) => {
    if (!owned()) return; markEdits();
    if (authored) { error = "Ouvre la scène dans le Studio pour conserver tes modifications avant de changer de préréglage."; render(); return; }
    const next = useReconstruction(id);
    const result = api.transaction(selectNativeParticleCommands(id, next)); if (!result.ok) { error = result.error ?? "Changement impossible"; render(); return; }
    selected = id; reconstructedTextures = next; expectedRevision = host.world.getClock().revision; restart();
  };
  el("[data-fx-home]").onclick = onHome; el("[data-fx-studio]").onclick = onStudio; el("[data-fx-restart]").onclick = () => restart(); el("[data-fx-frame]").onclick = frame;
  el<HTMLSelectElement>("[data-fx-preset]").onchange = e => choose((e.target as HTMLSelectElement).value);
  el("[data-fx-play]").onclick = () => { if (owned()) { api.pause(!host.world.getClock().paused); render(); } };
  el("[data-fx-step]").onclick = () => { if (owned()) { api.pause(true); api.step(.1); render(); } };
  el<HTMLInputElement>("[data-fx-replay]").onchange = e => { replay = (e.target as HTMLInputElement).checked; };
  el<HTMLInputElement>("[data-fx-reconstructed]").onchange = e => {
    if (!owned() || !preset().emitters.some(e => hasReconstructedTexture(e.textureFile))) return; markEdits();
    if (authored) { error = "Ouvre la scène dans le Studio pour conserver tes modifications avant de changer d’image."; render(); return; }
    const next = (e.target as HTMLInputElement).checked, result = api.transaction(selectNativeParticleCommands(selected, next));
    if (!result.ok) { error = result.error ?? "Changement impossible"; render(); return; }
    textureChoices.set(selected, next);
    reconstructedTextures = next; expectedRevision = host.world.getClock().revision; restart();
  };
  const seek = el<HTMLInputElement>("[data-fx-seek]");
  seek.oninput = () => { if (owned() && preset().emitters.some(e => e.emitterKeyframes.length)) { seeking = true; api.pause(true); } };
  seek.onblur = () => { seeking = false; if (owned()) render(); };
  seek.onchange = () => {
    seeking = false; if (!owned() || !preset().emitters.some(e => e.emitterKeyframes.length)) return; const time = Number(seek.value), duration = preset().emitters[0].emitterAnimationDurationSeconds;
    if (!Number.isFinite(time) || time < 0 || time > duration) return; markEdits(); const doc = api.exportDocument()!; creating = true;
    try { const result = api.create(doc); if (!result.ok) throw Error(result.error); } catch (cause) { error = String(cause); } finally { creating = false; }
    expectedRevision = host.world.getClock().revision; api.pause(true); if (time > 0) api.step(time); frame(); render();
  };
  const frames = host.subscribeFrame(() => {
    if (!owned()) return; markEdits();
    if (performance.now() - lastUi < 100) return; lastUi = performance.now();
    if (!authored && !host.world.getClock().paused && preset().emitters.every(e => !e.looping) && api.query({ tag: `preset:${selected}` }).filter(e => e.type === "emitter").every(e => e.emitter?.completed)) { if (replay) restart(false); else api.pause(true); }
    render();
  });
  const unsubscribe = host.world.subscribeEvents(e => { if (e.type === "world.loaded" && !creating && e.data.reason === "replace") { foreign = true; render(); } });
  window.addEventListener("resize", frame);
  void fetch(url(NATIVE_PARTICLE_SOURCE), { signal: abort.signal }).then(async response => { if (!response.ok) throw Error(`Références HTTP ${response.status}`); const source = await response.json() as { schema: string }; if (source.schema !== "graphysx.native-particles/v2") throw Error("Références d’effets invalides"); }).then(() => {
    if (disposed || foreign) return; const current = host.world.getClock(); if (current.worldId !== initial.worldId || current.revision !== initial.revision) { foreign = true; render(); return; }
    creating = true; try { const result = api.create(buildNativeParticles(selected, reconstructedTextures)); if (!result.ok) throw Error(result.error); } finally { creating = false; }
    ready = true; expectedRevision = host.world.getClock().revision; host.setMode("scene"); host.applyEnvironment(); api.pause(true); api.step(previewLead()); api.pause(false); frame(); render();
  }).catch(cause => { if (!disposed && !foreign) { error = cause instanceof Error ? cause.message : String(cause); render(); } });
  render();
  return { state: () => ({ id: "native-particles", ready: owned(), phase: foreign ? "foreign" : error ? "notice" : ready ? "playing" : "loading", notice: error, selected, replay, reconstructedTextures, coordinateSystem: "Y up; source Z reflected; source units under a 0.1 presentation scale", counts: library.counts, emitters: owned() ? api.query({ tag: `preset:${selected}` }).filter(e => e.type === "emitter") : [] }), advanceTime: (ms: number) => { if (!Number.isFinite(ms) || ms < 0) throw Error("Non-negative milliseconds required"); if (owned()) { api.step(Math.min(30, ms / 1000)); render(); } }, dispose: () => { if (disposed) return; const restore = owned(); disposed = true; abort.abort(); frames(); unsubscribe(); window.removeEventListener("resize", frame); if (restore) host.setOrbitEnabled(previous.orbit); surface.remove(); document.title = previous.title; } };
}
