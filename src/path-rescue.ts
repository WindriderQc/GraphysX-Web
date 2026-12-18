import { Vector3 } from "three";
import type { PathRescueRule } from "./agent-world-rules";

/** TV3D open Catmull–Rom, with the endpoint control points repeated. */
export function sampleRescuePath(points: readonly Vector3[], phase: number, out: Vector3): Vector3 {
  const index = Math.min(points.length - 2, Math.floor(phase));
  const t = Math.min(1, phase - index), t2 = t * t, t3 = t2 * t;
  return out.copy(points[Math.max(0, index - 1)]).multiplyScalar((2 * t2 - t3 - t) / 2)
    .addScaledVector(points[index], (2 - 5 * t2 + 3 * t3) / 2)
    .addScaledVector(points[index + 1], (t + 4 * t2 - 3 * t3) / 2)
    .addScaledVector(points[Math.min(index + 2, points.length - 1)], (t3 - t2) / 2);
}

export class PathRescue {
  readonly position = new Vector3();
  readonly direction = new Vector3();
  active = false;
  completed = 0;
  private phase = 0;
  private updates = 0;
  private points: Vector3[] = [];
  private readonly ahead = new Vector3();

  constructor(readonly rule: PathRescueRule) {
    this.position.fromArray(rule.takeoff[0]);
  }

  step(ball: Vector3, seconds: number): boolean {
    // BallZScreen calls goCatch only while the ball is below the threshold.
    // A running TV3D path keeps moving between those calls.
    if (ball.y < this.rule.belowY) {
      if (!this.active) {
        this.active = true;
        this.phase = 0;
        this.points = this.rule.takeoff.map(point => new Vector3(...point));
        this.points.push(ball.clone());
        this.updatePose();
        return false;
      }
      // The source checks the last rendered position before appending a
      // target or rendering the next step of the spline.
      if (this.position.distanceToSquared(ball) <= this.rule.catchRadius ** 2) {
        this.active = false;
        this.completed++;
        this.phase = 0;
        this.updatePose(); // SetPathSpeed(0); ResetPath(0) rewinds on render.
        return true;
      }
      if (++this.updates === this.rule.retargetUpdates) {
        this.updates = 0;
        // TV3D appends even a repeated target. Its miss counter persists
        // across captures. Bound the live Web path if a target keeps escaping.
        if (this.points.length >= 32) this.points[this.points.length - 1].copy(ball);
        else this.points.push(ball.clone());
      }
    }

    if (this.active) {
      this.phase = Math.min(this.points.length - 1, this.phase + seconds * this.rule.nodesPerSecond);
      this.updatePose();
    }
    return false;
  }

  private updatePose(): void {
    sampleRescuePath(this.points, this.phase, this.position);
    sampleRescuePath(this.points, this.phase + .1, this.ahead).sub(this.position);
    if (this.ahead.lengthSq() > .000001) this.direction.copy(this.ahead).normalize();
  }
}
