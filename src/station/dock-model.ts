/**
 * The bridge (the dock of V3D-C1), in three.js: it leaves from the middle of the great clock and goes away
 * behind the station, in the metals of the Nocturnal Forge (llmx-forge.ts). Built in the station model's
 * frame (x across, +x on the observer's left; y toward the observer; z up), its length along -y.
 *
 * 1 January 2027, in the headset: "it is stuck on the clock, it looks like a part of UGAlien; it should be
 * a small station of its own, with its legend, and maybe a real bridge one can go into". One walks in and
 * meets, in order, each with its board:
 * 1. « À toi », on the left: the only place where containers stand alone, and only what waits for a human
 *    (Core's `nextAction`). Review: amber, magnifier. Blocked: red, hatched, hand. Never colour alone.
 * 2. The workshop, on the right: one arm per executor slot, holding a turning container when a task runs.
 * 3. The queue: one pile per epic, its count written on it, one box a task up to five, then a log scale.
 * 4. Heavy work, on rails: convoys, "×N" each; one that waits for the operator is amber; the ones already
 *    running come first.
 * 5. « De côté » (Core's `archived`): reviews and blocks that need nobody, one grey counted pile.
 * 6. Past the last arch, the deliveries: a constellation; the latest shines for ten minutes.
 * A silent source: everything grey, with the time of the last data on the sign.
 * No bloom, one light (the Sun, from the station), drawn halos; labels are canvas sprites.
 */
import {
  AdditiveBlending, Box3, BoxGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, BufferGeometry,
  Object3D, PlaneGeometry, Points, PointsMaterial, Quaternion, Ray, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector3, type LineSegments, type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FORGE_PALETTE } from "../llmx-forge";
import { fitLines } from "./text-fit";
import { armId, armLoads, cardLines, liveWord, clockTime, convoysInOrder, convoyWaits, convoyWord, DOCK_LOOK, dockTone, type Dock, type DockStatus, type DockTone } from "./dock-data";

export type DockTargetKind = "dock" | "task" | "pile" | "arm" | "archives" | "convoy" | "delivered";
export type DockTarget = {
  id: string; kind: DockTargetKind; name: string; position: Vector3; size: number;
  /** Every place that answers for it: its body, and the words written over it. */
  grips: Vector3[];
};
export type DockLevel = "glance" | "overview" | "close";

/** Where the bridge starts, in the station model's frame: the middle of the great clock, its deck under the station. */
export const DOCK_AT = new Vector3(0, -0.7, -0.42);
/** The bridge is drawn larger than the station: one goes into it, and its numbers must read from three metres. */
export const DOCK_SCALE = 2.2;
/** The bridge itself (its own frame): how far it goes, half its deck's width, its arches' radius, how much taller they are than round, and their places. */
export const BRIDGE = { length: 2.4, half: 0.28, arch: 0.3, tall: 1.5, arches: [0, -0.6, -1.2, -1.8, -2.4] } as const;
/** What one looks at on arriving: the eye stops three metres before it, just inside. */
const ENTRANCE = new Vector3(0, -0.62, 0.17);
/** What stands along the walk turns a little toward the one who comes in. */
const TURN = 0.36;
const ABOUT_UP = new Vector3(0, 0, 1);
const BOX = { x: 0.05, y: 0.032, z: 0.034 };
/** The deck, as one block a ray does not pass through. */
const SOLID = new Box3(new Vector3(-BRIDGE.half, -BRIDGE.length, -0.05), new Vector3(BRIDGE.half, 0, 0));
const MAX_PILES = 8;
const PILE_BOXES = 9;
export const EXACT_BOXES = 5;
const SAS_COLUMNS = 5;
const SAS_GLOW: Readonly<Record<DockTone, string>> = { review: "#2a1a00", blocked: "#2a0006", attention: "#221a00" };
const SAS_SLOTS = 24;
const MAX_ARMS = 4;
const MAX_STARS = 400;
const MAX_TANKERS = 16;
/** The tankers' berths, on the rails at the right: two abreast, then the next two further in. */
const BERTHS = { columns: 2, x: -0.09, pitch: 0.125, y: -0.95, row: 0.175, z: 0.03 };
/** A tanker's length grows with its convoy (log), and never past its berth. */
export function tankerLength(requestCount: number): number { return 0.082 * (1 + 0.25 * Math.min(2, Math.log10(Math.max(1, requestCount)))); }
/**
 * 24 December, live test: "plenty of tankers, x3, x3, x3, some orange, some grey, all a bit on top of
 * each other; I cannot tell them apart". They were moored every 4 cm of the model and measure 8 to
 * 25: each has its own berth now, with room for its words.
 */
export function tankerBerth(index: number): Vector3 {
  return new Vector3(BERTHS.x - (index % BERTHS.columns) * BERTHS.pitch, BERTHS.y - Math.floor(index / BERTHS.columns) * BERTHS.row, BERTHS.z);
}
/**
 * How close (metres, world) to the bridge its words show. In front of the station, only the sign does:
 * the rest would stand behind the three machines and cover them. From the side or inside, everything.
 */
export const DOCK_GLANCE_METRES = { front: 2.6, side: 8 };

/**
 * Boxes in a pile of `count`: one for each task up to five (1 January 2027: "I see three in line, but
 * only two boxes"), then 6 for ten, 7 for a hundred, 9 for a thousand.
 */
export function pileHeight(count: number): number {
  if (count <= 0) return 0;
  return count <= EXACT_BOXES ? count : Math.min(PILE_BOXES, EXACT_BOXES + Math.round(1.75 * Math.log10(count / EXACT_BOXES)));
}

type Label = { sprite: Sprite; canvas: HTMLCanvasElement; texture: CanvasTexture; text: string };
function label(height: number, aspect = 4): Label {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = Math.round(512 / aspect);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(height * aspect, height, 1);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 12;
  return { sprite, canvas, texture, text: "" };
}
function paint(tag: Label, lines: string[], colour: string, background = "rgba(5, 10, 22, 0.86)"): void {
  const text = `${colour}|${lines.join("\n")}`;
  if (tag.text === text) return;
  tag.text = text;
  const context = tag.canvas.getContext("2d");
  if (!context) return;
  const { width, height } = tag.canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(4, 4, width - 8, height - 8, Math.min(28, height / 3));
  context.fill();
  context.textAlign = "center";
  context.textBaseline = "middle";
  let size = lines.length > 1 ? Math.floor(height * 0.34) : Math.floor(height * 0.56);
  if (lines.length === 1) {
    // One name too long for a line at this size: two smaller lines, never squeezed letters.
    context.font = `700 ${size}px Inter, system-ui, sans-serif`;
    if (context.measureText(lines[0]).width > width - 28) {
      size = Math.floor(height * 0.34);
      context.font = `700 ${size}px Inter, system-ui, sans-serif`;
      lines = fitLines((words) => context.measureText(words).width, lines[0], width - 28, 2);
    }
  }
  lines.slice(0, 2).forEach((line, index) => {
    context.font = `${index === 0 ? 700 : 500} ${index === 0 ? size : Math.floor(size * 0.8)}px Inter, system-ui, sans-serif`;
    context.fillStyle = index === 0 ? colour : "#c9d3ee";
    const y = lines.length > 1 ? height * (index === 0 ? 0.36 : 0.72) : height / 2;
    context.fillText(line, width / 2, y, width - 28);
  });
  tag.texture.needsUpdate = true;
}

/** A container's skin: colour plus glyph or pattern, so grey still tells review from blocked. */
function skin(tone: DockTone | "running" | "queued" | "archived"): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d") as CanvasRenderingContext2D;
  context.fillStyle = DOCK_LOOK[tone].colour;
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = "rgba(0, 0, 0, 0.55)";
  context.lineWidth = 6;
  context.strokeRect(5, 5, 118, 118);
  context.fillStyle = context.strokeStyle = "#140c02";
  if (tone === "review") {
    // The magnifier: a ring and its handle.
    context.lineWidth = 11;
    context.beginPath();
    context.arc(54, 54, 26, 0, Math.PI * 2);
    context.stroke();
    context.lineWidth = 15;
    context.beginPath();
    context.moveTo(74, 74);
    context.lineTo(102, 102);
    context.stroke();
  } else if (tone === "blocked") {
    // Hatches, then a raised hand: a palm and four fingers.
    context.lineWidth = 9;
    context.strokeStyle = "rgba(20, 0, 4, 0.55)";
    for (let offset = -128; offset < 128; offset += 26) {
      context.beginPath();
      context.moveTo(offset, 128);
      context.lineTo(offset + 128, 0);
      context.stroke();
    }
    context.fillStyle = "#fff1f2";
    context.beginPath();
    context.roundRect(42, 62, 46, 40, 10);
    context.fill();
    for (let finger = 0; finger < 4; finger += 1) {
      context.beginPath();
      context.roundRect(42 + finger * 12, 28 + (finger === 0 || finger === 3 ? 8 : 0), 10, 40, 5);
      context.fill();
    }
    context.beginPath();
    context.roundRect(84, 58, 10, 26, 5);
    context.fill();
  } else if (tone === "attention") {
    context.fillRect(56, 26, 16, 52);
    context.fillRect(56, 88, 16, 16);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export interface DockModel {
  group: Group;
  update(dock: Dock | null, status: DockStatus, nowMs: number): void;
  tick(elapsed: number, seconds: number, viewer: Vector3): void;
  targets(): DockTarget[];
  /** Whether a ray (world) meets the dock itself: nothing far behind is picked through it. */
  blocks(origin: Vector3, direction: Vector3): boolean;
  level(): DockLevel;
  setReducedMotion(on: boolean): void;
  /** The keyboard's focus: a thick ring and the object's name (null clears it). */
  setFocus(id: string | null): void;
  /** Where a target is now, in world coordinates (for cards and the focus ring). */
  positionOf(id: string): Vector3 | null;
  /** Draw calls the dock adds (one per visible mesh, sprite or point cloud). */
  drawCalls(): number;
  summary(): Record<string, unknown>;
  dispose(): void;
}

export function createDockModel(): DockModel {
  const group = new Group();
  group.name = "Station.Dock";
  group.position.copy(DOCK_AT);
  group.scale.setScalar(DOCK_SCALE);
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const keep = <T extends BufferGeometry>(geometry: T): T => { geometries.push(geometry); return geometry; };
  const own = <T extends Material>(material: T): T => { materials.push(material); return material; };
  const box = keep(new BoxGeometry(BOX.x, BOX.y, BOX.z));
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const scale = new Vector3(1, 1, 1);
  const point = new Vector3();

  // ---- the bridge: the forge's dark tiles between copper rails, under arches with a thread of light
  const iron = own(new MeshLambertMaterial({ color: FORGE_PALETTE.iron, emissive: "#06080c" }));
  const deck = new Mesh(keep(new BoxGeometry(BRIDGE.half * 2 + 0.05, BRIDGE.length + 0.05, 0.035)), iron);
  deck.position.set(0, -BRIDGE.length / 2, -0.035);
  group.add(deck);
  const TILE = { pitch: 0.17, gap: 0.012 };
  const rows = Math.floor(BRIDGE.length / TILE.pitch);
  const tiles = new InstancedMesh(keep(new BoxGeometry(TILE.pitch - TILE.gap, TILE.pitch - TILE.gap, 0.018)), own(new MeshLambertMaterial({ color: "#39414f", emissive: "#0b0e14" })), rows * 3);
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < 3; column += 1) {
    tiles.setMatrixAt(row * 3 + column, matrix.makeTranslation((column - 1) * TILE.pitch, -(row + 0.5) * (BRIDGE.length / rows), -0.009));
  }
  group.add(tiles);
  type Bar = [[number, number, number], [number, number, number]];
  const bars = (list: Bar[], thickness: number): BufferGeometry => {
    const parts = list.map(([from, to]) => {
      const a = new Vector3(...from), along = new Vector3(...to).sub(a);
      const part = new BoxGeometry(along.length() + thickness, thickness, thickness);
      part.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), along.clone().normalize()));
      part.translate(...a.addScaledVector(along, 0.5).toArray());
      return part;
    });
    const merged = keep(mergeGeometries(parts));
    for (const part of parts) part.dispose();
    return merged;
  };
  const copper: Bar[] = [], light: Bar[] = [];
  for (const side of [-1, 1]) {
    const x = side * (BRIDGE.half + 0.012);
    copper.push([[x, 0, 0], [x, -BRIDGE.length, 0]], [[x, 0, 0.085], [x, -BRIDGE.length, 0.085]]);
    for (let post = 0; post <= 12; post += 1) copper.push([[x, -post * BRIDGE.length / 12, 0], [x, -post * BRIDGE.length / 12, 0.085]]);
    light.push([[side * (BRIDGE.half - 0.008), 0, 0.004], [side * (BRIDGE.half - 0.008), -BRIDGE.length, 0.004]]);
  }
  // The heavy work's rails.
  for (const column of [0, 1]) for (const side of [-1, 1]) {
    const x = BERTHS.x - column * BERTHS.pitch + side * 0.014;
    copper.push([[x, BERTHS.y + 0.3, 0.004], [x, -BRIDGE.length + 0.08, 0.004]]);
  }
  const copperMaterial = own(new MeshLambertMaterial({ color: "#b8743f", emissive: FORGE_PALETTE.copperGlow }));
  const lightMaterial = own(new MeshBasicMaterial({ color: FORGE_PALETTE.cyan }));
  const archOver = new TorusGeometry(BRIDGE.arch, 0.014, 10, 40, Math.PI), threadOver = new TorusGeometry(BRIDGE.arch - 0.017, 0.0035, 6, 40, Math.PI);
  const copperParts = [bars(copper, 0.01)], lightParts = [bars(light, 0.006)];
  for (const y of BRIDGE.arches) {
    copperParts.push(archOver.clone().rotateX(Math.PI / 2).scale(1, 1, BRIDGE.tall).translate(0, y, 0));
    lightParts.push(threadOver.clone().rotateX(Math.PI / 2).scale(1, 1, BRIDGE.tall).translate(0, y, 0));
  }
  // Past the last arch: the forge's altar, a round of copper and its crown of light, under the stars.
  const ALTAR = new Vector3(0, -BRIDGE.length - 0.3, 0);
  const altar = new Mesh(keep(new CylinderGeometry(0.26, 0.28, 0.045, 48).rotateX(Math.PI / 2)), iron);
  altar.position.copy(ALTAR).setZ(-0.0225);
  group.add(altar);
  copperParts.push(new TorusGeometry(0.255, 0.01, 10, 64).translate(...ALTAR.toArray()));
  lightParts.push(new TorusGeometry(0.15, 0.005, 8, 64).translate(ALTAR.x, ALTAR.y, 0.012));
  archOver.dispose();
  threadOver.dispose();
  for (const [parts, material] of [[copperParts, copperMaterial], [lightParts, lightMaterial]] as const) {
    // One buffer for each metal: a single draw call, whatever the number of arches.
    const plain = parts.map((part) => (part.index ? part.toNonIndexed() : part));
    group.add(new Mesh(keep(mergeGeometries(plain)), material));
    for (const part of [...parts, ...plain]) part.dispose();
  }

  // ---- the boards: what each place is, and how to read it
  type BoardLine = { words: string; swatch?: string; round?: boolean };
  type Board = { canvas: HTMLCanvasElement; texture: CanvasTexture; mesh: Mesh; text: string };
  const boardGeometry = keep(new PlaneGeometry(0.3, 0.135));
  const FACING = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)));
  const board = (x: number, y: number, z: number): Board => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 288;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const mesh = new Mesh(boardGeometry, own(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })));
    mesh.position.set(x, y, z);
    // Turned toward the middle of the walk.
    mesh.quaternion.copy(FACING).premultiply(quaternion.setFromAxisAngle(ABOUT_UP, x === 0 ? 0 : Math.sign(x) * TURN));
    mesh.renderOrder = 11;
    group.add(mesh);
    return { canvas, texture, mesh, text: "" };
  };
  function write(target: Board, title: string, colour: string, lines: BoardLine[]): void {
    const text = JSON.stringify([title, colour, lines]);
    if (target.text === text) return;
    target.text = text;
    const context = target.canvas.getContext("2d");
    if (!context) return;
    const { width, height } = target.canvas;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "rgba(6, 10, 18, 0.92)";
    context.strokeStyle = "#b8743f";
    context.lineWidth = 6;
    context.beginPath();
    context.roundRect(5, 5, width - 10, height - 10, 26);
    context.fill();
    context.stroke();
    context.textBaseline = "middle";
    context.fillStyle = colour;
    context.font = "700 56px Inter, system-ui, sans-serif";
    context.fillText(title, 34, 58, width - 68);
    lines.slice(0, 3).forEach(({ words, swatch, round }, index) => {
      const y = 128 + index * 56;
      if (swatch) {
        context.fillStyle = swatch;
        context.beginPath();
        context.roundRect(34, y - 17, 52, 34, round ? 17 : 5);
        context.fill();
      }
      context.fillStyle = "#e9f0ff";
      context.font = "500 40px Inter, system-ui, sans-serif";
      context.fillText(words, swatch ? 104 : 34, y + 2, width - (swatch ? 138 : 68));
    });
    target.texture.needsUpdate = true;
  }
  const boards = {
    sas: board(0.26, -0.4, 0.44), workshop: board(-0.26, -0.42, 0.46), queue: board(0.27, -1.04, 0.55),
    heavy: board(-0.26, -0.98, 0.3), aside: board(0.26, -1.77, 0.46), stars: board(0, -2.42, 0.55),
  };
  /** A place along the left side, turned toward the one who comes in: from the rail (0) inward. */
  const along = (from: Vector3, step: number) => new Vector3(from.x - Math.cos(TURN) * step, from.y - Math.sin(TURN) * step, from.z);
  const turned = new Quaternion().setFromAxisAngle(ABOUT_UP, TURN);

  // ---- the queue: piles by epic
  const queuedSkin = skin("queued");
  const queuedMaterial = own(new MeshLambertMaterial({ color: "#ffffff", map: queuedSkin, emissive: "#101a2a" }));
  const piles = Array.from({ length: MAX_PILES }, (_, index) => {
    const mesh = new InstancedMesh(box, queuedMaterial, PILE_BOXES);
    mesh.count = 0;
    mesh.frustumCulled = false;
    // The largest epics come first in the list: they stand behind, or they would hide the small piles.
    const at = along(new Vector3(0.24, index < 4 ? -1.24 : -0.84, BOX.z / 2), (index % 4) * 0.066);
    const tag = label(0.045, 2);
    group.add(mesh, tag.sprite);
    return { mesh, at, tag, epic: "", count: 0 };
  });

  // ---- the arms, one per executor slot
  const armMaterial = own(new MeshLambertMaterial({ color: "#c8d2e4", emissive: "#151c2a" }));
  const armOff = own(new MeshLambertMaterial({ color: "#5b6373", emissive: "#0e1119" }));
  const runningMaterial = own(new MeshLambertMaterial({ color: DOCK_LOOK.running.colour, emissive: "#30445e" }));
  const baseGeometry = keep(new CylinderGeometry(0.022, 0.028, 0.03, 16));
  baseGeometry.rotateX(Math.PI / 2);
  const limbGeometry = keep(new BoxGeometry(0.014, 0.014, 0.12));
  limbGeometry.translate(0, 0, 0.06);
  const arms = Array.from({ length: MAX_ARMS }, (_, index) => {
    const root = new Group();
    root.position.set(-0.13 - (index % 2) * 0.09, -0.28 - index * 0.1, 0);
    const base: Mesh<BufferGeometry, Material> = new Mesh(baseGeometry, armMaterial);
    base.position.z = 0.015;
    const shoulder = new Group();
    shoulder.position.z = 0.03;
    const upper: Mesh<BufferGeometry, Material> = new Mesh(limbGeometry, armMaterial);
    const elbow = new Group();
    elbow.position.z = 0.12;
    const fore: Mesh<BufferGeometry, Material> = new Mesh(limbGeometry, armMaterial);
    const held = new Mesh(box, runningMaterial);
    held.position.z = 0.14;
    held.visible = false;
    elbow.add(fore, held);
    shoulder.add(upper, elbow);
    root.add(base, shoulder);
    const tag = label(0.04, 4);
    tag.sprite.position.set(0, 0.03, 0.03);
    root.add(tag.sprite);
    root.visible = false;
    group.add(root);
    return { root, base, upper, fore, shoulder, elbow, held, tag, reach: 0, holding: false, id: "", off: false };
  });

  // ---- the sas: alone, and only what waits for a human
  const sasFrameMaterial = own(new MeshLambertMaterial({ color: "#ffd27a", emissive: "#3a2c10" }));
  const SAS_AT = new Vector3(0.245, -0.26, BOX.z / 2);
  {
    const a = along(SAS_AT, -0.036), b = along(SAS_AT, (SAS_COLUMNS - 1) * 0.055 + 0.036);
    const corner = (from: Vector3, z: number): [number, number, number] => [from.x, from.y, z];
    group.add(new Mesh(bars([[corner(a, 0), corner(a, 0.33)], [corner(a, 0.33), corner(b, 0.33)], [corner(b, 0.33), corner(b, 0)]], 0.006), sasFrameMaterial));
  }
  const sasSkins: Record<DockTone, CanvasTexture> = { review: skin("review"), blocked: skin("blocked"), attention: skin("attention") };
  const sasMaterial = (tone: DockTone) => own(new MeshLambertMaterial({ color: "#ffffff", map: sasSkins[tone], emissive: SAS_GLOW[tone] }));
  const sasMaterials: Record<DockTone, MeshLambertMaterial> = { review: sasMaterial("review"), blocked: sasMaterial("blocked"), attention: sasMaterial("attention") };
  const sasMesh = (tone: DockTone): InstancedMesh => {
    const mesh = new InstancedMesh(box, sasMaterials[tone], SAS_SLOTS);
    mesh.count = 0;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const sas: Record<DockTone, InstancedMesh> = { review: sasMesh("review"), blocked: sasMesh("blocked"), attention: sasMesh("attention") };
  const sasSlot = (slot: number) => along(SAS_AT, (slot % SAS_COLUMNS) * 0.055).setZ(SAS_AT.z + Math.floor(slot / SAS_COLUMNS) * 0.064);
  const sasTags = Array.from({ length: SAS_SLOTS }, () => {
    const tag = label(0.026, 2.2);
    tag.sprite.visible = false;
    group.add(tag.sprite);
    return tag;
  });
  let sasShown: { id: string; tone: DockTone; slot: number; arrivedAt: number }[] = [];
  const seenBlocked = new Set<string>();

  // ---- the archive shelf, apart and quiet
  const archivedMaterial = own(new MeshLambertMaterial({ color: "#ffffff", map: skin("archived"), emissive: "#0e1118" }));
  const archive = new InstancedMesh(box, archivedMaterial, 6);
  archive.count = 0;
  archive.frustumCulled = false;
  group.add(archive);
  const archiveAt = new Vector3(0.2, -1.9, BOX.z / 2);
  const archiveTag = label(0.04, 2.6);
  group.add(archiveTag.sprite);

  // ---- the deliveries: a constellation above the dock
  const starPositions = new Float32Array(MAX_STARS * 3);
  {
    let seed = 732;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    for (let index = 0; index < MAX_STARS; index += 1) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * 0.62;
      starPositions.set([Math.cos(angle) * radius, ALTAR.y - 0.1 + Math.sin(angle) * radius * 0.6, 0.3 + random() * 0.34 + (0.62 - radius) * 0.3], index * 3);
    }
  }
  const starGeometry = keep(new BufferGeometry());
  starGeometry.setAttribute("position", new Float32BufferAttribute(starPositions, 3));
  starGeometry.setDrawRange(0, 0);
  const starMaterial = own(new PointsMaterial({ color: "#dfe8ff", size: 0.035, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false }));
  const stars = new Points(starGeometry, starMaterial);
  group.add(stars);
  const brightCanvas = document.createElement("canvas");
  brightCanvas.width = brightCanvas.height = 64;
  {
    const context = brightCanvas.getContext("2d") as CanvasRenderingContext2D;
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.25, "rgba(200,225,255,0.7)");
    gradient.addColorStop(1, "rgba(120,160,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  const brightTexture = new CanvasTexture(brightCanvas);
  const bright = new Sprite(own(new SpriteMaterial({ map: brightTexture, transparent: true, blending: AdditiveBlending, depthWrite: false })));
  bright.scale.setScalar(0.07);
  bright.visible = false;
  group.add(bright);
  let brightUntil = 0;
  const starTag = label(0.04, 5);
  starTag.sprite.position.set(0, -2.42, 0.64);
  group.add(starTag.sprite);

  // ---- the tankers, on their rails
  const tankerGeometry = keep(new CapsuleGeometry(0.016, 0.05, 4, 10));
  const tankerMaterial = own(new MeshLambertMaterial({ color: "#ffffff", emissive: "#0c1220" }));
  const tankers = new InstancedMesh(tankerGeometry, tankerMaterial, MAX_TANKERS);
  tankers.count = 0;
  tankers.frustumCulled = false;
  group.add(tankers);
  /** What already runs comes before what waits. */
  const pluggedSlot = (index: number) => new Vector3(BERTHS.x - (index % 2) * BERTHS.pitch, BERTHS.y + BERTHS.row, BERTHS.z + Math.floor(index / 2) * 0.05);
  const tankerTags = Array.from({ length: MAX_TANKERS }, () => {
    const tag = label(0.04, 3.7);
    tag.sprite.visible = false;
    group.add(tag.sprite);
    return tag;
  });
  // ---- the sign: what a glance reads
  const sign = label(0.1, 5);
  sign.sprite.position.set(0, 0, 0.68); // Over the three machines' shapes, seen from in front.
  group.add(sign.sprite);

  // ---- the keyboard's focus ring
  const ringCanvas = document.createElement("canvas");
  ringCanvas.width = ringCanvas.height = 128;
  {
    const context = ringCanvas.getContext("2d") as CanvasRenderingContext2D;
    context.strokeStyle = "#ffffff";
    context.lineWidth = 14;
    context.beginPath();
    context.arc(64, 64, 52, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = "#1b6cff";
    context.lineWidth = 6;
    context.stroke();
  }
  const ringTexture = new CanvasTexture(ringCanvas);
  const focusRing = new Sprite(own(new SpriteMaterial({ map: ringTexture, transparent: true, depthTest: false, depthWrite: false })));
  focusRing.renderOrder = 40;
  focusRing.visible = false;
  const focusTag = label(0.03, 5);
  focusTag.sprite.renderOrder = 41;
  focusTag.sprite.visible = false;
  (focusTag.sprite.material as SpriteMaterial).depthTest = false;
  group.add(focusRing, focusTag.sprite);
  let focusId: string | null = null;

  // ---- state
  let current: Dock | null = null;
  let status: DockStatus = "none";
  let reduced = false;
  let level: DockLevel = "glance";
  const targets = new Map<string, { kind: DockTargetKind; name: string; local: Vector3; size: number; label?: Label }>();
  const tint = new Color();

  function setTone(material: MeshLambertMaterial | MeshBasicMaterial | PointsMaterial, grey: boolean, colour: string) {
    material.color.set(grey ? DOCK_LOOK.stale.colour : colour);
  }

  function update(dock: Dock | null, nextStatus: DockStatus, nowMs: number): void {
    current = dock;
    status = nextStatus;
    targets.clear();
    const grey = !dock || nextStatus !== "available";
    for (const material of [queuedMaterial, archivedMaterial, runningMaterial, tankerMaterial, ...Object.values(sasMaterials)]) setTone(material, grey, "#ffffff");
    // An old reading must not pass for a live one: the sas's boxes lose their amber and red skins.
    for (const [tone, material] of Object.entries(sasMaterials) as [DockTone, MeshLambertMaterial][]) {
      const map = grey ? null : sasSkins[tone];
      if (material.map !== map) { material.map = map; material.needsUpdate = true; }
      material.emissive.set(grey ? "#0e1119" : SAS_GLOW[tone]);
    }
    setTone(armMaterial, grey, "#c8d2e4");
    setTone(lightMaterial, grey, FORGE_PALETTE.cyan);
    setTone(sasFrameMaterial, grey, "#ffd27a");
    targets.set("dock", { kind: "dock", name: "Le pont · Coding Team", local: ENTRANCE.clone(), size: 0.3, label: sign });

    const waiting = dock?.waitingCount ?? 0;
    const signWords = !dock ? "Le pont · Core non lu"
      : `${waiting} t'attend${waiting > 1 ? "ent" : ""}`;
    const signSub = !dock ? (nextStatus === "none" ? "Ouvre depuis Core ou en démo" : "Core muet")
      : dock.demo ? "DÉMO · données fictives" : nextStatus === "stale" ? `Données de ${clockTime(dock.observedAt)}` : `Coding Team · ${clockTime(dock.observedAt)}`;
    paint(sign, [signWords, signSub], !dock || grey ? DOCK_LOOK.stale.colour : waiting ? DOCK_LOOK.review.colour : "#7fe0c4");

    // Piles: the largest epics, the rest gathered as « Autres ».
    const pileRows = [...(dock?.piles ?? [])];
    if (pileRows.length > MAX_PILES) {
      const rest = pileRows.splice(MAX_PILES - 1);
      pileRows.push({ epic: "Autres", count: rest.reduce((sum, row) => sum + row.count, 0) });
    }
    piles.forEach((pile, index) => {
      const row = pileRows[index];
      pile.epic = row?.epic ?? "";
      pile.count = row?.count ?? 0;
      const height = row ? pileHeight(row.count) : 0;
      pile.mesh.count = height;
      for (let level = 0; level < height; level += 1) {
        point.copy(pile.at).setZ(pile.at.z + level * (BOX.z + 0.002));
        matrix.compose(point, turned, scale.set(1, 1, 1));
        pile.mesh.setMatrixAt(level, matrix);
      }
      pile.mesh.instanceMatrix.needsUpdate = true;
      pile.mesh.visible = height > 0;
      pile.tag.sprite.visible = height > 0;
      // Neighbouring labels are staggered so that none hides the next.
      pile.tag.sprite.position.copy(pile.at).setZ(pile.at.z + height * (BOX.z + 0.002) + 0.004 + (index % 2) * 0.05);
      if (row) {
        paint(pile.tag, [String(row.count), row.epic || "Sans épopée"], grey ? DOCK_LOOK.stale.colour : "#cfe0ff");
        targets.set(`dock:pile:${row.epic}`, { kind: "pile", name: `${row.count} en file · ${row.epic || "sans épopée"}`, local: pile.tag.sprite.position.clone().setZ(pile.at.z + height * BOX.z * 0.5), size: 0.04, label: pile.tag });
      }
    });

    // Arms: one per executor slot; holding the task that runs, in order.
    const loads = dock ? armLoads(dock) : [];
    arms.forEach((arm, index) => {
      const load = loads[index];
      arm.root.visible = !!load;
      if (!load) return;
      arm.id = armId(load.executor, index);
      arm.holding = !!load.task;
      arm.off = !load.executor.enabled || grey;
      for (const mesh of [arm.base, arm.upper, arm.fore]) mesh.material = arm.off ? armOff : armMaterial;
      arm.held.visible = arm.holding;
      paint(arm.tag, [`Agent de code · ${load.executor.label}`, load.task ? `Programme la tâche ${load.task.pipelineId}` : load.executor.enabled ? "Au repos" : "Désactivé"], grey ? DOCK_LOOK.stale.colour : load.task ? DOCK_LOOK.running.colour : "#9fb0cc");
      targets.set(arm.id, { kind: "arm", name: `Agent de code · ${load.executor.label} · ${load.task ? `en cours, ${load.task.pipelineId}` : "au repos"}`, local: arm.root.position.clone().setZ(-0.02), size: 0.06 });
    });

    // The sas.
    const shown = (dock?.waiting ?? []).slice(0, SAS_SLOTS);
    const byTone: Record<DockTone, number> = { review: 0, blocked: 0, attention: 0 };
    const previous = new Map(sasShown.map((entry) => [entry.id, entry.arrivedAt]));
    sasShown = shown.map((task, slot) => ({ id: task.pipelineId, tone: dockTone(task), slot, arrivedAt: previous.get(task.pipelineId) ?? nowMs }));
    for (const entry of sasShown) {
      const mesh = sas[entry.tone];
      matrix.compose(sasSlot(entry.slot), turned, scale.set(1, 1, 1));
      mesh.setMatrixAt(byTone[entry.tone], matrix);
      byTone[entry.tone] += 1;
      if (entry.tone === "blocked" && !seenBlocked.has(entry.id)) seenBlocked.add(entry.id);
    }
    for (const tone of Object.keys(sas) as DockTone[]) {
      sas[tone].count = byTone[tone];
      sas[tone].instanceMatrix.needsUpdate = true;
      sas[tone].visible = byTone[tone] > 0;
    }
    sasTags.forEach((tag, slot) => {
      const task = shown[slot];
      tag.sprite.visible = false;
      if (!task) return;
      const tone = dockTone(task);
      paint(tag, [task.pipelineId, DOCK_LOOK[tone].word], grey ? DOCK_LOOK.stale.colour : DOCK_LOOK[tone].colour);
      tag.sprite.position.copy(sasSlot(slot)).setZ(sasSlot(slot).z + BOX.z / 2 + 0.002);
      targets.set(`dock:task:${task.pipelineId}`, { kind: "task", name: `${DOCK_LOOK[tone].word} ${task.pipelineId} · ${task.title ?? ""}`.trim(), local: sasSlot(slot), size: 0.03, label: sasTags[slot] });
    });
    const extra = waiting - shown.length;
    const words = (colour: string) => (grey ? DOCK_LOOK.stale.colour : colour);
    write(boards.sas, `1 · À toi · ${waiting}`, words(waiting ? DOCK_LOOK.review.colour : "#7fe0c4"), [
      { words: extra > 0 ? `+${extra} hors du sas : voir la liste` : waiting ? "Ce qui attend ton geste" : "Rien ne t'attend" },
      { words: "Main : bloqué", swatch: words(DOCK_LOOK.blocked.colour) }, { words: "Loupe : à vérifier", swatch: words(DOCK_LOOK.review.colour) },
    ]);
    write(boards.workshop, "2 · L'atelier", words("#7fc8ff"), [{ words: "Le bras tient la tâche" }, { words: "qu'un agent programme" }]);
    write(boards.queue, `3 · La file · ${dock?.counts.queued ?? 0}`, words("#cfe0ff"), [{ words: "Une pile : un projet" }, { words: "Une boîte : une tâche", swatch: words("#6f86a8") }, { words: "Passé cinq, lis le chiffre" }]);
    write(boards.heavy, "4 · Gros travaux GPU", words("#ffd27a"), [
      { words: "Attend ton geste", swatch: words(DOCK_LOOK.review.colour), round: true }, { words: "Partira tout seul", swatch: words("#7f9cd6"), round: true }, { words: "En cours", swatch: words("#ffe9b8"), round: true },
    ]);
    write(boards.aside, "5 · De côté", words("#c3cad8"), [{ words: "Pas fini, mais rien à faire" }]);
    write(boards.stars, "6 · Livrées", words("#dfe8ff"), [{ words: "Une étoile : une tâche finie" }, { words: "Clignote : moins de 10 min" }]);

    // The archive shelf.
    const archived = dock?.archived ?? 0;
    const archiveHeight = Math.min(6, pileHeight(archived));
    archive.count = archiveHeight;
    for (let level = 0; level < archiveHeight; level += 1) {
      matrix.compose(point.copy(archiveAt).setZ(archiveAt.z + level * (BOX.z + 0.002)), turned, scale.set(1, 1, 1));
      archive.setMatrixAt(level, matrix);
    }
    archive.instanceMatrix.needsUpdate = true;
    archive.visible = archiveHeight > 0;
    archiveTag.sprite.visible = !!dock;
    archiveTag.sprite.position.copy(archiveAt).setZ(archiveAt.z + archiveHeight * (BOX.z + 0.002) + 0.06);
    paint(archiveTag, [String(archived), DOCK_LOOK.archived.word], DOCK_LOOK.archived.colour);
    if (dock) targets.set("dock:archives", { kind: "archives", name: `De côté · ${archived}, rien à faire`, local: archiveAt.clone(), size: 0.04, label: archiveTag });

    // The deliveries.
    const delivered = dock?.delivered.count ?? 0;
    starGeometry.setDrawRange(0, Math.min(MAX_STARS, delivered));
    setTone(starMaterial, grey, "#dfe8ff");
    stars.visible = delivered > 0;
    const latest = dock?.delivered.recent[0];
    const latestAt = latest?.at ? Date.parse(latest.at) : 0;
    brightUntil = latestAt ? latestAt + 10 * 60_000 : 0;
    if (delivered > 0) bright.position.fromArray(starPositions, (Math.min(MAX_STARS, delivered) - 1) * 3);
    starTag.sprite.visible = !!dock;
    paint(starTag, [`${delivered} livrées`, latest ? `dernière : ${latest.pipelineId}` : ""].filter(Boolean), grey ? DOCK_LOOK.stale.colour : "#dfe8ff");
    if (dock) targets.set("dock:delivered", { kind: "delivered", name: `${delivered} livraisons · dernière ${latest?.pipelineId ?? "–"}`, local: new Vector3(0, ALTAR.y - 0.1, 0.55), size: 0.2, label: starTag });

    // The tankers: one per convoy, then the ones plugged in at the reactors.
    const convoys = convoysInOrder(dock?.heavyWork?.convoys ?? []);
    const plugged = dock?.heavyWork?.live ?? [];
    let instance = 0;
    convoys.slice(0, MAX_TANKERS).forEach((convoy, index) => {
      const operator = convoyWaits(convoy);
      matrix.compose(tankerBerth(index), quaternion.identity(), scale.set(1, tankerLength(convoy.requestCount) / 0.082, 1));
      tankers.setMatrixAt(instance, matrix);
      tankers.setColorAt(instance, tint.set(grey ? DOCK_LOOK.stale.colour : operator ? DOCK_LOOK.review.colour : "#7f9cd6"));
      instance += 1;
      targets.set(`dock:convoy:${convoy.id}`, { kind: "convoy", name: `${convoy.title ?? convoy.id} · ×${convoy.requestCount}`, local: tankerBerth(index), size: 0.03, label: tankerTags[index] });
    });
    plugged.slice(0, MAX_TANKERS - instance).forEach((job, index) => {
      matrix.compose(pluggedSlot(index), quaternion.identity(), scale.set(1, 1, 1));
      tankers.setMatrixAt(instance, matrix);
      tankers.setColorAt(instance, tint.set(grey ? DOCK_LOOK.stale.colour : "#ffe9b8"));
      instance += 1;
      const uncertain = job.phase === "uncertain";
      if (uncertain) tankers.setColorAt(instance - 1, tint.set(grey ? DOCK_LOOK.stale.colour : DOCK_LOOK.review.colour));
      targets.set(`dock:live:${job.id}`, { kind: "convoy", name: `${job.title ?? job.id} · ${liveWord(job)}`, local: pluggedSlot(index), size: 0.03 });
    });
    tankers.count = instance;
    tankers.instanceMatrix.needsUpdate = true;
    if (tankers.instanceColor) tankers.instanceColor.needsUpdate = true;
    tankers.visible = instance > 0;
    tankerTags.forEach((tag, index) => {
      const convoy = convoys[index];
      tag.sprite.visible = false;
      if (!convoy) return;
      const colour = grey ? DOCK_LOOK.stale.colour : convoyWaits(convoy) ? DOCK_LOOK.review.colour : "#dbe6ff";
      paint(tag, [`×${convoy.requestCount} · ${convoyWord(convoy)}`, cardLines(convoy.title, 26, 1)[0] ?? ""], colour);
      const berth = tankerBerth(index);
      // Two abreast: the second one's words stand higher, so that neither hides the other.
      tag.sprite.position.copy(berth).setZ(berth.z + 0.02 + (index % BERTHS.columns) * 0.045);
    });
    // The ring follows its object to its new place, or goes with it.
    if (focusId) setFocus(focusId);
  }

  function setFocus(id: string | null): void {
    focusId = id && targets.has(id) ? id : null;
    const target = focusId ? targets.get(focusId) : null;
    focusRing.visible = !!target;
    focusTag.sprite.visible = !!target;
    if (!target) return;
    focusRing.position.copy(target.local);
    focusRing.scale.setScalar(Math.max(0.05, target.size * 2.4));
    focusTag.sprite.position.copy(target.local).setZ(target.local.z + Math.max(0.03, target.size * 1.3));
    paint(focusTag, [target.name], "#ffffff", "rgba(10, 40, 110, 0.92)");
  }

  const inside = new Vector3();
  /** The eye is before the station: the three machines stand between it and the bridge. */
  let front = true;
  const worldScale = new Vector3();
  /** Visible bare lines and wireframes: none. */
  function bareLines(): number {
    let lines = 0;
    group.traverseVisible((node: Object3D) => {
      const drawn = (node as Mesh).material as (Material & { wireframe?: boolean }) | undefined;
      if ((node as LineSegments).isLine || drawn?.wireframe) lines += 1;
    });
    return lines;
  }
  const sight = new Ray();
  let blockedFlicker = 0;
  return {
    group,
    update,
    tick(elapsed, seconds, viewer) {
      group.updateWorldMatrix(true, false);
      group.getWorldScale(worldScale);
      // How far the eye is from the walk, and from which side.
      group.worldToLocal(inside.copy(viewer));
      front = inside.y > 0.3;
      const metres = Math.hypot(inside.x, inside.y - Math.min(0, Math.max(-BRIDGE.length, inside.y)), inside.z - 0.15) * worldScale.x;
      level = focusId || metres < 1.5 ? "close" : metres < (front ? DOCK_GLANCE_METRES.front : DOCK_GLANCE_METRES.side) ? "overview" : "glance";
      const near = level !== "glance";
      // Up close the numbers; from afar only the sign (three distances, three readings).
      for (const each of Object.values(boards)) each.mesh.visible = near;
      for (const pile of piles) pile.tag.sprite.visible = near && pile.mesh.visible;
      sasTags.forEach((tag, slot) => { tag.sprite.visible = near && slot < sasShown.length; });
      // A convoy's words show as one comes to it: from the entrance, the far ones covered each other.
      tankerTags.forEach((tag, index) => { tag.sprite.visible = near && index < (current?.heavyWork?.convoys.length ?? 0) && Math.abs(inside.y - tankerBerth(index).y) < 1.15; });
      archiveTag.sprite.visible = near && !!current;
      starTag.sprite.visible = near && !!current;
      for (const arm of arms) arm.tag.sprite.visible = near && arm.root.visible;
      const live = status === "available" && !!current;
      // Arms reach up to their container, or fold down to rest.
      for (const arm of arms) {
        const goal = arm.holding ? 1 : 0;
        arm.reach += (goal - arm.reach) * Math.min(1, seconds * (reduced ? 20 : 2.5));
        arm.shoulder.rotation.x = -0.9 + 0.75 * arm.reach;
        arm.elbow.rotation.x = 1.9 - 1.6 * arm.reach;
        if (arm.holding && live && !reduced) arm.held.rotation.z += seconds * 0.5;
      }
      // Review: a slow pulse. Blocked: a short crackle on arrival, then still.
      const pulse = live && !reduced ? 0.82 + 0.18 * Math.sin(elapsed * 1.7) : 1;
      sasMaterials.review.color.setScalar(pulse);
      if (!live) sasMaterials.review.color.set(DOCK_LOOK.stale.colour);
      const nowMs = Date.now();
      const fresh = sasShown.some((entry) => entry.tone === "blocked" && nowMs - entry.arrivedAt < 700);
      blockedFlicker = fresh && live && !reduced ? (blockedFlicker + 1) % 4 : 0;
      sas.blocked.visible = sas.blocked.count > 0 && blockedFlicker !== 1;
      bright.visible = live && nowMs < brightUntil && stars.visible;
      if (bright.visible && !reduced) bright.scale.setScalar(0.06 + 0.02 * Math.sin(elapsed * 3));
    },
    targets() {
      group.updateWorldMatrix(true, false);
      return [...targets].map(([id, entry]) => {
        const position = group.localToWorld(entry.local.clone());
        const words = entry.label?.sprite;
        // A label grows upward from its foot: its middle is what a hand points at.
        const grips = words ? [position, group.localToWorld(words.position.clone().setZ(words.position.z + words.scale.y / 2))] : [position];
        // From the front only its sign answers for the bridge: its entrance is behind UGFrank, and took its pinches.
        if (entry.kind === "dock" && front) grips.shift();
        return { id, kind: entry.kind, name: entry.name, position, size: entry.size * group.getWorldScale(worldScale).x, grips };
      });
    },
    blocks(origin, direction) {
      group.updateWorldMatrix(true, false);
      sight.set(origin, direction).applyMatrix4(matrix.copy(group.matrixWorld).invert());
      return sight.intersectsBox(SOLID);
    },
    level: () => level,
    setReducedMotion(on) { reduced = on; },
    setFocus,
    positionOf(id) {
      const entry = targets.get(id);
      if (!entry) return null;
      group.updateWorldMatrix(true, false);
      return group.localToWorld(entry.local.clone());
    },
    drawCalls() {
      let calls = 0;
      group.traverseVisible((node: Object3D) => { if ((node as Mesh).isMesh || (node as Sprite).isSprite || (node as Points).isPoints || (node as LineSegments).isLine) calls += 1; });
      return calls;
    },
    summary() {
      return {
        status, level, demo: current?.demo ?? false, observedAt: current?.observedAt ?? null, waitingCount: current?.waitingCount ?? 0,
        sas: sasShown.map((entry) => entry.id), sasTones: sasShown.map((entry) => entry.tone),
        piles: piles.filter((pile) => pile.count > 0).map((pile) => ({ epic: pile.epic, count: pile.count, boxes: pile.mesh.count })),
        arms: arms.filter((arm) => arm.root.visible).map((arm) => ({ id: arm.id, holding: arm.holding, off: arm.off })),
        archived: current?.archived ?? 0, delivered: current?.delivered.count ?? 0,
        tankers: tankers.count, convoys: current?.heavyWork?.convoys.map((convoy) => ({ id: convoy.id, requestCount: convoy.requestCount })) ?? [],
        reducedMotion: reduced, focus: focusId, drawCalls: this.drawCalls(), bareLines: bareLines(),
      };
    },
    dispose() {
      for (const each of Object.values(boards)) each.texture.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      group.removeFromParent();
    },
  };
}
