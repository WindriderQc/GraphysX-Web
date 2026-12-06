import { type Object3D, Vector3 } from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";

const SAMPLE_UPDATES = 100; // Scene3D/LapChecker.h: SAMPLING_FRAMES
const MAX_SAMPLES_PER_LAP = 2048;

/** Session visual only. The authoring graph and the physics world do not own this line. */
export class LastLapTrace {
  private updates = 0;
  private points: Vector3[] = [];
  private lastLap = 0;
  private lastSamples = 0;
  private liveLine: { center: Line2; outline: Line2 } | null = null;

  constructor(
    readonly subjectId: string,
    private readonly root: Object3D,
    private shown: boolean,
  ) {}

  sample(subject: Object3D): void {
    if (++this.updates < SAMPLE_UPDATES) return;
    this.updates = 0;
    if (this.points.length < MAX_SAMPLES_PER_LAP) {
      this.points.push(this.root.worldToLocal(subject.getWorldPosition(new Vector3())));
    }
  }

  complete(lap: number): void {
    this.removeLine();
    this.lastLap = lap;
    this.lastSamples = this.points.length;
    if (this.points.length >= 2) {
      // Both native implementations draw straight yellow segments. A shared outline
      // keeps the same path legible against Suzanne 2's pale floor at any view distance.
      const geometry = new LineGeometry().setPositions(this.points.flatMap(point => point.toArray()));
      const stroke = (color: number, width: number, order: number): Line2 => {
        const material = new LineMaterial({ color, toneMapped: false, fog: false, depthWrite: false, alphaToCoverage: true });
        material.linewidth = width;
        const line = new Line2(geometry, material);
        line.renderOrder = order;
        return line;
      };
      const center = stroke(0xffff00, 2, 2);
      const outline = stroke(0x352a10, 4, 1);
      center.name = "LastLapTrace";
      center.visible = this.shown;
      center.add(outline);
      this.root.add(center);
      this.liveLine = { center, outline };
    }
    // Keep the sampling phase across lap boundaries, as in IsLapCompleted.
    this.points = [];
  }

  setVisible(shown: boolean): void {
    this.shown = shown;
    if (this.liveLine) this.liveLine.center.visible = shown;
  }

  status(): { lap: number; samples: number; visible: boolean } {
    return { lap: this.lastLap, samples: this.lastSamples, visible: this.liveLine?.center.visible === true };
  }

  reset(): void {
    this.removeLine();
    this.updates = 0;
    this.points = [];
    this.lastLap = 0;
    this.lastSamples = 0;
  }

  private removeLine(): void {
    if (!this.liveLine) return;
    const { center, outline } = this.liveLine;
    center.removeFromParent();
    center.geometry.dispose();
    center.material.dispose();
    outline.material.dispose();
    this.liveLine = null;
  }
}
