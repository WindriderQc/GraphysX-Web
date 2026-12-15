import library from "../server/native-particles-v2.json";
import pickup from "../server/ballz2015-pickup.json";
import type { AgentWorldEmitterDescriptor, AgentWorldEmitterPresetId } from "./agent-world-particles";

export type NativeParticleEmitter = typeof library.readable[number]["emitters"][number];
export type NativeParticleAttractor = typeof library.readable[number]["attractors"][number];
export type NativeParticleBinding = { record: string; emitter: NativeParticleEmitter; attractors: NativeParticleAttractor[]; textureUrl: string | null; textureKind: "source" | "reconstructed" | "missing"; blackKey: boolean };
export const NATIVE_PARTICLE_SOURCE = "/assets/ports/native-particles-v3.json";
export const NATIVE_PARTICLE_PREVIOUS_SOURCE = "/assets/ports/native-particles-v2.json";
export const NATIVE_PARTICLE_TEXTURE_ROOT = "/assets/particles/native-v1/";
export const nativeParticleId = (record: string, emitter: number, reconstructed = false) => `tv3d-${record}-${emitter}${reconstructed ? "-reconstructed-v1" : ""}` as AgentWorldEmitterPresetId;
export const BALLZ2015_PICKUP_PRESET = nativeParticleId(pickup.id, pickup.emitters[0].id);
export const hasReconstructedTexture = (name: string) => library.reconstructedTextures.some(t => t.sourceTextureFile.toLowerCase() === name.toLowerCase());
export const NATIVE_PARTICLE_LIBRARY = library;

/** Complete source emitters, kept distinct from the eight curated presentation presets. */
export function nativeParticleDescriptors(): AgentWorldEmitterDescriptor[] {
  return [...library.readable, pickup].flatMap(p => p.emitters.flatMap(e => [false, ...(hasReconstructedTexture(e.textureFile) ? [true] : [])].map(reconstructed => {
    const id = nativeParticleId(p.id, e.id, reconstructed), capacity = Math.min(600, e.maxParticles);
    const original = "texture" in p ? p.texture : library.textures.find(t => t.name.toLowerCase() === e.textureFile.toLowerCase());
    const replacement = reconstructed ? library.reconstructedTextures.find(t => t.sourceTextureFile.toLowerCase() === e.textureFile.toLowerCase()) : undefined;
    const texture = replacement ?? original;
    const animated = e.emitterKeyframes.length > 0;
    const blackKey = original?.name === "auto2.jpg" && e.blending === 3;
    const textureNotes = replacement
      ? [`Present-day procedural reconstruction ${replacement.id} for ${e.textureFile}. PNG SHA256 ${replacement.pngSha256}.`]
      : !original
        ? [`Unresolved source texture ${e.textureFile}; diagnostic magenta X.`]
        : "sdkMember" in original
          ? [`TrueVision3D Particle Editor SDK sprite ${original.sdkMember}. DDS SHA256 ${original.sha256}. Machina project copy unverified.`]
          : [];
    if ("deviations" in p) textureNotes.push(...p.deviations);
    const keys = e.keyframes.length ? e.keyframes.map(k => ({ t: k.timeSeconds / e.lifetimeSeconds, size: k.size[0], color: k.color.slice(0, 3) as [number, number, number], alpha: k.color[3] })) : [{ t: 0, size: e.defaultSize, color: (animated ? [1, 1, 1] : e.defaultColor.slice(0, 3)) as [number, number, number], alpha: animated ? 1 : e.defaultColor[3] }];
    return { id, label: `TV3D · ${p.label} · E${e.id}${replacement ? " · image reconstruite" : ""}`, category: "native-archive", description: `Émetteur source ${p.id}/${e.id} · ${e.looping ? "boucle" : "une émission"} · ${replacement ? replacement.label : e.textureFile}`,
      sprite: texture ? `native:${replacement?.id ?? e.textureFile}` : "native:missing", blending: [2, 4].includes(e.blending) ? "additive" : "normal", shape: e.shape === 0 ? "point" : [1, 3].includes(e.shape) ? "sphere" : "box",
      volume: e.shape === 0 ? [0, 0, 0] : [1, 3].includes(e.shape) ? [e.sphereRadius, e.sphereRadius, e.sphereRadius] : e.boxSize.map(v => v / 2) as [number, number, number], keyframes: keys,
      defaults: { preset: id, rate: 1000 / Math.max(1, e.generationSpeedMilliseconds), maxParticles: capacity, lifetimeSeconds: e.lifetimeSeconds, speed: e.power, sizeScale: 1, volumeScale: 1, color: null, gravity: e.gravityEnabled ? [e.gravity[0], e.gravity[1], -e.gravity[2]] : [0, 0, 0], direction: [e.direction[0], e.direction[1], -e.direction[2]], spread: 1, seed: 1, enabled: true },
      provenance: { presetRecord: p.id, emitterIndex: e.id, sourcePath: p.source.path, sourceSha256: p.source.sha256, textureFile: e.textureFile, archive: { maxParticles: e.maxParticles, lifetimeSeconds: e.lifetimeSeconds, power: e.power, generationSpeedMilliseconds: e.generationSpeedMilliseconds, gravity: e.gravityEnabled ? e.gravity as [number, number, number] : null, blending: e.blending, randomDirectionFactor: e.randomDirectionFactor as [number, number, number] }, deviations: ["Seeded 120 Hz current integrator; native TV3D RNG/solver not available.", ...(animated ? ["Emitter-keyframe interpolation/looping uses the documented current adapter; zero-ms generation is bounded at 2000 particles/second."] : []), ...(blackKey ? ["Original JPEG pixels retained; current COLOR-mode adapter derives black-background coverage from maximum RGB."] : []), ...(capacity !== e.maxParticles ? [`Runtime particle budget ${capacity}; source capacity ${e.maxParticles} retained.`] : []), ...textureNotes, ...([3, 4].includes(e.blending) ? ["TV3D blend recipe adapted to the documented current blend mode."] : [])] },
      source: "GraphysX archive", native: { record: p.id, emitter: e, attractors: p.attractors, textureUrl: texture?.url ?? null, textureKind: replacement ? "reconstructed" : original ? "source" : "missing", blackKey } };
  })));
}
