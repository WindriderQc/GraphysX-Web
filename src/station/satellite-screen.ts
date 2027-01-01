import { BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, type Camera } from "three";
import { cadenceWords, relativeWords } from "./station-gestures";
import { fitLines } from "./text-fit";
import { clockTarget, machineShape, skippedPasses, type OrbitSatellite } from "./station-data";

const UP = new Vector3(0, 1, 0);
/** Where a card stands: metres from the eye, and how far right and down of the subject's direction. */
const CARD_DISTANCE = 0.9;
const CARD_SIDE = 0.55;
const CARD_DOWN = 0.32;
/** 0.36 m wide at full size: about 15 degrees of view at 0.9 m. */
const CARD_SCALE = 0.65;
/** A card fixed in the scene comes along once the eye is this much farther than where it was pinned. */
const LEAVE_FIXED = 1.25;
const RETURN_FIXED = 1.1;

/**
 * The screen a satellite opens while it is held (lot NVR-C6): one panel, facing the viewer,
 * beside the satellite. Painted on a canvas, so it costs one draw call and no DOM in the headset.
 */

const RESULT_WORDS: Record<string, [string, string]> = {
  success: ["Réussi", "#35d6b0"],
  failure: ["Échec", "#ff667a"],
  missed: ["Raté", "#ffb13b"],
  fenced: ["Bloqué · à réconcilier", "#ffb13b"],
  unknown: ["Inconnu", "#9aa8be"],
};

/** What a screen shows: a title, a status word in its colour, and up to six lines. */
export type ScreenCard = { title: string; status: string; colour: string; lines: string[]; marks?: CardMark[] };
/** A legend's sign, drawn before its line: the thing itself, in its colour (one per line, in order). */
export type CardMark = { shape: "dot" | "glow" | "ring" | "dashes" | "line" | "arc" | "box" | "sign"; colour: string; sign?: string };

export interface SatelliteScreen {
  mesh: Mesh;
  /** The satellite shown, or null when closed. */
  shown(): string | null;
  open(satellite: OrbitSatellite, nowMs: number, status: string): void;
  /** Any other card (a module's fiche), under its own id. */
  openCard(id: string, card: ScreenCard): void;
  close(): void;
  /**
   * Pins the card once, where it does not hide its subject, and keeps a thin line from the card to
   * the subject. `pinAt` fixes the card's place (above the station); otherwise it stands down and
   * to the right of the subject's direction. It is placed again only if the subject drifts far,
   * or every frame while `travelling` (a two-second jump): it rides along and pins on arrival.
   *
   * 24 December, live test: "when I back off from the ISS to see its path, its card goes away". The
   * card is pinned to the observer's place, not to the scene: moving back carries it along at the
   * same size, while the head still moves freely in front of it.
   */
  place(subjectPosition: Vector3, camera: Camera, pinAt?: Vector3 | null, travelling?: boolean): void;
  /** How wide the card looks from the eye, in degrees. */
  apparentDegrees(camera: Camera): number;
  dispose(): void;
}

export function createSatelliteScreen(): SatelliteScreen {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  const context = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, side: DoubleSide });
  const mesh = new Mesh(new PlaneGeometry(0.36, 0.225), material);
  mesh.name = "Station.SatelliteScreen";
  mesh.renderOrder = 20;
  mesh.visible = false;
  let current: string | null = null;
  let painted = "";
  const toCamera = new Vector3();
  const cameraPoint = new Vector3();
  const side = new Vector3();
  /** Up for whoever looks: the rig's, which tips when the view goes over a pole. */
  const up = new Vector3();
  const upright = new Quaternion();
  // Sixth headset test: a card that moved with its satellite was hard to read. It is pinned where
  // it opens, with a leader line to its subject.
  let pinnedFor: string | null = null;
  const pinnedDirection = new Vector3();
  let wasTravelling = false;
  /** The card's place in the rig (it moves with the observer), or null when fixed in the scene. */
  let carried: Vector3 | null = null;
  /** How far the eye was from the fixed place when the card was pinned there; 0 before. */
  let fixedAway = 0;
  const heading = new Vector3();
  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
  const lineMaterial = new LineBasicMaterial({ color: "#9fc2ff", transparent: true, opacity: 0.7, depthTest: false });
  const leader = new Line(lineGeometry, lineMaterial);
  leader.renderOrder = 19;
  leader.frustumCulled = false;
  mesh.add(leader);
  const local = new Vector3();

  const MACHINE_GLYPHS: Record<string, string> = { ugfrank: "■", ugalien: "◆", ugbrutal: "○", devx: "▲", fleet: "●" };
  // Passes let go by (the dashed ring round the satellite), said plainly: not a failure, a gap.
  function skippedLine(satellite: OrbitSatellite, nowMs: number): string[] {
    const skipped = skippedPasses(satellite, nowMs);
    return skipped ? [`${skipped} passage${skipped > 1 ? "s" : ""} sans exécution depuis le dernier`] : [];
  }
  function satelliteCard(satellite: OrbitSatellite, nowMs: number, source: string): ScreenCard {
    // A missed run and a fenced job have no execution, but they are not "never seen" (D1).
    const named = satellite.observed || satellite.lastResult === "missed" || satellite.lastResult === "fenced";
    let [status, colour] = named ? RESULT_WORDS[satellite.lastResult] ?? RESULT_WORDS.unknown : ["Non observé", "#8e98ad"];
    // Ninth headset test: past its due time, a job keeps circling while Core confirms the run.
    if (satellite.observed && clockTarget(satellite, nowMs)?.pending) [status, colour] = ["En attente de confirmation", "#ffd27a"];
    // Core went silent: what it last said stays, dated as old, never in the colour of a fresh success.
    if (source !== "available") [status, colour] = [`Lecture ancienne · ${status}`, "#8e98ad"];
    // The machine's shape leads, the same shape the satellite, its moon and the machine's emblem wear.
    const where = `${MACHINE_GLYPHS[machineShape(satellite)]} ${satellite.scope === "fleet" ? "Toute la flotte" : satellite.hostId ?? "Machine inconnue"}`;
    return {
      title: satellite.name,
      status,
      colour,
      lines: [
        `${where} · ${cadenceWords(satellite.cadenceSeconds)}`,
        `Dernier passage : ${relativeWords(satellite.lastRunAt, nowMs)}`,
        `Prochain : ${relativeWords(satellite.nextRunAt, nowMs)}`,
        ...skippedLine(satellite, nowMs),
      ],
    };
  }

  function paintMark(at: CanvasRenderingContext2D, mark: CardMark, x: number, y: number): void {
    at.save();
    at.translate(x, y);
    at.fillStyle = at.strokeStyle = mark.colour;
    at.lineWidth = 5;
    at.beginPath();
    if (mark.shape === "glow") {
      const light = at.createRadialGradient(0, 0, 4, 0, 0, 19);
      light.addColorStop(0, mark.colour);
      light.addColorStop(1, "rgba(0, 0, 0, 0)");
      at.fillStyle = light;
      at.arc(0, 0, 19, 0, Math.PI * 2);
      at.fill();
      at.fillStyle = mark.colour;
      at.beginPath();
    }
    if (mark.shape === "dot" || mark.shape === "glow") { at.arc(0, 0, mark.shape === "dot" ? 11 : 9, 0, Math.PI * 2); at.fill(); }
    else if (mark.shape === "box") at.fillRect(-12, -10, 24, 20);
    else if (mark.shape === "sign") {
      at.font = "700 32px Inter, system-ui, sans-serif";
      at.textAlign = "center";
      at.textBaseline = "middle";
      at.fillText(mark.sign ?? "?", 0, 1);
    } else {
      if (mark.shape === "dashes") at.setLineDash([6, 5]);
      if (mark.shape === "line") { at.moveTo(-15, 0); at.lineTo(15, 0); } else at.arc(0, mark.shape === "arc" ? 8 : 0, mark.shape === "arc" ? 15 : 11, mark.shape === "arc" ? Math.PI * 1.1 : 0, mark.shape === "arc" ? Math.PI * 1.9 : Math.PI * 2);
      at.stroke();
    }
    at.restore();
  }
  function paint(card: ScreenCard): void {
    // Rebuilt every second from the latest reading, drawn only when a word or a colour changed.
    const key = JSON.stringify(card);
    if (!context || key === painted) return;
    painted = key;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(6, 12, 24, 0.88)";
    context.beginPath();
    context.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 26);
    context.fill();
    context.strokeStyle = card.colour;
    context.lineWidth = 4;
    context.stroke();
    context.fillStyle = "#eef3ff";
    // Whole titles (seventh headset test): the type shrinks to fit the card instead of cutting.
    const room = canvas.width - 68;
    let size = 38;
    const width = (text: string) => context.measureText(text).width;
    context.font = `600 ${size}px Inter, system-ui, sans-serif`;
    while (size > 30 && width(card.title) > room) {
      size -= 2;
      context.font = `600 ${size}px Inter, system-ui, sans-serif`;
    }
    // Longer than a line at a readable size: two lines, then « … », never squeezed letters.
    const title = fitLines(width, card.title, room, 2);
    const top = title.length > 1 ? 54 : 70;
    title.forEach((line, index) => context.fillText(line, 34, top + index * 36));
    const below = title.length > 1 ? 12 : 0;
    context.fillStyle = card.colour;
    context.font = "600 30px Inter, system-ui, sans-serif";
    context.fillText(card.status, 34, 120 + below, room);
    context.fillStyle = "#b8c3da";
    context.font = "25px Inter, system-ui, sans-serif";
    // The last characters of a GPU reading carry the memory total and unit.
    const pitch = below ? 37 : 40;
    const indent = card.marks ? 48 : 0;
    card.lines.slice(0, 6).forEach((line, index) => {
      const y = 172 + below + index * pitch;
      const mark = card.marks?.[index];
      if (mark) paintMark(context, mark, 52, y - 9);
      context.fillText(line, 34 + indent, y, room - indent);
    });
    texture.needsUpdate = true;
  }

  return {
    mesh,
    shown: () => current,
    open(satellite, nowMs, status) {
      current = satellite.id;
      paint(satelliteCard(satellite, nowMs, status));
      mesh.visible = true;
      leader.visible = true;
    },
    openCard(id, card) {
      current = id;
      paint(card);
      mesh.visible = true;
      leader.visible = id !== "help" && id !== "legend"; // They speak of no object: no line to one.
    },
    close() {
      current = null;
      mesh.visible = false;
    },
    place(subjectPosition, camera, pinAt, travelling = false) {
      camera.getWorldPosition(cameraPoint);
      toCamera.copy(subjectPosition).sub(cameraPoint);
      if (toCamera.lengthSq() < 1e-8) toCamera.set(0, 0, -1);
      toCamera.normalize();
      up.copy(UP);
      if (camera.parent) up.applyQuaternion(camera.parent.getWorldQuaternion(upright));
      // Placed once per card, and again only when its subject has drifted far from where it was.
      // D1 check, 22 December: "ISS" opens its card as the jump starts; pinned there, the card
      // stayed behind at the seat while the eye flew to the ISS.
      // 24 December: the frame of arrival pins once more. With slow frames, the last pin of the jump
      // was a step behind the eye, and the card ended at the edge of the view.
      const arrived = wasTravelling && !travelling;
      wasTravelling = travelling;
      const rig = camera.parent;
      if (pinnedFor !== current || travelling || arrived) fixedAway = 0;
      // Backing off from the overview, the card fixed above the fleet comes along too.
      const away = pinAt ? pinAt.distanceTo(cameraPoint) : 0;
      const fixed = !!pinAt && (fixedAway === 0 || away < fixedAway * (carried ? RETURN_FIXED : LEAVE_FIXED));
      // The subject's direction: as the observer's place sees it for a carried card (turning about the
      // subject leaves it there), in the scene for a fixed one.
      heading.copy(toCamera);
      if (!fixed && rig) heading.applyQuaternion(rig.getWorldQuaternion(upright).invert());
      if (travelling || arrived || pinnedFor !== current || fixed !== !carried || heading.dot(pinnedDirection) < Math.cos(0.7)) {
        pinnedFor = current;
        pinnedDirection.copy(heading);
        if (fixed && pinAt) {
          mesh.position.copy(pinAt);
          carried = null;
          fixedAway = away;
        } else {
          // Fifth test: a card in front of its subject hid the orbit and the other satellites.
          // It stands 0.9 m from the eye, down and to the right of the subject's direction.
          side.crossVectors(toCamera, up);
          if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
          side.normalize();
          mesh.position.copy(toCamera).addScaledVector(side, CARD_SIDE).addScaledVector(up, -CARD_DOWN).normalize()
            .multiplyScalar(CARD_DISTANCE).add(cameraPoint);
          carried = mesh.position.clone();
          rig?.worldToLocal(carried);
        }
        // The same apparent size wherever it is pinned.
        mesh.scale.setScalar(CARD_SCALE * Math.max(1, mesh.position.distanceTo(cameraPoint) / CARD_DISTANCE));
      }
      if (carried) {
        mesh.position.copy(carried);
        rig?.localToWorld(mesh.position);
      }
      // Ninth headset test: a card kept the angle it opened with and was read askew once the eye
      // moved. It stays where it is pinned but always turns to face the eye, upright.
      mesh.up.copy(up);
      mesh.lookAt(cameraPoint);
      mesh.updateMatrixWorld(true);
      local.copy(subjectPosition);
      mesh.worldToLocal(local);
      const edge = local.x < 0 ? -0.18 : 0.18;
      const positions = lineGeometry.attributes.position.array as Float32Array;
      positions.set([edge, 0, 0, local.x, local.y, local.z]);
      lineGeometry.attributes.position.needsUpdate = true;
    },
    apparentDegrees(camera) {
      const distance = mesh.position.distanceTo(camera.getWorldPosition(cameraPoint));
      return 2 * Math.atan((0.18 * mesh.scale.x) / Math.max(distance, 1e-6)) * 180 / Math.PI;
    },
    dispose() {
      texture.dispose();
      material.dispose();
      mesh.geometry.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
    },
  };
}
