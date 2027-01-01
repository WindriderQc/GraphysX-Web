/**
 * Slime lab: the lights of the hill. It only draws what hill.ts decides: a mushroom at every place
 * a light can stand, asleep until its burrow's marmot brings it light, and the stretch of gallery
 * that leads to it, showing through the ground once it is lit.
 *
 * A headset cannot afford a real light for each mushroom, so there is none: every mushroom of the
 * hill is one instanced mesh that glows by its own shading, with two instanced sheets for what a
 * light would do around it (a pool on the ground, a halo in the air) and one ribbon mesh for all
 * the galleries. Four draw calls whatever is lit, and nothing to work out per frame: the pulse and
 * the moment a light comes on are formulas of the shared slime clock.
 */
import {
  AdditiveBlending,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groundHeight, groundNormal } from "./field";
import { MUSHROOM, type Spot } from "./hill";
import { GROUND_GLSL, MOON, TIME } from "./shaders";

/** Seconds the light takes to run down a stretch of gallery to its mushroom. */
const RUN = 0.45;
/** Pieces a stretch of gallery is drawn in: enough to bend with the ground and with its path. */
const PIECES = 6;
/** How far above the ground a gallery's light and a mushroom's pool are drawn, metres: under the slime. */
const LIFT = 0.007;
/** Pulses a second (radians), and radians of delay for each metre of gallery from the burrow: the pulse travels outward. */
const BEAT = 2.4;
const TRAVEL = 2;

const GLOW_GLSL = /* glsl */ `
  uniform float uTime, uPulse;
  const vec3 GOLD = vec3(1.0, 0.62, 0.1);
  // How lit a light is, 0 to 1, from the moment it came on.
  float awake(float age) { return smoothstep(0.0, 0.3, age); }
  // Brighter for a moment as it comes on.
  float flash(float age) { return 1.0 + 1.5 * exp(-max(age, 0.0) * 2.2); }
  // The pulse: it leaves the burrow and reaches each light in turn.
  float beat(float place, float depth) { return 1.0 + uPulse * depth * sin(uTime * ${BEAT.toFixed(1)} - place); }
  // A colour as the screen shows it. Light that is added to the picture (pools, halos, galleries)
  // is worked out there: its fall-off then fades evenly to nothing, and lights that overlap add
  // up slowly instead of burning white.
  vec3 shown(vec3 color) { return pow(color, vec3(0.4545)); }
`;

/** A mushroom a cap radius wide, foot at the origin. `uv` says which part a vertex is of (0 stem, 1 cap, 2 gills) and how far up it. */
function mushroomGeometry(): BufferGeometry {
  const part = (geometry: BufferGeometry, kind: number, from: number, height: number): BufferGeometry => {
    const position = geometry.getAttribute("position");
    const uv = new Float32Array(position.count * 2);
    for (let index = 0; index < position.count; index++) uv.set([kind, height > 0 ? (position.getY(index) - from) / height : 0], index * 2);
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    return geometry;
  };
  const { stem, cap } = MUSHROOM;
  return mergeGeometries([
    part(new CylinderGeometry(0.2, 0.3, stem, 6, 1, true).translate(0, stem / 2, 0), 0, 0, stem),
    part(new SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, cap, 1).translate(0, stem, 0), 1, stem, cap),
    part(new CircleGeometry(1, 10).rotateX(Math.PI / 2).translate(0, stem, 0), 2, stem, 0),
  ]);
}

function mushroomMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: TIME, uPulse: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aGlow;
      attribute vec2 aLit;
      uniform float uTime;
      varying vec3 vNormalW, vWorld, vObject;
      varying vec2 vPart, vLit;
      varying vec4 vGlow;
      void main() {
        // It swells as the light reaches it, then settles.
        float age = uTime - aLit.x;
        float lit = step(0.001, aGlow.r + aGlow.g + aGlow.b) * step(0.0, age);
        vec3 p = position * (1.0 + lit * 0.3 * exp(-max(age, 0.0) * 4.0) * cos(age * 14.0));
        mat4 m = modelMatrix * instanceMatrix;
        mat3 m3 = mat3(m);
        vec4 world = m * vec4(p, 1.0);
        vNormalW = normalize(m3 * (normal / vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2]))));
        vWorld = world.xyz;
        vObject = position;
        vPart = uv;
        vLit = aLit;
        vGlow = aGlow;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW, vWorld, vObject;
      varying vec2 vPart, vLit;
      varying vec4 vGlow;
      const vec3 MOON = vec3(${MOON.x.toFixed(4)}, ${MOON.y.toFixed(4)}, ${MOON.z.toFixed(4)});
      ${GLOW_GLSL}
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(cameraPosition - vWorld);
        float ndv = clamp(dot(n, v), 0.0, 1.0);
        float cap = step(0.5, vPart.x) * (1.0 - step(1.5, vPart.x));
        float gills = step(1.5, vPart.x);
        float stem = 1.0 - step(0.5, vPart.x);
        // Spots round the cap and one on top, each mushroom with its own turn.
        float turn = atan(vObject.z, vObject.x) * 0.7958 + vLit.y * 0.37;
        float spots = 1.0 - smoothstep(0.13, 0.2, length(vec2(fract(turn) - 0.5, (vPart.y - 0.42) * 1.5)));
        spots = cap * max(spots, smoothstep(0.93, 0.97, vPart.y));

        // Asleep: cold stone under the night sky, a little paler where the moon falls.
        vec3 cold = stem * vec3(0.026, 0.034, 0.1) + cap * vec3(0.017, 0.018, 0.07) + gills * vec3(0.008, 0.008, 0.03);
        cold = mix(cold, vec3(0.045, 0.05, 0.13), spots * 0.6);
        vec3 col = cold * (0.4 + 0.6 * (0.5 + 0.5 * n.y) + 0.7 * max(dot(n, MOON), 0.0)) + cold * pow(1.0 - ndv, 3.0);

        // Awake: gel that glows, a hot top, a bright thin edge, and light running down the stem.
        float age = uTime - vLit.x;
        float on = step(0.001, vGlow.r + vGlow.g + vGlow.b) * awake(age);
        vec3 base = vGlow.rgb;
        vec3 hot = mix(base, vec3(1.0), 0.3);
        vec3 capLit = mix(base * 0.45, hot, pow(ndv, 1.6)) + base * pow(1.0 - ndv, 2.4) * 0.9;
        // The golden marmot's lights wear gold: their spots, and the rim of their cap.
        vec3 mark = mix(mix(base, vec3(1.0), 0.8), GOLD * 1.5, vGlow.a);
        capLit = mix(capLit, mark, spots * 0.9);
        capLit = mix(capLit, GOLD * 1.3, vGlow.a * (1.0 - smoothstep(0.0, 0.16, vPart.y)));
        vec3 stemLit = cold + base * (0.1 + 0.85 * vPart.y * vPart.y);
        vec3 lit = cap * capLit + stem * stemLit + gills * (base * 0.9 + 0.1);
        col = mix(col, lit * beat(vLit.y, 0.3) * flash(age), on);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** What a light does to the ground around its mushroom: a sheet that follows the hill. */
function poolMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: TIME, uPulse: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aPool;
      attribute vec4 aGlow;
      attribute vec2 aLit;
      varying vec2 vAcross, vLit;
      varying vec4 vGlow;
      ${GROUND_GLSL}
      void main() {
        vec2 at = aPool.xy + position.xz * aPool.z;
        vAcross = position.xz;
        vLit = aLit;
        vGlow = aGlow;
        gl_Position = projectionMatrix * viewMatrix * vec4(at.x, groundHeight(at) + ${LIFT.toFixed(3)}, at.y, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vAcross, vLit;
      varying vec4 vGlow;
      ${GLOW_GLSL}
      void main() {
        float r = length(vAcross);
        float fall = pow(max(1.0 - r * r, 0.0), 2.5);
        float age = uTime - vLit.x;
        vec3 col = shown(vGlow.rgb) * fall * 0.28 * flash(age);
        // A ring of gold round the golden marmot's.
        col += shown(GOLD) * vGlow.a * 0.16 * (smoothstep(0.3, 0.42, r) - smoothstep(0.42, 0.6, r));
        gl_FragColor = vec4(col * awake(age) * beat(vLit.y, 0.45), 1.0);
      }
    `,
  });
}

/** The stand-in for bloom round a lit cap: a sheet that faces the eye. */
function haloMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: TIME, uPulse: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aHalo;
      attribute vec4 aGlow;
      attribute vec2 aLit;
      varying vec2 vAcross, vLit;
      varying vec4 vGlow;
      void main() {
        vec4 seen = viewMatrix * vec4(aHalo.xyz, 1.0);
        seen.xy += position.xy * aHalo.w;
        vAcross = position.xy;
        vLit = aLit;
        vGlow = aGlow;
        gl_Position = projectionMatrix * seen;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vAcross, vLit;
      varying vec4 vGlow;
      ${GLOW_GLSL}
      void main() {
        float fall = pow(max(1.0 - length(vAcross), 0.0), 2.6);
        float age = uTime - vLit.x;
        vec3 col = shown(mix(vGlow.rgb, GOLD, vGlow.a * 0.45)) * fall * 0.3;
        gl_FragColor = vec4(col * awake(age) * flash(age) * beat(vLit.y, 0.4), 1.0);
      }
    `,
  });
}

/** Every gallery of the hill: ribbons of light lying on the ground. */
function galleryMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: TIME, uPulse: { value: 0 } },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aTrail;
      attribute vec3 aTint;
      attribute float aLitAt;
      varying vec4 vTrail;
      varying vec3 vTint;
      varying float vLitAt;
      void main() {
        vTrail = aTrail;
        vTint = aTint;
        vLitAt = aLitAt;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      // x: across the ribbon, -1 to 1. y: metres of gallery from the burrow. z: share of its own
      // stretch, 0 to 1. w: 0 where it comes out of the mound, 1 further on.
      varying vec4 vTrail;
      varying vec3 vTint;
      varying float vLitAt;
      ${GLOW_GLSL}
      void main() {
        float across = vTrail.x * vTrail.x;
        float body = exp(-across * 3.5) * (1.0 - across);
        float core = exp(-across * 28.0);
        // The light runs down its stretch to the mushroom, then stays.
        float age = uTime - vLitAt;
        float front = smoothstep(vTrail.z - 0.15, vTrail.z, age / ${RUN.toFixed(2)});
        float since = age - vTrail.z * ${RUN.toFixed(2)};
        // Beads along it, and the pulse going by.
        float beads = 0.78 + 0.22 * sin(vTrail.y * 19.0);
        float wave = 0.5 + 0.5 * sin(uTime * ${BEAT.toFixed(1)} - vTrail.y * ${TRAVEL.toFixed(1)});
        float pulse = 1.0 + uPulse * (1.1 * wave * wave * wave - 0.2);
        vec3 col = shown(vTint) * body * 0.34 + shown(mix(vTint, vec3(1.0), 0.3)) * core * 0.4;
        gl_FragColor = vec4(col * beads * front * flash(since) * pulse * vTrail.w, 1.0);
      }
    `,
  });
}

/** Sheets drawn once per lit light: the pools on the ground, the halos in the air. */
function sheets(plane: BufferGeometry, place: string, material: ShaderMaterial, capacity: number) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setIndex(plane.getIndex());
  const at = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const glow = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const lit = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  for (const attribute of [at, glow, lit]) attribute.setUsage(DynamicDrawUsage);
  geometry.setAttribute(place, at);
  geometry.setAttribute("aGlow", glow);
  geometry.setAttribute("aLit", lit);
  geometry.instanceCount = 0;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, geometry, at, glow, lit };
}

/** A point of the smooth line through four places in a row, between the second and the third, and the way it is going there. */
function along(a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[], t: number): [number, number, number, number] {
  const out: number[] = [];
  for (const axis of [0, 1]) {
    const [p0, p1, p2, p3] = [a[axis], b[axis], c[axis], d[axis]];
    out[axis] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    out[axis + 2] = 0.5 * (p2 - p0 + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (3 * p1 - p0 - 3 * p2 + p3) * t * t);
  }
  return out as [number, number, number, number];
}

/** A number from 0 to 1 that depends only on its two arguments: the hill is the same at every visit. */
const grain = (a: number, b: number): number => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export class HillGlow {
  readonly group = new Group();
  /** Lights drawn as lit. */
  lit = 0;
  private readonly layout: readonly (readonly Spot[])[];
  /** Index of each burrow's first light among all the hill's. */
  private readonly first: number[] = [];
  private readonly mushrooms: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly glows: InstancedBufferAttribute;
  private readonly lits: InstancedBufferAttribute;
  private readonly pools: ReturnType<typeof sheets>;
  private readonly halos: ReturnType<typeof sheets>;
  private readonly galleries: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly tints: Float32BufferAttribute;
  private readonly trailLit: Float32BufferAttribute;
  private readonly order: Uint16BufferAttribute;
  /** The colour each light was lit with, to carry it into the next stretch of its gallery. */
  private readonly shades = new Map<number, Color>();
  private readonly placed = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly lean = new Vector3();
  private readonly size = new Vector3();
  private readonly blend = new Color();

  constructor(layout: readonly (readonly Spot[])[]) {
    this.layout = layout;
    this.group.name = "HillGlow";
    let total = 0;
    for (const spots of layout) {
      this.first.push(total);
      total += spots.length;
    }

    const body = mushroomGeometry();
    this.glows = new InstancedBufferAttribute(new Float32Array(total * 4), 4);
    this.lits = new InstancedBufferAttribute(new Float32Array(total * 2), 2);
    this.glows.setUsage(DynamicDrawUsage);
    this.lits.setUsage(DynamicDrawUsage);
    body.setAttribute("aGlow", this.glows);
    body.setAttribute("aLit", this.lits);
    this.mushrooms = new InstancedMesh(body, mushroomMaterial(), total);
    this.mushrooms.name = "HillMushrooms";
    this.mushrooms.frustumCulled = false;

    // Six cells a side: a pool a metre wide still follows the hill to a millimetre or two.
    this.pools = sheets(new PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2), "aPool", poolMaterial(), total);
    this.halos = sheets(new PlaneGeometry(2, 2), "aHalo", haloMaterial(), total);
    this.pools.mesh.name = "HillPools";
    this.halos.mesh.name = "HillHalos";

    // One ribbon per light, all in one mesh; the list of triangles grows as lights come on.
    const row = (PIECES + 1) * 2;
    const positions = new Float32Array(total * row * 3);
    const trails = new Float32Array(total * row * 4);
    layout.forEach((spots, burrow) => {
      const paths = Math.max(...spots.map((spot) => spot.path)) + 1;
      spots.forEach((spot, unit) => {
        const index = this.first[burrow] + unit;
        this.place(index, spot, 1);
        this.lits.setXY(index, 0, spot.reach * TRAVEL);
        // The places this stretch runs between, with the one before and the one after for the bend.
        const before = spot.step > 0 ? spots[unit - paths] : null;
        const after = spots[unit + paths];
        const here: [number, number] = [spot.x, spot.z];
        const back = before ? before.from : [2 * spot.from[0] - spot.x, 2 * spot.from[1] - spot.z];
        const next = after ? [after.x, after.z] : [2 * spot.x - spot.from[0], 2 * spot.z - spot.from[1]];
        const stretch = Math.hypot(spot.x - spot.from[0], spot.z - spot.from[1]);
        for (let piece = 0; piece <= PIECES; piece++) {
          const share = piece / PIECES;
          const [x, z, dx, dz] = along(back, spot.from, here, next, share);
          const wide = (0.028 + 0.0045 * Math.hypot(x, z)) / (Math.hypot(dx, dz) || 1);
          const reach = spot.reach - stretch * (1 - share);
          for (const side of [-1, 1]) {
            const vertex = index * row + piece * 2 + (side + 1) / 2;
            const px = x - dz * wide * side;
            const pz = z + dx * wide * side;
            positions.set([px, groundHeight(px, pz) + LIFT, pz], vertex * 3);
            // Out of the mound's shadow over its first hand's width.
            trails.set([side, reach, share, spot.step ? 1 : Math.min(1, reach / 0.12)], vertex * 4);
          }
        }
      });
    });
    const ribbons = new BufferGeometry();
    ribbons.setAttribute("position", new Float32BufferAttribute(positions, 3));
    ribbons.setAttribute("aTrail", new Float32BufferAttribute(trails, 4));
    this.tints = new Float32BufferAttribute(new Float32Array(total * row * 3), 3);
    this.trailLit = new Float32BufferAttribute(new Float32Array(total * row), 1);
    this.order = new Uint16BufferAttribute(new Uint16Array(total * PIECES * 6), 1);
    for (const attribute of [this.tints, this.trailLit, this.order]) attribute.setUsage(DynamicDrawUsage);
    ribbons.setAttribute("aTint", this.tints);
    ribbons.setAttribute("aLitAt", this.trailLit);
    ribbons.setIndex(this.order);
    ribbons.setDrawRange(0, 0);
    this.galleries = new Mesh(ribbons, galleryMaterial());
    this.galleries.name = "HillGalleries";
    this.galleries.frustumCulled = false;
    // Nothing of it is drawn on a dark hill: not even an empty draw call.
    this.galleries.visible = false;

    // Light on the ground first, under the slime (effects.ts draws it from 0.5 up); halos over it all.
    this.galleries.renderOrder = 0.2;
    this.pools.mesh.renderOrder = 0.3;
    this.halos.mesh.renderOrder = 3;
    this.group.add(this.mushrooms, this.galleries, this.pools.mesh, this.halos.mesh);
  }

  /** Stand a mushroom on the hill: leaning a little with the slope, each turned its own way. */
  private place(index: number, spot: Spot, scale: number): void {
    const [nx, , nz] = groundNormal(spot.x, spot.z);
    this.lean.set(nx * 0.5, 1, nz * 0.5).normalize();
    this.turn.setFromUnitVectors(this.size.set(0, 1, 0), this.lean);
    this.turn.multiply(new Quaternion().setFromAxisAngle(this.size.set(0, 1, 0), grain(spot.x, spot.z) * Math.PI * 2));
    const tall = 0.85 + 0.4 * grain(spot.z, spot.x);
    this.size.set(spot.size * scale, spot.size * scale * tall, spot.size * scale);
    // Sunk a little, so no stem floats on the low side of a slope.
    this.placed.compose(this.lean.set(spot.x, groundHeight(spot.x, spot.z) - spot.size * 0.12, spot.z), this.turn, this.size);
    this.mushrooms.setMatrixAt(index, this.placed);
    this.mushrooms.instanceMatrix.needsUpdate = true;
  }

  /**
   * A light comes on: `unit` is its place around its burrow (hill.ts). From `when` on the slime
   * clock the light runs down its stretch of gallery, then its mushroom wakes; a time long past
   * shows it lit at once, as a light read back from the device is.
   */
  light(burrow: number, unit: number, color: Color, elder: boolean, when: number): void {
    const spot = this.layout[burrow]?.[unit];
    if (!spot) return;
    const index = this.first[burrow] + unit;
    if (this.shades.has(index)) return;
    this.shades.set(index, color.clone());
    const scale = elder ? MUSHROOM.elder : 1;
    const woken = when + RUN;
    const place = spot.reach * TRAVEL;
    this.glows.setXYZW(index, color.r, color.g, color.b, elder ? 1 : 0);
    this.lits.setXY(index, woken, place);
    this.glows.needsUpdate = this.lits.needsUpdate = true;
    if (elder) this.place(index, spot, scale);

    const top = groundHeight(spot.x, spot.z) + spot.size * scale * (MUSHROOM.stem + MUSHROOM.cap * 0.4);
    for (const [sheet, x, y, z, w] of [
      [this.pools, spot.x, spot.z, spot.size * scale * 4.2 + 0.1, place],
      [this.halos, spot.x, top, spot.z, spot.size * scale * 3.6 + 0.04],
    ] as const) {
      sheet.at.setXYZW(this.lit, x, y, z, w);
      sheet.glow.setXYZW(this.lit, color.r, color.g, color.b, elder ? 1 : 0);
      sheet.lit.setXY(this.lit, woken, place);
      sheet.at.needsUpdate = sheet.glow.needsUpdate = sheet.lit.needsUpdate = true;
      sheet.geometry.instanceCount = this.lit + 1;
    }

    // Its stretch of gallery: it leaves in the colour of the light before it and turns to its own.
    const row = (PIECES + 1) * 2;
    const paths = Math.max(...this.layout[burrow].map((other) => other.path)) + 1;
    const from = this.shades.get(index - paths * Number(spot.step > 0)) ?? color;
    for (let piece = 0; piece <= PIECES; piece++) {
      const share = Math.min(1, piece / PIECES / 0.5);
      this.blend.copy(from).lerp(color, share * share * (3 - 2 * share));
      for (const side of [0, 1]) {
        const vertex = index * row + piece * 2 + side;
        this.tints.setXYZ(vertex, this.blend.r, this.blend.g, this.blend.b);
        this.trailLit.setX(vertex, when);
      }
    }
    for (let piece = 0; piece < PIECES; piece++) {
      const a = index * row + piece * 2;
      this.order.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], (this.lit * PIECES + piece) * 6);
    }
    this.tints.needsUpdate = this.trailLit.needsUpdate = this.order.needsUpdate = true;
    this.lit++;
    this.galleries.geometry.setDrawRange(0, this.lit * PIECES * 6);
    this.galleries.visible = true;
  }

  /** How strongly what is lit pulses, 0 to 1 (sky.ts). */
  pulse(strength: number): void {
    for (const mesh of [this.mushrooms, this.pools.mesh, this.halos.mesh, this.galleries]) mesh.material.uniforms.uPulse.value = strength;
  }
}
