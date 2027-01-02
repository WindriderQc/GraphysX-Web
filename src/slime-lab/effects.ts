/**
 * Slime lab: everything that flies, lands and stays. Fixed pools: a frenzy of throws never grows
 * the scene, the oldest slime makes room for the newest.
 */
import {
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Sprite,
  Vector3,
  type BufferGeometry,
  type Object3D,
  type ShaderMaterial,
} from "three";
import { PALETTE, TIME, blobMaterial, haloMaterial, strandMaterial } from "./shaders";
import { leavesMark } from "./splash";

/** Where a flying thing met the world. */
export interface SurfaceHit {
  point: Vector3;
  normal: Vector3;
  /** Set when the surface moves (a wobbling target): what lands there follows it. */
  parent: Object3D | null;
  /** One of the DECAL_ constants: how a splat is held to this surface. */
  kind: number;
  /** On a disc: its centre in the world and its radius, so splats stop at its edge. */
  disc: { centre: Vector3; radius: number } | null;
  /** How far a drip may run down from here before it would leave the surface, metres. */
  room: number;
  /** Index of the disc that was hit (the targets, then the gong), or -1. */
  target: number;
  /** Burrow of the marmot that was hit, when it is one. */
  marmot?: number;
  /** Share of the step travelled before the hit, 0 to 1. */
  fraction: number;
}
export type Trace = (from: Vector3, to: Vector3, radius: number) => SurfaceHit | null;

const FORWARD = new Vector3(0, 0, 1);
const scratch = new Matrix4();
const turn = new Quaternion();
const size = new Vector3();
const heading = new Vector3();

/**
 * Flat pieces of slime stuck to the world, newest drawn last so fresh paint covers old. When the
 * pool is full the oldest piece goes.
 */
export class DecalPool {
  readonly mesh: InstancedMesh;
  private readonly capacity: number;
  private readonly colors: InstancedBufferAttribute;
  private readonly data: InstancedBufferAttribute;
  private readonly clips: InstancedBufferAttribute;
  private readonly parents: (Object3D | null)[] = [];
  private readonly locals: (Matrix4 | null)[] = [];

  constructor(geometry: BufferGeometry, material: ShaderMaterial, capacity: number) {
    this.capacity = capacity;
    this.colors = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.data = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.clips = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    for (const attribute of [this.colors, this.data, this.clips]) attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute("aColor", this.colors);
    geometry.setAttribute("aData", this.data);
    geometry.setAttribute("aClip", this.clips);
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  get count(): number {
    return this.mesh.count;
  }

  /** One piece as the shader receives it, oldest first: for tests and for what is worked out from it. */
  piece(index: number): { matrix: number[]; seed: number; born: number; kind: number; clip: [number, number, number] } {
    return {
      matrix: Array.from(this.mesh.instanceMatrix.array.subarray(index * 16, index * 16 + 16)),
      seed: this.data.getX(index),
      born: this.data.getY(index),
      kind: this.data.getZ(index),
      clip: [this.clips.getX(index), this.clips.getY(index), this.clips.getZ(index)],
    };
  }

  /**
   * `world` places the quad: x and y axes span it, z is the surface normal. `kind` is one of the
   * DECAL_ constants; on a disc, `clip` is its centre (x, y) and radius (z) in the quad's metres.
   */
  add(world: Matrix4, color: Color, seed: number, kind: number, parent: Object3D | null = null, clip: Vector3 | null = null): void {
    if (this.mesh.count === this.capacity) this.dropOldest();
    const index = this.mesh.count++;
    this.parents[index] = parent;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      this.locals[index] = new Matrix4().copy(parent.matrixWorld).invert().multiply(world);
    } else this.locals[index] = null;
    this.mesh.setMatrixAt(index, world);
    color.toArray(this.colors.array, index * 3);
    this.data.setXYZ(index, seed, TIME.value, kind);
    this.clips.setXYZ(index, clip?.x ?? 0, clip?.y ?? 0, clip?.z ?? 0);
    this.mesh.instanceMatrix.needsUpdate = this.colors.needsUpdate = this.data.needsUpdate = this.clips.needsUpdate = true;
  }

  private dropOldest(): void {
    const kept = this.mesh.count - 1;
    this.mesh.instanceMatrix.array.copyWithin(0, 16, (kept + 1) * 16);
    this.colors.array.copyWithin(0, 3, (kept + 1) * 3);
    this.data.array.copyWithin(0, 3, (kept + 1) * 3);
    this.clips.array.copyWithin(0, 3, (kept + 1) * 3);
    this.parents.shift();
    this.locals.shift();
    this.mesh.count = kept;
  }

  /** Pieces on a moving surface follow it. */
  update(): void {
    let moved = false;
    for (let index = 0; index < this.mesh.count; index++) {
      const parent = this.parents[index];
      const local = this.locals[index];
      if (!parent || !local) continue;
      this.mesh.setMatrixAt(index, scratch.multiplyMatrices(parent.matrixWorld, local));
      moved = true;
    }
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.mesh.count = 0;
    this.parents.length = this.locals.length = 0;
  }
}

interface Droplet {
  position: Vector3;
  velocity: Vector3;
  previous: Vector3;
  size: number;
  life: number;
  color: Color;
  /** False for drops that only fly (the tail of a throw, every other drop of a crown): they vanish where they land. */
  stains: boolean;
}

/** Small drops: the crown of a splash, the trail of a throw, what falls off a slimy hand. */
export class DropletPool {
  readonly mesh: InstancedMesh;
  private readonly drops: Droplet[] = [];
  private live = 0;

  constructor(capacity = 160) {
    const material = blobMaterial(PALETTE[0], 0.07);
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let index = 0; index < capacity; index++) {
      this.drops.push({ position: new Vector3(), velocity: new Vector3(), previous: new Vector3(), size: 0, life: 0, color: new Color(), stains: true });
      this.mesh.setColorAt(index, PALETTE[0]);
    }
  }

  emit(point: Vector3, velocity: Vector3, color: Color, dropSize: number, life = 2.4, stains = true): void {
    if (this.live === this.drops.length) return;
    const drop = this.drops[this.live++];
    drop.position.copy(point);
    drop.velocity.copy(velocity);
    drop.size = dropSize;
    drop.life = life;
    drop.stains = stains;
    drop.color.copy(color);
  }

  /** A crown of drops off a surface: mostly outward, carried along by what hit. Which of them leave a mark is splash.ts's to say. */
  burst(point: Vector3, normal: Vector3, incoming: Vector3, color: Color, count: number, speed: number, dropSize: number): void {
    const bounce = heading.copy(incoming).addScaledVector(normal, -2 * incoming.dot(normal)).normalize().clone();
    for (let index = 0; index < count; index++) {
      const out = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.6);
      out.addScaledVector(normal, 0.5 + Math.random() - out.dot(normal)).addScaledVector(bounce, 0.55).normalize();
      this.emit(
        size.copy(point).addScaledVector(normal, 0.02),
        out.multiplyScalar(speed * (0.2 + 0.45 * Math.random())),
        color,
        dropSize * (0.5 + Math.random()),
        2.4,
        leavesMark(index),
      );
    }
  }

  update(dt: number, gravity: number, trace: Trace, onLand: (point: SurfaceHit, drop: { size: number; color: Color; velocity: Vector3; stains: boolean }) => void): void {
    for (let index = 0; index < this.live; index++) {
      const drop = this.drops[index];
      drop.life -= dt;
      drop.previous.copy(drop.position);
      drop.velocity.y -= gravity * dt;
      drop.position.addScaledVector(drop.velocity, dt);
      const hit = drop.life > 0 ? trace(drop.previous, drop.position, drop.size) : null;
      if (hit) onLand(hit, drop);
      if (hit || drop.life <= 0) {
        // Swap with the last live drop; the freed record goes back to the spare end.
        this.live--;
        this.drops[index] = this.drops[this.live];
        this.drops[this.live] = drop;
        index--;
        continue;
      }
      const speed = drop.velocity.length();
      const stretch = 1 + Math.min(speed * 0.08, 1.2);
      const radius = drop.size * Math.min(1, drop.life * 4);
      turn.setFromUnitVectors(FORWARD, heading.copy(drop.velocity).multiplyScalar(1 / Math.max(speed, 1e-5)));
      const thin = radius / Math.sqrt(stretch);
      this.mesh.setMatrixAt(index, scratch.compose(drop.position, turn, size.set(thin, thin, radius * stretch)));
      this.mesh.setColorAt(index, drop.color);
    }
    this.mesh.count = this.live;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.live = this.mesh.count = 0;
  }
}

const strandGeometry = new CylinderGeometry(1, 1, 1, 7, 12, true);

/** One stretchy thread of slime between two points. */
export class Strand {
  readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>;
  constructor(color: Color) {
    this.mesh = new Mesh(strandGeometry, strandMaterial(color));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** `sag` drops the middle by that many metres. Radii at `from`, at `to` and in the middle. */
  set(from: Vector3, to: Vector3, sag: number, fromRadius: number, toRadius: number, middleRadius: number): void {
    const uniforms = this.mesh.material.uniforms;
    (uniforms.uA.value as Vector3).copy(from);
    (uniforms.uB.value as Vector3).copy(to);
    (uniforms.uC.value as Vector3).copy(from).lerp(to, 0.5).y -= sag;
    (uniforms.uRadius.value as Vector3).set(fromRadius, toRadius, middleRadius);
    this.mesh.visible = true;
  }
  tint(color: Color): void {
    (this.mesh.material.uniforms.uColor.value as Color).copy(color);
  }
  hide(): void {
    this.mesh.visible = false;
  }
}

export interface Shot {
  readonly mesh: Mesh<IcosahedronGeometry, ShaderMaterial>;
  readonly halo: Sprite;
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly previous: Vector3;
  radius: number;
  color: number;
  age: number;
  active: boolean;
  /** Seconds until the next drop falls off the tail. */
  shed: number;
}

/** Blobs in flight. */
export class ShotPool {
  readonly group = new Group();
  private readonly shots: Shot[] = [];

  constructor(capacity = 20) {
    const geometry = new IcosahedronGeometry(1, 5);
    for (let index = 0; index < capacity; index++) {
      const mesh = new Mesh(geometry, blobMaterial(PALETTE[0], 0.06));
      const halo = new Sprite(haloMaterial(PALETTE[0], 0.55));
      mesh.visible = halo.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh, halo);
      this.shots.push({ mesh, halo, position: new Vector3(), velocity: new Vector3(), previous: new Vector3(), radius: 0.05, color: 0, age: 0, active: false, shed: 0 });
    }
  }

  get flying(): number {
    return this.shots.reduce((count, shot) => count + Number(shot.active), 0);
  }

  spawn(color: number, radius: number, position: Vector3, velocity: Vector3): void {
    // A full sky recycles the oldest blob rather than refusing the newest throw.
    const shot = this.shots.find((candidate) => !candidate.active) ?? this.shots.reduce((a, b) => (a.age > b.age ? a : b));
    shot.active = true;
    shot.age = 0;
    shot.shed = 0.05;
    shot.color = color;
    shot.radius = radius;
    shot.position.copy(position);
    shot.velocity.copy(velocity);
    (shot.mesh.material.uniforms.uColor.value as Color).copy(PALETTE[color]);
    shot.halo.material.color.copy(PALETTE[color]);
    shot.mesh.visible = shot.halo.visible = true;
    this.place(shot);
  }

  private place(shot: Shot): void {
    const speed = shot.velocity.length();
    const stretch = 1 + Math.min(speed * 0.05, 0.5);
    const thin = shot.radius / Math.sqrt(stretch);
    shot.mesh.position.copy(shot.position);
    shot.mesh.quaternion.setFromUnitVectors(FORWARD, heading.copy(shot.velocity).multiplyScalar(1 / Math.max(speed, 1e-5)));
    shot.mesh.scale.set(thin, thin, shot.radius * stretch);
    shot.mesh.material.uniforms.uTail.value = Math.min(speed * 0.05, 0.55) * Math.min(1, shot.age * 6);
    shot.halo.position.copy(shot.position);
    shot.halo.scale.setScalar(shot.radius * 7);
  }

  /** `push`: a sideways push on every blob in flight, m/s², above 0 toward +x: the wind of the game's fourth night (traits.ts). */
  update(dt: number, gravity: number, trace: Trace, onImpact: (shot: Shot, hit: SurfaceHit) => void, onShed: (shot: Shot) => void, push = 0): void {
    for (const shot of this.shots) {
      if (!shot.active) continue;
      shot.age += dt;
      shot.previous.copy(shot.position);
      shot.velocity.y -= gravity * dt;
      shot.velocity.x += push * dt;
      shot.position.addScaledVector(shot.velocity, dt);
      const hit = trace(shot.previous, shot.position, shot.radius);
      if (hit) onImpact(shot, hit);
      if (hit || shot.age > 8 || shot.position.y < -4) {
        shot.active = false;
        shot.mesh.visible = shot.halo.visible = false;
        continue;
      }
      shot.shed -= dt;
      if (shot.shed <= 0) {
        shot.shed = 0.07 + Math.random() * 0.07;
        onShed(shot);
      }
      this.place(shot);
    }
  }

  clear(): void {
    for (const shot of this.shots) {
      shot.active = false;
      shot.mesh.visible = shot.halo.visible = false;
    }
  }
}
