/**
 * Slime lab: the marmots and their burrows. They only draw what `round.ts` decides: how far out
 * each one is, whether it is golden, whether it has just been hit. The one warm thing on a cold
 * hill, so they read at a glance; a hit one takes the colour of the slime that got it, and keeps
 * on its fur the blob that landed there, flattened (splash.ts): never more slime than was thrown.
 *
 * The same marmots sit in the game's night class (lesson.ts), as young ones: smaller, they shake
 * their head at a wrong colour and dance at the right one instead of being dizzy.
 *
 * And the nights of the game's season show on them (traits.ts): twins move as one and share a pale
 * light, a shy one peeks over the edge of its burrow with wide eyes, one that asks for a colour
 * carries a drop of it over its head and dances when it is given, and the Doyenne at her farewell
 * is a little bigger than anyone.
 */
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type ShaderMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BURROWS, MARMOT, groundHeight, groundNormal } from "./field";
import { PALETTE, TIME, blobMaterial, haloMaterial } from "./shaders";
import { gobShape } from "./splash";

const FUR = "#9b7452";
const PALE = "#dcbd90";
const DARK = "#2b1d1a";
const PLAIN = new Color("#ffffff");
const FUR_GLOW = new Color("#3a2618");
const GOLD = new Color("#ffcf4a");
const GOLD_GLOW = new Color("#c98a12");
/** The pale light two twins share until they are hit. */
const TWIN = new Color("#cfe0ff");
/** The Doyenne at her farewell, against any other marmot. */
const ELDER = 1.16;
/** The drop of colour a marmot asks for: how big its picture is, and how high over the burrow its middle floats, metres. */
const WISH = { size: 0.44, high: 0.93 } as const;

let drop: CanvasTexture | null = null;
/**
 * A drop of slime, drawn once and tinted by whoever shows it: white inside a dark rim, so that it
 * reads as a drop of one colour over a hill lit in all three, with a soft light of that colour
 * round it.
 */
function dropTexture(): CanvasTexture {
  if (drop) return drop;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const light = context.createRadialGradient(64, 74, 8, 64, 74, 62);
  light.addColorStop(0, "rgba(255,255,255,0.5)");
  light.addColorStop(0.6, "rgba(255,255,255,0.14)");
  light.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = light;
  context.fillRect(0, 0, 128, 128);
  // Pointed at the top, round at the bottom.
  context.beginPath();
  context.moveTo(64, 20);
  context.bezierCurveTo(70, 44, 94, 58, 94, 80);
  context.arc(64, 80, 30, 0, Math.PI);
  context.bezierCurveTo(34, 58, 58, 44, 64, 20);
  context.closePath();
  context.lineJoin = "round";
  context.lineWidth = 9;
  context.strokeStyle = "rgba(6, 6, 26, 0.9)";
  context.stroke();
  context.fillStyle = "#ffffff";
  context.fill();
  // A darker crescent low on one side gives it its roundness.
  context.beginPath();
  context.arc(64, 80, 21, 0.25, 1.75);
  context.lineWidth = 6;
  context.lineCap = "round";
  context.strokeStyle = "rgba(6, 6, 26, 0.22)";
  context.stroke();
  drop = new CanvasTexture(canvas);
  return drop;
}
const AHEAD = new Vector3(0, 0, 1);
/** The marmot as a rough egg, feet at the origin: where a gob of slime can sit on its fur. */
const CORE = new Vector3(0, 0.27, 0.03);
const GIRTH = new Vector3(0.2, 0.34, 0.2);

/** One piece of a model, in one colour, ready to be merged with the others. */
function part(geometry: BufferGeometry, color: string, at: readonly [number, number, number], scale: readonly [number, number, number] = [1, 1, 1]): BufferGeometry {
  geometry.scale(...scale).translate(...at);
  const tint = new Color(color);
  const colors = new Float32Array(geometry.getAttribute("position").count * 3);
  for (let index = 0; index < colors.length; index += 3) tint.toArray(colors, index);
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}
const ball = (radius: number): BufferGeometry => new SphereGeometry(radius, 14, 10);
const pair = (make: (side: number) => BufferGeometry): BufferGeometry[] => [make(-1), make(1)];

/** Feet at the origin, facing +z, 62 cm to the tip of the ears. One draw call. */
function bodyGeometry(): BufferGeometry {
  return mergeGeometries([
    part(ball(0.19), FUR, [0, 0.12, 0], [1, 1.28, 0.96]),
    part(ball(0.15), PALE, [0, 0.1, 0.075], [0.82, 1.15, 0.62]),
    part(ball(0.155), FUR, [0, 0.44, 0.04]),
    ...pair((side) => part(ball(0.07), PALE, [side * 0.068, 0.395, 0.15])),
    part(ball(0.026), DARK, [0, 0.435, 0.207]),
    part(new BoxGeometry(0.05, 0.046, 0.012), "#f3efe2", [0, 0.35, 0.207]),
    ...pair((side) => part(ball(0.042), FUR, [side * 0.105, 0.575, 0])),
    ...pair((side) => part(ball(0.024), "#c98a8a", [side * 0.105, 0.575, 0.026])),
    ...pair((side) => part(ball(0.05), FUR, [side * 0.15, 0.2, 0.13])),
  ]);
}

/** Where the eyes are on the body; their geometry is built around this point so they can squint. */
const EYES: readonly [number, number, number] = [0, 0.478, 0.16];
function eyeGeometry(): BufferGeometry {
  return mergeGeometries([
    ...pair((side) => part(ball(0.037), "#f6fbff", [side * 0.062, 0, -0.004])),
    ...pair((side) => part(ball(0.021), DARK, [side * 0.062, 0, 0.022])),
    ...pair((side) => part(ball(0.007), "#ffffff", [side * 0.062 - 0.008, 0.01, 0.04])),
  ]);
}

/** Every hole in one mesh and every mound of earth in another, laid on the hill. */
function burrows(): Group {
  const holes: BufferGeometry[] = [];
  const mounds: BufferGeometry[] = [];
  const turn = new Quaternion();
  const placed = new Matrix4();
  const normal = new Vector3();
  const at = new Vector3();
  for (const burrow of BURROWS) {
    normal.set(...groundNormal(burrow.x, burrow.z));
    turn.setFromUnitVectors(AHEAD, normal);
    at.set(burrow.x, groundHeight(burrow.x, burrow.z), burrow.z);
    // Above the ground decals (8 mm), so slime around a burrow never paints over the hole.
    placed.compose(at.clone().addScaledVector(normal, 0.02), turn, new Vector3(1, 1, 1));
    holes.push(new CircleGeometry(0.25, 24).applyMatrix4(placed));
    placed.compose(at, turn, new Vector3(1, 1, 0.55));
    mounds.push(new TorusGeometry(0.285, 0.075, 8, 22).applyMatrix4(placed));
  }
  const group = new Group();
  group.name = "Burrows";
  group.add(
    new Mesh(mergeGeometries(mounds), new MeshLambertMaterial({ color: "#4b3b55" })),
    new Mesh(mergeGeometries(holes), new MeshBasicMaterial({ color: "#010104" })),
  );
  return group;
}

/**
 * What is drawn of one marmot: a round's (round.ts), or a pupil of the night class (lesson.ts).
 * `no` is a pupil's only: the seconds left of the head it shakes at a wrong colour. A marmot that
 * has it is a young one, and its "stunned" is the dance of a right answer.
 */
export interface MarmotLook {
  readonly out: number;
  readonly phase: "hidden" | "rising" | "out" | "sinking" | "stunned";
  readonly golden: boolean;
  readonly patient?: boolean;
  readonly no?: number;
  /** The burrow of its twin, or -1 (round.ts). */
  readonly twin?: number;
  /** Seconds it still peeks before coming out. */
  readonly peek?: number;
  /** The colour it asks for, an index in the palette, or -1; and whether it was given it. */
  readonly wish?: number;
  readonly granted?: boolean;
  /** Which of the Doyenne's farewells it is, 0 for any other marmot. */
  readonly bow?: number;
}

/** A young marmot's size, against a grown one's. The ball a blob has to meet stays the same. */
const YOUNG = 0.84;

interface View {
  readonly root: Group;
  readonly body: Mesh<BufferGeometry, MeshLambertMaterial>;
  readonly eyes: Mesh;
  readonly gob: Mesh<IcosahedronGeometry, ShaderMaterial>;
  readonly halo: Sprite;
  /** The drop of colour a marmot asks for, over its head. */
  readonly wish: Sprite;
  readonly tint: Color;
  readonly ground: number;
  readonly facing: number;
  /** 1 just after a hit, easing back to 0: the squash and the wobble. */
  squash: number;
  slimed: boolean;
  /** The blob that left the gob: its radius, and the seconds since it landed. */
  gobRadius: number;
  gobAge: number;
}

/** Comes out a little too far, then settles: 0 at 0, 1 at 1. */
const spring = (share: number): number => 1 + 2.2 * (share - 1) ** 3 + 1.2 * (share - 1) ** 2;

export class Marmots {
  readonly group = new Group();
  private readonly views: View[];
  private readonly local = new Vector3();

  constructor() {
    this.group.name = "Marmots";
    this.group.add(burrows());
    const body = bodyGeometry();
    const eyes = eyeGeometry();
    const gob = new IcosahedronGeometry(1, 3);
    const gaze = new MeshBasicMaterial({ vertexColors: true });
    this.views = BURROWS.map((burrow) => {
      const root = new Group();
      const ground = groundHeight(burrow.x, burrow.z);
      const facing = Math.atan2(-burrow.x, -burrow.z);
      root.position.set(burrow.x, ground - MARMOT.depth, burrow.z);
      root.rotation.y = facing;
      root.visible = false;
      const view: View = {
        root,
        body: new Mesh(body, new MeshLambertMaterial({ vertexColors: true, emissive: FUR_GLOW, emissiveIntensity: 0.4 })),
        eyes: new Mesh(eyes, gaze),
        gob: new Mesh(gob, blobMaterial(PALETTE[0], 0.08)),
        halo: new Sprite(haloMaterial(GOLD, 0.45)),
        wish: new Sprite(new SpriteMaterial({ map: dropTexture(), color: PALETTE[0].clone(), transparent: true, depthWrite: false })),
        tint: new Color(),
        ground,
        facing,
        squash: 0,
        slimed: false,
        gobRadius: 0,
        gobAge: 0,
      };
      view.eyes.position.set(...EYES);
      view.halo.position.set(0, 0.32, 0.05);
      view.halo.scale.setScalar(1.25);
      view.wish.position.set(0, WISH.high, 0);
      view.gob.visible = view.halo.visible = view.wish.visible = false;
      root.add(view.body, view.eyes, view.gob, view.halo, view.wish);
      this.group.add(root);
      return view;
    });
  }

  /** Middle of the ball a blob has to meet, where the marmot is now. */
  centre(burrow: number, out: Vector3): Vector3 {
    const view = this.views[burrow];
    return out.set(BURROWS[burrow].x, view.root.position.y + MARMOT.rise, BURROWS[burrow].z);
  }

  /**
   * A blob of this radius landed on this marmot: it stays on the side it came from, as the ball
   * it was and then flattened into a patch (splash.ts), and the fur takes the colour.
   */
  slime(burrow: number, point: Vector3, color: Color, radius: number): void {
    const view = this.views[burrow];
    view.tint.copy(color);
    view.slimed = true;
    view.squash = 1;
    view.root.updateWorldMatrix(true, false);
    const side = view.root.worldToLocal(this.local.copy(point)).sub(CORE);
    if (side.lengthSq() < 1e-8) side.copy(AHEAD);
    side.normalize();
    view.gob.quaternion.setFromUnitVectors(AHEAD, side);
    view.gob.position.copy(side).multiply(GIRTH).add(CORE);
    view.gobRadius = radius;
    view.gobAge = 0;
    this.shape(view);
    (view.gob.material.uniforms.uColor.value as Color).copy(color);
    view.gob.visible = true;
    view.halo.material.color.copy(color);
  }

  private shape(view: View): void {
    const { wide, thick } = gobShape(view.gobRadius, view.gobAge);
    view.gob.scale.set(wide, wide, thick);
  }

  /** The gob on this burrow's marmot: its half-widths across the fur and out of it, metres. Null when it has none. */
  gob(burrow: number): { wide: number; thick: number } | null {
    const view = this.views[burrow];
    return view?.gob.visible ? { wide: view.gob.scale.x, thick: view.gob.scale.z } : null;
  }

  /** `round`: whoever decides what the marmots do now, a round of the night or a lesson of the class. */
  update(dt: number, round: { readonly marmots: readonly MarmotLook[] }): void {
    this.views.forEach((view, burrow) => {
      const marmot = round.marmots[burrow];
      const shown = marmot.out > 0.001;
      view.root.visible = shown;
      if (!shown) {
        view.slimed = view.gob.visible = view.wish.visible = false;
        view.squash = 0;
        return;
      }
      // A shy one comes up slowly to look over the edge, without the spring of the others.
      const peeking = (marmot.peek ?? 0) > 0 && marmot.phase === "rising";
      const out = marmot.phase === "rising" && !peeking ? spring(marmot.out) : marmot.out;
      view.root.position.y = view.ground + (out - 1) * MARMOT.depth;
      // A pupil of the class: a young one, glad where a marmot of the night is dizzy.
      const pupil = marmot.no !== undefined;
      // Given the colour it asked for, a marmot of the night is as glad as a pupil with the right answer.
      const glad = marmot.phase === "stunned" && (pupil || !!marmot.granted);
      const no = pupil && (marmot.no ?? 0) > 0 && !glad;
      const dizzy = !pupil && marmot.phase === "stunned" && !glad;
      // Twins move as one: they look left and right together.
      const twin = marmot.twin !== undefined && marmot.twin >= 0;
      const own = TIME.value + (twin ? Math.min(burrow, marmot.twin ?? burrow) : burrow) * 1.7;
      view.root.scale.setScalar(pupil ? YOUNG : (marmot.bow ?? 0) > 0 ? ELDER : 1);
      // The right colour: it hops on the spot, turning from side to side.
      if (glad) view.root.position.y += 0.1 * Math.abs(Math.sin(TIME.value * 8.5));
      // One that waits to be hit (the first night's first marmot) hops on the spot: look at me.
      if (marmot.patient && marmot.phase === "out") view.root.position.y += 0.05 * Math.abs(Math.sin(TIME.value * 4.2));
      view.squash = Math.max(0, view.squash - dt * 2.6);
      if (view.gob.visible) {
        view.gobAge += dt;
        this.shape(view);
      }
      const wide = 1 + 0.24 * view.squash * Math.cos(TIME.value * 26);
      view.body.scale.set(wide, (1 + 0.025 * Math.sin(own * 3.1)) / wide, wide);
      // Out and watching: it looks left and right. Hit: it sways on the spot. In class, a wrong
      // colour makes it shake its head, quick and small, and the right one makes it dance.
      const turn = dizzy ? 0.5 * Math.sin(TIME.value * 13) : glad ? 0.75 * Math.sin(TIME.value * 6.5) : no ? 0.5 * Math.sin(TIME.value * 19) : peeking ? 0.55 * Math.sin(own * 4.2) : 0.3 * Math.sin(own * 1.3);
      view.root.rotation.y = view.facing + turn;
      view.root.rotation.z = dizzy ? 0.17 * Math.sin(TIME.value * 11) : glad ? 0.1 * Math.sin(TIME.value * 8.5) : 0;
      // Peeking, its eyes are wide open and do not blink.
      view.eyes.scale.y = dizzy ? 0.16 : peeking ? 1.25 : own % 2.3 < 0.09 ? 0.1 : 1;
      const slimed = view.slimed ? 1 : 0;
      const look = view.body.material;
      look.color.copy(marmot.golden ? GOLD : PLAIN).lerp(view.tint, slimed * 0.7);
      // Enough glow to read as slimed from across the hill, not so much that the shape goes flat.
      look.emissive.copy(marmot.golden ? GOLD_GLOW : FUR_GLOW).lerp(view.tint, slimed * 0.6);
      look.emissiveIntensity = (marmot.golden ? 0.6 : 0.4) + 0.25 * slimed;
      view.halo.visible = marmot.golden || view.slimed || twin;
      if (!view.slimed) view.halo.material.color.copy(marmot.golden ? GOLD : TWIN);
      // The twins' own light is wider and steadier than the golden one's: it is how a pair is told
      // from two marmots that happen to be out together, and the body hides the middle of it.
      const paired = twin && !view.slimed && !marmot.golden;
      view.halo.scale.setScalar(paired ? 1.6 : 1.25);
      view.halo.material.opacity = (paired ? 0.6 : 0.34) + 0.12 * Math.sin(own * 6);
      // The colour it asks for, in a drop of light over its head, until slime of any colour meets it.
      const asks = (marmot.wish ?? -1) >= 0 && !view.slimed && marmot.phase !== "stunned";
      view.wish.visible = asks;
      if (asks) {
        view.wish.material.color.copy(PALETTE[marmot.wish ?? 0] ?? PLAIN);
        view.wish.scale.setScalar(WISH.size * (1 + 0.07 * Math.sin(own * 5)));
        view.wish.position.y = WISH.high + 0.03 * Math.sin(own * 2.4);
      }
    });
  }
}
