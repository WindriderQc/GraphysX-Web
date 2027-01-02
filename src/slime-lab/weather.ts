/**
 * Slime et Marmottes: the weather of two nights of the season, as it is seen. The mist of the third
 * night lies over the far burrows and thins where marmots are hit; the wind of the fourth night
 * sends streaks of light across the hill, the way it pushes the slime. traits.ts says how thick the
 * mist is over each burrow and how hard the wind blows: this file only draws it.
 *
 * The player does not move, so nothing here turns to face them: every sheet is set once, facing
 * the bench. Two instanced meshes, one draw call each while it shows and none the other nights. No
 * light is added to the scene.
 */
import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from "three";
import { BURROWS, groundHeight } from "./field";
import { TIME, glowTexture } from "./shaders";

/** Sheets of mist over one burrow: where each is from the burrow (to its right, up, toward the player) and how big, metres. */
const PUFFS: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0.5, 0.75, 2.6, 1.5],
  [-0.85, 0.32, 0.55, 2.1, 1.15],
  [0.9, 0.36, 0.6, 2.2, 1.2],
];
/** Wisps further up, behind the last burrows: they belong to no burrow and thin with the whole. */
const WISPS: readonly (readonly [number, number, number, number, number])[] = [
  [-2.6, 0.75, -8.4, 5.2, 1.5],
  [2.4, 0.8, -8.8, 5.6, 1.6],
  [0, 0.55, -6.2, 4.4, 1.2],
];
/** Where the sheets look: the player's eyes, whatever their height. */
const EYES = new Vector3(0, 1.5, 0);
/** Seconds the mist takes to thin, or to come back for another night. */
const THIN = 1.4;

/** Streaks of wind, and the box they fly through: the hill in front of the bench. */
const STREAKS = 56;
const BOX = { minX: -7.5, maxX: 7.5, minZ: -9, maxZ: -1.6, low: 0.35, high: 2.7 } as const;
/** How fast a streak flies for each m/s² the wind pushes with, and how long it is drawn, metres. */
const PACE = 3.4;
const REACH = 0.55;

function mistMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: TIME, uDensity: { value: 0.7 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 aVeil;
      varying vec2 vUv;
      varying vec2 vVeil;
      void main() {
        vUv = uv;
        vVeil = aVeil;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDensity;
      varying vec2 vUv;
      varying vec2 vVeil;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        // A soft bank, thicker low down, whose edge drifts.
        vec2 p = vUv - 0.5;
        float drift = uTime * 0.045 + vVeil.y;
        float cloud = 0.6 * noise(vUv * vec2(3.0, 2.0) + vec2(drift, vVeil.y)) + 0.4 * noise(vUv * vec2(6.5, 4.0) - vec2(drift * 1.7, 0.0));
        float body = smoothstep(0.5, 0.12, length(p * vec2(1.0, 1.25)) + 0.16 * (cloud - 0.5));
        body *= smoothstep(0.0, 0.16, vUv.y) * (0.75 + 0.25 * (1.0 - vUv.y));
        float alpha = body * (0.62 + 0.38 * cloud) * vVeil.x * uDensity;
        if (alpha < 0.004) discard;
        vec3 color = mix(vec3(0.5, 0.6, 0.86), vec3(0.8, 0.87, 1.0), cloud);
        gl_FragColor = vec4(color, alpha);
      }
    `,
  });
}

export class Weather {
  readonly group = new Group();
  /** How thick the mist is drawn over each burrow, 0 to 1: it follows what it is asked to be. */
  private readonly shown: number[] = BURROWS.map(() => 0);
  private readonly mist: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly veils: InstancedBufferAttribute;
  /** The burrow each sheet of mist belongs to, or -1 for a wisp. */
  private readonly owner: number[] = [];
  private whole = 0;
  private readonly streaks: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly flying: { x: number; y: number; z: number; pace: number }[] = [];
  private readonly placed = new Matrix4();

  constructor() {
    this.group.name = "Weather";
    const sheets = BURROWS.length * PUFFS.length + WISPS.length;
    const geometry = new PlaneGeometry(1, 1);
    this.veils = new InstancedBufferAttribute(new Float32Array(sheets * 2), 2);
    this.veils.setUsage(DynamicDrawUsage);
    geometry.setAttribute("aVeil", this.veils);
    this.mist = new InstancedMesh(geometry, mistMaterial(), sheets);
    this.mist.name = "Weather.Mist";
    this.mist.frustumCulled = false;
    // Over the marmots, the slime and the lights of the hill; under the points that float up from a hit.
    this.mist.renderOrder = 3;
    this.mist.visible = false;
    const sheet = new Object3D();
    const place = (x: number, y: number, z: number, wide: number, tall: number, owner: number): void => {
      const index = this.owner.length;
      sheet.position.set(x, y, z);
      sheet.lookAt(EYES);
      sheet.scale.set(wide, tall, 1);
      sheet.updateMatrix();
      this.mist.setMatrixAt(index, sheet.matrix);
      this.veils.setXY(index, 0, index * 1.37);
      this.owner.push(owner);
    };
    BURROWS.forEach((burrow, index) => {
      const away = Math.hypot(burrow.x, burrow.z) || 1;
      // Toward the player, and to the right of that.
      const near: [number, number] = [-burrow.x / away, -burrow.z / away];
      const right: [number, number] = [-near[1], near[0]];
      for (const [side, up, ahead, wide, tall] of PUFFS) {
        const x = burrow.x + right[0] * side + near[0] * ahead;
        const z = burrow.z + right[1] * side + near[1] * ahead;
        place(x, groundHeight(x, z) + up, z, wide, tall, index);
      }
    });
    for (const [x, up, z, wide, tall] of WISPS) place(x, groundHeight(x, z) + up, z, wide, tall, -1);
    this.mist.instanceMatrix.needsUpdate = true;

    this.streaks = new InstancedMesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map: glowTexture(), color: new Color("#d9f4ff"), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }),
      STREAKS,
    );
    this.streaks.name = "Weather.Wind";
    this.streaks.frustumCulled = false;
    this.streaks.instanceMatrix.setUsage(DynamicDrawUsage);
    this.streaks.visible = false;
    // The same streaks at every visit: only what is thrown is left to chance.
    let state = 4721;
    const random = (): number => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let index = 0; index < STREAKS; index++) {
      this.flying.push({ x: BOX.minX + (BOX.maxX - BOX.minX) * random(), y: BOX.low + (BOX.high - BOX.low) * random(), z: BOX.minZ + (BOX.maxZ - BOX.minZ) * random(), pace: 0.7 + 0.6 * random() });
    }
    this.group.add(this.mist, this.streaks);
  }

  /**
   * Time passing. `veil` gives how thick the mist should be over a burrow, 0 to 1, and `whole` how
   * much of it is left on the hill (both 0 on a night without mist); `density` is how thick it is
   * at its thickest; `push` is the wind's push on slime right now, m/s² (0 without wind).
   */
  update(dt: number, veil: (burrow: number) => number, whole: number, density: number, push: number): void {
    const ease = Math.min(1, dt / THIN);
    let any = 0;
    this.shown.forEach((shown, burrow) => {
      const wanted = veil(burrow);
      this.shown[burrow] = Math.abs(wanted - shown) < 0.002 ? wanted : shown + Math.sign(wanted - shown) * Math.min(Math.abs(wanted - shown), ease);
      any = Math.max(any, this.shown[burrow]);
    });
    this.whole = Math.abs(whole - this.whole) < 0.002 ? whole : this.whole + Math.sign(whole - this.whole) * Math.min(Math.abs(whole - this.whole), ease);
    any = Math.max(any, this.whole);
    this.mist.visible = any > 0.003;
    if (this.mist.visible) {
      this.mist.material.uniforms.uDensity.value = density;
      this.owner.forEach((owner, index) => this.veils.setX(index, owner < 0 ? this.whole * 0.8 : this.shown[owner]));
      this.veils.needsUpdate = true;
    }

    const hard = Math.abs(push);
    this.streaks.visible = hard > 0.03;
    if (!this.streaks.visible) return;
    this.streaks.material.opacity = Math.min(0.7, 0.16 + 0.3 * hard);
    const wide = BOX.maxX - BOX.minX;
    this.flying.forEach((streak, index) => {
      streak.x += push * PACE * streak.pace * dt;
      if (streak.x > BOX.maxX) streak.x -= wide;
      else if (streak.x < BOX.minX) streak.x += wide;
      // Long the way the wind goes, thin the other way: a streak, lying a little above the ground.
      this.placed.makeScale(REACH * (0.6 + hard * 0.55) * streak.pace, 0.05, 1);
      this.placed.setPosition(streak.x, groundHeight(streak.x, streak.z) + streak.y, streak.z);
      this.streaks.setMatrixAt(index, this.placed);
    });
    this.streaks.instanceMatrix.needsUpdate = true;
  }

  /** For tests and for reading a session back. */
  state() {
    return {
      /** How thick the mist is drawn over each burrow, 0 to 1, and whether any of it is drawn. */
      mist: this.shown.map((shown) => Math.round(shown * 1000) / 1000),
      misty: this.mist.visible,
      /** Whether the streaks of the wind are drawn, and how bright. */
      windy: this.streaks.visible,
      streaks: this.streaks.visible ? this.streaks.material.opacity : 0,
    };
  }
}
