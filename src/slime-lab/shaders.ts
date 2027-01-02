/**
 * Slime lab: every slime surface is drawn here. The look is glow-in-the-dark gel, built to be cheap
 * in a headset: opaque where it can be, no refraction pass, no post-processing. The glow is the
 * shading itself plus a few additive halos.
 */
import {
  AdditiveBlending,
  BackSide,
  CanvasTexture,
  Color,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SpriteMaterial,
  Vector3,
  Vector4,
} from "three";
import { FLOW, SPLAT_BODY, type FlowLevel } from "./flow";
import { MARK } from "./splash";

/** One clock for every slime shader, in seconds. */
export const TIME = { value: 0 };
export const PALETTE = ["#b6ff3d", "#ff4fd8", "#3df5e0", "#ffb13d", "#9a7bff"].map((hex) => new Color(hex));
/** Toward the moon. The sky, the lamp and every wet highlight agree on it. */
export const MOON = new Vector3(0.36, 0.4, -0.84).normalize();

const LIGHTS = /* glsl */ `
  const vec3 MOON = vec3(${MOON.x.toFixed(4)}, ${MOON.y.toFixed(4)}, ${MOON.z.toFixed(4)});
  const vec3 FILL = vec3(-0.42, 0.72, 0.55);
`;

/** Glowing gel: a hot core where the blob is thick, a saturated body, a bright thin edge, wet highlights. */
const SLIME_GLSL = /* glsl */ `
  ${LIGHTS}
  float slimeHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float slimeBubbles(vec3 p) {
    vec3 cell = floor(p);
    float h = slimeHash(cell);
    float r = 0.10 + 0.22 * h;
    return step(0.7, h) * (1.0 - smoothstep(r * 0.35, r, length(fract(p) - 0.5)));
  }
  vec3 slimeShade(vec3 base, vec3 n, vec3 v, vec3 p) {
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.6);
    vec3 hot = mix(base, vec3(1.0), 0.28);
    vec3 col = mix(base * 0.45, hot, pow(ndv, 1.7));
    col += base * rim * 1.1 + pow(rim, 3.0) * 0.4;
    col += hot * slimeBubbles(p) * 0.4 * ndv;
    col += pow(max(dot(n, normalize(MOON + v)), 0.0), 80.0);
    col += 0.6 * pow(max(dot(n, normalize(FILL + v)), 0.0), 40.0);
    return col;
  }
`;

/** Same hill as `groundHeight` in field.ts. Change both together. */
export const GROUND_GLSL = /* glsl */ `
  float groundHeight(vec2 p) {
    float d = max(0.0, -p.y - 1.4);
    float ramp = 1.9 * (1.0 - exp(-(sqrt(d * d + 0.64) - 0.8) / 5.0));
    float bumps = 0.07 * sin(p.x * 0.9 + 1.3) * sin(p.y * 0.7 + 0.4) * min(1.0, d * 0.5);
    float bowl = 0.9 * (1.0 - exp(-p.x * p.x / 40.0)) * min(1.0, d / 3.0);
    return ramp + bumps + bowl;
  }
`;

/**
 * A blob on a unit sphere: it wobbles, and its back (-z) draws out into a tail when thrown.
 * Works for one mesh or for instanced droplets (instance colour replaces `uColor`).
 */
export function blobMaterial(color: Color, wobble = 0.05): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: TIME,
      uColor: { value: color.clone() },
      uWobble: { value: wobble },
      uTail: { value: 0 },
      uSeed: { value: Math.random() * 40 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uWobble, uTail, uSeed;
      uniform vec3 uColor;
      varying vec3 vNormalW, vWorld, vObject, vColor;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 3.1 + uTime * 5.3 + uSeed) * sin(p.y * 2.7 - uTime * 4.1 + uSeed * 1.7)
                + 0.6 * sin(p.z * 4.3 + uTime * 6.7 + uSeed * 0.3);
        p += normal * w * uWobble;
        float tail = (1.0 - smoothstep(-1.0, 0.15, position.z)) * uTail;
        p.xy *= 1.0 - 0.6 * tail;
        p.z -= tail * tail * 1.6;
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        mat3 m3 = mat3(m);
        vec4 world = m * vec4(p, 1.0);
        vNormalW = normalize(m3 * (normal / vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2]))));
        vWorld = world.xyz;
        vObject = position;
        vColor = uColor;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #endif
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalW, vWorld, vObject, vColor;
      ${SLIME_GLSL}
      void main() {
        vec3 v = normalize(cameraPosition - vWorld);
        gl_FragColor = vec4(slimeShade(vColor, normalize(vNormalW), v, vObject * 3.2 + uTime * 0.12), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * A stretchy thread between two world points, sagging through a third: pot to hand, fork to pouch.
 * Drawn on a unit cylinder (y from -0.5 to 0.5), bent in the vertex shader. Thin in the middle.
 */
export function strandMaterial(color: Color): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: TIME,
      uColor: { value: color.clone() },
      uA: { value: new Vector3() },
      uB: { value: new Vector3() },
      uC: { value: new Vector3() },
      /** Radius at A, at B, and in the middle. */
      uRadius: { value: new Vector3(0.02, 0.02, 0.006) },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uA, uB, uC, uRadius;
      varying vec3 vNormalW, vWorld, vObject;
      void main() {
        float t = position.y + 0.5;
        vec3 centre = mix(mix(uA, uC, t), mix(uC, uB, t), t);
        vec3 along = normalize(mix(uC - uA, uB - uC, t) + vec3(0.0, 1e-5, 0.0));
        vec3 side = normalize(cross(abs(along.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), along));
        vec3 radial = side * position.x + cross(along, side) * position.z;
        float bulge = sin(3.14159 * t);
        float radius = mix(mix(uRadius.x, uRadius.y, t), uRadius.z, bulge);
        vWorld = centre + radial * radius;
        vNormalW = radial;
        vObject = vec3(position.x, t * 6.0, position.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec3 vNormalW, vWorld, vObject;
      ${SLIME_GLSL}
      void main() {
        vec3 v = normalize(cameraPosition - vWorld);
        gl_FragColor = vec4(slimeShade(uColor, normalize(vNormalW), v, vObject * 3.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * The surface of a pot, in the pot's own xz plane. It domes over the rim, shivers, carries up to
 * four ripples and sinks under up to two fingers with a raised lip around each.
 */
export function potMaterial(color: Color, radius: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: TIME,
      uColor: { value: color.clone() },
      uRadius: { value: radius },
      /** x, z, start time, height. */
      uRipple: { value: [0, 1, 2, 3].map(() => new Vector4(0, 0, -100, 0)) },
      /** x, z, depth, radius. */
      uDent: { value: [0, 1].map(() => new Vector4(0, 0, 0, 0.04)) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uRadius;
      uniform vec4 uRipple[4];
      uniform vec4 uDent[2];
      varying vec3 vNormalW, vWorld, vObject;
      float surface(vec2 q) {
        float r = length(q) / uRadius;
        float h = 0.022 * (1.0 - r * r);
        h += 0.0035 * sin(q.x * 31.0 + uTime * 1.7) * sin(q.y * 27.0 - uTime * 1.3);
        for (int i = 0; i < 4; i++) {
          float age = uTime - uRipple[i].z;
          float d = distance(q, uRipple[i].xy);
          h += uRipple[i].w * sin(d * 85.0 - age * 16.0) * exp(-age * 2.4 - d * 10.0) * clamp(age * 12.0, 0.0, 1.0);
        }
        for (int i = 0; i < 2; i++) {
          float d = distance(q, uDent[i].xy) / uDent[i].w;
          h += uDent[i].z * (0.4 * exp(-(d - 1.7) * (d - 1.7) * 3.0) - exp(-d * d));
        }
        return h * (1.0 - smoothstep(0.86, 1.0, r));
      }
      void main() {
        vec2 q = position.xz;
        float e = 0.004;
        vec3 n = normalize(vec3(
          surface(q - vec2(e, 0.0)) - surface(q + vec2(e, 0.0)),
          2.0 * e,
          surface(q - vec2(0.0, e)) - surface(q + vec2(0.0, e))));
        vec4 world = modelMatrix * vec4(position.x, surface(q), position.z, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * n);
        vWorld = world.xyz;
        vObject = vec3(q.x, 0.0, q.y) * 9.0;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec3 vNormalW, vWorld, vObject;
      ${SLIME_GLSL}
      void main() {
        vec3 v = normalize(cameraPosition - vWorld);
        gl_FragColor = vec4(slimeShade(uColor, normalize(vNormalW), v, vObject + uTime * 0.1), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Shared by splats and drips: a view and a light in the decal's own frame, and the wet shading. */
const DECAL_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute vec3 aData;
  uniform float uTime;
  varying vec3 vColor, vView, vMoon;
  flat varying vec3 vData;
  ${LIGHTS}
  ${GROUND_GLSL}
  void decalFrame(vec3 world) {
    vec3 t = normalize(instanceMatrix[0].xyz);
    vec3 b = normalize(instanceMatrix[1].xyz);
    vec3 n = normalize(instanceMatrix[2].xyz);
    vec3 v = cameraPosition - world;
    vView = vec3(dot(v, t), dot(v, b), dot(v, n));
    vMoon = vec3(dot(MOON, t), dot(MOON, b), dot(MOON, n));
    vColor = aColor;
    vData = aData;
  }
`;
const DECAL_SHADE = /* glsl */ `
  vec3 decalShade(vec3 base, vec3 n, float height, float age) {
    vec3 v = normalize(vView);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    vec3 hot = mix(base, vec3(1.0), 0.2);
    vec3 col = mix(base * 0.5, hot, height * (0.55 + 0.45 * ndv));
    // Gel seen edge-on lights up: the slopes of a mound that face away from the eye.
    col += base * pow(1.0 - ndv, 2.6) * 0.7;
    // One side of a mound is lit and the other is not: that, more than a highlight, is what says
    // it has a thickness. The light comes from the moon's side of the surface, whatever it faces.
    vec3 key = normalize(vec3(normalize(vMoon.xy + vec2(1e-4)) * 0.75, 0.66));
    col *= 0.6 + 0.64 * clamp(dot(n, key), 0.0, 1.0);
    col += 0.9 * pow(max(dot(n, normalize(key + v)), 0.0), 60.0);
    col += 0.5 * pow(max(dot(n, normalize(vec3(-0.3, 0.5, 0.8) + v)), 0.0), 30.0);
    return col * (1.0 + 1.6 * exp(-age * 6.0));
  }
`;
const DECAL_BLEND = {
  transparent: true,
  depthWrite: false,
  premultipliedAlpha: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
} as const;

/** How a splat is held to its surface: see `aData.z` in splatMaterial. */
export const DECAL_FREE = 0;
export const DECAL_ON_GROUND = 1;
export const DECAL_ON_WALL = 2;
export const DECAL_ON_DISC = 3;

/**
 * The shape of a splat, for the vertices that raise it and the pixels that shade it. `q` runs
 * from -2 to 2 across the quad. `splatField` says how far inside the slime a point is (negative
 * outside) and, in `g`, the way deeper in; `splatRise` turns that into a thickness from 0 to 1:
 * a steep wet rim, then a mound.
 */
const SPLAT_FIELD = /* glsl */ `
  #ifdef FINGERS
    const float SPLAT_BODY = ${SPLAT_BODY};
  #else
    const float SPLAT_BODY = ${MARK.body};
  #endif
  float h1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  // It spreads in a fifth of a second, overshoots a little, then creeps.
  float splatGrow(float age) {
    float k = clamp(age / 0.18, 0.0, 1.0);
    float grow = mix(0.3, 1.0, 1.0 - pow(1.0 - k, 3.0)) * (1.0 + 0.1 * sin(k * 3.14159));
    return grow * (1.0 + 0.05 * (1.0 - exp(-age * 0.8)));
  }
  // Small and tall as it lands, wide and low once spread, with a shiver on the way.
  float splatSettle(float age) {
    return 1.0 + 1.3 * exp(-age * 9.0) + 0.14 * exp(-age * 3.5) * sin(age * 17.0);
  }
  #ifdef FLOW
    // On a steep surface slime goes on flowing. Worked out once per splat (flowSetup, in the
    // vertex shader) and the same for all its vertices and pixels: down along the surface in the
    // quad's axes (x, y), the quad's length over its width, how far the lower half of the body
    // has slid; then each run down from the body (where across it, how long, how thick at its
    // tip) and the later drop on each (how far along, how much it adds to the thread).
    flat varying vec4 vFlow;
    flat varying vec4 vDrop;
    flat varying vec3 vRunA;
    #if FLOW_RUNS > 1
      flat varying vec3 vRunB;
    #endif
    // Where the slime now at q landed: the top of the body holds and its lower half has slid. Only
    // where it is thick: the tips of the arms and the drops beyond them are too thin to move.
    vec2 splatSag(vec2 q) {
      // On the ground, or before anything has slid: the same answer for every pixel of the splat.
      if (vFlow.w <= 0.0) return q;
      vec2 p = vec2(q.x * vFlow.z, q.y);
      float slid = vFlow.w * smoothstep(-0.25, 0.45, dot(p, vFlow.xy)) * (1.0 - smoothstep(0.6, 1.1, length(p)));
      return q - vec2(vFlow.x / vFlow.z, vFlow.y) * slid;
    }
    // What splatSag made of the point splatField was last asked about, for what the gel carries.
    vec2 splatLanded;
    // A run: a thread from inside the body to a drop at its tip, joined to what is already there.
    // p is the point in units that are as long across the quad as along it.
    void splatRun(vec3 run, vec2 drop, vec2 p, inout float d, inout vec2 g) {
      if (run.z <= 0.0) return;
      vec2 fall = vFlow.xy;
      vec2 rel = p - vec2(-fall.y, fall.x) * run.x - fall * (FLOW_ROOT + vFlow.w);
      float along = clamp(dot(rel, fall), 0.0, run.y);
      vec2 da = rel - fall * along;
      // The thread thins once the drop is away, and fattens again into the drop.
      float thin = mix(1.0, FLOW_NECK, smoothstep(FLOW_OUT, FLOW_OUT + 0.4, run.y));
      float radius = run.z * mix(thin, 1.0, smoothstep(run.y - 2.5 * run.z, run.y, along));
      float ds = (along - drop.x) / (2.2 * run.z);
      float bulge = max(1.0 - ds * ds, 0.0);
      radius += drop.y * bulge * bulge;
      float across = length(da);
      float thread = radius - across;
      float blend = clamp(0.5 + 0.5 * (thread - d) / 0.09, 0.0, 1.0);
      d = mix(d, thread, blend) + 0.09 * blend * (1.0 - blend);
      g = normalize(mix(g, -da / max(across, 1e-4), blend) + 1e-5);
    }
  #endif
  float splatField(vec2 q, float seed, out vec2 g) {
    #ifdef FLOW
      vec2 spot = vec2(q.x * vFlow.z, q.y);
      q = splatSag(q);
      splatLanded = q;
    #endif
    float r = length(q);
    float a = atan(q.y, q.x);
    float lobes = 0.09 * sin(a * 3.0 + seed * 6.1) + 0.06 * sin(a * 5.0 + seed * 11.3) + 0.03 * sin(a * 8.0 + seed * 3.7);
    #ifdef FINGERS
      float d = SPLAT_BODY + lobes - r;
    #else
      float d = SPLAT_BODY + lobes * 0.7 - r;
    #endif
    g = -q / max(r, 1e-4);
    #ifdef FINGERS
      for (int i = 0; i < 5; i++) {
        float fi = float(i) + seed * 7.0;
        float fa = (float(i) + 0.75 * h1(fi)) * 1.2566 + seed;
        vec2 dir = vec2(cos(fa), sin(fa));
        float reach = 0.62 + 0.33 * h1(fi + 3.1) + 0.3 * max(dir.x, 0.0);
        // An arm: thick where it leaves the body, thin at its tip.
        float t = clamp(dot(q, dir) / reach, 0.0, 1.0);
        vec2 da = q - dir * (t * reach);
        float arm = mix(0.17, 0.05, t) - length(da);
        // Gooey join with what is already there.
        float blend = clamp(0.5 + 0.5 * (arm - d) / 0.09, 0.0, 1.0);
        d = mix(d, arm, blend) + 0.09 * blend * (1.0 - blend);
        g = normalize(mix(g, -da / max(length(da), 1e-4), blend) + 1e-5);
        // The drop that left the tip.
        vec2 dd = q - dir * reach * (1.2 + 0.2 * h1(fi + 5.7));
        float drop = 0.045 + 0.055 * h1(fi + 9.2) - length(dd);
        if (drop > d) { d = drop; g = -dd / max(length(dd), 1e-4); }
      }
    #endif
    #ifdef FLOW
      splatRun(vRunA, vDrop.xy, spot, d, g);
      #if FLOW_RUNS > 1
        splatRun(vRunB, vDrop.zw, spot, d, g);
      #endif
    #endif
    return d;
  }
  float splatRise(float d) {
    float t = clamp(d / 0.1, 0.0, 1.0);
    float m = 1.0 - clamp(d / SPLAT_BODY, 0.0, 1.0);
    return 0.42 * sqrt(t * (2.0 - t)) + 0.58 * (1.0 - m * m);
  }
`;

const glsl = (value: number): string => (Number.isInteger(value) ? value.toFixed(1) : String(value));
const pair = (values: readonly [number, number]): string => `vec2(${glsl(values[0])}, ${glsl(values[1])})`;

/** The numbers of flow.ts for one level, ahead of `SPLAT_FIELD` in both shaders of a splat that flows. */
function flowNumbers(level: FlowLevel): string {
  return /* glsl */ `
    const vec2 FLOW_STEEP = ${pair(FLOW.steep)};
    const float FLOW_ROOT = ${glsl(FLOW.root)};
    const float FLOW_OUT = ${glsl(FLOW.out)};
    const float FLOW_SWELL = ${glsl(FLOW.swell)};
    const float FLOW_NECK = ${glsl(FLOW.neck)};
    const float FLOW_SAG_AFTER = ${glsl(FLOW.sagAfter)};
    const float FLOW_SAG_TIME = ${glsl(FLOW.sagTime)};
    const float FLOW_SAG_LEAST = ${glsl(FLOW.sagLeast)};
    const vec2 FLOW_PACE = ${pair(FLOW.pace)};
    const float FLOW_LIMIT = ${glsl(FLOW.limit)};
    const float FLOW_MARGIN = ${glsl(FLOW.margin)};
    const vec2 FLOW_DROP_TIME = ${pair(FLOW.dropTime)};
    const float FLOW_DROP_SIZE = ${glsl(FLOW.dropSize)};
    const float FLOW_SAG = ${glsl(level.sag)};
    const float FLOW_CHANCE = ${glsl(level.chance)};
    const vec2 FLOW_WAIT = ${pair(level.wait)};
    const vec2 FLOW_REACH = ${pair(level.reach)};
    const vec2 FLOW_BEAD = ${pair(level.bead)};
    const vec2 FLOW_AGAIN = ${pair(level.again)};
    const float FLOW_OFTEN = ${glsl(level.often)};
  `;
}

/**
 * `flowFollow` of flow.ts, for the vertices of anything a later drop can come down: how far along
 * the thread it is and how full, both 0 to 1.
 */
const FLOW_FOLLOW = /* glsl */ `
  #ifdef FLOW
    float flowEase(float x) { return 1.0 - exp(-x * x / (0.35 + x)); }
    vec2 flowFollow(float key, float later, float metres) {
      if (later <= 0.0) return vec2(0.0);
      float period = FLOW_AGAIN.x + FLOW_AGAIN.y * fract(key * 5.57);
      float turn = floor(later / period);
      if (fract(key * 1.91 + (turn + 1.0) * 0.618034) >= FLOW_OFTEN) return vec2(0.0);
      float phase = later - turn * period;
      float share = flowEase(phase / (FLOW_DROP_TIME.x + FLOW_DROP_TIME.y * metres));
      return vec2(share, smoothstep(0.0, 0.2, share) * (1.0 - smoothstep(0.7, 0.97, share)) * (1.0 - smoothstep(0.85, 1.0, phase / period)));
    }
  #endif
`;

/**
 * Where a splat's flow has got to, once per vertex and the same for all of them: `flowSteep`,
 * `flowSag`, `flowRun` and `roomOnDisc` of flow.ts, from what the instance already carries (its
 * matrix, seed, birth, kind and disc) and the slab's frame. Nothing is stored between frames.
 */
const FLOW_SETUP = /* glsl */ `
  #ifdef FLOW
    uniform vec3 uWallCentre, uWallUp, uWallHalf;
    vec3 flowRun(float index, float seed, float age, float steep, float sagEnd, float unit, vec2 fall, out vec2 drop) {
      drop = vec2(0.0);
      if (fract(seed * (1.37 + index * 2.11)) >= FLOW_CHANCE) return vec3(0.0);
      float since = age - (FLOW_WAIT.x + FLOW_WAIT.y * fract(seed * (4.71 + index * 1.53)));
      if (since <= 0.0) return vec3(0.0);
      float side = (fract(seed * (2.93 + index * 3.37)) - 0.5) * 0.7;
      // Metres the surface goes on below the middle of the splat, under this run.
      float room = dot(instanceMatrix[3].xyz - uWallCentre, uWallUp) + uWallHalf.y;
      if (aData.z > 2.5) {
        vec2 from = vec2(-fall.y, fall.x) * (side * unit) - aClip.xy;
        float b = dot(from, fall);
        float inside = b * b - dot(from, from) + aClip.z * aClip.z;
        room = inside > 0.0 ? sqrt(inside) - b : 0.0;
      }
      float bead = (FLOW_BEAD.x + FLOW_BEAD.y * fract(seed * (8.23 + index * 0.71))) * steep;
      float spare = min(room / unit - FLOW_MARGIN, FLOW_LIMIT) - (FLOW_ROOT + sagEnd + FLOW_OUT + bead);
      if (spare < 0.0) return vec3(0.0);
      float swell = smoothstep(0.0, FLOW_SWELL, since);
      float pace = FLOW_PACE.x + FLOW_PACE.y * fract(seed * (3.31 + index * 2.47));
      float reach = min((FLOW_REACH.x + FLOW_REACH.y * fract(seed * (6.19 + index * 1.29))) * steep, spare);
      float run = FLOW_OUT * swell + reach * flowEase(max(since - 0.8 * FLOW_SWELL, 0.0) / pace);
      vec2 follow = flowFollow(seed + index * 2.39, since - FLOW_SWELL - 3.0 * pace, run * unit);
      drop = vec2(follow.x * run, bead * FLOW_DROP_SIZE * follow.y);
      return vec3(side, run, bead * swell);
    }
    void flowSetup(float age, float grow) {
      vFlow = vec4(0.0, 0.0, 1.0, 0.0);
      vDrop = vec4(0.0);
      vRunA = vec3(0.0);
      #if FLOW_RUNS > 1
        vRunB = vec3(0.0);
      #endif
      vec3 n = normalize(instanceMatrix[2].xyz);
      // The slab and the discs, never the ground: see the DECAL_ constants.
      float steep = step(1.5, aData.z) * (1.0 - smoothstep(FLOW_STEEP.x, FLOW_STEEP.y, n.y));
      if (steep <= 0.0) return;
      float width = length(instanceMatrix[0].xyz);
      float height = length(instanceMatrix[1].xyz);
      // Gravity along the surface, then in the quad's own axes.
      vec3 down = n * n.y - vec3(0.0, 1.0, 0.0);
      vec2 fall = normalize(vec2(dot(down, instanceMatrix[0].xyz) / width, dot(down, instanceMatrix[1].xyz) / height));
      float seed = aData.x;
      float sagEnd = FLOW_SAG * steep * mix(FLOW_SAG_LEAST, 1.0, fract(seed * 7.77));
      vFlow = vec4(fall, width / height, sagEnd * (1.0 - exp(-max(age - FLOW_SAG_AFTER, 0.0) / FLOW_SAG_TIME)));
      // Metres for one unit of the field down the splat.
      float unit = 0.5 * grow * height;
      vec2 drop;
      vRunA = flowRun(0.0, seed, age, steep, sagEnd, unit, fall, drop);
      vDrop.xy = drop;
      #if FLOW_RUNS > 1
        vRunB = flowRun(1.0, seed, age, steep, sagEnd, unit, fall, drop);
        vDrop.zw = drop;
      #endif
    }
  #endif
`;

/**
 * A splat on a grid from -1 to 1: a lobed body, and with `fingers` five tapering arms thrown
 * mostly toward +x, each with a drop beyond its tip. It is not a sticker: the grid's vertices
 * rise with the thickness of the slime, `height` of the quad's half-width at the thickest (in the
 * headset a flat shape stays flat whatever its shading says), and what glitters inside it is
 * drawn where it would be seen through the gel, so each eye finds it at its own place. A dark
 * line where it meets the surface, a soft light around it.
 * Instances carry colour, (seed, birth time, one of the DECAL_ constants) and, on a disc, the
 * disc's centre and radius in the quad's own metres so nothing hangs past its edge.
 * With `flow` the slime goes on moving on the slab and the discs (flow.ts): the shape function
 * itself sags and sends runs down, so the relief, the outline and the shading move together.
 */
export function splatMaterial(fingers: boolean, glow: number, height: number, flow: FlowLevel | null = null): ShaderMaterial {
  const numbers = flow ? flowNumbers(flow) : "";
  return new ShaderMaterial({
    ...DECAL_BLEND,
    defines: { ...(fingers ? { FINGERS: 1 } : {}), ...(flow ? { FLOW: 1, FLOW_RUNS: flow.runs } : {}) },
    uniforms: {
      uTime: TIME,
      uGlow: { value: glow },
      uHeight: { value: height },
      uWallCentre: { value: new Vector3() },
      uWallUp: { value: new Vector3(0, 1, 0) },
      uWallHalf: { value: new Vector3(1, 1, 0) },
    },
    vertexShader: /* glsl */ `
      ${DECAL_VERTEX}
      ${numbers}
      ${SPLAT_FIELD}
      uniform float uHeight;
      attribute vec3 aClip;
      varying vec2 vUv, vLocal;
      varying vec3 vWorld;
      flat varying vec3 vClip;
      ${FLOW_FOLLOW}
      ${FLOW_SETUP}
      void main() {
        float age = uTime - aData.y;
        float grow = splatGrow(age);
        #ifdef FLOW
          flowSetup(age, grow);
        #endif
        vec2 g;
        float d = splatField(position.xy * 2.0 / grow, aData.x, g);
        // Metres for one unit of the field: it grows with the splat.
        float span = 0.5 * grow * min(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        float lift = uHeight * splatRise(max(d, 0.0)) * splatSettle(age) * span;
        vec4 world = instanceMatrix * vec4(position.xy, 0.0, 1.0);
        if (abs(aData.z - 1.0) < 0.5) world.y = groundHeight(world.xz) + 0.008;
        world.xyz += normalize(instanceMatrix[2].xyz) * lift;
        decalFrame(world.xyz);
        vUv = position.xy * 2.0;
        vLocal = position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        vWorld = world.xyz;
        vClip = aClip;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uGlow, uHeight;
      uniform vec3 uWallCentre, uWallUp, uWallHalf;
      varying vec3 vColor, vView, vMoon, vWorld;
      // Flat: a seed that drifts by one bit across a quad would redraw the splat on every line.
      flat varying vec3 vData, vClip;
      varying vec2 vUv, vLocal;
      ${DECAL_SHADE}
      ${numbers}
      ${SPLAT_FIELD}
      void main() {
        if (vData.z > 2.5) {
          if (distance(vLocal, vClip.xy) > vClip.z) discard;
        } else if (vData.z > 1.5) {
          vec3 w = vWorld - uWallCentre;
          if (abs(w.x) > uWallHalf.x || abs(dot(w, uWallUp)) > uWallHalf.y) discard;
        }
        float seed = vData.x;
        float age = uTime - vData.y;
        vec2 q = vUv / splatGrow(age);
        vec2 g;
        float d = splatField(q, seed, g);
        float cover = smoothstep(0.0, 0.035, d);
        float inside = max(d, 0.0);
        float height = splatRise(inside);
        // The slope the vertices cannot show between them, a little overstated so it reads from afar.
        float tall = uHeight * splatSettle(age);
        float slope = (splatRise(inside + 0.012) - splatRise(max(inside - 0.012, 0.0))) / 0.024;
        vec3 n = normalize(vec3(-g * slope * tall * 1.8, 1.0));
        vec3 col = decalShade(vColor, n, height, age);
        // Bubbles held inside the gel: seen through its surface, so shifted by how it is looked at.
        vec3 v = normalize(vView);
        #ifdef FLOW
          // They are carried down with the gel that holds them.
          vec2 sunk = splatLanded - v.xy / max(v.z, 0.3) * tall * height * 0.7;
        #else
          vec2 sunk = q - v.xy / max(v.z, 0.3) * tall * height * 0.7;
        #endif
        vec2 cell = floor(sunk * 9.0 + seed * 3.0);
        float pick = h1(cell.x * 7.13 + cell.y * 3.71 + seed);
        float size = 0.12 + 0.2 * h1(pick * 9.7);
        float bubble = step(0.72, pick) * (1.0 - smoothstep(size * 0.4, size, length(fract(sunk * 9.0 + seed * 3.0) - 0.5)));
        col += mix(vColor, vec3(1.0), 0.35) * bubble * 0.45 * height;
        float glow = uGlow * exp(-dot(q, q) * 1.6) * (0.2 + 0.5 * exp(-age * 4.0));
        // Where it meets the surface the slime keeps its own light off it: a thin dark line.
        float shade = 0.4 * smoothstep(-0.07, 0.0, d) * (1.0 - cover);
        gl_FragColor = vec4(col * cover + vColor * glow * (1.0 - cover) * (1.0 - shade), cover + shade);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * A drip running down from a splat, on a quad x from -0.5 to 0.5, y from 0 down to -1. The quad's
 * y axis is the full run; the drip grows into it, slower and slower, a bead at its tip.
 * It starts well inside the body it leaves and is drawn under it, so it comes out from under the
 * body's own edge. Each instance says in `aClip.x` how far down that edge is expected: the drip
 * is wide down to there, its root, and thins below.
 * With `flow`, once it has all but stopped a drop comes down it now and then (flow.ts).
 */
export function dripMaterial(flow: FlowLevel | null = null): ShaderMaterial {
  const numbers = flow ? flowNumbers(flow) : "";
  return new ShaderMaterial({
    ...DECAL_BLEND,
    defines: flow ? { FLOW: 1 } : {},
    uniforms: { uTime: TIME },
    vertexShader: /* glsl */ `
      ${DECAL_VERTEX}
      ${numbers}
      ${FLOW_FOLLOW}
      attribute vec3 aClip;
      varying vec2 vP;
      varying vec2 vSize;
      // Metres from the top of the drip down to the edge of the body it leaves.
      flat varying float vJoin;
      #ifdef FLOW
        // The later drop: metres down the drip, and how full it is.
        flat varying vec2 vFollow;
      #endif
      void main() {
        vJoin = aClip.x;
        float age = max(uTime - aData.y - 0.15, 0.0);
        float run = max(1.0 - exp(-age * (0.25 + 0.35 * fract(aData.x * 7.3))), 0.02);
        vec4 world = instanceMatrix * vec4(position.x, position.y * run, 0.0, 1.0);
        decalFrame(world.xyz);
        float width = length(instanceMatrix[0].xyz);
        float reach = length(instanceMatrix[1].xyz);
        #ifdef FLOW
          // Once the drip has all but stopped: three of its own time constants.
          vec2 follow = flowFollow(aData.x, age - 3.0 / (0.25 + 0.35 * fract(aData.x * 7.3)), reach);
          vFollow = vec2(follow.x * max(run * reach - 0.3 * width, 0.0), follow.y);
        #endif
        vP = vec2(position.x * width, -position.y * run * reach);
        vSize = vec2(width, run * reach);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vColor, vView, vMoon;
      flat varying vec3 vData;
      varying vec2 vP;
      varying vec2 vSize;
      flat varying float vJoin;
      #ifdef FLOW
        flat varying vec2 vFollow;
      #endif
      ${DECAL_SHADE}
      void main() {
        float bead = vSize.x * 0.3;
        float neck = vSize.x * 0.14;
        float tip = max(vSize.y - bead, 0.0);
        float radius = mix(neck, bead, smoothstep(tip - bead * 3.0, tip, vP.y));
        // The root: wide under the body, which hides it, and still wide where the drip comes out from
        // under the body's edge; from there it thins to the thread.
        radius = mix(bead * 0.9, radius, smoothstep(vJoin, vJoin + bead * 2.0, vP.y));
        #ifdef FLOW
          // A drop on its way down: the thread swells to the size of its bead where the drop is.
          float ds = (vP.y - vFollow.x) / (2.2 * bead);
          float bulge = max(1.0 - ds * ds, 0.0);
          radius = mix(radius, max(radius, bead), vFollow.y * bulge * bulge);
        #endif
        vec2 fromTip = vec2(vP.x, vP.y - tip);
        bool body = vP.y <= tip;
        // Round where it starts, should the body it leaves not cover that.
        vec2 fromTop = vec2(vP.x, min(vP.y - min(radius, tip), 0.0));
        float d = body ? radius - length(fromTop) : bead - length(fromTip);
        vec2 g = body ? -fromTop / max(length(fromTop), 1e-5) : -fromTip / max(length(fromTip), 1e-5);
        float limit = body ? radius : bead;
        float cover = smoothstep(0.0, 0.004, d);
        float e = clamp(d / max(limit, 1e-4), 0.0, 1.0);
        float height = sqrt(e * (2.0 - e));
        float slope = (1.0 - e) / max(height, 0.2);
        vec3 n = normalize(vec3(-g.x * slope, g.y * slope, 1.0));
        vec3 col = decalShade(vColor, n, height, uTime - vData.y);
        gl_FragColor = vec4(col * cover, cover);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Night sky on the inside of a sphere: zenith to horizon, the moon and its halo, two far ridges.
 * `uMoon` is where the moon is now: it crosses the sky as a round's clock (sky.ts), while the light
 * it gives the scene stays where `MOON` says. `uDawn` warms the sky from the ridges up, 0 to 1.
 */
export function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uMoon: { value: MOON.clone() }, uDawn: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMoon;
      uniform float uDawn;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float el = dir.y;
        float az = atan(dir.x, -dir.z);
        vec3 col = mix(vec3(0.05, 0.035, 0.16), vec3(0.012, 0.014, 0.06), smoothstep(0.1, 0.8, el));
        col = mix(vec3(0.05, 0.16, 0.2), col, smoothstep(-0.02, 0.28, el));
        // First light: peach along the ridges, rose above it, the top of the sky still the night's.
        // Warmest ahead and to the left, where the moon rises: the east of this hill.
        float east = 0.5 + 0.5 * cos(az + 0.5);
        vec3 warm = mix(vec3(1.0, 0.42, 0.16), vec3(0.62, 0.17, 0.3), smoothstep(0.0, 0.3, el));
        warm = mix(warm, vec3(0.1, 0.09, 0.3), smoothstep(0.18, 0.75, el)) * (0.45 + 0.55 * east * east);
        col = mix(col, warm, uDawn * (1.0 - 0.35 * smoothstep(0.3, 0.9, el)));
        float m = max(dot(dir, uMoon), 0.0);
        col += vec3(0.5, 0.55, 0.8) * (pow(m, 64.0) * 0.35 + pow(m, 8.0) * 0.08);
        col = mix(col, vec3(0.93, 0.94, 1.0), smoothstep(0.9990, 0.9994, m));
        float far = 0.05 + 0.03 * sin(az * 3.0 + 1.0) + 0.02 * sin(az * 7.0 + 2.0) + 0.012 * sin(az * 13.0);
        float near = 0.02 + 0.02 * sin(az * 5.0 + 4.0) + 0.012 * sin(az * 11.0 + 1.0);
        col = mix(col, mix(vec3(0.02, 0.03, 0.07), vec3(0.11, 0.05, 0.12), uDawn), 1.0 - smoothstep(far - 0.004, far + 0.004, el));
        col = mix(col, mix(vec3(0.012, 0.018, 0.045), vec3(0.05, 0.03, 0.08), uDawn), 1.0 - smoothstep(near - 0.004, near + 0.004, el));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

let glow: CanvasTexture | null = null;
/** A soft round light, shared by every halo. */
export function glowTexture(): CanvasTexture {
  if (glow) return glow;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.25, "rgba(255,255,255,0.45)");
  gradient.addColorStop(0.6, "rgba(255,255,255,0.1)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  glow = new CanvasTexture(canvas);
  return glow;
}

/** The cheap stand-in for bloom: an additive halo around something that glows. */
export function haloMaterial(color: Color, opacity = 0.5): SpriteMaterial {
  return new SpriteMaterial({
    map: glowTexture(),
    color: color.clone(),
    opacity,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}
