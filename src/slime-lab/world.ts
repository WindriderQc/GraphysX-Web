/**
 * Slime lab: the night hill. Everything here is dim on purpose, so that slime is the only thing
 * that glows: a slate slab and five wobbling discs to paint, two pots and a slingshot within reach.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  SphereGeometry,
  Sprite,
  Vector2,
  Vector3,
  Vector4,
  type Scene,
  type ShaderMaterial,
} from "three";
import { FORK, GONG, POTS, POT_RADIUS, TARGETS, TARGET_RADIUS, WALL, groundHeight, wallFrame } from "./field";
import { MOON, PALETTE, TIME, blobMaterial, glowTexture, haloMaterial, potMaterial, skyMaterial } from "./shaders";

export interface Pot {
  readonly x: number;
  readonly z: number;
  readonly color: number;
  /** Radius of its slime, metres. */
  readonly radius: number;
  /** The pot with its stump and its light, in the bench's own space: the game's third pot grows out of the ground. */
  readonly group: Group;
  /** False for a pot that is not there to dip a hand in: the game's third pot before it is earned, and during a lesson. */
  ready: boolean;
  readonly surface: Mesh<BufferGeometry, ShaderMaterial>;
  /** Start a ripple at a point of the pot's own xz plane. */
  ripple(x: number, z: number, height: number): void;
  /** Sink the surface under finger `hand` (0 or 1); depth 0 lets it rise back. */
  dent(hand: number, x: number, z: number, depth: number): void;
}

export interface Target {
  /** Swings on its foot; decals parented here follow the swing. */
  readonly pivot: Group;
  readonly disc: Mesh;
  /** World centre of the disc's front face and its facing, refreshed every frame. */
  readonly centre: Vector3;
  readonly normal: Vector3;
  /** Push it along a world direction. */
  kick(direction: Vector3, strength: number): void;
}

export interface World {
  /** Holds the pots and the slingshot; its height follows the player. */
  readonly station: Group;
  readonly pots: Pot[];
  /** One more pot on the bench, after the others: the game's third colour (field.ts, THIRD_POT). */
  addPot(spec: PotSpec): Pot;
  readonly targets: Target[];
  /** The disc that starts a round when slime lands on it, and the light that says so. */
  readonly gong: Target;
  readonly gongHalo: Sprite;
  /** Height of the slime in the pots, metres above the floor. */
  stationHeight: number;
  setStationHeight(height: number): void;
  /** Lower every disc and the gong into the hill (1) or stand them back up (0): a round clears the field. */
  tuck(share: number): void;
  /** Where the moon is in the sky (a unit vector) and how far the dawn has come, 0 to 1 (sky.ts). */
  setSky(moon: readonly [number, number, number], dawn: number): void;
  update(dt: number): void;
}

/** Grid lines packed tight where slime lands and spreading out toward the horizon. */
function spread(min: number, max: number, denseFrom: number, denseTo: number, step: number): number[] {
  const lines: number[] = [];
  for (let value = denseFrom, gap = step * 1.6; value > min; gap *= 1.6) lines.unshift((value -= gap));
  for (let value = denseFrom; value <= denseTo + 1e-6; value += step) lines.push(value);
  for (let value = denseTo, gap = step * 1.6; value < max; gap *= 1.6) lines.push((value += gap));
  return lines;
}

function ground(): Mesh {
  const xs = spread(-40, 40, -9, 9, 0.25);
  const zs = spread(-50, 20, -16, 2, 0.25);
  const positions: number[] = [];
  const colors: number[] = [];
  const low = new Color("#11243c");
  const high = new Color("#25506a");
  const tint = new Color();
  for (const z of zs) {
    for (const x of xs) {
      positions.push(x, groundHeight(x, z), z);
      const patch = 0.5 + 0.5 * Math.sin(x * 0.61 + z * 0.37) * Math.sin(x * 0.23 - z * 0.71 + 1.9);
      const clearing = Math.max(0, 1 - Math.hypot(x, z + 0.3) / 2.6);
      tint.copy(low).lerp(high, Math.min(1, 0.25 + 0.6 * patch + 0.35 * clearing));
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  const indices: number[] = [];
  for (let row = 0; row < zs.length - 1; row++) {
    for (let column = 0; column < xs.length - 1; column++) {
      const a = row * xs.length + column;
      const c = a + xs.length;
      indices.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true }));
  mesh.name = "Hill";
  return mesh;
}

function sky(): { group: Group; dome: Mesh<SphereGeometry, ShaderMaterial>; stars: Points<BufferGeometry, PointsMaterial> } {
  const group = new Group();
  const dome = new Mesh(new SphereGeometry(150, 32, 16), skyMaterial());
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  const positions: number[] = [];
  const colors: number[] = [];
  for (let index = 0; index < 700; index++) {
    const direction = new Vector3(Math.random() * 2 - 1, Math.random() * 0.94 + 0.06, Math.random() * 2 - 1).normalize();
    positions.push(direction.x * 140, direction.y * 140, direction.z * 140);
    const light = 0.25 + 0.75 * Math.random() ** 3;
    colors.push(light * 0.9, light * 0.93, light);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  // Drawn over the sky rather than in it, so that they can fade with the dawn.
  const stars = new Points(geometry, new PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true }));
  stars.frustumCulled = false;
  group.add(dome, stars);
  return { group, dome, stars };
}

/** Slate: a blue-grey stone with speckles and a few faint beds, so the slab is not a flat colour. */
function slate(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#3a4270";
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 1400; index++) {
    context.fillStyle = Math.random() > 0.5 ? "rgba(140,155,220,0.07)" : "rgba(8,10,30,0.10)";
    const size = 1 + Math.random() * 2.5;
    context.fillRect(Math.random() * 256, Math.random() * 256, size, size);
  }
  context.strokeStyle = "rgba(150,165,230,0.10)";
  for (let bed = 0; bed < 7; bed++) {
    const y = Math.random() * 256;
    context.lineWidth = 1 + Math.random() * 2;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(80, y + (Math.random() - 0.5) * 30, 170, y + (Math.random() - 0.5) * 30, 256, y + (Math.random() - 0.5) * 20);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}

function bullseye(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  for (const [radius, fill] of [[64, "#2b3460"], [47, "#4a5594"], [30, "#2b3460"], [13, "#6f7cc4"]] as const) {
    context.fillStyle = fill;
    context.beginPath();
    context.arc(64, 64, radius, 0, Math.PI * 2);
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The gong's face: hammered bronze with a sun in the middle. The same from every side, as a disc's cap may be mirrored. */
function sun(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  for (const [radius, fill] of [[64, "#5b3b14"], [59, "#d7a23f"], [46, "#a06c1c"], [42, "#e6bb58"]] as const) {
    context.fillStyle = fill;
    context.beginPath();
    context.arc(64, 64, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = "#6b4512";
  context.beginPath();
  for (let point = 0; point < 16; point++) {
    const reach = point % 2 ? 11 : 27;
    const angle = (point / 16) * Math.PI * 2;
    context.lineTo(64 + Math.cos(angle) * reach, 64 + Math.sin(angle) * reach);
  }
  context.fill();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function target(spec: { readonly x: number; readonly z: number; readonly post: number }, face: CanvasTexture): { root: Group; target: Target; tuck(share: number): void; step(dt: number): void } {
  const root = new Group();
  const foot = groundHeight(spec.x, spec.z);
  root.position.set(spec.x, foot, spec.z);
  root.rotation.y = Math.atan2(-spec.x, -spec.z);
  const pivot = new Group();
  const wood = new MeshLambertMaterial({ color: "#4a3a34" });
  const post = new Mesh(new CylinderGeometry(0.03, 0.045, spec.post, 8), wood);
  post.position.y = spec.post / 2;
  const disc = new Mesh(
    new CylinderGeometry(TARGET_RADIUS, TARGET_RADIUS, 0.05, 32).rotateX(Math.PI / 2),
    [wood, new MeshLambertMaterial({ map: face }), wood],
  );
  disc.position.y = spec.post;
  pivot.add(post, disc);
  root.add(pivot);
  const tilt = new Vector2();
  const swing = new Vector2();
  const local = new Vector3();
  const state: Target = {
    pivot,
    disc,
    centre: new Vector3(),
    normal: new Vector3(0, 0, 1),
    kick(direction, strength) {
      // Into the target's own frame: +z faces the player, +x is its right.
      local.copy(direction).applyAxisAngle(new Vector3(0, 1, 0), -root.rotation.y);
      swing.x += local.z * strength;
      swing.y -= local.x * strength;
    },
  };
  return {
    root,
    target: state,
    tuck(share) {
      root.position.y = foot - share * (spec.post + TARGET_RADIUS + 0.2);
      root.visible = share < 0.999;
    },
    step(dt) {
      swing.x += (-60 * tilt.x - 2.2 * swing.x) * dt;
      swing.y += (-60 * tilt.y - 2.2 * swing.y) * dt;
      tilt.addScaledVector(swing, dt);
      tilt.x = Math.max(-0.6, Math.min(0.6, tilt.x));
      tilt.y = Math.max(-0.6, Math.min(0.6, tilt.y));
      pivot.rotation.set(tilt.x, 0, tilt.y);
      disc.updateWorldMatrix(true, false);
      disc.getWorldPosition(state.centre);
      disc.getWorldDirection(state.normal);
      // The face slime lands on, not the middle of the disc's thickness.
      state.centre.addScaledVector(state.normal, 0.026);
    },
  };
}

/** Where a pot stands on the bench, the colour of its slime (an index in the palette), and its radius when it is not the lab's. */
export interface PotSpec {
  readonly x: number;
  readonly z: number;
  readonly color: number;
  readonly radius?: number;
}

function pot(spec: PotSpec): { group: Group; pot: Pot } {
  const group = new Group();
  group.position.set(spec.x, 0, spec.z);
  const color = PALETTE[spec.color];
  const radius = spec.radius ?? POT_RADIUS;
  // A smaller pot is the same pot, smaller: every measure follows its slime's radius.
  const size = radius / POT_RADIUS;
  const profile = [
    [0.001, -0.17], [0.1, -0.17], [0.165, -0.125], [0.188, -0.065], [0.176, -0.018],
    [POT_RADIUS + 0.014, 0.002], [POT_RADIUS + 0.02, 0.013], [POT_RADIUS + 0.002, 0.012],
  ].map(([wide, y]) => new Vector2(wide * size, y * size));
  const bowl = new Mesh(
    new LatheGeometry(profile, 28),
    new MeshLambertMaterial({ color: "#3b2c60", emissive: color, emissiveIntensity: 0.14, side: DoubleSide }),
  );
  const stump = new Mesh(new CylinderGeometry(0.2 * size, 0.25 * size, 1.5, 14), new MeshLambertMaterial({ color: "#2c2233" }));
  stump.position.y = -0.17 * size - 0.75;
  const surface = new Mesh<BufferGeometry, ShaderMaterial>(
    new RingGeometry(0.0005, radius, 48, 14).rotateX(-Math.PI / 2),
    potMaterial(color, radius),
  );
  group.add(bowl, stump, surface);
  // Slime that ran over the rim: three fat drops down the outside.
  for (const [angle, drop] of [[0.9, 0.05], [2.6, 0.075], [4.4, 0.04]] as const) {
    const run = new Mesh(new IcosahedronGeometry(1, 3), blobMaterial(color, 0.03));
    run.scale.set(0.017 * size, drop * size, 0.017 * size);
    run.position.set(Math.cos(angle) * 0.178 * size, -drop * 0.7 * size, Math.sin(angle) * 0.178 * size);
    group.add(run);
  }
  const halo = new Sprite(haloMaterial(color, 0.3));
  halo.position.y = 0.05;
  halo.scale.setScalar(0.85 * size);
  group.add(halo);
  const ripples = surface.material.uniforms.uRipple.value as Vector4[];
  const dents = surface.material.uniforms.uDent.value as Vector4[];
  let next = 0;
  return {
    group,
    pot: {
      x: spec.x,
      z: spec.z,
      color: spec.color,
      radius,
      group,
      ready: true,
      surface,
      ripple(x, z, height) {
        ripples[next].set(x, z, TIME.value, height);
        next = (next + 1) % ripples.length;
      },
      dent(hand, x, z, depth) {
        const dent = dents[hand];
        if (depth > 0) dent.set(x, z, depth, 0.04);
        else dent.z *= 0.8;
      },
    },
  };
}

/** A fork as wide as the player's shoulders: its pouch is drawn with both hands. */
function fork(): Group {
  const group = new Group();
  group.position.set(FORK.x, 0, FORK.z);
  const wood = new MeshLambertMaterial({ color: "#6e4d31" });
  const spread = 0.3;
  const neck = FORK.rise - spread;
  const post = new Mesh(new CylinderGeometry(0.034, 0.05, 1.6, 10), wood);
  post.position.y = neck - 0.8;
  group.add(post);
  for (const side of [-1, 1]) {
    const reach = Math.hypot(FORK.halfWidth, spread);
    const arm = new Mesh(new CylinderGeometry(0.022, 0.034, reach, 10), wood);
    arm.position.set((side * FORK.halfWidth) / 2, neck + spread / 2, 0);
    arm.rotation.z = -side * Math.atan2(FORK.halfWidth, spread);
    const knob = new Mesh(new SphereGeometry(0.032, 12, 10), new MeshBasicMaterial({ color: "#7df5e6" }));
    knob.position.set(side * FORK.halfWidth, FORK.rise, 0);
    group.add(arm, knob);
  }
  return group;
}

/**
 * The Watcher's own mushrooms, round the bench: the only ones that glow before a night is played.
 * The hill's are asleep until a marmot brings them light (glow.ts).
 */
function mushrooms(): Group {
  const group = new Group();
  const cap = new SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const stem = new CylinderGeometry(0.22, 0.3, 1, 6);
  const pale = new MeshLambertMaterial({ color: "#8d8fc0" });
  const places: [number, number, number, number][] = [[-0.95, -0.9, 0.05, 2], [1.05, -1.1, 0.04, 4], [-1.2, 0.6, 0.05, 2], [1.4, 0.5, 0.05, 4]];
  for (const [x, z, size, color] of places) {
    const y = groundHeight(x, z);
    const foot = new Mesh(stem, pale);
    foot.scale.set(size, size * 1.3, size);
    foot.position.set(x, y + size * 0.65, z);
    const head = new Mesh(cap, new MeshBasicMaterial({ color: PALETTE[color].clone().multiplyScalar(0.6) }));
    head.scale.set(size, size * 0.75, size);
    head.position.set(x, y + size * 1.2, z);
    const halo = new Sprite(haloMaterial(PALETTE[color], 0.22));
    halo.position.set(x, y + size * 1.4, z);
    halo.scale.setScalar(size * 7);
    group.add(foot, head, halo);
  }
  return group;
}

export function buildWorld(scene: Scene): World {
  const ambient = new HemisphereLight("#6f82d8", "#0d1020", 1.5);
  const night = ambient.color.clone();
  const morning = new Color("#d79aa8");
  const heavens = sky();
  scene.add(ambient);
  const moon = new DirectionalLight("#aebcff", 1.4);
  moon.position.copy(MOON).multiplyScalar(50);
  // The moon is behind what the player paints: a soft light from their side keeps it readable.
  const fill = new DirectionalLight("#8a9cf0", 1.1);
  fill.position.set(-0.42, 0.72, 0.55).multiplyScalar(50);
  scene.add(moon, fill, heavens.group, ground(), mushrooms());

  const frame = wallFrame();
  const slab = new Mesh(new BoxGeometry(WALL.width, WALL.height, 0.24), new MeshLambertMaterial({ map: slate() }));
  slab.position.set(frame.centre[0] - frame.normal[0] * 0.12, frame.centre[1] - frame.normal[1] * 0.12, frame.centre[2] - frame.normal[2] * 0.12);
  slab.rotation.x = -WALL.tilt;
  slab.name = "Slab";
  // A darker stone behind it, a hand wider all round: the slab reads as an object, not a cut-out.
  const back = new Mesh(new BoxGeometry(WALL.width + 0.22, WALL.height + 0.22, 0.2), new MeshLambertMaterial({ color: "#1d2242" }));
  back.position.copy(slab.position).addScaledVector(new Vector3(...frame.normal), -0.06);
  back.rotation.x = -WALL.tilt;
  scene.add(slab, back);

  const face = bullseye();
  const built = TARGETS.map((spec) => target(spec, face));
  const gong = target(GONG, sun());
  const gongHalo = new Sprite(haloMaterial(PALETTE[3], 0.4));
  gongHalo.position.set(0, GONG.post, 0.04);
  gongHalo.scale.setScalar(1.5);
  gong.target.pivot.add(gongHalo);
  built.push(gong);
  for (const { root } of built) scene.add(root);

  const station = new Group();
  station.name = "Station";
  const pots = POTS.map((spec) => pot(spec));
  for (const { group } of pots) station.add(group);
  station.add(fork());
  scene.add(station);

  const flies = 36;
  const home = new Float32Array(flies * 4);
  for (let index = 0; index < flies; index++) {
    const x = (Math.random() * 2 - 1) * 6;
    const z = -9 + Math.random() * 10;
    home.set([x, groundHeight(x, z) + 0.4 + Math.random() * 2.2, z, Math.random() * 40], index * 4);
  }
  const flyGeometry = new BufferGeometry();
  flyGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(flies * 3), 3));
  const fireflies = new Points(flyGeometry, new PointsMaterial({
    map: glowTexture(), color: "#ffe9a0", size: 0.09, transparent: true, depthWrite: false, blending: AdditiveBlending,
  }));
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  const world: World = {
    station,
    pots: pots.map(({ pot: made }) => made),
    addPot(spec) {
      const more = pot(spec);
      station.add(more.group);
      world.pots.push(more.pot);
      return more.pot;
    },
    targets: built.slice(0, TARGETS.length).map(({ target: made }) => made),
    gong: gong.target,
    gongHalo,
    stationHeight: 0.98,
    setStationHeight(height) {
      world.stationHeight = height;
      station.position.y = height;
    },
    tuck(share) {
      for (const one of built) one.tuck(share);
    },
    setSky(direction, dawn) {
      (heavens.dome.material.uniforms.uMoon.value as Vector3).set(...direction);
      heavens.dome.material.uniforms.uDawn.value = dawn;
      // First light: the stars go out, and what the sky gives the hill warms a little.
      heavens.stars.material.opacity = 1 - 0.92 * dawn;
      ambient.color.copy(night).lerp(morning, dawn * 0.6);
      ambient.intensity = 1.5 + 0.25 * dawn;
    },
    update(dt) {
      for (const { step } of built) step(dt);
      const positions = flyGeometry.getAttribute("position");
      const time = TIME.value;
      for (let index = 0; index < flies; index++) {
        const phase = home[index * 4 + 3];
        positions.setXYZ(
          index,
          home[index * 4] + Math.sin(time * 0.5 + phase) * 0.45,
          home[index * 4 + 1] + Math.sin(time * 0.7 + phase * 2) * 0.22,
          home[index * 4 + 2] + Math.cos(time * 0.4 + phase) * 0.45,
        );
      }
      positions.needsUpdate = true;
    },
  };
  world.setStationHeight(world.stationHeight);
  return world;
}
