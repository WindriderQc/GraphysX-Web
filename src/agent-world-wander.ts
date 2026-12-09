import type { Vector3 } from "three";
import type { WanderDefinition } from "../server/steering-wander.mjs";
import { seededRandom } from "./agent-world-dna";

const SIMULATION_TICKS_PER_SECOND = 60;

/** Integrate the direction of a continuous horizontal force over one simulation update. */
export class WanderSteering {
  private readonly random: () => number;
  private readonly turnInterval: number;
  private readonly maxTurnRadians: number;
  private elapsed = 0;
  private nextTurn: number;
  private x: number;
  private z: number;

  constructor(config: WanderDefinition) {
    this.random = seededRandom(config.seed);
    this.turnInterval = config.turnEveryTicks / SIMULATION_TICKS_PER_SECOND;
    // The direction changes before the force is applied on the designated tick.
    this.nextTurn = (config.turnEveryTicks - 1) / SIMULATION_TICKS_PER_SECOND;
    this.maxTurnRadians = config.maxTurnDegrees * Math.PI / 180;
    const x = 2 * this.random() - 1, z = 2 * this.random() - 1;
    const length = Math.hypot(x, z);
    this.x = length ? x / length : 1;
    this.z = length ? z / length : 0;
  }

  get headingDegrees(): number {
    return (360 + Math.atan2(this.x, -this.z) * 180 / Math.PI) % 360;
  }

  advance(delta: number, out: Vector3): Vector3 {
    const end = this.elapsed + delta;
    let x = 0, z = 0;
    while (this.nextTurn < end - 1e-10) {
      const beforeTurn = Math.max(0, this.nextTurn - this.elapsed);
      x += this.x * beforeTurn;
      z += this.z * beforeTurn;
      this.elapsed += beforeTurn;
      this.nextTurn += this.turnInterval;
      // TVVec3Rotate in degree mode turns +X towards -Z for positive yaw.
      const yaw = (2 * this.random() - 1) * this.maxTurnRadians;
      const cosine = Math.cos(yaw), sine = Math.sin(yaw), previousX = this.x;
      this.x = cosine * previousX + sine * this.z;
      this.z = cosine * this.z - sine * previousX;
    }
    const remaining = end - this.elapsed;
    this.elapsed = end;
    return out.set(x + this.x * remaining, 0, z + this.z * remaining);
  }
}
