import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldCommand } from "./agent-world-runtime";
import { NATIVE_PARTICLE_LIBRARY, nativeParticleId, hasReconstructedTexture } from "./agent-world-native-particles";
export const NATIVE_PARTICLE_WORLD = "archive-native-particles";
export const nativePresetGroup = (id: string) => `native-preset-${id}`;
export function buildNativeParticles(selected = "explosion_01", reconstructedTextures = false): AgentWorldDefinition {
  const entities: AgentWorldEntityDefinition[] = [];
  for (const p of NATIVE_PARTICLE_LIBRARY.readable) {
    entities.push({ id: nativePresetGroup(p.id), type: "group", label: p.label, visible: p.id === selected, transform: { scale: [.1, .1, .1] }, tags: ["native-particle-preset", `preset:${p.id}`, "presentation-scale:0.1"] });
    for (const e of p.emitters) entities.push({ id: `native-${p.id}-${e.id}`, parentId: nativePresetGroup(p.id), type: "emitter", label: `${p.label} · émetteur ${e.id}`, transform: { position: [e.location[0], e.location[1], e.location[2] === 0 ? 0 : -e.location[2]] }, emitter: { preset: nativeParticleId(p.id, e.id, reconstructedTextures && hasReconstructedTexture(e.textureFile)), enabled: p.id === selected, seed: 17 + e.id }, tags: ["native-particle-emitter", `preset:${p.id}`, "source-tv3d", ...(p.availability === "decoded-compiled" ? ["source-compiled-tvp"] : ["source-tvpj"])] });
  }
  return { schema: "graphysx.agent-world/v2", id: NATIVE_PARTICLE_WORLD, label: "Effets TV3D · bibliothèque retrouvée", environment: { background: "#102333", sky: null, envelope: { cameraFar: 5000, fogNear: 4000, fogFar: 4900 }, ground: { visible: false, grid: false, size: 100, color: "#102333", gridColor: "#102333" } }, entities };
}
export function selectNativeParticleCommands(selected: string, reconstructedTextures = false): AgentWorldCommand[] {
  if (!NATIVE_PARTICLE_LIBRARY.readable.some(p => p.id === selected)) throw Error("Préréglage natif inconnu");
  return NATIVE_PARTICLE_LIBRARY.readable.flatMap(p => [{ op: "update" as const, id: nativePresetGroup(p.id), patch: { visible: p.id === selected } }, ...p.emitters.map(e => ({ op: "update" as const, id: `native-${p.id}-${e.id}`, patch: { emitter: { preset: nativeParticleId(p.id, e.id, reconstructedTextures && hasReconstructedTexture(e.textureFile)), enabled: p.id === selected } } }))]);
}
