/**
 * Slime et Marmottes: the seven moon stones leaning against the foot of the slab. One stone a night
 * of the season (season.ts). Each carries its night's number, the emblem of what that night has of
 * its own (traits.ts, emblems.ts) and three moons, a crescent, a half and a
 * full one: the moons that night has earned are lit. A stone that is asleep is dark; the stone of
 * the night the gong starts wears the gong's gold, played or not. Slime sticks to them as it does to the discs, under
 * their signs, and like the discs they go down into the hill, for the whole of a night.
 *
 * Three draw calls and a sprite whatever the season holds: one instanced mesh for the seven stones,
 * one mesh for their seven faces (a canvas redrawn when the season changes), one for the light
 * round the next one. No light is added to the scene.
 */
import {
  CanvasTexture,
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SRGBColorSpace,
  Sprite,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { drawEmblem } from "./emblems";
import { STONES, WALL, stoneFrame, wallFrame } from "./field";
import type { Season } from "./season";
import { TIME, haloMaterial } from "./shaders";
import { traitOf } from "./traits";

/** One stone as slime meets it: the middle of its face and the way it looks, in the world, and what a splat hangs on to. */
export interface StoneFace {
  readonly pivot: Group;
  readonly centre: Vector3;
  readonly normal: Vector3;
}

/** What a stone says of its night: asleep, the next to be played, or played with so many moons. */
type Sign = "asleep" | "next" | "played";

const CELL = 256;
const COLUMNS = 4;
const ROWS = 2;
const FONT = 'system-ui, "Segoe UI", sans-serif';
/** Moonlight: what a moon that was earned shines with. */
const MOONLIGHT = "#fff1c2";
/** The gong's gold: the stone it leads to wears it. */
const GOLD = new Color("#ffcf4a");
/** Seconds the row takes to go down into the hill, or to come back. */
const TUCK = 0.8;
/** How far it slides down along the slab: a whole stone, and a hand more. */
const DEPTH = STONES.radius * 2 + 0.16;

/** The three moons of a face, in a cell of the canvas: where each is, from the middle, and its radius. */
const MOONS: readonly (readonly [number, number])[] = [[-66, -22], [0, -62], [66, -22]];
const MOON_RADIUS = 31;
/** Under the moons, side by side: the night's emblem (where its middle is, and its radius) and its number (where, and how big), in a cell of the canvas. */
const EMBLEM: readonly [number, number, number] = [-42, 54, 33];
const NUMBER: readonly [number, number, number] = [38, 58, 74];

/**
 * A lit moon on a canvas: a crescent (phase 0), a half moon (1) or a full one (2). The three a
 * night can earn, in the order it earns them; the slab draws them too (writing.ts).
 */
export function drawMoon(context: CanvasRenderingContext2D, phase: number, x: number, y: number, radius: number): void {
  context.save();
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = MOONLIGHT;
  context.beginPath();
  if (phase === 0) {
    // What is left of the disc when a second one, a little to the right, is taken out of it.
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.moveTo(x + radius * 1.46, y - radius * 0.12);
    context.arc(x + radius * 0.52, y - radius * 0.12, radius * 0.94, 0, Math.PI * 2);
    context.fill("evenodd");
  } else {
    if (phase === 1) context.rect(x - radius, y - radius, radius, radius * 2);
    else context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

/**
 * One of a night's three moons with the socket it sits in: lit with its glow round it, or an empty
 * socket. `faint` is for a stone that is asleep.
 */
export function drawSocket(context: CanvasRenderingContext2D, phase: number, x: number, y: number, radius: number, lit: boolean, faint = false): void {
  if (lit) {
    // Its glow first, wider than the socket.
    const glow = context.createRadialGradient(x, y, radius * 0.6, x, y, radius * 1.75);
    glow.addColorStop(0, "rgba(255, 233, 160, 0.6)");
    glow.addColorStop(1, "rgba(255, 233, 160, 0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, radius * 1.75, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = "rgba(5, 8, 26, 0.86)";
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.lineWidth = Math.max(2, radius * 0.1);
  context.strokeStyle = faint ? "rgba(122, 138, 205, 0.16)" : "rgba(168, 182, 240, 0.5)";
  context.stroke();
  if (lit) drawMoon(context, phase, x, y, radius);
}

/**
 * One stone's face: its ring, its three moons, and under them its night's emblem beside its number.
 * `led` is the stone the gong leads to: it wears the gong's gold.
 */
function face(context: CanvasRenderingContext2D, left: number, top: number, night: number, sign: Sign, moons: number, led: boolean): void {
  const x = left + CELL / 2;
  const y = top + CELL / 2;
  context.clearRect(left, top, CELL, CELL);
  context.lineWidth = 5;
  context.strokeStyle = sign === "asleep" ? "rgba(122, 138, 205, 0.2)" : led ? "rgba(255, 207, 74, 0.9)" : "rgba(223, 230, 255, 0.7)";
  context.beginPath();
  context.arc(x, y, CELL / 2 - 12, 0, Math.PI * 2);
  context.stroke();
  MOONS.forEach(([dx, dy], phase) => drawSocket(context, phase, x + dx, y + dy, MOON_RADIUS, sign === "played" && moons > phase, sign === "asleep"));
  // What its night has of its own, for who cannot read a number: on a dark patch, to be seen over slime too.
  context.fillStyle = sign === "asleep" ? "rgba(5, 8, 26, 0.3)" : "rgba(5, 8, 26, 0.72)";
  context.beginPath();
  context.arc(x + EMBLEM[0], y + EMBLEM[1], EMBLEM[2] + 5, 0, Math.PI * 2);
  context.fill();
  drawEmblem(context, traitOf(night).kind, x + EMBLEM[0], y + EMBLEM[1], EMBLEM[2], sign === "asleep" ? "faint" : led ? "gold" : "lit");
  context.font = `800 ${NUMBER[2]}px ${FONT}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = sign === "asleep" ? "rgba(122, 138, 205, 0.3)" : led ? "#ffd76a" : "#eef2ff";
  const number = String(night + 1);
  if (sign !== "asleep") {
    // Its glow.
    context.shadowColor = led ? "rgba(255, 190, 60, 0.9)" : "rgba(170, 190, 255, 0.8)";
    context.shadowBlur = 18;
    context.fillText(number, x + NUMBER[0], y + NUMBER[1]);
    context.shadowBlur = 0;
  }
  // Then a dark edge under the number itself: it has to be read over slime of any colour.
  context.lineJoin = "round";
  context.lineWidth = 11;
  context.strokeStyle = sign === "asleep" ? "rgba(5, 8, 26, 0.35)" : "rgba(5, 8, 26, 0.85)";
  context.strokeText(number, x + NUMBER[0], y + NUMBER[1]);
  context.fillText(number, x + NUMBER[0], y + NUMBER[1]);
}

export class Stones {
  readonly group = new Group();
  /** The stones as slime meets them, in the order of the nights. */
  readonly faces: StoneFace[] = [];
  /** 0 with the stones standing, 1 with them down in the hill. */
  tucked = 0;
  private readonly row = new Group();
  private readonly rest: Vector3[] = [];
  /** Where the row is when it is all the way down: along the slab, under the ground. */
  private readonly slide = new Vector3(...wallFrame().up).multiplyScalar(-DEPTH);
  private readonly canvas = document.createElement("canvas");
  private readonly texture: CanvasTexture;
  private readonly halo: Sprite;
  private shown = "";

  constructor() {
    this.group.name = "MoonStones";
    this.group.add(this.row);
    // A lens of stone: a flat face, a rounded rim, a flat back. Its axis is +z, toward the player.
    const half = STONES.thick / 2;
    const rim = STONES.radius + 0.022;
    const profile = [[0.001, half], [STONES.radius, half], [rim - 0.006, half * 0.55], [rim, 0], [rim - 0.006, -half * 0.55], [STONES.radius, -half], [0.001, -half]];
    const body = new LatheGeometry(profile.map(([radius, y]) => new Vector2(radius, y)), 30).rotateX(Math.PI / 2);
    const stones = new InstancedMesh(body, new MeshLambertMaterial({ color: "#5d6aa3", emissive: "#141c46", emissiveIntensity: 0.55 }), STONES.count);
    stones.name = "MoonStones.Bodies";
    const placed = new Matrix4();
    const faces: CircleGeometry[] = [];
    for (let index = 0; index < STONES.count; index++) {
      const frame = stoneFrame(index);
      const pivot = new Group();
      pivot.position.set(...frame.centre);
      pivot.rotation.x = -WALL.tilt;
      // No two stones alike: a little taller or wider, a little turned on itself. The same every visit.
      const odd = Math.sin(index * 12.9898 + 4.1) * 43758.5453;
      const quirk = odd - Math.floor(odd);
      pivot.updateMatrix();
      placed.copy(pivot.matrix).multiply(new Matrix4().makeTranslation(0, 0, -half)).multiply(new Matrix4().makeRotationZ((quirk - 0.5) * 0.5)).multiply(new Matrix4().makeScale(1 + 0.05 * (quirk - 0.5), 1 - 0.06 * (quirk - 0.5), 1));
      stones.setMatrixAt(index, placed);
      this.row.add(pivot);
      this.rest.push(new Vector3(...frame.centre));
      this.faces.push({ pivot, centre: new Vector3(...frame.centre), normal: new Vector3(...frame.normal) });
      // Its face, a hair in front of the stone, drawn from its own cell of the canvas.
      const disc = new CircleGeometry(STONES.radius * 0.97, 40);
      const uv = disc.getAttribute("uv");
      const column = index % COLUMNS;
      const line = Math.floor(index / COLUMNS);
      for (let vertex = 0; vertex < uv.count; vertex++) uv.setXY(vertex, (column + uv.getX(vertex)) / COLUMNS, 1 - (line + 1 - uv.getY(vertex)) / ROWS);
      faces.push(disc.applyMatrix4(new Matrix4().copy(pivot.matrix).multiply(new Matrix4().makeTranslation(0, 0, 0.002))));
    }
    stones.instanceMatrix.needsUpdate = true;
    this.canvas.width = CELL * COLUMNS;
    this.canvas.height = CELL * ROWS;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    const signs = new Mesh(mergeGeometries(faces), new MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    signs.name = "MoonStones.Faces";
    // Over the slime that lands on them (effects.ts draws splats at 2): a stone is there to be read,
    // so its moons and its number shine through whatever covers it. The slab's words stay under.
    signs.renderOrder = 2.5;
    this.halo = new Sprite(haloMaterial(GOLD, 0.3));
    this.halo.scale.setScalar(STONES.radius * 5.2);
    this.halo.visible = false;
    this.row.add(stones, signs, this.halo);
  }

  /** True while the stones are up: slime lands on them, and the one that is awake can be chosen. */
  get standing(): boolean {
    return this.tucked < 0.5;
  }

  /** Redraw the faces if the season says something new. */
  show(season: Season): void {
    const next = season.next;
    const signs = season.best.map((moons, night): [Sign, number] => (moons >= 0 ? ["played", moons] : night === next ? ["next", 0] : ["asleep", 0]));
    const said = `${next}:${signs.map(([sign, moons]) => sign + moons).join(",")}`;
    if (said === this.shown) return;
    this.shown = said;
    const context = this.canvas.getContext("2d")!;
    signs.forEach(([sign, moons], night) => face(context, (night % COLUMNS) * CELL, Math.floor(night / COLUMNS) * CELL, night, sign, moons, night === next));
    this.texture.needsUpdate = true;
    // The light of the gong, round the stone the gong leads to.
    const place = this.faces[next];
    this.halo.visible = !!place;
    if (place) this.halo.position.copy(this.rest[next]).addScaledVector(place.normal, 0.03);
  }

  /** Time passing: the row goes down into the hill (`down`) or comes back up, and the next stone's light beats. */
  update(dt: number, down: boolean): void {
    this.tucked = Math.min(1, Math.max(0, this.tucked + (down ? dt : -dt) / TUCK));
    const share = this.tucked * this.tucked * (3 - 2 * this.tucked);
    this.row.position.copy(this.slide).multiplyScalar(share);
    this.row.visible = share < 0.999;
    this.faces.forEach((stone, index) => stone.centre.copy(this.rest[index]).add(this.row.position));
    this.halo.material.opacity = 0.26 + 0.14 * Math.sin(TIME.value * 3);
  }

  /** For tests and for reading a session back: what each face shows, as it was last drawn. */
  get signs(): string {
    return this.shown;
  }
}
