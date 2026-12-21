import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type Camera } from "three";
import { cadenceWords, relativeWords } from "./station-gestures";
import type { OrbitSatellite } from "./station-data";

/**
 * The screen a satellite opens while it is held (lot NVR-C6): one panel, facing the viewer,
 * beside the satellite. Painted on a canvas, so it costs one draw call and no DOM in the headset.
 */

const RESULT_WORDS: Record<string, [string, string]> = {
  success: ["Réussi", "#35d6b0"],
  failure: ["Échec", "#ff667a"],
  missed: ["Raté", "#ffb13b"],
  unknown: ["Inconnu", "#9aa8be"],
};

/** What a screen shows: a title, a status word in its colour, and up to six lines. */
export type ScreenCard = { title: string; status: string; colour: string; lines: string[] };

export interface SatelliteScreen {
  mesh: Mesh;
  /** The satellite shown, or null when closed. */
  shown(): string | null;
  open(satellite: OrbitSatellite, nowMs: number): void;
  /** Any other card (a module's fiche), under its own id. */
  openCard(id: string, card: ScreenCard): void;
  close(): void;
  /** Follows the satellite and faces the camera. */
  place(satellitePosition: Vector3, camera: Camera): void;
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
  const toCamera = new Vector3();
  const cameraPoint = new Vector3();

  function satelliteCard(satellite: OrbitSatellite, nowMs: number): ScreenCard {
    const [status, colour] = satellite.observed ? RESULT_WORDS[satellite.lastResult] ?? RESULT_WORDS.unknown : ["Non observé", "#8e98ad"];
    const where = satellite.scope === "fleet" ? "Toute la flotte" : satellite.hostId ?? "Machine inconnue";
    return {
      title: satellite.name,
      status,
      colour,
      lines: [
        `${where} · ${cadenceWords(satellite.cadenceSeconds)}`,
        `Dernier passage : ${relativeWords(satellite.lastRunAt, nowMs)}`,
        `Prochain : ${relativeWords(satellite.nextRunAt, nowMs)}`,
      ],
    };
  }

  function paint(card: ScreenCard): void {
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(6, 12, 24, 0.88)";
    context.beginPath();
    context.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 26);
    context.fill();
    context.strokeStyle = card.colour;
    context.lineWidth = 4;
    context.stroke();
    context.fillStyle = "#eef3ff";
    context.font = "600 38px Inter, system-ui, sans-serif";
    context.fillText(card.title.slice(0, 30), 34, 70);
    context.fillStyle = card.colour;
    context.font = "600 30px Inter, system-ui, sans-serif";
    context.fillText(card.status.slice(0, 36), 34, 120);
    context.fillStyle = "#b8c3da";
    context.font = "25px Inter, system-ui, sans-serif";
    // The last characters of a GPU reading carry the memory total and unit.
    card.lines.slice(0, 6).forEach((line, index) => context.fillText(line, 34, 172 + index * 40, canvas.width - 68));
    texture.needsUpdate = true;
  }

  return {
    mesh,
    shown: () => current,
    open(satellite, nowMs) {
      current = satellite.id;
      paint(satelliteCard(satellite, nowMs));
      mesh.visible = true;
    },
    openCard(id, card) {
      current = id;
      paint(card);
      mesh.visible = true;
    },
    close() {
      current = null;
      mesh.visible = false;
    },
    place(satellitePosition, camera) {
      camera.getWorldPosition(cameraPoint);
      toCamera.copy(cameraPoint).sub(satellitePosition);
      const distance = toCamera.length();
      toCamera.normalize();
      // A third of the way toward the viewer and a little above, so the hand never covers it.
      mesh.position.copy(satellitePosition).addScaledVector(toCamera, Math.min(0.35, distance * 0.35));
      mesh.position.y += 0.1;
      camera.getWorldQuaternion(mesh.quaternion);
      // Readable at any distance: the panel keeps about the size it has at 1.2 m.
      mesh.scale.setScalar(Math.max(1, mesh.position.distanceTo(cameraPoint) / 1.2));
    },
    dispose() {
      texture.dispose();
      material.dispose();
      mesh.geometry.dispose();
    },
  };
}
