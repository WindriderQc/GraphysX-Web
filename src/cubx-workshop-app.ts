import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";
import { sampleKeyframeTrack } from "./agent-world-motion";
import { loadCubxAtmelSource } from "./cubx-atmel-scene";
import { WORKSHOP_ID, RIG, LINE, TAKE_TRACK, actorEntities, buildWorkshop, cubxLettering, cubxTakes, hasAttachment, replacePart, workshopCopy } from "./cubx-workshop-scene";
import "./cubz-menu.css";
import "./cubx-workshop.css";

export async function mountCubxWorkshop(root: HTMLElement, host: PlatformHost, onExit: () => void, onStudio: () => void, canOpen: () => boolean) {
  const { api, world } = host, initial = world.getClock();
  const takes = cubxTakes(await loadCubxAtmelSource());
  if (!canOpen() || world.getClock().revision !== initial.revision || world.getClock().worldId !== initial.worldId) {
    throw new DOMException("World changed while loading CubX", "AbortError");
  }
  let take = takes.find(t => t.name === "CubXOpen.tva")!;
  const created = api.create(buildWorkshop(take, cubxLettering("CUBX", "#ffba73", 1)));
  if (!created.ok) throw Error(created.error);
  api.pause(true); host.applyEnvironment();
  const surface = document.createElement("main");
  surface.className = "gx-cubz gx-tva";
  const previous = document.title, lang = document.documentElement.lang;
  document.title = "CubX · Atelier 3D · GraphysX"; document.documentElement.lang = "fr";
  surface.innerHTML = `
    <header class="gx-cubz-header"><button data-tva-home>← Accueil</button><span>Archives <i>/</i> CubX</span><button data-tva-frame>Recentrer</button></header>
    <section class="gx-cubz-card" aria-label="Atelier CubX">
      <div class="gx-cubz-kicker">CUBX <span>16 ANIMATIONS TVA</span></div>
      <h1>Atelier 3D</h1>
      <label>Animation<select data-tva-take></select></label>
      <p data-tva-source></p>
      <div class="gx-tva-timeline"><button data-tva-play>Lire</button>
        <input type="range" data-tva-time min="0" step="1" value="0" aria-label="Image de l’animation">
        <output data-tva-counter></output>
      </div>
      <div class="gx-tva-row"><button data-tva-prev>− 1 image</button><button data-tva-next>+ 1 image</button></div>
      <form data-tva-form>
        <label>Texte 3D<input type="text" data-tva-text maxlength="50" autocomplete="off" value="CUBX"></label>
        <div class="gx-tva-style">
          <input type="color" data-tva-color aria-label="Couleur du texte" value="#ffba73">
          <input type="range" data-tva-size min="0.5" max="2" step="0.1" value="1" aria-label="Taille du texte">
          <button type="submit">Appliquer</button>
        </div>
        <label class="gx-tva-native"><input type="checkbox" data-tva-native> Pivots et pas d’origine</label>
        <p>Les lettres A à Z, les chiffres et le point sont disponibles. Tout autre caractère laisse un espace.</p>
      </form>
      <div class="gx-tva-send">Ouvrir dans le Studio</div>
      <div class="gx-tva-row"><button data-tva-loop>Animation ↗</button><button data-tva-still>Pose fixe ↗</button></div>
      <button data-tva-type>Texte seul ↗</button>
      <p data-tva-notice role="status"></p>
    </section>`;
  root.append(surface);
  const find = <T extends HTMLElement>(selector: string) => surface.querySelector<T>(selector)!;
  const picker = find<HTMLSelectElement>("[data-tva-take]"), slider = find<HTMLInputElement>("[data-tva-time]");
  const text = find<HTMLInputElement>("[data-tva-text]"), color = find<HTMLInputElement>("[data-tva-color]"), size = find<HTMLInputElement>("[data-tva-size]");
  const native = find<HTMLInputElement>("[data-tva-native]");
  const notice = find("[data-tva-notice]"), play = find("[data-tva-play]");
  for (const study of [false,true]) {
    const group = document.createElement("optgroup");
    group.label = study ? "Études d’origine" : "Menu Atmel";
    for (const item of takes.filter(t => t.study === study)) group.append(new Option(item.name.slice(0,-4), item.name));
    picker.append(group);
  }

  let disposed = false, foreign = false, transferring = false;
  const owned = () => !disposed && !foreign && world.getClock().worldId === WORKSHOP_ID;
  const camera = () => {
    if (!owned()) return;
    const card = find(".gx-cubz-card").getBoundingClientRect();
    const stacked = card.left < innerWidth * .15;
    const top = find(".gx-cubz-header").getBoundingClientRect().bottom + 10;
    const w = Math.max(80, (stacked ? innerWidth : card.left) - 24);
    const h = Math.max(75, (stacked ? card.top : innerHeight) - top - 12);
    const direction = new Vector3(.27,.16,1).normalize();
    const right = new Vector3(direction.z,0,-direction.x).normalize(), up = new Vector3().crossVectors(direction,right);
    const width = (native.checked ? 13 : Math.min(7.15, text.value.length * 1.06)) * Number(size.value);
    const units = Math.max(8.8 / h, Math.max(7,width + 1.4) / w);
    const distance = units * innerHeight / (2 * Math.tan(host.camera.fov * Math.PI / 360)) + 1.6;
    const step = 2 * distance * Math.tan(host.camera.fov * Math.PI / 360) / innerHeight;
    const target = new Vector3(0,-.6,0).addScaledVector(right,(innerWidth/2 - w/2 - 12) * step)
      .addScaledVector(up,(top + h/2 - innerHeight/2) * step);
    host.frameView(target.clone().addScaledVector(direction,distance).toArray(),target.toArray(),0);
  };
  // The shared clock drives normal playback. Seeking samples only the TVA channels,
  // including exact frame zero, without adding a command for each slider movement.
  const seek = (frame: number) => {
    if (!owned()) return;
    api.pause(true);
    const seconds = Math.max(0,Math.min(frame,take.frames)) / take.fps;
    world.hostRestoreClock(seconds);
    for (const entity of api.exportDocument()!.entities) {
      const track = entity.behaviors?.find(b => b.id === TAKE_TRACK);
      if (track?.type !== "keyframes") continue;
      const object = world.getEntityObject(entity.id!);
      if (object && entity.id?.startsWith("cubx-joint-")) sampleKeyframeTrack(track,seconds,object.position,object.quaternion,object);
    }
  };
  const frameNumber = () => Math.min(take.frames,Math.round(world.getElapsedSeconds()*take.fps));
  const describe = () => {
    picker.value = take.name;
    slider.max = String(take.frames);
    find("[data-tva-source]").textContent = (take.study ? "Étude sans commande retrouvée" : "Animation du menu Atmel") +
      " · " + take.actor.meshes.length + " pièces · " + take.fps + " i/s";
  };
  const draw = () => {
    if (!owned()) return;
    if (!world.getClock().paused && world.getElapsedSeconds() >= take.frames / take.fps) api.pause(true);
    const n = frameNumber(), counter = find("[data-tva-counter]");
    const action = !world.getClock().paused ? "Pause" : n === take.frames ? "Rejouer" : "Lire";
    if (play.textContent !== action) play.textContent = action;
    if (slider.valueAsNumber !== n) slider.valueAsNumber = n;
    if (counter.textContent !== n + " / " + take.frames) counter.textContent = n + " / " + take.frames;
  };
  const mayReplace = (part: typeof RIG | typeof LINE) => {
    if (!hasAttachment(api.exportDocument()!, part)) return true;
    notice.textContent = "Un objet ajouté est attaché à ce groupe. Déplace-le dans le Studio avant de remplacer le groupe.";
    return false;
  };
  picker.onchange = () => {
    if (!owned()) return;
    if (!mayReplace(RIG)) { picker.value = take.name; return; }
    const next = takes.find(t => t.name === picker.value)!;
    const result = api.transaction(replacePart(RIG,actorEntities(next)));
    if (!result.ok) { notice.textContent = result.error!; picker.value = take.name; return; }
    take = next; describe(); seek(0); camera(); draw();
  };
  slider.oninput = () => { seek(slider.valueAsNumber); draw(); };
  find("[data-tva-prev]").onclick = () => { seek(frameNumber()-1); draw(); };
  find("[data-tva-next]").onclick = () => { seek(frameNumber()+1); draw(); };
  play.onclick = () => {
    if (!owned()) return;
    if (frameNumber() === take.frames) seek(0);
    api.pause(!world.getClock().paused); draw();
  };
  const letters = () => cubxLettering(text.value,color.value,Number(size.value),native.checked);
  let applied = JSON.stringify([text.value,color.value,size.value,native.checked]);
  const applyText = () => {
    if (!owned()) return false;
    const key = JSON.stringify([text.value,color.value,size.value,native.checked]);
    if (key === applied) return true;
    if (!mayReplace(LINE)) return false;
    const result = api.transaction(replacePart(LINE,letters()));
    if (result.ok) { applied = key; camera(); }
    notice.textContent = result.ok ? "" : result.error!;
    return result.ok;
  };
  find("form").onsubmit = event => { event.preventDefault(); applyText(); };
  const studio = (mode: "loop" | "still" | "text") => {
    if (foreign) { onStudio(); return; }
    if (!applyText()) return;
    if (mode === "text" && !mayReplace(RIG)) return;
    if (mode === "text" && letters().length === 1) { notice.textContent = "Ajoute au moins un caractère disponible."; return; }
    api.pause(true);
    const copy = workshopCopy(api.exportDocument()!,world.getElapsedSeconds(),mode === "loop");
    if (mode === "text") {
      copy.entities = copy.entities.filter(e => e.id !== RIG && !/^cubx-(joint|piece)-\d+$/.test(e.id!));
      copy.label = "CubX · " + text.value;
      copy.id = "archive-cubx-lettering";
      copy.entities.find(e => e.id === LINE)!.transform!.position = [0,0,0];
    }
    transferring = true;
    const result = api.create(copy);
    transferring = false;
    if (!result.ok) { notice.textContent = result.error!; return; }
    api.pause(true); onStudio();
  };
  find("[data-tva-loop]").onclick = () => studio("loop");
  find("[data-tva-still]").onclick = () => studio("still");
  find("[data-tva-type]").onclick = () => studio("text");
  find("[data-tva-home]").onclick = () => foreign ? onStudio() : onExit();
  find("[data-tva-frame]").onclick = camera;
  const events = world.subscribeEvents(event => {
    if (event.type !== "world.loaded" || transferring || disposed) return;
    if (event.data.reason === "replace" || !owned()) {
      foreign = true;
      notice.textContent = "Une autre scène est ouverte. Continue dans le Studio.";
      surface.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>("input,select,button").forEach(el => { el.disabled = !el.hasAttribute("data-tva-home"); });
      find("[data-tva-home]").textContent = "Studio ↗";
      return;
    }
    const scene = api.exportDocument()!;
    take = takes.find(t => t.name === scene.entities.find(e => e.id === RIG)?.label) ?? take;
    const line = scene.entities.find(e => e.id === LINE);
    if (line) {
      text.value = line.tags?.includes("cubx-empty") ? "" : line.label ?? "";
      size.value = line.tags?.find(t => t.startsWith("size:"))?.slice(5) ?? "1";
      color.value = line.tags?.find(t => t.startsWith("color:"))?.slice(6) ?? "#ffba73";
      native.checked = line.tags?.includes("cubx-native") ?? false;
      applied = JSON.stringify([text.value,color.value,size.value,native.checked]);
    }
    describe();
  });
  describe(); seek(0); camera(); draw();
  window.addEventListener("resize",camera);
  const unsubscribe = host.subscribeFrame(draw);
  return {
    state: () => ({ application: "cubx-workshop", ready: owned() && api.query({tag:"cubx-glyph"}).every(e => e.asset?.status === "ready"),
      take: take.name, frame: frameNumber(), paused: world.getClock().paused, foreign }),
    advanceTime(ms: number) { if (owned() && !world.getClock().paused && Number.isFinite(ms) && ms > 0) api.step(Math.min(ms/1000,30)); draw(); },
    dispose() { disposed = true; events(); unsubscribe(); window.removeEventListener("resize",camera); surface.remove(); document.title = previous; document.documentElement.lang = lang; },
  };
}
