import { Vector3, type Group, type Object3D } from "three";
import { AgentWorldParticleSystem, type AgentWorldEmitterDescriptor } from "./agent-world-particles";
import type { NativeParticleEmitter } from "./agent-world-native-particles";
import evidence from "./content/arduino-effects.json";

type EffectName = "smoke" | "pickup";
type Triple = [number, number, number];

function gameEmitter(name: EffectName, courseScale: number): AgentWorldEmitterDescriptor {
  const effect = evidence[name];
  const id = `tv3d-arduino-${name}` as const;
  const source = evidence.sources.find(file => file.path === (name === "smoke" ? "GraphysX/ParticleEffect.cpp" : "GraphysX/RingSys.cpp"))!;
  const direction = evidence.direction as Triple;
  const gravity = evidence.gravity as Triple;
  const color = effect.color.slice(0, 3) as Triple;
  const spread = effect.randomDirectionFactor as Triple;
  const size = effect.size * courseScale;
  const emitter: NativeParticleEmitter = {
    id: 0, type: "billboard", shape: 0, defaultSize: effect.size,
    maxParticles: effect.maxParticles, looping: effect.looping, power: effect.power,
    lifetimeSeconds: effect.lifetimeSeconds, generationSpeedMilliseconds: evidence.generationSpeedMilliseconds,
    textureFile: "particle.dds", textureBinding: evidence.texture.path, defaultColor: effect.color,
    location: [0, 0, 0], directional: true, direction, randomDirectionFactor: spread,
    gravityEnabled: true, gravity, blending: 1, particleChange: 1, alphaTest: false,
    alphaReference: 8, depthWrite: false, boxSize: [0, 0, 0], sphereRadius: 0,
    keyframes: [], emitterKeyframes: [], emitterAnimationDurationSeconds: 0,
  };
  return {
    id, label: name === "smoke" ? "Fumée TV3D" : "Ramassage TV3D", category: "native-archive",
    description: source.path, source: "GraphysX archive",
    sprite: "native:arduino-particle.dds", blending: "normal", shape: "point", volume: [0, 0, 0],
    keyframes: [{ t: 0, size, color, alpha: effect.color[3] }, { t: 1, size, color, alpha: 0 }],
    defaults: {
      preset: id, rate: 1000 / evidence.generationSpeedMilliseconds,
      maxParticles: effect.maxParticles, lifetimeSeconds: effect.lifetimeSeconds,
      speed: effect.power * courseScale, sizeScale: 1, color: null, volumeScale: 1,
      gravity: [0, gravity[1] * courseScale, 0], direction, spread: 1, seed: 1, enabled: true,
    },
    provenance: {
      presetRecord: id, emitterIndex: 0, sourcePath: source.path, sourceSha256: source.sha256,
      textureFile: evidence.texture.path,
      archive: {
        maxParticles: effect.maxParticles, lifetimeSeconds: effect.lifetimeSeconds, power: effect.power,
        generationSpeedMilliseconds: evidence.generationSpeedMilliseconds, gravity, blending: 1, randomDirectionFactor: spread,
      },
      deviations: ["Current 120 Hz seeded integrator and linear alpha fade."],
    },
    native: { record: id, emitter, attractors: [], textureUrl: evidence.texture.png.url, textureKind: "source", blackKey: false },
  };
}

/** Scene-local TV3D effects. Particle state is transient even when the course is saved. */
export class ArduinoGameEffects {
  private readonly smoke = new Map<Object3D, AgentWorldParticleSystem>();
  private readonly smokeDescriptor: AgentWorldEmitterDescriptor | null;
  private readonly pickupDescriptor: AgentWorldEmitterDescriptor;
  private readonly origin = new Vector3();
  private pickup: AgentWorldParticleSystem | null = null;
  private smokeSeed = 0;

  constructor(private readonly root: Group, scale: number, readonly hasSmoke: boolean) {
    this.smokeDescriptor = hasSmoke ? gameEmitter("smoke", scale) : null;
    this.pickupDescriptor = gameEmitter("pickup", scale);
  }

  collect(ring: Object3D): void {
    if (!this.pickup) {
      this.pickup = this.create(this.pickupDescriptor, "ArduinoGUI pickup particles", 1);
    } else {
      this.pickup.restart();
    }
    ring.getWorldPosition(this.origin);
    this.pickup.points.position.copy(this.root.worldToLocal(this.origin));
  }

  step(delta: number, actors: ReadonlyMap<Object3D, number> | null): void {
    if (this.pickup && !this.pickup.completed) this.pickup.update(delta);
    if (!actors || !this.smokeDescriptor) return;
    for (const [actor, system] of this.smoke) {
      if (actors.has(actor)) continue;
      this.remove(system);
      this.smoke.delete(actor);
    }
    for (const [actor, radius] of actors) {
      if (delta <= 0) continue;
      let system = this.smoke.get(actor);
      if (!system) {
        system = this.create(this.smokeDescriptor, `ArduinoGUI smoke · ${actor.name}`, ++this.smokeSeed);
        this.smoke.set(actor, system);
      }
      // Only new particles follow the sphere. The older puffs stay in scene space.
      actor.getWorldPosition(this.origin);
      const m = actor.matrixWorld.elements;
      this.origin.y += radius * evidence.smoke.radiusOffset * Math.hypot(m[0], m[1], m[2]);
      system.update(delta, this.root.worldToLocal(this.origin));
    }
  }

  reset(): void {
    for (const system of this.smoke.values()) this.remove(system);
    this.smoke.clear();
    this.smokeSeed = 0;
    if (this.pickup) this.remove(this.pickup);
    this.pickup = null;
  }

  private create(descriptor: AgentWorldEmitterDescriptor, name: string, seed: number): AgentWorldParticleSystem {
    const system = new AgentWorldParticleSystem({ ...descriptor.defaults, seed }, descriptor);
    system.points.name = name;
    this.root.add(system.points);
    return system;
  }

  private remove(system: AgentWorldParticleSystem): void {
    system.points.removeFromParent();
    system.dispose();
  }
}
