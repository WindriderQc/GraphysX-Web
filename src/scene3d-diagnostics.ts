import { AxesHelper, BufferAttribute, BufferGeometry, DynamicDrawUsage, LineBasicMaterial, LineSegments, type Scene } from "three";
import type { AgentWorldRuntime } from "./agent-world-runtime";

// GfxNet/scEditor.cpp exposes showAxis and newtonDebug. These helpers live
// outside the authored group, so they cannot be selected, exported or saved.
export class Scene3dDiagnostics {
  private axes?: AxesHelper;
  private lines?: LineSegments<BufferGeometry, LineBasicMaterial>;
  private lastFrame = "";

  constructor(private readonly scene: Scene, private readonly world: AgentWorldRuntime) {}

  get visible() { return { axes: !!this.axes, physics: !!this.lines }; }

  toggle(kind: "axes" | "physics"): void {
    if (kind === "axes") {
      if (this.axes) {
        this.axes.removeFromParent(); this.axes.dispose(); this.axes = undefined;
      } else {
        this.axes = new AxesHelper(4);
        this.axes.name = "Scene3D axes";
        for (const material of [this.axes.material].flat()) { material.depthTest = false; material.depthWrite = false; }
        this.axes.renderOrder = 1000;
        this.scene.add(this.axes);
      }
      return;
    }
    if (this.lines) {
      this.lines.removeFromParent();
      this.lines.geometry.dispose(); this.lines.material.dispose();
      this.lines = undefined; this.lastFrame = "";
    } else {
      this.lines = new LineSegments(new BufferGeometry(), new LineBasicMaterial({
        color: "#4effed", transparent: true, opacity: .85, depthTest: false, depthWrite: false, toneMapped: false,
      }));
      this.lines.name = "Scene3D physics";
      this.lines.frustumCulled = false;
      this.lines.renderOrder = 999;
      this.scene.add(this.lines);
      this.update();
    }
  }

  invalidate(): void { this.lastFrame = ""; }

  update(): void {
    const lines = this.lines;
    if (!lines) return;
    const clock = this.world.getClock();
    const key = clock.revision + ":" + clock.elapsedSeconds;
    if (clock.paused && this.lastFrame === key) return;
    this.lastFrame = key;
    const vertices = this.world.physicsDebugLines();
    lines.visible = !!vertices?.length;
    if (!vertices?.length) return;
    let attribute = lines.geometry.getAttribute("position");
    if (!attribute || attribute.array.length < vertices.length) {
      lines.geometry.dispose();
      lines.geometry = new BufferGeometry();
      attribute = new BufferAttribute(new Float32Array(vertices.length), 3).setUsage(DynamicDrawUsage);
      lines.geometry.setAttribute("position", attribute);
    }
    attribute.array.set(vertices);
    attribute.needsUpdate = true;
    lines.geometry.setDrawRange(0, vertices.length / 3);
  }

  dispose(): void {
    if (this.axes) this.toggle("axes");
    if (this.lines) this.toggle("physics");
  }
}
