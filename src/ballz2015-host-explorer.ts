import { Vector3, type Object3D } from "three";
import type { AgentWorldCommand, AgentWorldDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import { mountBigWay } from "./ballz2015-bigway-panel";
import {
  BALLZ2015_BOXES_TAG, BALLZ2015_FIRE_TAG, BALLZ2015_FORMATION_TAG,
  BALLZ2015_GATE_ACTOR, BALLZ2015_CUBX_ACTOR, ballz2015GateTrack,
  BALLZ2015_LIFT_TAG, BALLZ2015_POSITION_TEXT, BALLZ2015_SHADER_TAG, BALLZ2015_STOCKROOM_PLANE, BALLZ2015_STOCKROOM_ZACK,
  BALLZ2015_ZACK_TAG,
} from "./ballz2015-host-scene";
import {
  BALLZ2015_LIFT, BALLZ2015_LIFT_FOOT, BALLZ2015_LIFT_TEST_BALL, BALLZ2015_LIFT_TEST_DRIVER,
  ballz2015LiftPhysics, ballz2015LiftTrial,
} from "./ballz2015-slider";
import type { PlatformHost } from "./platform-host";
import { visibleSceneBounds } from "./visible-scene-bounds";

export function mountBallz2015HostPreview(surface: HTMLElement, host: PlatformHost, actions: { back(): void; play(): void; studio(): void }) {
  const { api } = host;
  const panel = document.createElement("section");
  panel.className = "gx-revival-card gx-ballz2015-preview";
  panel.hidden = true;
  panel.setAttribute("aria-labelledby", "ballz2015-host-title");
  panel.innerHTML = `
    <header>
      <h1 id="ballz2015-host-title">Scène BallZ2015</h1>
      <button type="button" data-host-back>← Tracés</button>
    </header>
    <label class="gx-revival-model-picker">Cadrage<select data-host-view>
      <option value="${BALLZ2015_LIFT_TAG}">Ascenseur</option>
      <option value="${BALLZ2015_FORMATION_TAG}">Formation de huit</option>
      <option value="${BALLZ2015_FIRE_TAG}">Feu animé</option>
      <option value="${BALLZ2015_BOXES_TAG}">Piles d’essai</option>
      <option value="${BALLZ2015_SHADER_TAG}">Cube au shader TV3D</option>
      <option value="${BALLZ2015_ZACK_TAG}">Zack · scène C++</option>
      <option value="${BALLZ2015_STOCKROOM_PLANE}">Avion · StockRoom</option>
      <option value="${BALLZ2015_STOCKROOM_ZACK}">Zack · StockRoom</option>
      <option value="${BALLZ2015_POSITION_TEXT}">Texte 3D</option>
      <option value="${BALLZ2015_GATE_ACTOR}">Gate1 · porte animée</option>
      <option value="${BALLZ2015_CUBX_ACTOR}">CubX · acteur animé</option>
    </select></label>
    <div class="gx-revival-actions">
      <button type="button" data-host-toggle>Animer</button>
    </div>
    <div class="gx-revival-actions">
      <button type="button" data-host-play>Jouer</button>
      <button type="button" data-host-studio>Ouvrir dans le Studio ↗</button>
    </div>
    <div data-host-lift hidden>
      <div class="gx-revival-actions">
        <button type="button" data-host-ride>Déposer la bille</button>
        <button type="button" data-host-gate>Tester la porte haute</button>
      </div>
      <p data-host-lift-status role="status"></p>
    </div>
    <div data-host-actor hidden>
      <p class="gx-revival-help">Le constructeur TV3D lance cette porte une fois, en 10,375 secondes.</p>
      <button type="button" data-host-gate-replay>Rejouer la porte</button>
    </div>`;
  surface.append(panel);
  const picker = panel.querySelector("select")!;
  const toggle = panel.querySelector<HTMLButtonElement>("[data-host-toggle]")!;
  const liftControls = panel.querySelector<HTMLElement>("[data-host-lift]")!;
  const liftStatus = panel.querySelector<HTMLElement>("[data-host-lift-status]")!;
  const gateControls = panel.querySelector<HTMLElement>("[data-host-actor]")!;
  const tuple = (vector: Vector3) => vector.toArray() as AgentWorldVector3;

  const frame = (full = false) => {
    if (panel.hidden) return;
    const objects = api.query({ tag: picker.value }).flatMap(({ id }) => {
      const object = host.world.getEntityObject(id);
      return object ? [object] : [];
    });
    const bounds = visibleSceneBounds(objects);
    if (picker.value === BALLZ2015_FORMATION_TAG) bounds.union(bigWay.bounds());
    if (picker.value === BALLZ2015_GATE_ACTOR && !bounds.isEmpty() && objects.length) {
      // Frame the entire authored sweep at every stage of the one-shot clip.
      const current = objects[0].position;
      const local = bounds.clone().translate(current.clone().negate());
      for (const [, x, y, z] of ballz2015GateTrack().positions!) {
        bounds.union(local.clone().translate(new Vector3(x, y, z)));
      }
    }
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3());
    const half = bounds.getSize(new Vector3()).multiplyScalar(.5);
    const direction = (
      picker.value === BALLZ2015_FORMATION_TAG ? new Vector3(.08, .35, -1) :
      picker.value === BALLZ2015_BOXES_TAG ? new Vector3(.3, .41, -1) :
      picker.value === BALLZ2015_POSITION_TEXT || picker.value === BALLZ2015_STOCKROOM_ZACK ? new Vector3(.08, .16, 1) :
      new Vector3(.95, .62, 1)
    ).normalize();
    const right = new Vector3(direction.z, 0, -direction.x).normalize();
    const up = direction.clone().cross(right);
    const extent = (axis: Vector3) => Math.abs(axis.x) * half.x + Math.abs(axis.y) * half.y + Math.abs(axis.z) * half.z;
    const mobile = innerWidth <= 740;
    const card = panel.getBoundingClientRect();
    const left = full || mobile ? 12 : card.right + 16;
    const rightEdge = innerWidth - 16;
    const top = 20;
    const bottom = full || !mobile ? innerHeight - 24 : Math.max(top + 48, card.top - 12);
    const tanV = Math.tan(host.camera.fov * Math.PI / 360);
    const tanH = tanV * innerWidth / innerHeight;
    const usableWidth = Math.max(80, rightEdge - left) / innerWidth;
    const usableHeight = (bottom - top) / innerHeight;
    const distance = Math.max(3, 1.13 * Math.max(extent(right) / (tanH * usableWidth),
      extent(up) / (tanV * usableHeight)) + extent(direction));
    const centerX = (left + rightEdge) / innerWidth - 1;
    const centerY = 1 - (top + bottom) / innerHeight;
    const target = center.clone().addScaledVector(right, -centerX * tanH * distance).addScaledVector(up, -centerY * tanV * distance);
    host.frameView(tuple(target.clone().addScaledVector(direction, distance)), tuple(target), 0);
    host.requestRender();
  };
  const resize = () => frame();
  const animate = (active: boolean) => {
    api.pause(!active);
    toggle.textContent = active ? "Pause" : "Animer";
  };

  const bigWay = mountBigWay(host, animate, frame);
  panel.append(bigWay.panel);
  const occluderLayers = new Map<Object3D, number>();
  const clearFormationFocus = () => {
    for (const [object, mask] of occluderLayers) object.layers.mask = mask;
    occluderLayers.clear();
  };
  const syncView = () => {
    clearFormationFocus();
    const formation = picker.value === BALLZ2015_FORMATION_TAG;
    liftControls.hidden = picker.value !== BALLZ2015_LIFT_TAG;
    gateControls.hidden = picker.value !== BALLZ2015_GATE_ACTOR;
    bigWay.panel.hidden = !formation;
    if (formation) {
      // Keep the moving platform and shader cube from covering the pose editor's subjects.
      // Layers affect the preview alone, leaving the scene document and physics intact.
      for (const tag of [BALLZ2015_LIFT_TAG, BALLZ2015_SHADER_TAG]) {
        for (const { id } of api.query({ tag })) {
          host.world.getEntityObject(id)?.traverse(object => {
            if (occluderLayers.has(object)) return;
            occluderLayers.set(object, object.layers.mask);
            object.layers.mask = 0;
          });
        }
      }
    }
    frame();
  };
  picker.addEventListener("change", syncView);
  toggle.addEventListener("click", () => animate(Boolean(api.state()?.paused)));
  const startLiftTrial = (linked: boolean) => {
    const { platformPosition, ball } = ballz2015LiftTrial(linked);
    const physics = ballz2015LiftPhysics(linked);
    const commands: AgentWorldCommand[] = api.query({ ids: [BALLZ2015_LIFT_TEST_BALL, BALLZ2015_LIFT_TEST_DRIVER] })
      .map(({ id }) => ({ op: "remove", id }));
    commands.push(
      { op: "update", id: BALLZ2015_LIFT, patch: { transform: { position: platformPosition, rotationDegrees: [0, 0, 0] }, physics: physics.platform } },
      { op: "update", id: BALLZ2015_LIFT_FOOT, patch: { physics: physics.foot } },
      { op: "spawn", entity: ball },
    );
    const result = api.transaction(commands);
    if (!result.ok) {
      liftStatus.textContent = "Impossible de préparer l’essai de la glissière.";
      return;
    }
    liftStatus.textContent = linked
      ? "La bille d’essai déclenche la montée jusqu’à la coupure de la commande."
      : "La bille du montage exerce son poids sur le plateau et son pied.";
    animate(true);
    frame();
  };
  panel.querySelector("[data-host-ride]")!.addEventListener("click", () => startLiftTrial(false));
  panel.querySelector("[data-host-gate]")!.addEventListener("click", () => startLiftTrial(true));
  panel.querySelector("[data-host-gate-replay]")!.addEventListener("click", () => {
    const track = ballz2015GateTrack(host.world.getClock().elapsedSeconds);
    const position = track.positions![0].slice(1) as AgentWorldVector3;
    const result = api.transaction([
      { op: "detach-behavior", id: BALLZ2015_GATE_ACTOR, behaviorId: track.id! },
      { op: "update", id: BALLZ2015_GATE_ACTOR, patch: { transform: { position } } },
      { op: "attach-behavior", id: BALLZ2015_GATE_ACTOR, behavior: track },
    ]);
    if (result.ok) { animate(true); frame(); }
  });
  panel.querySelector("[data-host-back]")!.addEventListener("click", actions.back);
  panel.querySelector("[data-host-play]")!.addEventListener("click", actions.play);
  panel.querySelector("[data-host-studio]")!.addEventListener("click", actions.studio);
  window.addEventListener("resize", resize);
  return {
    show() {
      panel.hidden = false;
      toggle.textContent = "Animer";
      liftStatus.textContent = "";
      bigWay.open();
      syncView();
    },
    hide() {
      panel.hidden = true;
      clearFormationFocus();
      bigWay.close();
    },
    frame,
    snapshot(scene: AgentWorldDefinition) {
      const snapshot = bigWay.snapshot(scene);
      const gateTrack = ballz2015GateTrack();
      return {
        ...snapshot,
        entities: snapshot.entities.map(entity => entity.id === BALLZ2015_GATE_ACTOR ? {
          ...entity, transform: { ...entity.transform, position: gateTrack.positions![0].slice(1) as AgentWorldVector3 },
          behaviors: [gateTrack],
        } : entity),
      };
    },
    dispose() {
      clearFormationFocus();
      bigWay.close();
      window.removeEventListener("resize", resize);
      panel.remove();
    },
  };
}
