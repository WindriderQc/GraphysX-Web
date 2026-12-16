import { AudioContext, Vector3 } from "three";
import type { AgentWorldDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import { BALLZ2015_AIM, BALLZ2015_ARENA, BALLZ2015_BALL, BALLZ2015_BURST } from "./ballz2015-course";
import { BALLZ2015_FALL_Y, BALLZ2015_HOST_ASSET_TAG } from "./ballz2015-host-scene";
import { mountBallz2015HostPreview } from "./ballz2015-host-explorer";
import { ballz2015Records, type Ballz2015Record } from "./ballz2015-records";
import type { PlatformHost } from "./platform-host";
import courseStyles from "./ballz2015-course.css?inline";

type CourseActions = {
  replace(definition: AgentWorldDefinition): boolean;
  showInspector(visible: boolean): void;
  onStudio(): void;
};
type CoursePhase = "loading" | "preview" | "playing" | "results";
const timeLabel = (seconds: number) => `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`;

export function mountBallz2015Course(surface: HTMLElement, host: PlatformHost, actions: CourseActions) {
  const { api } = host;
  let template: AgentWorldDefinition | null = null;
  let inspector: AgentWorldDefinition | null = null;
  let phase: CoursePhase | null = null;
  let exploreOnLoad = false;
  let picked = 0;
  let recordTime: number | null = null;
  let dialogRequest = 0;
  let unbindPresentation: (() => void) | null = null;

  const toolbar = document.createElement("div");
  toolbar.className = "gx-ballz2015-toolbar";
  toolbar.hidden = true;
  toolbar.innerHTML = `<p data-course-status role="status"></p><button type="button" data-course-back>← Tracés</button>`;
  const dialog = document.createElement("dialog");
  dialog.className = "gx-ballz2015-records";
  dialog.setAttribute("aria-labelledby", "ballz2015-records-title");
  dialog.innerHTML = `
    <h2 id="ballz2015-records-title">Records BallZ2015</h2>
    <p data-course-time hidden></p>
    <ol data-course-records></ol>
    <p data-course-record-status role="status"></p>
    <form data-course-save hidden>
      <label>Ton nom<input name="player" maxlength="32" required autocomplete="nickname"></label>
      <button type="submit">Enregistrer le temps</button>
    </form>
    <div class="gx-ballz2015-record-actions">
      <button type="button" data-course-restart hidden>Rejouer</button>
      <button type="button" data-course-studio hidden>Ouvrir dans le Studio ↗</button>
      <button type="button" data-course-close>Retour aux tracés</button>
    </div>`;
  const style = document.createElement("style");
  style.textContent = courseStyles;
  surface.append(style, toolbar, dialog);
  const status = toolbar.querySelector<HTMLElement>("[data-course-status]")!;
  const form = dialog.querySelector<HTMLFormElement>("form")!;
  const player = form.querySelector<HTMLInputElement>("input")!;
  const submit = form.querySelector<HTMLButtonElement>("button")!;
  const list = dialog.querySelector<HTMLOListElement>("ol")!;
  const notice = dialog.querySelector<HTMLElement>("[data-course-record-status]")!;
  const summary = dialog.querySelector<HTMLElement>("[data-course-time]")!;
  const restart = dialog.querySelector<HTMLButtonElement>("[data-course-restart]")!;
  const studio = dialog.querySelector<HTMLButtonElement>("[data-course-studio]")!;

  const renderRecords = (records: Ballz2015Record[]) => {
    list.replaceChildren(...records.map(({ name, seconds }) => {
      const row = document.createElement("li");
      const time = document.createElement("span");
      time.textContent = timeLabel(seconds);
      row.append(name, time);
      return row;
    }));
  };
  const closeRecords = () => { dialogRequest++; recordTime = null; dialog.close(); };
  const showRecords = (finish?: { elapsedSeconds: number; desynced: boolean }) => {
    const request = ++dialogRequest;
    const seconds = finish ? Math.floor(finish.elapsedSeconds + 1e-7) : null;
    recordTime = finish?.desynced ? null : seconds;
    summary.hidden = !finish;
    summary.textContent = seconds !== null ? `Deux anneaux ramassés en ${timeLabel(seconds)}.` : "";
    form.hidden = recordTime === null;
    player.value = "";
    submit.disabled = false;
    restart.hidden = studio.hidden = !finish;
    renderRecords([]);
    notice.textContent = "Lecture des records…";
    if (!dialog.open) dialog.showModal();
    void ballz2015Records().then(({ records }) => {
      if (request !== dialogRequest) return;
      renderRecords(records);
      notice.textContent = finish?.desynced ? "Temps sans validation. La fiche reste consultable."
        : records.length ? "" : "Aucun temps enregistré.";
    }).catch(() => {
      if (request === dialogRequest) notice.textContent = "Le navigateur ne donne pas accès aux records.";
    });
  };
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (recordTime === null || submit.disabled) return;
    const name = player.value.trim();
    if (!name) { player.focus(); notice.textContent = "Entre un nom."; return; }
    const request = ++dialogRequest;
    submit.disabled = true;
    notice.textContent = "Enregistrement…";
    void ballz2015Records({ name, seconds: recordTime }).then(({ records, placed }) => {
      if (request !== dialogRequest) return;
      renderRecords(records);
      form.hidden = true;
      notice.textContent = placed ? "Temps enregistré." : "Les quatre temps classés sont plus rapides ou égaux.";
      restart.focus();
    }).catch(() => {
      if (request !== dialogRequest) return;
      submit.disabled = false;
      notice.textContent = "L’enregistrement a échoué. Tu peux réessayer.";
    });
  });

  const abandon = () => {
    unbindPresentation?.();
    unbindPresentation = null;
    phase = null;
    inspector = template = null;
    closeRecords();
    preview.hide();
    toolbar.hidden = true;
    actions.showInspector(true);
  };
  const leave = () => {
    if (!inspector || !actions.replace(inspector)) return;
    host.setMode("scene");
    api.pause(true);
    host.applyEnvironment();
    abandon();
  };
  const begin = (definition: AgentWorldDefinition, explore = false) => {
    if (!actions.replace(definition)) return;
    if (!unbindPresentation) {
      const removeRestart = host.bindPresentationRestart(replay);
      const removeStudio = host.bindPresentationStudio(openStudio);
      unbindPresentation = () => { removeRestart(); removeStudio(); };
    }
    closeRecords();
    template = definition;
    phase = "loading";
    exploreOnLoad = explore;
    picked = 0;
    host.setMode("scene");
    api.pause(true);
    host.setOrbitEnabled(false);
    host.applyEnvironment();
    actions.showInspector(false);
    preview.hide();
    toolbar.hidden = false;
    status.textContent = "Chargement de Suzanne…";
  };
  const openStudio = () => {
    const document = api.exportDocument();
    if (!template || !document) return;
    const snapshot = phase === "preview" ? preview.snapshot(document) : document;
    const collected = new Set(api.rules.status()?.collected);
    const entities = snapshot.entities.map(entity => {
      if (collected.has(entity.id!)) return { ...entity, visible: true };
      if (entity.id === BALLZ2015_BALL || entity.id === BALLZ2015_AIM) {
        return { ...entity, transform: template?.entities.find(source => source.id === entity.id)?.transform };
      }
      if (entity.id === BALLZ2015_BURST && entity.emitter) return { ...entity, emitter: { ...entity.emitter, enabled: false } };
      return entity;
    });
    if (phase === "preview") preview.frame(true);
    if (!actions.replace({ ...snapshot, entities })) return;
    host.setMode("scene");
    api.pause(true);
    if (phase !== "preview") host.frameView([8, 11, 14], [0, .4, 0], 0);
    actions.onStudio();
  };
  const replay = () => { if (template) begin(template); };
  const preview = mountBallz2015HostPreview(surface, host, {
    back: leave,
    play: () => { if (template) begin(preview.snapshot(template)); },
    studio: openStudio,
  });
  const dismiss = () => { if (phase === "results") leave(); else closeRecords(); };
  toolbar.querySelector("button")!.addEventListener("click", leave);
  restart.addEventListener("click", replay);
  studio.addEventListener("click", openStudio);
  dialog.querySelector("[data-course-close]")!.addEventListener("click", dismiss);
  dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
  const position = new Vector3();
  const unsubscribe = host.subscribeFrame(() => {
    if (!phase) return;
    if (phase === "loading") {
      const asset = api.query({ ids: [BALLZ2015_ARENA] })[0]?.asset?.status;
      const models = api.query({ tag: BALLZ2015_HOST_ASSET_TAG });
      if (asset === "error" || models.some(entity => entity.asset?.status === "error")) {
        status.textContent = "Un média de la scène est indisponible. Reviens aux tracés pour réessayer.";
        return;
      }
      if (asset !== "ready" || models.some(entity => entity.asset?.status !== "ready")) return;
      if (exploreOnLoad) {
        phase = "preview";
        toolbar.hidden = true;
        host.setOrbitEnabled(true);
        preview.show();
        return;
      }
      phase = "playing";
      status.textContent = "Ramasse deux anneaux · clic maintenu ou flèches";
      host.setMode("play");
      api.pause(false);
      return;
    }
    if (phase === "preview") return;
    const emitter = api.query({ ids: [BALLZ2015_BURST] })[0]?.emitter;
    if (phase === "results") {
      if ((!emitter?.enabled || emitter.completed) && !api.state()?.paused) api.pause(true);
      return;
    }
    const run = api.rules.status();
    if (!run) return;
    for (const [index, id] of run.collected.slice(picked).entries()) {
      const ring = host.world.getEntityObject(id);
      if (!ring || !emitter) continue;
      const burst = api.update(BALLZ2015_BURST, {
        transform: { position: ring.getWorldPosition(position).toArray() as AgentWorldVector3 },
        emitter: { preset: emitter.preset, seed: picked + index + 2, enabled: true },
      });
      if (burst.ok) api.interact(BALLZ2015_BURST, "coin");
    }
    picked = run.collected.length;
    if (run.phase === "complete") {
      phase = "results";
      host.setMode("scene");
      showRecords(run);
    } else {
      const ball = api.query({ ids: [BALLZ2015_BALL] })[0];
      const spawn = template?.rules?.spawn?.position;
      if (ball && ball.position[1] < BALLZ2015_FALL_Y && spawn) api.update(ball.id, { transform: { position: spawn } });
    }
  });

  return {
    start(definition: AgentWorldDefinition, explore = false) {
      if (phase) return;
      inspector = api.exportDocument();
      if (!inspector) return;
      void AudioContext.getContext().resume().catch(() => undefined);
      begin(definition, explore);
    },
    showRecords: () => showRecords(),
    abandon,
    dispose() {
      unsubscribe();
      abandon();
      preview.dispose();
      toolbar.remove();
      dialog.remove();
      style.remove();
    },
  };
}
