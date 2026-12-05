import type { NativeParticleEmitter } from "./agent-world-native-particles";
import type { ParticleVector3, ResolvedAgentWorldEmitter } from "./agent-world-particles";

export type NativeEmitterAnimationState = {
  elapsedSeconds: number;
  phaseSeconds: number;
  periodSeconds: number;
  cycle: number;
  positionOffset: ParticleVector3;
  direction: ParticleVector3;
  power: number;
  lifetimeSeconds: number;
  generationSpeedMilliseconds: number;
  rate: number;
  color: [number, number, number, number];
  volume: ParticleVector3;
};

/**
 * Explicit adapter for TV3D emitter keys (not particle-age ramps). Source defaults
 * supply the implicit time-zero key. Overrides in Studio compose with the track;
 * per-birth values never change an already emitted particle's velocity or colour.
 */
export function sampleNativeEmitterAnimation(e: NativeParticleEmitter, config: ResolvedAgentWorldEmitter, elapsedSeconds: number): NativeEmitterAnimationState {
  const period = e.emitterAnimationDurationSeconds;
  if (!e.emitterKeyframes.length || !(period > 0)) throw Error("Emitter animation required");
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) throw Error("Non-negative finite animation time required");
  const remainder = elapsedSeconds % period, terminal = elapsedSeconds > 0 && Math.abs(remainder) < 1e-10;
  const cycle = e.looping ? Math.max(0, Math.floor(elapsedSeconds / period) - (terminal ? 1 : 0)) : 0;
  // Include the terminal key once at exact boundaries, including its zero interval.
  const phase = e.looping ? terminal ? period : remainder : Math.min(elapsedSeconds, period);
  const base = { timeSeconds: 0, location: e.location, direction: e.direction, power: e.power, lifetimeSeconds: e.lifetimeSeconds, generationSpeedMilliseconds: e.generationSpeedMilliseconds, color: e.defaultColor, boxSize: e.boxSize, sphereRadius: e.sphereRadius };
  let lo: typeof base = base, hi: typeof base = e.emitterKeyframes[0];
  for (const key of e.emitterKeyframes) { hi = key; if (key.timeSeconds >= phase) break; lo = key; }
  const mix = hi.timeSeconds > lo.timeSeconds ? Math.max(0, Math.min(1, (phase - lo.timeSeconds) / (hi.timeSeconds - lo.timeSeconds))) : 1;
  const scalar = (a: number, b: number) => a + (b - a) * mix;
  const vec = (a: number[], b: number[]) => a.map((v, i) => scalar(v, b[i]));
  const location = vec(lo.location, hi.location), direction = vec(lo.direction, hi.direction), color = vec(lo.color, hi.color) as [number, number, number, number];
  const interval = scalar(lo.generationSpeedMilliseconds, hi.generationSpeedMilliseconds);
  const baseRate = Math.min(2000, 1000 / Math.max(1, e.generationSpeedMilliseconds));
  const sourceRate = interval <= 1e-10 ? 2000 : Math.min(2000, 1000 / interval);
  const powerScale = e.power > 0 ? config.speed / e.power : 0;
  const power = e.power > 0 ? scalar(lo.power, hi.power) * powerScale : config.speed + scalar(lo.power, hi.power);
  const box = vec(lo.boxSize, hi.boxSize), radius = scalar(lo.sphereRadius, hi.sphereRadius);
  const volume = e.shape === 0 ? [0, 0, 0] : [1, 3].includes(e.shape) ? [radius, radius, radius] : box.map(v => v / 2);
  return { elapsedSeconds, phaseSeconds: phase, periodSeconds: period, cycle,
    positionOffset: [location[0] - e.location[0], location[1] - e.location[1], -(location[2] - e.location[2])],
    direction: [direction[0] + config.direction[0] - e.direction[0], direction[1] + config.direction[1] - e.direction[1], -direction[2] + config.direction[2] + e.direction[2]],
    power: Math.max(0, Math.min(1000, power)), lifetimeSeconds: Math.max(.05, Math.min(60, scalar(lo.lifetimeSeconds, hi.lifetimeSeconds) * config.lifetimeSeconds / e.lifetimeSeconds)), generationSpeedMilliseconds: interval,
    rate: Math.max(0, Math.min(2000, sourceRate * config.rate / baseRate)), color, volume: volume as ParticleVector3 };
}
