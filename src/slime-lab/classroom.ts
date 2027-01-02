/**
 * Slime et Marmottes: what the night class is made of on the hill (school.ts says when each thing
 * shows, lesson.ts what it means). Nothing here is a menu: the lantern and the mushrooms are things
 * slime is thrown at.
 *
 * - The lantern of knowledge, at the player's left where the gong's mirror image would be: a round
 *   paper lantern hanging from a crook, its face as big as a disc. Slime sticks to it, and opens the
 *   class. Three draw calls: the wood, the lantern, its light.
 * - The four lanterns of the subjects, on a line stretched in front of the slab: they come out of
 *   the hill when the class opens, each with its pictogram and its name, and slime on one chooses
 *   its subject. Nine draw calls while they are out, none otherwise.
 * - Two mushrooms, a small one and a big one, that come out of the ground the first time only, to
 *   ask the level.
 * - The placard each young marmot holds up above its head (placard.ts paints it), turned to the
 *   player whatever the marmot does.
 * - The sign behind each pot that says what its colour means, and the light that beats over a pot
 *   to show it.
 * - A trial board of every picture the lists use, for the headset: only when the address asks.
 *
 * Unlit, like everything that glows here: no light is added to the scene.
 */
import {
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BURROWS, GARLAND, LANTERN, POTS, POT_RADIUS, SPROUTS, groundHeight, sproutCentre } from "./field";
import { PLACARD_PIXELS, POT_SIGN_PIXELS, POT_SIGN_RATIO, PLACARD_RATIO, paintPlacard, paintPotSign, placardSize, type PlacardFace } from "./placard";
import { PALETTE, TIME, haloMaterial } from "./shaders";

const FONT = 'system-ui, "Segoe UI", sans-serif';
/** Where the player's eyes are, near enough: what is to be read is turned to them. */
const EYES = new Vector3(0, 1.6, 0);
/** The lantern's own light: the violet of the palette, which is neither a pot's colour nor the gong's gold. */
const LAMPLIGHT = PALETTE[4];
const css = (color: Color): string => `#${color.getHexString()}`;

// ---------------------------------------------------------------- the lanterns

/** Seconds a lantern takes to go down into the hill, or to come back. */
const TUCK = 0.7;
/** How thick a lantern is. */
const DRUM = 0.16;
/** Where, on a lantern's picture, its paper and its wood are a plain colour: the parts that are not its face take their colour there. */
const PAPER_AT = new Vector2(0.035, 0.035);
const WOOD_AT = new Vector2(0.965, 0.035);
const INK = "#2b1f55";
const WOOD = "#4a3a34";

/** What is painted on a lantern's paper: the picture is 512 wide, its middle is the face's, and the pen writes centred in ink. */
type Sign = (context: CanvasRenderingContext2D) => void;

/** Two lines of signs, the second smaller: what the lantern of knowledge and two of the subjects show. */
const written = (top: string, bottom: string, high: number, size: number): Sign => (context) => {
  context.font = `800 ${size}px ${FONT}`;
  context.fillText(top, 256, high);
  context.font = `800 ${Math.round(size * 0.62)}px ${FONT}`;
  context.fillText(bottom, 256, high + size * 0.82);
};

/** The lantern of knowledge: figures and letters, what the class teaches. */
const KNOWLEDGE: Sign = written("1 2 3", "a b c", 214, 168);

/**
 * The pictogram of each subject. None is an emoji: a lantern must read the same on every device.
 * Maths is figures and their signs, French is letters and their accents, English is a word said
 * aloud, sciences is a flask.
 */
const PICTOGRAMS: Record<string, Sign> = {
  maths: written("1 2 3", "+  ×  =", 166, 150),
  francais: written("a b c", "é  à  ç", 158, 150),
  anglais: (context) => {
    context.lineWidth = 14;
    context.lineJoin = "round";
    context.strokeStyle = INK;
    context.fillStyle = "#fffdf2";
    context.beginPath();
    context.roundRect(84, 92, 344, 180, 46);
    context.fill();
    context.stroke();
    // Its tail, open onto the bubble.
    context.beginPath();
    context.moveTo(168, 265);
    context.lineTo(148, 336);
    context.lineTo(240, 265);
    context.fill();
    context.stroke();
    context.fillStyle = INK;
    context.font = `800 92px ${FONT}`;
    context.fillText("Hello!", 256, 186);
  },
  sciences: (context) => {
    const flask = (): void => {
      context.beginPath();
      context.moveTo(222, 84);
      context.lineTo(222, 168);
      context.lineTo(140, 306);
      context.quadraticCurveTo(126, 336, 162, 336);
      context.lineTo(350, 336);
      context.quadraticCurveTo(386, 336, 372, 306);
      context.lineTo(290, 168);
      context.lineTo(290, 84);
    };
    context.lineWidth = 14;
    context.lineJoin = context.lineCap = "round";
    context.strokeStyle = INK;
    // What it holds, in the lantern's own violet: never a pot's colour.
    context.save();
    flask();
    context.clip();
    context.fillStyle = "#9a7bff";
    context.fillRect(0, 240, 512, 120);
    context.restore();
    flask();
    context.stroke();
    context.beginPath();
    context.moveTo(202, 84);
    context.lineTo(310, 84);
    context.stroke();
    for (const [x, y, radius] of [[244, 212, 11], [272, 178, 8], [250, 140, 6]]) {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }
  },
};

/** A subject's lantern: its pictogram, and its name under it. */
const subjectSign = (key: string, name: string): Sign => (context) => {
  PICTOGRAMS[key]?.(context);
  context.fillStyle = INK;
  context.font = `800 60px ${FONT}`;
  context.fillText(name, 256, 414);
};

/**
 * A lantern's face: lit paper with its ribs, and its sign. The corners of the picture, which a
 * round face never shows, hold the plain paper and the plain wood the rest of the lantern is made of.
 */
function lanternFace(sign: Sign): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#e9dcff";
  context.fillRect(0, 0, 512, 512);
  context.fillStyle = "#4a3552";
  context.fillRect(456, 456, 56, 56);
  const paper = context.createRadialGradient(256, 236, 20, 256, 256, 256);
  paper.addColorStop(0, "#fffdf2");
  paper.addColorStop(0.62, "#f1e6ff");
  paper.addColorStop(1, "#b9a3ee");
  context.fillStyle = paper;
  context.beginPath();
  context.arc(256, 256, 254, 0, Math.PI * 2);
  context.fill();
  // The ribs of a paper lantern, and its rim.
  context.strokeStyle = "rgba(90, 66, 150, 0.22)";
  context.lineWidth = 3;
  for (let rib = 1; rib < 8; rib++) {
    const y = rib * 64;
    const half = Math.sqrt(Math.max(0, 250 * 250 - (y - 256) ** 2));
    context.beginPath();
    context.moveTo(256 - half, y);
    context.quadraticCurveTo(256, y + 9, 256 + half, y);
    context.stroke();
  }
  context.strokeStyle = "#4a3552";
  context.lineWidth = 16;
  context.beginPath();
  context.arc(256, 256, 246, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = INK;
  context.textAlign = "center";
  context.textBaseline = "middle";
  sign(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Give every vertex of a piece one spot of the lantern's picture: a plain colour. */
function plain(piece: BufferGeometry, at: Vector2): BufferGeometry {
  const uv = piece.getAttribute("uv");
  for (let index = 0; index < uv.count; index++) uv.setXY(index, at.x, at.y);
  return piece;
}

/** What slime meets of a lantern: the middle of its paper face and the way it looks, in the world, and what a splat hangs on to. */
export interface LanternFace {
  readonly pivot: Group;
  readonly centre: Vector3;
  readonly normal: Vector3;
}

/** Where a lantern hangs: `post` is the height of the middle of its face above the ground, `radius` the paper face slime lands on. */
export interface LanternPlace {
  readonly x: number;
  readonly z: number;
  readonly post: number;
  readonly radius: number;
}

/**
 * A round paper lantern that swings from what it hangs on, turned to the player. The lantern of
 * knowledge hangs from a crook of its own; one with a `line` hangs from that line instead, whose
 * ground it is measured from, and has no wood of its own.
 */
export class Lantern {
  readonly root = new Group();
  readonly face: LanternFace;
  readonly radius: number;
  /** 0 standing, 1 down in the hill. */
  tucked = 0;
  /** How brightly it is lit, 0 to 1, as last drawn. */
  lit = 0;
  /** How high above its ground it hangs from. */
  readonly height: number;
  private readonly foot: number;
  private readonly front = new Object3D();
  private readonly paper: MeshBasicMaterial;
  private readonly halo: Sprite;
  private readonly tilt = new Vector2();
  private readonly swing = new Vector2();
  private readonly local = new Vector3();

  constructor(place: LanternPlace = LANTERN, sign: Sign = KNOWLEDGE, line: { readonly ground: number } | null = null) {
    const { radius } = place;
    this.radius = radius;
    this.root.name = "Lantern";
    this.foot = line ? line.ground : groundHeight(place.x, place.z);
    this.root.position.set(place.x, this.foot, place.z);
    this.root.rotation.y = Math.atan2(-place.x, -place.z);
    const crook = place.post + radius + 0.22;
    this.height = crook - 0.02;
    // The lantern swings from the arm: a round drum of paper, a wooden cap above and below.
    const pivot = new Group();
    pivot.position.y = this.height;
    const drop = -(this.height - place.post);
    // Its side is plain paper; its two round faces carry the picture, the right way up.
    this.paper = new MeshBasicMaterial({ map: lanternFace(sign) });
    const lamp = new Mesh(
      mergeGeometries([
        plain(new CylinderGeometry(radius, radius, DRUM, 40, 1, true).rotateX(Math.PI / 2), PAPER_AT).translate(0, drop, 0),
        new CircleGeometry(radius, 40).translate(0, drop, DRUM / 2),
        new CircleGeometry(radius, 40).rotateY(Math.PI).translate(0, drop, -DRUM / 2),
        plain(new CylinderGeometry(0.008, 0.008, -drop - radius, 6), WOOD_AT).translate(0, (drop + radius) / 2, 0),
        plain(new CylinderGeometry(0.07, 0.1, 0.05, 12), WOOD_AT).translate(0, drop + radius + 0.01, 0),
        plain(new CylinderGeometry(0.1, 0.06, 0.05, 12), WOOD_AT).translate(0, drop - radius - 0.01, 0),
        plain(new CylinderGeometry(0.012, 0.03, 0.16, 6), PAPER_AT).translate(0, drop - radius - 0.11, 0),
      ]),
      this.paper,
    );
    this.halo = new Sprite(haloMaterial(LAMPLIGHT, 0.4));
    this.halo.position.set(0, drop, 0.05);
    this.halo.scale.setScalar(radius * 5.67);
    this.front.position.set(0, drop, DRUM / 2 + 0.001);
    pivot.add(lamp, this.halo, this.front);
    this.root.add(pivot);
    if (!line) {
      // A crook: a post beside the lantern, and an arm over it that the lantern hangs from.
      const aside = -(radius + 0.14);
      this.root.add(new Mesh(
        mergeGeometries([
          new CylinderGeometry(0.03, 0.046, crook + 0.4, 8).translate(aside, (crook - 0.4) / 2, 0),
          new CylinderGeometry(0.022, 0.03, -aside + 0.06, 8).rotateZ(Math.PI / 2).translate(aside / 2, crook - 0.02, 0),
          new SphereGeometry(0.045, 10, 8).translate(aside, crook, 0),
        ]),
        new MeshLambertMaterial({ color: WOOD }),
      ));
    }
    this.face = { pivot, centre: new Vector3(), normal: new Vector3(0, 0, 1) };
    this.update(0, false, 0);
  }

  /** True while slime can land on it. */
  get standing(): boolean {
    return this.tucked < 0.5;
  }

  /** Push it along a world direction: it swings from its arm. */
  kick(direction: Vector3, strength: number): void {
    // Into the lantern's own frame: +z faces the player, +x is its right.
    this.local.copy(direction).applyAxisAngle(Object3D.DEFAULT_UP, -this.root.rotation.y);
    this.swing.x -= this.local.z * strength;
    this.swing.y += this.local.x * strength;
  }

  /**
   * Time passing. `down` sends it into the hill and brings it back. `light` is how it is lit: 0
   * asleep, 1 open and beating like the gong's halo, to be thrown at, 2 lit steady while the class
   * is held.
   */
  update(dt: number, down: boolean, light: number): void {
    this.tucked = Math.min(1, Math.max(0, this.tucked + (down ? dt : -dt) / TUCK));
    const share = this.tucked * this.tucked * (3 - 2 * this.tucked);
    this.root.position.y = this.foot - share * (this.height + 0.27);
    this.root.visible = share < 0.999;
    const { tilt, swing } = this;
    swing.x += (-42 * tilt.x - 1.6 * swing.x) * dt;
    swing.y += (-42 * tilt.y - 1.6 * swing.y) * dt;
    tilt.addScaledVector(swing, dt);
    tilt.x = Math.max(-0.5, Math.min(0.5, tilt.x));
    tilt.y = Math.max(-0.5, Math.min(0.5, tilt.y));
    this.face.pivot.rotation.set(tilt.x, 0, tilt.y);
    this.front.updateWorldMatrix(true, false);
    this.front.getWorldPosition(this.face.centre);
    this.front.getWorldDirection(this.face.normal);
    this.lit = light === 0 ? 0.45 : light === 1 ? 0.86 + 0.14 * Math.sin(TIME.value * 3) : 1;
    this.paper.color.setScalar(this.lit);
    this.halo.material.opacity = light === 0 ? 0.08 : light === 1 ? 0.34 + 0.16 * Math.sin(TIME.value * 3) : 0.5;
  }
}

// ---------------------------------------------------------------- the four lanterns of the subjects

/**
 * The line of the subjects: four paper lanterns hanging side by side from a line stretched between
 * two poles, in front of the slab and above its stones, each with its subject's pictogram and its
 * name. The whole of it comes out of the hill while a subject is being chosen, and goes back down
 * once one is.
 */
export class Garland {
  readonly group = new Group();
  readonly lanterns: readonly Lantern[];
  /** How far out of the hill it is, 0 to 1. */
  out = 0;
  /** The lantern chosen since they last came out, or -1. */
  picked = -1;
  private readonly depth: number;

  /** `subjects`: the key and the name of each, from the left. */
  constructor(subjects: readonly { readonly key: string; readonly name: string }[]) {
    this.group.name = "SubjectLanterns";
    const ground = groundHeight(0, GARLAND.z);
    this.lanterns = GARLAND.xs.map((x, index) => {
      const subject = subjects[index] ?? { key: "", name: "" };
      const lantern = new Lantern({ x, z: GARLAND.z, post: GARLAND.rise, radius: GARLAND.radius }, subjectSign(subject.key, subject.name), { ground });
      lantern.root.name = `Lantern.${subject.key}`;
      return lantern;
    });
    const high = this.lanterns[0].height;
    this.depth = high + 0.3;
    const pole = (x: number): BufferGeometry[] => [
      new CylinderGeometry(0.03, 0.046, high + 0.5, 8).translate(x, ground + (high - 0.5) / 2 + 0.04, GARLAND.z),
      new SphereGeometry(0.045, 10, 8).translate(x, ground + high + 0.04, GARLAND.z),
    ];
    const wood = new Mesh(
      mergeGeometries([
        ...pole(-GARLAND.poles),
        ...pole(GARLAND.poles),
        new CylinderGeometry(0.011, 0.011, GARLAND.poles * 2, 6).rotateZ(Math.PI / 2).translate(0, ground + high, GARLAND.z),
      ]),
      new MeshLambertMaterial({ color: WOOD }),
    );
    this.group.add(wood, ...this.lanterns.map((lantern) => lantern.root));
    this.update(0, false);
  }

  /** True while slime on one of its lanterns is an answer. */
  get asking(): boolean {
    return this.out > 0.8 && this.picked < 0;
  }

  /** They come out again, all alike: nothing chosen yet. */
  ask(): void {
    this.picked = -1;
  }

  /** Slime landed on one: it is the one chosen. */
  pick(index: number): void {
    this.picked = index;
  }

  /** Time passing. `show` brings the line out of the hill, and sends it back when it stops. */
  update(dt: number, show: boolean): void {
    this.out = Math.min(1, Math.max(0, this.out + (show ? dt : -dt) / TUCK));
    const share = 1 - this.out * this.out * (3 - 2 * this.out);
    this.group.position.y = -share * this.depth;
    this.group.visible = share < 0.999;
    // The one that was chosen stays lit while the line goes down; before that they all beat, each in its turn.
    this.lanterns.forEach((lantern, index) => lantern.update(dt, false, this.picked < 0 ? 1 : this.picked === index ? 2 : 0));
  }
}

// ---------------------------------------------------------------- the two mushrooms of the level

/** Seconds a mushroom takes to come out of the ground, or to go back. */
const GROW = 0.45;
const PALE = new Color("#d9ccff");

function sproutLabel(words: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.font = `800 92px ${FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 14;
  context.lineJoin = "round";
  context.strokeStyle = "rgba(4, 6, 20, 0.9)";
  context.strokeText(words, 192, 68);
  context.fillStyle = "#fff6dc";
  context.fillText(words, 192, 68);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

interface Sprout {
  readonly group: Group;
  readonly cap: MeshBasicMaterial;
  readonly halo: Sprite;
  readonly centre: Vector3;
  readonly ground: number;
  /** 1 just after it was hit, easing back to 0. */
  squash: number;
}

/**
 * The two mushrooms that ask the level: the small one for the small ones, the big one for the big
 * ones, each with the ages it stands for written over it. Slime on one is the answer: its cap takes
 * the slime's colour.
 */
export class Sprouts {
  readonly group = new Group();
  /** How far out of the ground they are, 0 to 1. */
  grown = 0;
  /** The one that was chosen since they last came out, or -1. */
  picked = -1;
  private readonly sprouts: Sprout[];

  /** `ages`: what is written over each, the small one first. */
  constructor(ages: readonly [string, string]) {
    this.group.name = "LevelMushrooms";
    const dome = new SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const stalk = new CylinderGeometry(0.34, 0.46, 1, 10);
    const pale = new MeshLambertMaterial({ color: "#a9a4d6", emissive: "#3b356e", emissiveIntensity: 0.5 });
    this.sprouts = SPROUTS.map((spec, index) => {
      const group = new Group();
      const ground = groundHeight(spec.x, spec.z);
      group.position.set(spec.x, ground, spec.z);
      const under = spec.tall - spec.cap * 0.72;
      const stem = new Mesh(stalk, pale);
      stem.scale.set(spec.cap, under + 0.04, spec.cap);
      stem.position.y = (under + 0.04) / 2 - 0.02;
      const cap = new MeshBasicMaterial({ color: PALE });
      const head = new Mesh(dome, cap);
      head.scale.set(spec.cap, spec.cap * 0.72, spec.cap);
      head.position.y = under;
      const halo = new Sprite(haloMaterial(LAMPLIGHT, 0.35));
      halo.position.y = spec.tall - spec.cap * 0.3;
      halo.scale.setScalar(spec.cap * 5.2);
      const label = new Sprite(new SpriteMaterial({ map: sproutLabel(ages[index]), transparent: true, depthWrite: false }));
      label.position.y = spec.tall + 0.13;
      label.scale.set(0.48, 0.16, 1);
      label.renderOrder = 4;
      group.add(stem, head, halo, label);
      this.group.add(group);
      return { group, cap, halo, centre: new Vector3(...sproutCentre(index)), ground, squash: 0 };
    });
    this.group.visible = false;
  }

  /** True while slime on one of them is an answer. */
  get asking(): boolean {
    return this.grown > 0.8 && this.picked < 0;
  }

  /** The middle of the ball a blob has to meet for each, and its radius. */
  ball(index: number): { centre: Vector3; radius: number } {
    return { centre: this.sprouts[index].centre, radius: SPROUTS[index].ball };
  }

  /** They come out again, pale: nothing chosen yet. */
  ask(): void {
    this.picked = -1;
    for (const sprout of this.sprouts) {
      sprout.cap.color.copy(PALE);
      sprout.halo.material.color.copy(LAMPLIGHT);
    }
  }

  /** Slime of this colour landed on one: it is the one chosen. */
  pick(index: number, color: Color): void {
    this.picked = index;
    const sprout = this.sprouts[index];
    sprout.cap.color.copy(color);
    sprout.halo.material.color.copy(color);
    sprout.squash = 1;
  }

  /** Time passing. `out` brings them out of the ground, and sends them back when it stops. */
  update(dt: number, out: boolean): void {
    this.grown = Math.min(1, Math.max(0, this.grown + (out ? dt : -dt) / GROW));
    this.group.visible = this.grown > 0.001;
    if (!this.group.visible) return;
    const share = this.grown * this.grown * (3 - 2 * this.grown);
    this.sprouts.forEach((sprout, index) => {
      sprout.squash = Math.max(0, sprout.squash - dt * 2.4);
      // The one that was not chosen goes first.
      const size = share * (this.picked >= 0 && this.picked !== index ? share : 1);
      const wide = 1 + 0.22 * sprout.squash * Math.cos(TIME.value * 24);
      const beat = this.picked < 0 ? 1 + 0.035 * Math.sin(TIME.value * 3.4 + index * 2.1) : 1;
      sprout.group.scale.set(size * wide * beat, (size * beat) / wide, size * wide * beat);
      sprout.halo.material.opacity = this.picked === index ? 0.6 : 0.26 + 0.12 * Math.sin(TIME.value * 3.4 + index * 2.1);
    });
  }
}

// ---------------------------------------------------------------- the placards the young marmots hold

/** Where a young marmot's paws are, and the top of its ears, above its feet (marmots.ts, and a young one's size). */
const PAWS = 0.2;
const EARS = 0.53;
/** The room between its ears and the foot of its placard. */
const ABOVE = 0.06;

interface Board {
  readonly group: Group;
  readonly face: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly stick: Mesh;
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  readonly width: number;
  readonly ground: number;
  /** What it shows, in plain words, and the colour of its rim: "" for pale wood. */
  text: string;
  edge: string;
  shown: PlacardFace | null;
}

/**
 * One placard a burrow, above the head of whoever comes out of it: bigger further up the hill
 * (placard.ts, `placardSize`), turned squarely to the player, and rising with its marmot.
 */
export class Placards {
  readonly group = new Group();
  private readonly boards: Board[];

  constructor() {
    this.group.name = "Placards";
    const plane = new PlaneGeometry(1, PLACARD_RATIO);
    const pole = new CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0);
    const wood = new MeshLambertMaterial({ color: "#8a6a48" });
    this.boards = BURROWS.map((burrow) => {
      const canvas = document.createElement("canvas");
      canvas.width = PLACARD_PIXELS.width;
      canvas.height = PLACARD_PIXELS.height;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const { width } = placardSize(Math.hypot(burrow.x, burrow.z));
      const group = new Group();
      const ground = groundHeight(burrow.x, burrow.z);
      group.position.set(burrow.x, ground, burrow.z);
      // Its rounded corners are cut out, not blended: it hides what is behind it like any board.
      const face = new Mesh(plane, new MeshBasicMaterial({ map: texture, alphaTest: 0.5 }));
      face.scale.setScalar(width);
      const stick = new Mesh(pole, wood);
      group.add(face, stick);
      group.visible = false;
      this.group.add(group);
      return { group, face, stick, canvas, texture, width, ground, text: "", edge: "", shown: null };
    });
  }

  /** The marmot of this burrow comes out with this placard; or, with `edge`, its placard takes that colour on its rim. */
  show(burrow: number, face: PlacardFace, text: string, edge = ""): void {
    const board = this.boards[burrow];
    board.shown = face;
    board.text = text;
    board.edge = edge;
    paintPlacard(board.canvas.getContext("2d")!, face, PLACARD_PIXELS.width, edge || undefined);
    board.texture.needsUpdate = true;
  }

  /**
   * Time passing: each placard follows its marmot. `pupils` says how far out each one is and
   * whether it holds a placard; `feet` gives the height of a marmot's feet now (it hops).
   */
  update(pupils: readonly { readonly out: number; readonly card: unknown }[] | null, feet: (burrow: number) => number): void {
    this.boards.forEach((board, burrow) => {
      const pupil = pupils?.[burrow];
      const out = pupil?.card && board.shown ? Math.min(1, pupil.out) : 0;
      board.group.visible = out > 0.02;
      if (!board.group.visible) return;
      // It unfolds as its marmot comes out: full size once the marmot is.
      const size = out * out * (3 - 2 * out);
      const high = board.width * PLACARD_RATIO;
      const base = feet(burrow) - board.ground;
      const foot = base + EARS + ABOVE;
      board.face.scale.setScalar(board.width * size);
      board.face.position.y = foot + (high / 2) * size;
      board.stick.position.y = base + PAWS;
      board.stick.scale.y = Math.max(0.01, foot - PAWS - base + 0.02);
      board.group.lookAt(EYES.x, board.group.position.y + (EYES.y - board.group.position.y) * 0.25, EYES.z);
    });
  }

  /** For tests and for reading a session back: the placards that show, where, and how big. */
  state() {
    return this.boards.flatMap((board, burrow) =>
      board.group.visible
        ? [{
            burrow,
            text: board.text,
            /** What kind of placard it is: dots, a number, an operation, a fraction, a word, a picture with its word, a pair of words. */
            kind: board.shown?.kind ?? "",
            edge: board.edge,
            width: board.face.scale.x,
            height: board.face.scale.x * PLACARD_RATIO,
            /** The middle of the board, in the world. */
            at: board.face.getWorldPosition(new Vector3()).toArray(),
          }]
        : [],
    );
  }
}

// ---------------------------------------------------------------- what each pot means

/** A pot's sign: how wide it is, how far behind the middle of its pot it stands and how far out to the side, how high its middle is above the slime. */
const SIGN = { width: 0.3, back: POT_RADIUS + 0.03, aside: 0.06, rise: 0.135 } as const;
/** Seconds a sign takes to come up, or to go away. */
const RAISE = 0.4;

interface PotSign {
  readonly sign: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
  readonly beacon: Sprite;
  readonly color: string;
}

/**
 * A small sign standing behind each pot, written in the pot's colour: what slime of that colour
 * means in this lesson. They stay low, under the line from the player's eyes to the near burrows.
 * Over each pot, a light that beats when the pot is to be shown. They belong to the bench, and
 * follow its height.
 */
export class PotSigns {
  readonly group = new Group();
  /** How far up the signs are, 0 to 1. */
  raised = 0;
  /** What each sign says, in the pots' order. */
  words: [string, string] = ["", ""];
  /** The pots whose light beats. */
  beating: [boolean, boolean] = [false, false];
  private readonly signs: PotSign[];

  constructor() {
    this.group.name = "PotSigns";
    const plane = new PlaneGeometry(SIGN.width, SIGN.width * POT_SIGN_RATIO);
    this.signs = POTS.map((pot) => {
      const canvas = document.createElement("canvas");
      canvas.width = POT_SIGN_PIXELS.width;
      canvas.height = POT_SIGN_PIXELS.height;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const sign = new Mesh(plane, new MeshBasicMaterial({ map: texture, alphaTest: 0.5 }));
      sign.position.set(pot.x + Math.sign(pot.x) * SIGN.aside, SIGN.rise, pot.z - SIGN.back);
      // Leaning back, to face eyes that are above it and nearer the middle.
      sign.rotation.set(-0.5, -Math.sign(pot.x) * 0.3, 0, "YXZ");
      const beacon = new Sprite(haloMaterial(PALETTE[pot.color], 0.6));
      beacon.position.set(pot.x, 0.06, pot.z);
      beacon.visible = false;
      this.group.add(sign, beacon);
      return { sign, canvas, texture, beacon, color: css(PALETTE[pot.color]) };
    });
    this.group.visible = false;
  }

  /** Write what each pot means. */
  show(meaning: readonly [string, string]): void {
    this.words = [meaning[0], meaning[1]];
    this.signs.forEach((one, pot) => {
      paintPotSign(one.canvas.getContext("2d")!, meaning[pot], one.color);
      one.texture.needsUpdate = true;
    });
  }

  /** Time passing. `up` raises the signs; `pulse` says which pots are to be shown. */
  update(dt: number, up: boolean, pulse: readonly [boolean, boolean]): void {
    this.raised = Math.min(1, Math.max(0, this.raised + (up ? dt : -dt) / RAISE));
    this.group.visible = this.raised > 0.001;
    this.beating = [up && pulse[0], up && pulse[1]];
    if (!this.group.visible) return;
    const share = this.raised * this.raised * (3 - 2 * this.raised);
    this.signs.forEach((one, pot) => {
      const beat = this.beating[pot] ? 0.5 + 0.5 * Math.sin(TIME.value * 8) : 0;
      one.sign.scale.setScalar(share * (1 + 0.14 * beat));
      one.beacon.visible = this.beating[pot];
      one.beacon.scale.setScalar(0.95 + 0.5 * beat);
      one.beacon.material.opacity = 0.45 + 0.4 * beat;
    });
  }
}

// ---------------------------------------------------------------- the trial board of the pictures

/** The trial board: how many pictures a row and how many pixels each is wide, how wide the whole board is in metres, how far it stands and how high its foot is above the ground. */
const TRIAL = { columns: 12, cell: 170, width: 2.76, z: -2.4, foot: 0.75 } as const;

/**
 * Every picture the lists use on one board, each painted as a placard paints it, with its word.
 * For the headset, which alone can say whether its browser draws them in colour, in one colour, or
 * as empty boxes: the address asks for it (`planche=images`), and no game shows it.
 */
export class PictureBoard {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  /** Pictures shown, and rows of them. */
  readonly shown: number;
  readonly rows: number;

  /** `pictures`: each emoji with the lines of its word. */
  constructor(pictures: readonly { readonly emoji: string; readonly lines: readonly string[] }[]) {
    this.shown = pictures.length;
    this.rows = Math.max(1, Math.ceil(pictures.length / TRIAL.columns));
    const canvas = document.createElement("canvas");
    const high = Math.round(TRIAL.cell * PLACARD_RATIO);
    canvas.width = TRIAL.columns * TRIAL.cell;
    canvas.height = this.rows * high;
    const context = canvas.getContext("2d")!;
    pictures.forEach((picture, index) => {
      context.save();
      context.translate((index % TRIAL.columns) * TRIAL.cell, Math.floor(index / TRIAL.columns) * high);
      paintPlacard(context, { kind: "picture", emoji: picture.emoji, lines: picture.lines }, TRIAL.cell);
      context.restore();
    });
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const tall = (TRIAL.width * canvas.height) / canvas.width;
    this.mesh = new Mesh(new PlaneGeometry(TRIAL.width, tall), new MeshBasicMaterial({ map: texture, transparent: true }));
    this.mesh.name = "PictureBoard";
    this.mesh.position.set(0, groundHeight(0, TRIAL.z) + TRIAL.foot + tall / 2, TRIAL.z);
  }
}
