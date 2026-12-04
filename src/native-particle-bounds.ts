import { Box3, Vector3 } from "three";
import type { AgentWorldEmitterDescriptor, ResolvedAgentWorldEmitter } from "./agent-world-particles";

/** Lifetime envelope of the current bounded integrator, including full billboard diameters. */
export function computeNativeParticleBounds(config: ResolvedAgentWorldEmitter, p: AgentWorldEmitterDescriptor): Box3 {
  const native = p.native;
  if (!native) throw Error("Native emitter required");
  const size = Math.max(...p.keyframes.map(k => k.size)) * config.sizeScale / 2;
  const jitter = native.emitter.randomDirectionFactor.map(v => Math.abs(v * config.spread));
  const ranges = config.direction.map((v, i) => [v - jitter[i], v + jitter[i]]);
  const min = new Vector3(), max = new Vector3(), life = config.lifetimeSeconds;
  for (let axis = 0; axis < 3; axis++) {
    const others = ranges.filter((_, i) => i !== axis);
    const nearest = Math.hypot(...others.map(([lo, hi]) => lo <= 0 && hi >= 0 ? 0 : Math.min(Math.abs(lo), Math.abs(hi))));
    const farthest = Math.hypot(...others.map(([lo, hi]) => Math.max(Math.abs(lo), Math.abs(hi))));
    const [lo, hi] = ranges[axis], ratio = (v: number, norm: number) => Math.hypot(v, norm) ? v / Math.hypot(v, norm) : 0;
    const velocities = native.emitter.directional ? [ratio(lo, lo < 0 ? nearest : farthest), ratio(hi, hi > 0 ? nearest : farthest)].map(v => v * config.speed) : [-config.speed, config.speed];
    const g = config.gravity[axis], positions = [0];
    for (const v of velocities) {
      const position = (t: number) => v * t + g * t * (t + 1 / 120) / 2;
      positions.push(position(life));
      const turn = g ? -(v + g / 240) / g : -1;
      if (turn > 0 && turn < life) positions.push(position(turn));
    }
    const volume = p.volume[axis] * config.volumeScale;
    // The one source attractor is inward-only. Include its entire influence region
    // as well as the free-flight envelope; its solver remains a disclosed adapter.
    const attraction = native.attractors.reduce((n, a) => Math.max(n, a.radius + Math.abs(a.location[axis])), 0);
    min.setComponent(axis, Math.min(...positions, -attraction) - volume - size);
    max.setComponent(axis, Math.max(...positions, attraction) + volume + size);
  }
  return new Box3(min, max);
}
