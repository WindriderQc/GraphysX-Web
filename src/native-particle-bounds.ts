import { Box3, Vector3 } from "three";
import type { AgentWorldEmitterDescriptor, ResolvedAgentWorldEmitter } from "./agent-world-particles";

/** Lifetime envelope of the current bounded integrator, including full billboard diameters. */
export function computeNativeParticleBounds(config: ResolvedAgentWorldEmitter, p: AgentWorldEmitterDescriptor): Box3 {
  const native = p.native;
  if (!native) throw Error("Native emitter required");
  const size = Math.max(...p.keyframes.map(k => k.size)) * config.sizeScale / 2;
  const jitter = native.emitter.randomDirectionFactor.map(v => Math.abs(v * config.spread));
  const keys = native.emitter.emitterKeyframes, animated = keys.length > 0, source = native.emitter;
  const directions = animated ? [config.direction, ...keys.map(k => [k.direction[0] + config.direction[0] - source.direction[0], k.direction[1] + config.direction[1] - source.direction[1], -k.direction[2] + config.direction[2] + source.direction[2]])] : [config.direction];
  const ranges = config.direction.map((_, i) => [Math.min(...directions.map(d => d[i])) - jitter[i], Math.max(...directions.map(d => d[i])) + jitter[i]]);
  const power = animated ? Math.max(config.speed, ...keys.map(k => source.power > 0 ? k.power * config.speed / source.power : config.speed + k.power)) : config.speed;
  const life = animated ? Math.min(60, Math.max(config.lifetimeSeconds, ...keys.map(k => k.lifetimeSeconds * config.lifetimeSeconds / source.lifetimeSeconds))) : config.lifetimeSeconds;
  const locations = animated ? [[0, 0, 0], ...keys.map(k => [k.location[0] - source.location[0], k.location[1] - source.location[1], -(k.location[2] - source.location[2])])] : [[0, 0, 0]];
  const volumes = animated ? [p.volume, ...keys.map(k => source.shape === 0 ? [0, 0, 0] : [1, 3].includes(source.shape) ? [k.sphereRadius, k.sphereRadius, k.sphereRadius] : k.boxSize.map(v => v / 2))] : [p.volume];
  const min = new Vector3(), max = new Vector3();
  for (let axis = 0; axis < 3; axis++) {
    const others = ranges.filter((_, i) => i !== axis);
    const nearest = Math.hypot(...others.map(([lo, hi]) => lo <= 0 && hi >= 0 ? 0 : Math.min(Math.abs(lo), Math.abs(hi))));
    const farthest = Math.hypot(...others.map(([lo, hi]) => Math.max(Math.abs(lo), Math.abs(hi))));
    const [lo, hi] = ranges[axis], ratio = (v: number, norm: number) => Math.hypot(v, norm) ? v / Math.hypot(v, norm) : 0;
    const velocities = native.emitter.directional ? [ratio(lo, lo < 0 ? nearest : farthest), ratio(hi, hi > 0 ? nearest : farthest)].map(v => v * power) : [-power, power];
    const g = config.gravity[axis], positions = [0];
    for (const v of velocities) {
      const position = (t: number) => v * t + g * t * (t + 1 / 120) / 2;
      positions.push(position(life));
      const turn = g ? -(v + g / 240) / g : -1;
      if (turn > 0 && turn < life) positions.push(position(turn));
    }
    const volume = Math.max(...volumes.map(v => v[axis])) * config.volumeScale;
    // The one source attractor is inward-only. Include its entire influence region
    // as well as the free-flight envelope; its solver remains a disclosed adapter.
    const attraction = native.attractors.reduce((n, a) => Math.max(n, a.radius + Math.abs(a.location[axis])), 0);
    min.setComponent(axis, Math.min(...positions, -attraction) + Math.min(...locations.map(v => v[axis])) - volume - size);
    max.setComponent(axis, Math.max(...positions, attraction) + Math.max(...locations.map(v => v[axis])) + volume + size);
  }
  return new Box3(min, max);
}
