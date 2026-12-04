import library from "../server/native-particles-v1.json";
import type { AgentWorldEmitterDescriptor, AgentWorldEmitterPresetId } from "./agent-world-particles";

export type NativeParticleEmitter = typeof library.readable[number]["emitters"][number];
export type NativeParticleAttractor = typeof library.readable[number]["attractors"][number];
export type NativeParticleBinding = { record: string; emitter: NativeParticleEmitter; attractors: NativeParticleAttractor[]; textureUrl: string | null };
export const NATIVE_PARTICLE_SOURCE = "/assets/ports/native-particles-v1.json";
export const NATIVE_PARTICLE_TEXTURE_ROOT = "/assets/particles/native-v1/";
export const nativeParticleId = (record: string, emitter: number) => `tv3d-${record}-${emitter}` as AgentWorldEmitterPresetId;
export const NATIVE_PARTICLE_LIBRARY = library;

/** Complete source emitters, kept distinct from the eight curated presentation presets. */
export function nativeParticleDescriptors(): AgentWorldEmitterDescriptor[] {
  return library.readable.flatMap(p => p.emitters.map(e => {
    const id = nativeParticleId(p.id, e.id), capacity = Math.min(600, e.maxParticles), texture = library.textures.find(t => t.name.toLowerCase() === e.textureFile.toLowerCase());
    const keys = e.keyframes.length ? e.keyframes.map(k => ({ t: k.timeSeconds / e.lifetimeSeconds, size: k.size[0], color: k.color.slice(0, 3) as [number, number, number], alpha: k.color[3] })) : [{ t: 0, size: e.defaultSize, color: e.defaultColor.slice(0, 3) as [number, number, number], alpha: e.defaultColor[3] }];
    return { id, label: `TV3D · ${p.label} · E${e.id}`, category: "native-archive", description: `Émetteur source ${p.id}/${e.id} · ${e.looping ? "boucle" : "une émission"} · ${e.textureFile}`,
      sprite: texture ? `native:${e.textureFile}` : "native:missing", blending: [2, 4].includes(e.blending) ? "additive" : "normal", shape: e.shape === 0 ? "point" : [1, 3].includes(e.shape) ? "sphere" : "box",
      volume: e.shape === 0 ? [0, 0, 0] : [1, 3].includes(e.shape) ? [e.sphereRadius, e.sphereRadius, e.sphereRadius] : e.boxSize.map(v => v / 2) as [number, number, number], keyframes: keys,
      defaults: { preset: id, rate: 1000 / Math.max(1, e.generationSpeedMilliseconds), maxParticles: capacity, lifetimeSeconds: e.lifetimeSeconds, speed: e.power, sizeScale: 1, volumeScale: 1, color: null, gravity: e.gravityEnabled ? [e.gravity[0], e.gravity[1], -e.gravity[2]] : [0, 0, 0], direction: [e.direction[0], e.direction[1], -e.direction[2]], spread: 1, seed: 1, enabled: true },
      provenance: { presetRecord: p.id, emitterIndex: e.id, sourcePath: p.source.path, sourceSha256: p.source.sha256, textureFile: e.textureFile, archive: { maxParticles: e.maxParticles, lifetimeSeconds: e.lifetimeSeconds, power: e.power, generationSpeedMilliseconds: e.generationSpeedMilliseconds, gravity: e.gravityEnabled ? e.gravity as [number, number, number] : null, blending: e.blending, randomDirectionFactor: e.randomDirectionFactor as [number, number, number] }, deviations: ["Seeded 120 Hz current integrator; native TV3D RNG/solver not available.", ...(capacity !== e.maxParticles ? [`Runtime particle budget ${capacity}; source capacity ${e.maxParticles} retained.`] : []), ...(!texture ? [`Unresolved source texture ${e.textureFile}; diagnostic magenta X.`] : []), ...([3, 4].includes(e.blending) ? ["TV3D blend recipe adapted to the documented current blend mode."] : [])] },
      source: "GraphysX archive", native: { record: p.id, emitter: e, attractors: p.attractors, textureUrl: texture?.url ?? null } };
  }));
}
