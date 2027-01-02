/**
 * Slime lab: a standing spot on a night hill, two pots of glowing slime and a slingshot, things to
 * paint. This page exists to find the look of the slime and to compare two ways of launching it
 * with bare hands. A blob on the gong starts a night (night.ts): three timed rounds of marmots
 * (round.ts) up the hill, each started from the gong, played with either gesture, so the two can be
 * compared in the game they are meant for.
 *
 * - Hand throw: dip a hand in a pot and it comes out with a blob stuck to it. The blob follows the
 *   grip: a hand closed on it holds it, and throws it by opening (gesture.ts, HandGrip and
 *   GripThrow). The first lab's release is kept to compare (`?prise=fouet`): the blob leaves by
 *   itself on a fast swing (FlingDetector), whatever the fingers do.
 * - Slingshot: pinch the two handles on the sides of its ball, pull with both hands, let go.
 *
 * Hands come from the shared rig (src/xr). On a screen the mouse stands in, as an explicit
 * equivalent: it shows the visuals, it says nothing about how the gestures feel.
 *
 * Two pages are built on this file. The lab (slime-lab.html) is the bench where the slime, the
 * gestures and the night are tuned, every setting offered on the page. The game, "Slime et
 * Marmottes" (slime-et-marmottes.html, `data-page="jeu"` on its root), is the same hill with a
 * clearing (clearing.ts): its name on the slab, a season of seven nights, seven moon stones to play
 * a night again, and no setting shown. Each page keeps its own hill, nights and record on the
 * device, so that a trial in the lab never touches a game. The game also has a night class
 * (school.ts): slime on the lantern of knowledge, to the player's left, opens a lesson in which
 * the colour of the slime is the answer (lesson.ts). And each of its seven nights has something of
 * its own (traits.ts): twins, mist, wind, shy ones, colours asked for, the Doyenne's farewell; a
 * third pot, cyan, grows on the bench once the first night has been played.
 */
import {
  CanvasTexture,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Sprite,
  Vector2,
  Vector3,
  WebGLRenderer,
  type ShaderMaterial,
} from "three";
import { VrInputRig, type VrInputAction, type VrInputSlot } from "../xr/vr-input";
import { VrSessionController, type VrSessionPhase } from "../xr/vr-session";
import { QUEST_PROFILES, negotiateQuestRate, type QuestProfile } from "../xr/quest-profile";
import { SlimeAudio } from "./audio";
import { Clearing, startAfresh } from "./clearing";
import { DecalPool, DropletPool, ShotPool, Strand, type Shot, type SurfaceHit, type Trace } from "./effects";
import { BURROWS, FORK, GRAVITY, MARMOT, STONES, TARGET_RADIUS, THIRD_POT, WALL, benchHeight, groundHeight, groundNormal, sphereEntry, wallFrame } from "./field";
import { FLOW_LEVELS, bodyEdgeBelow, bodySlide, describeFlow } from "./flow";
import {
  FIT_WINDOW, FLING, FlingDetector, GripThrow, HandGrip, PoseTrail, SLING, aimDirection, assistAim, clampPull, flightPoint, handOpenness, pouchBetween,
  slingshotLaunch, type Vec3,
} from "./gesture";
import { Hillside } from "./hillside";
import { Marmots } from "./marmots";
import type { LessonEvent } from "./lesson";
import { NIGHT, Night, nightStages } from "./night";
import { MarmotRound, type RoundEvent } from "./round";
import { School } from "./school";
import { Scoreboard } from "./scoreboard";
import { MARK, MARK_SHARE, SKIM, SPLAT_SHARE, crownDrops, leavesMark } from "./splash";
import {
  DECAL_FREE, DECAL_ON_DISC, DECAL_ON_GROUND, DECAL_ON_WALL, PALETTE, TIME, blobMaterial, dripMaterial, haloMaterial, splatMaterial,
} from "./shaders";
import { Mist, Wind, trialNight, tunedNights, windDrift, windStrength } from "./traits";
import { Weather } from "./weather";
import { buildWorld } from "./world";

// ---------------------------------------------------------------- tuning from the address
const params = new URLSearchParams(window.location.search);
/** The game's page, or the lab's: see the top of this file. */
const GAME = document.documentElement.dataset.page === "jeu";
/** Under what each page keeps its hill, its nights and its record on the device. */
const KEPT = GAME ? "graphysx.slime-et-marmottes" : "graphysx.slime-lab";
// `?partie=neuve` starts the game from nothing on this device, before anything is read from it.
if (GAME) startAfresh(params, KEPT);
/**
 * `?nuit=3` plays one night of the game's season as a trial, 0 being the first here; null for the
 * device's own season. A trial keeps nothing and touches nothing kept: its season, its hill and its
 * record last as long as the page.
 */
const TRIAL = GAME ? trialNight(params.get("nuit")) : null;
/** The nights' settings, with what the address changes in them for a trial: `vent`, `brume`, `jumelles`, `timides`, `couleurs`, `doyenne` (traits.ts). */
const NIGHTLY = tunedNights((name) => (params.has(name) ? Number(params.get(name)) : null));
function setting(name: string, fallback: number, min: number, max: number): number {
  const value = Number(params.get(name));
  return params.has(name) && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}
const PROFILE: QuestProfile = (["quality", "balanced", "economy"] as const).find((name) => name === params.get("profil")) ?? "balanced";
const tuning = {
  /** Hand speed to launch speed. Tracking under-reads a fast hand, and gentle throws are safer indoors. */
  gain: setting("gain", 1.3, 0.8, 2.5),
  /** Aim help: 0 none, 0.5 light, 1 strong. */
  assist: setting("aide", 0.5, 0, 1),
  /**
   * How long before the hand's fastest moment a thrown blob leaves it, seconds (the address gives
   * milliseconds). 0 is the fastest moment itself: the hand is by then into its follow-through.
   */
  lead: setting("avance", FLING.lead * 1000, 0, 120) / 1000,
  /**
   * What lets a blob leave the hand. "main": the hand that closed on it opens. "fouet": a fast
   * swing, by itself, as in the first lab.
   */
  hold: (params.get("prise") === "fouet" ? "fouet" : "main") as "main" | "fouet",
  /** Length of each of a night's rounds, seconds. */
  round: Math.round(setting("manche", NIGHT.seconds, 10, 180)),
  /** How much slime goes on flowing on the slab and the discs: 0 not at all, 1 a little, 2 plainly (flow.ts). */
  flow: Math.round(setting("coule", 1, 0, 2)),
};
/** Half-angle within which a throw is bent toward a target, degrees. */
const cone = (): number => 6 + 12 * tuning.assist;

// ---------------------------------------------------------------- renderer, scene, rig
const canvas = document.querySelector<HTMLCanvasElement>("#lab")!;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setFoveation(QUEST_PROFILES[PROFILE].foveation);
renderer.xr.setFramebufferScaleFactor(QUEST_PROFILES[PROFILE].scale);

const scene = new Scene();
scene.background = new Color("#03040c");
const camera = new PerspectiveCamera(68, 1, 0.03, 320);
const rig = new Group();
rig.name = "SlimeLab.Rig";
rig.add(camera);
scene.add(rig);
function seatCamera(): void {
  camera.position.set(0, 1.66, 0.75);
  camera.lookAt(0, 1.05, -3.2);
}
seatCamera();

const world = buildWorld(scene);
const round = new MarmotRound(BURROWS);
const night = new Night(nightStages(BURROWS, tuning.round));
const marmots = new Marmots();
scene.add(marmots.group);
// What earlier nights lit on this hill, and the sky that tells a round's time.
const hillside = new Hillside(scene, world, params, `${KEPT}.hill`, TRIAL !== null);
const audio = new SlimeAudio();
const shots = new ShotPool(20);
const droplets = new DropletPool(160);
// Slime has thickness: a splat is a grid whose vertices rise, finer where the headset can afford it.
const splatLook = splatMaterial(true, 1, 0.18, FLOW_LEVELS[tuning.flow]);
const speckLook = splatMaterial(false, 0.45, 0.3);
const SPLAT_GRID = { quality: 36, balanced: 28, economy: 18 }[PROFILE];
const splats = new DecalPool(new PlaneGeometry(2, 2, SPLAT_GRID, SPLAT_GRID), splatLook, 110);
const specks = new DecalPool(new PlaneGeometry(2, 2, 6, 6), speckLook, 160);
const drips = new DecalPool(new PlaneGeometry(1, 1, 1, 6).translate(0, -0.5, 0), dripMaterial(FLOW_LEVELS[tuning.flow]), 150);
// Drips under everything: a splat covers where its drips leave it, so they come out from under its
// own edge. Then the small drops, then the big splats.
drips.mesh.renderOrder = 0.5;
drips.mesh.name = "drips";
specks.mesh.renderOrder = 1;
scene.add(shots.group, droplets.mesh, specks.mesh, splats.mesh, drips.mesh);

const stats = { thrown: 0, splats: 0, hits: 0, last: "", fps: 0, hz: null as number | null };

// ---------------------------------------------------------------- what the slime can land on
const wall = wallFrame();
const wallCentre = new Vector3(...wall.centre);
const wallNormal = new Vector3(...wall.normal);
const wallUp = new Vector3(...wall.up);
for (const look of [splatLook, speckLook]) {
  (look.uniforms.uWallCentre.value as Vector3).copy(wallCentre);
  (look.uniforms.uWallUp.value as Vector3).copy(wallUp);
  (look.uniforms.uWallHalf.value as Vector3).set(WALL.width / 2, WALL.height / 2, 0);
}
const at = new Vector3();
const off = new Vector3();
/** Everything round that slime sticks to: the targets, then the gong. */
const discs = [...world.targets, world.gong];
/** The game's clearing: its season, its moon stones, the writing on the slab. The lab has none. */
const clearing = GAME ? new Clearing(scene, `${KEPT}.season`, TRIAL, NIGHTLY) : null;
/** The moon stones slime sticks to as well, after the discs: none in the lab. */
const stones = clearing?.faces ?? [];
/** The game's night class: the lantern that opens it, its lessons, its notebook on this device. The lab has none. */
const school = GAME ? new School(scene, world.station, { lesson: `${KEPT}.lesson`, stars: `${KEPT}.stars` }, params) : null;
/** The lanterns of the class, which slime sticks to as well, after the stones: the lantern of knowledge, then the four of the subjects. */
const lamps = school ? [school.lantern, ...school.garland.lanterns] : [];
/**
 * The game's third pot, cyan: in the ground until the first night has been played through, and for
 * the time of a lesson, whose answers are the two others. `?pot3=x,z` stands it elsewhere on the
 * bench, in metres, to try its place in the headset. The lab has none.
 */
function thirdPlace(): { x: number; z: number; color: number; radius: number } {
  const asked = (params.get("pot3") ?? "").split(",").map(Number);
  if (asked.length !== 2 || !asked.every(Number.isFinite)) return THIRD_POT;
  return { ...THIRD_POT, x: Math.min(0.8, Math.max(-0.8, asked[0])), z: Math.min(0, Math.max(-0.9, asked[1])) };
}
const third = GAME ? world.addPot(thirdPlace()) : null;
/** `up`: 0 with the third pot in the ground, 1 with it grown. `sung`: its coming has been told by a sound. */
const bench = { up: clearing?.third ? 1 : 0, sung: false };
/** The weather of two of the season's nights, the mist of the third and the wind of the fourth (traits.ts), and what is seen of it. */
const mist = new Mist(BURROWS, NIGHTLY);
const wind = new Wind(NIGHTLY);
const weather = GAME ? new Weather() : null;
if (weather) scene.add(weather.group);

// The banner floats above the slab, turned toward the player's eyes.
const hud = wallCentre.clone().addScaledVector(wallUp, WALL.height / 2 + 0.5);
const scoreboard = new Scoreboard(hud, new Vector3(0, 1.6, 0));
scene.add(scoreboard.group);

/** Share of the step at which a ball coming from the front touches a plane, or null. */
function touch(from: Vector3, to: Vector3, radius: number, centre: Vector3, normal: Vector3): number | null {
  const before = off.copy(from).sub(centre).dot(normal) - radius * 0.5;
  const after = off.copy(to).sub(centre).dot(normal) - radius * 0.5;
  return before > 0 && after <= 0 ? before / (before - after) : null;
}

const trace: Trace = (from, to, radius) => {
  let best: SurfaceHit | null = null;
  for (let index = 0; index < discs.length + stones.length + lamps.length; index++) {
    // Discs that are down in the hill for a round catch nothing, nor do the stones and the lantern during a night.
    // The four lanterns of the subjects catch slime only while they ask.
    const lamp = index >= discs.length + stones.length ? lamps[index - discs.length - stones.length] : null;
    const stone = !lamp && index >= discs.length;
    if (lamp ? !(lamp === lamps[0] ? lamp.standing : school?.choosing) : stone ? !clearing?.stones.standing : game.tucked >= 0.5) continue;
    const target = lamp ? lamp.face : stone ? stones[index - discs.length] : discs[index];
    const size = lamp ? lamp.radius : stone ? STONES.radius : TARGET_RADIUS;
    const fraction = touch(from, to, radius, target.centre, target.normal);
    if (fraction === null || (best && fraction >= best.fraction)) continue;
    at.copy(from).lerp(to, fraction);
    off.copy(at).sub(target.centre);
    off.addScaledVector(target.normal, -off.dot(target.normal));
    const reach = off.length();
    if (reach > size + radius * 0.4) continue;
    if (reach > size * 0.94) off.multiplyScalar((size * 0.94) / reach);
    const half = Math.sqrt(Math.max(size * size - (off.lengthSq() - off.y * off.y), 0));
    best = {
      point: target.centre.clone().add(off),
      normal: target.normal.clone(),
      parent: target.pivot,
      kind: DECAL_ON_DISC,
      disc: { centre: target.centre.clone(), radius: size },
      room: Math.max(0, off.y + half),
      target: index,
      fraction,
    };
  }
  const onWall = touch(from, to, radius, wallCentre, wallNormal);
  if (onWall !== null && (!best || onWall < best.fraction)) {
    at.copy(from).lerp(to, onWall);
    off.copy(at).sub(wallCentre);
    const up = off.dot(wallUp);
    if (Math.abs(off.x) <= WALL.width / 2 && Math.abs(up) <= WALL.height / 2) {
      best = {
        point: at.clone().addScaledVector(wallNormal, -off.dot(wallNormal)),
        normal: wallNormal.clone(),
        parent: null,
        kind: DECAL_ON_WALL,
        disc: null,
        room: up + WALL.height / 2,
        target: -1,
        fraction: onWall,
      };
    }
  }
  if (to.y - radius * 0.4 <= groundHeight(to.x, to.z)) {
    let low = 0;
    let high = 1;
    for (let pass = 0; pass < 6; pass++) {
      const middle = (low + high) / 2;
      at.copy(from).lerp(to, middle);
      if (at.y - radius * 0.4 <= groundHeight(at.x, at.z)) high = middle;
      else low = middle;
    }
    if (!best || high < best.fraction) {
      at.copy(from).lerp(to, high);
      best = {
        point: new Vector3(at.x, groundHeight(at.x, at.z), at.z),
        normal: new Vector3(...groundNormal(at.x, at.z)),
        parent: null,
        kind: DECAL_ON_GROUND,
        disc: null,
        room: 0,
        target: -1,
        fraction: high,
      };
    }
  }
  return best;
};

// ---------------------------------------------------------------- landing
const axisX = new Vector3();
const axisY = new Vector3();
const down = new Vector3();
const start = new Vector3();
const placed = new Matrix4();
const clipAt = new Vector3();
const bodyX = new Vector3();
const bodyY = new Vector3();

/**
 * Leave slime on a surface: one splat stretched the way it was travelling, and drips where it is
 * steep. `body` is the radius of its body once it has spread, metres; `share`, how much of its
 * quad's half-width that body fills (a splat with arms, or the mark of a drop: splash.ts).
 */
function stick(pool: DecalPool, hit: SurfaceHit, travel: Vector3, body: number, color: Color, runs: boolean, share: number = SPLAT_SHARE): void {
  const normal = hit.normal;
  axisX.copy(travel).addScaledVector(normal, -travel.dot(normal));
  const skim = Math.min(1, axisX.length());
  if (skim < 0.05) axisX.set(1, 0, 0).addScaledVector(normal, -normal.x);
  if (axisX.lengthSq() < 1e-6) axisX.set(0, 0, 1).addScaledVector(normal, -normal.z);
  axisX.normalize();
  axisY.crossVectors(normal, axisX);
  const clip = hit.disc ? clipAt.set(off.copy(hit.disc.centre).sub(hit.point).dot(axisX), off.dot(axisY), hit.disc.radius) : null;
  const reach = body / share;
  start.copy(hit.point).addScaledVector(normal, 0.006);
  placed.makeBasis(axisX.multiplyScalar(reach * (1 + SKIM * skim)), axisY.multiplyScalar(reach), normal).setPosition(start);
  const seed = Math.random() * 10;
  pool.add(placed, color, seed, hit.kind, hit.parent, clip);
  if (!runs || normal.y > 0.6 || hit.room < 0.1) return;
  // The splat's own axes: where its body ends under each drip is worked out in them.
  const wide = axisX.length();
  const tall = axisY.length();
  bodyX.copy(axisX).divideScalar(wide);
  bodyY.copy(axisY).divideScalar(tall);
  const slide = bodySlide(FLOW_LEVELS[tuning.flow], seed, hit.kind, normal.y, tall);
  down.set(0, -1, 0).addScaledVector(normal, normal.y).normalize();
  const count = 1 + Math.floor(Math.random() * 2.6);
  for (let index = 0; index < count; index++) {
    const drop = body * (0.15 + 0.4 * Math.random());
    const run = Math.min(hit.room - drop, 0.16 + Math.random() * 0.5);
    if (run < 0.05) continue;
    const width = 0.035 + body * 0.3 * (0.6 + 0.6 * Math.random());
    // Quad axes: x across, y up the slope, z out of the surface.
    axisY.copy(down).negate();
    axisX.crossVectors(axisY, normal);
    start.copy(hit.point).addScaledVector(axisX, (Math.random() - 0.5) * body * 1.1).addScaledVector(down, drop).addScaledVector(normal, 0.005);
    placed.makeBasis(axisX.multiplyScalar(width), axisY.multiplyScalar(run), normal).setPosition(start);
    // How far under its top the drip comes out from under the body, once that has slid (dripMaterial).
    off.copy(start).sub(hit.point);
    const join = bodyEdgeBelow(seed, [off.dot(bodyX), off.dot(bodyY)], [down.dot(bodyX), down.dot(bodyY)], wide, tall) + slide;
    drips.add(placed, color, Math.random() * 10, DECAL_FREE, hit.parent, clipAt.set(join, 0, 0));
  }
}

// ---------------------------------------------------------------- the night and its rounds
/** Best night on this device, in glows, kept per round length: 60 s rounds do not beat 30 s ones. */
const RECORD_KEY = `${KEPT}.night.${tuning.round}`;
function storedRecord(): number {
  try {
    const value = Number(window.localStorage.getItem(RECORD_KEY));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}
/**
 * `tucked`: 0 with the discs and the gong standing, 1 with them down in the hill for a round.
 * `pot`: the pot last touched, by a hand or by the mouse stand-in, or -1 before any.
 */
const game = { record: storedRecord(), fresh: false, tucked: 0, seed: undefined as number | undefined, pot: -1, misty: false };

/**
 * The gong was struck, or its stand-in was pressed: the night's next round starts, or a new night,
 * unless a round is being played.
 */
function strikeGong(): boolean {
  // Not during a lesson of the class: the gong is down in the hill, and its stand-in does nothing.
  if (school?.playing) return false;
  audio.gong(world.gong.centre);
  return advance();
}

/**
 * The night's next round starts, or a new night. In the game a new night is one of the season's:
 * the one whose stone was struck (`chosen`), or the one the gong leads to.
 */
function advance(chosen?: number): boolean {
  const stage = night.strike();
  if (!stage) return false;
  if (night.stage === 0) {
    game.fresh = false;
    clearing?.begin(chosen);
    // The slab and the banner go back to the night, if the class was asking or showing something.
    school?.close();
  }
  // A seeded night replays the same three rounds, each with marmots of its own.
  round.start(game.seed === undefined ? undefined : game.seed + night.stage, clearing ? clearing.setup(night.stage, night.stages.length, stage) : stage);
  // The night's weather: the mist is whole as the night begins, and each round has gusts of its own.
  const kind = clearing?.trait?.kind;
  if (night.stage === 0) {
    mist.reset();
    game.misty = kind === "mist";
  }
  wind.start(kind === "wind" ? windStrength(night.stage, NIGHTLY) : 0, game.seed === undefined ? undefined : game.seed + 100 + night.stage);
  return true;
}

/**
 * Slime landed on a moon stone: its night starts, if that stone is awake. Only before a night or
 * after one: the stones are down in the hill for the whole of a night.
 */
function strikeStone(stone: number): boolean {
  if (school?.playing || !clearing?.answers(stone) || (night.phase !== "idle" && night.phase !== "dawn")) return false;
  audio.chime(stones[stone].centre);
  return advance(stone);
}

/**
 * Slime landed on the lantern of knowledge: the night class opens, and its four lanterns come out
 * to ask the subject, or the lesson being played is left. Only before a night or after one: the
 * lantern is down in the hill for the whole of a night. A seeded device replays the same lesson.
 */
function strikeLantern(): boolean {
  if (!school || (night.phase !== "idle" && night.phase !== "dawn") || !school.strike(game.seed)) return false;
  audio.chime(school.lantern.face.centre);
  return true;
}

/**
 * Slime landed on the lantern of a subject (0 maths, 1 sciences, 2 English, 3 French), or its
 * stand-in was pressed: its lesson starts, after the level has been asked the first time.
 */
function chooseSubject(subject: number): boolean {
  if (!school || (night.phase !== "idle" && night.phase !== "dawn") || !school.choose(subject, game.seed)) return false;
  audio.chime(school.garland.lanterns[subject].face.centre);
  return true;
}

/** The night is over: its moons go to its stone in the game, and its glows against the best night kept on this device. */
function closeNight(): void {
  clearing?.dawn(night.moons);
  // A trial night is kept nowhere: the device's record stays what it was.
  if (TRIAL !== null || night.glows <= game.record) return;
  game.record = night.glows;
  game.fresh = true;
  try {
    window.localStorage.setItem(RECORD_KEY, String(game.record));
  } catch {
    // A browser that keeps nothing still plays: the record lasts as long as the page.
  }
}

/** A blob left a hand, the slingshot or the mouse. */
function threw(how: string, speed: number): void {
  stats.thrown++;
  stats.last = `${how} · ${speed.toFixed(1)} m/s`;
  night.threw();
  school?.threw();
}

const creature = new Vector3();
function onRound(event: RoundEvent): void {
  if (event.type === "count" || event.type === "hurry") audio.beat(hud, false);
  else if (event.type === "go") audio.beat(hud, true);
  else if (event.type === "pop") {
    // A shy one peeks first, quietly. Of two twins, the second answers the first.
    const at = marmots.centre(event.burrow, creature);
    if (event.shy) audio.peek(at);
    else audio.pop(at, event.golden, event.twin !== undefined && event.twin < event.burrow ? 0.09 : 0);
  } else if (event.type === "leap") audio.pop(marmots.centre(event.burrow, creature), false);
  else if (event.type === "end") {
    audio.fanfare(hud);
    if (night.finish(round)) closeNight();
  }
}

function onLesson(event: LessonEvent): void {
  if (event.type === "pop") audio.pop(marmots.centre(event.burrow, creature), false);
  // A lesson played to its last placard ends as a round does. One that was left ends quietly.
  else if (event.type === "end" && !event.short) audio.fanfare(hud);
  // What the page tells the parent follows what was just played.
  if (event.type === "end") tellParent();
}

const travel = new Vector3();
const spot = new Vector3();
const lie = new Vector3();
/** A blob met a marmot: slime on its fur and around its burrow, points in the air. */
function bonk(shot: Shot, hit: SurfaceHit, burrow: number, speed: number): void {
  const color = PALETTE[shot.color];
  const points = round.hit(burrow, shot.color);
  // It carries the light down into its galleries: the hill lights up around its burrow, and stays lit.
  if (points > 0) hillside.touch(burrow, shot.color, round.marmots[burrow].golden);
  const struck = points > 0 ? round.struck : null;
  if (struck) {
    // What the night gives on top. Light chases the mist from this burrow.
    if (game.misty) mist.touch(burrow);
    if (struck.twin >= 0) {
      // Both twins: one more light at each of their burrows, each in the colour its marmot was given.
      const sister = round.marmots[struck.twin].dyed;
      hillside.touch(burrow, shot.color, false);
      hillside.touch(struck.twin, sister >= 0 ? sister : shot.color, false);
    }
    // The colour it asked for: one more light.
    if (struck.granted) hillside.touch(burrow, shot.color, false);
    if (struck.twin >= 0 || struck.granted) audio.bonus(hit.point);
    if (struck.last) {
      // The Doyenne's last farewell: gold flies up from her burrow, and the night is won.
      audio.finale(hud);
      for (let spray = 0; spray < 3; spray++) droplets.burst(hit.point, lie.set(0, 1, 0), spot.set(0, 1, 0), PALETTE[3], 16, 4.2 + spray * 1.4, 0.022);
    }
  }
  marmots.slime(burrow, hit.point, color, shot.radius);
  droplets.burst(hit.point, hit.normal, travel, color, crownDrops(speed, "marmot"), Math.max(2.5, speed * 0.5), shot.radius * 0.32);
  // What did not stay on the fur lands around the burrow, thrown on past it.
  const place = BURROWS[burrow];
  spot.set(place.x + travel.x * 0.16, 0, place.z + travel.z * 0.16);
  spot.y = groundHeight(spot.x, spot.z);
  lie.set(...groundNormal(spot.x, spot.z));
  stick(splats, { point: spot, normal: lie, parent: null, kind: DECAL_ON_GROUND, disc: null, room: 0, target: -1, fraction: 0 }, travel, shot.radius * 2.6, color, false);
  audio.splat(hit.point, shot.radius);
  audio.squeak(hit.point);
  stats.splats++;
  if (points > 0) scoreboard.pop(hit.point, points, color);
}

/**
 * A blob met a young marmot of the class: the colour of its slime is the answer. The right colour
 * stays on its fur, and it lights up. Any other slides off it to the foot of its burrow: nothing
 * is lost, it waits for another.
 */
function answer(shot: Shot, hit: SurfaceHit, burrow: number, speed: number): void {
  const color = PALETTE[shot.color];
  audio.splat(hit.point, shot.radius);
  stats.splats++;
  if (school?.answer(burrow, shot.color)?.right) {
    marmots.slime(burrow, hit.point, color, shot.radius);
    droplets.burst(hit.point, hit.normal, travel, color, crownDrops(speed, "marmot"), Math.max(2.5, speed * 0.5), shot.radius * 0.32);
    audio.squeak(hit.point);
    audio.pop(hit.point, true);
    // A star of the rule's constellation has just come on, up in the sky.
    if (school.star) audio.chime(hud);
    return;
  }
  for (let drop = 0; drop < 12; drop++) {
    lie.set((Math.random() - 0.5) * 1.1, -0.2 - 0.9 * Math.random(), (Math.random() - 0.5) * 1.1);
    droplets.emit(spot.copy(hit.point).addScaledVector(lie, 0.08), lie, color, shot.radius * (0.16 + 0.22 * Math.random()), 1.8, leavesMark(drop));
  }
  audio.plip(hit.point);
}

/** A blob met one of the two mushrooms that ask the class's level: its cap takes the slime's colour, and the first lesson starts. */
function choose(shot: Shot, hit: SurfaceHit, sprout: number, speed: number): void {
  const color = PALETTE[shot.color];
  droplets.burst(hit.point, hit.normal, travel, color, crownDrops(speed, "marmot"), Math.max(2.5, speed * 0.5), shot.radius * 0.32);
  audio.splat(hit.point, shot.radius);
  stats.splats++;
  if (school?.pick(sprout, color, game.seed)) audio.chime(hit.point);
}

function impact(shot: Shot, hit: SurfaceHit): void {
  const speed = shot.velocity.length();
  travel.copy(shot.velocity).multiplyScalar(1 / Math.max(speed, 1e-5));
  if (hit.marmot !== undefined) {
    // Past the burrows, the class's two mushrooms. In a lesson the marmots are the class's.
    if (hit.marmot >= BURROWS.length) choose(shot, hit, hit.marmot - BURROWS.length, speed);
    else if (school?.playing) answer(shot, hit, hit.marmot, speed);
    else bonk(shot, hit, hit.marmot, speed);
    return;
  }
  const color = PALETTE[shot.color];
  stick(splats, hit, travel, shot.radius * (1.9 + 0.12 * Math.min(speed, 12)), color, true);
  droplets.burst(hit.point, hit.normal, travel, color, crownDrops(speed, "world"), Math.max(2, speed * 0.55), shot.radius * 0.3);
  const lamp = hit.target - discs.length - stones.length;
  if (lamp >= 0 && lamps[lamp]) {
    lamps[lamp].kick(travel, Math.min(4, speed * 0.35) * (shot.radius / 0.05));
    if (lamp === 0) strikeLantern();
    else chooseSubject(lamp - 1);
  } else if (hit.target >= discs.length) strikeStone(hit.target - discs.length);
  else if (hit.target >= 0) {
    discs[hit.target].kick(travel, Math.min(4, speed * 0.35) * (shot.radius / 0.05));
    if (hit.target < world.targets.length) stats.hits++;
    else strikeGong();
  }
  audio.splat(hit.point, shot.radius);
  stats.splats++;
}

function shed(shot: Shot): void {
  travel.copy(shot.velocity).multiplyScalar(0.55);
  travel.x += (Math.random() - 0.5) * 0.6;
  travel.y += (Math.random() - 0.5) * 0.6;
  travel.z += (Math.random() - 0.5) * 0.6;
  droplets.emit(shot.position, travel, PALETTE[shot.color], shot.radius * (0.18 + 0.2 * Math.random()), 1.6, false);
}

function land(hit: SurfaceHit, drop: { size: number; color: Color; velocity: Vector3; stains: boolean }): void {
  if (!drop.stains || drop.size < MARK.least) return;
  travel.copy(drop.velocity).normalize();
  // A drop leaves a mark hardly wider than itself.
  stick(specks, hit, travel, drop.size * MARK.spread, drop.color, false, MARK_SHARE);
  if (Math.random() < 0.25) audio.plip(hit.point);
}

const asVec = (v: Vector3): Vec3 => [v.x, v.y, v.z];

/**
 * What a blob meets first: a marmot that is out of its burrow, or the world. Drops fly through
 * marmots. In the game's class the marmots are the lesson's, and while the level is asked its two
 * mushrooms are in the way too: they count as marmots past the last burrow.
 */
const traceShot: Trace = (from, to, radius) => {
  let best = trace(from, to, radius);
  const ball = (centre: Vector3, size: number, marmot: number): void => {
    const fraction = sphereEntry(asVec(from), asVec(to), asVec(centre), size + radius * 0.5);
    if (fraction === null || (best && fraction >= best.fraction)) return;
    const point = from.clone().lerp(to, fraction);
    const normal = point.clone().sub(centre);
    if (normal.lengthSq() < 1e-8) normal.set(0, 0, 1);
    best = { point, normal: normal.normalize(), parent: null, kind: DECAL_FREE, disc: null, room: 0, target: -1, fraction, marmot };
  };
  if (school?.playing || round.phase === "playing") {
    for (let burrow = 0; burrow < BURROWS.length; burrow++) {
      if (school?.playing ? school.hittable(burrow) : round.hittable(burrow)) ball(marmots.centre(burrow, creature), MARMOT.radius, burrow);
    }
  }
  if (school?.phase === "asking" && school.sprouts.asking) {
    for (let sprout = 0; sprout < 2; sprout++) {
      const asked = school.sprouts.ball(sprout);
      ball(asked.centre, asked.radius, BURROWS.length + sprout);
    }
  }
  return best;
};

/**
 * Bend a launch toward something it nearly hits: a disc or the gong while they stand, a moon stone
 * that is awake, a marmot that is out; in the game's class, its lantern before and after a night
 * (not during a lesson, which it would end), the four lanterns of the subjects and its two
 * mushrooms while they ask, its marmots.
 * `share` scales the help for more precise launchers.
 */
function assisted(from: Vector3, velocity: Vec3, share = 1): Vec3 {
  const aims = game.tucked < 0.5 ? discs.map((disc) => asVec(disc.centre)) : [];
  for (const stone of clearing?.aims() ?? []) aims.push(asVec(stone));
  if (school && (night.phase === "idle" || night.phase === "dawn")) for (const aim of school.aims()) aims.push(asVec(aim));
  for (let burrow = 0; burrow < BURROWS.length; burrow++) {
    if (school?.playing ? school.hittable(burrow) : round.hittable(burrow)) aims.push(asVec(marmots.centre(burrow, creature)));
  }
  return assistAim(asVec(from), velocity, aims, GRAVITY, cone(), tuning.assist * share);
}

// ---------------------------------------------------------------- hands and pots
// A pouch drawn to the body is held where the headset sees fingers worst: a grip ends when they
// have really opened, and a hand lost for a moment keeps its hold. Throws use no grip at all.
const input = new VrInputRig(renderer, onAction, undefined, { pinchHold: { openMetres: 0.015, openSeconds: 0.06, lostSeconds: 0.35 } });
rig.add(input.group);

const HAND_COLOR = new Color("#4b8bbf");
const HAND_GLOW = new Color("#1c527c");
const BLOB_MIN = 0.03;
const BLOB_MAX = 0.062;
/** Share of its size a blob loses when the hand closes on it. */
const SQUEEZE = 0.2;
/**
 * A hand that lets go of the slingshot opens to do it, and both hands open together while only the
 * first one fires: for this long after it was on a handle, an opening hand keeps its own blob.
 */
const SLUNG = 0.5;
/**
 * A hand read open within this long of coming back into view opened where the cameras could not
 * see it, seconds: the grip takes a few frames to settle.
 */
const UNSEEN = 0.1;
/** Joints whose middle sits in the hollow of the hand, open or closed. */
const HOLD = ["index-finger-phalanx-proximal", "pinky-finger-phalanx-proximal", "middle-finger-tip", "thumb-tip"] as const;
/** The fingers whose curl says whether the hand is closed. The thumb closes sideways: it says little. */
const FINGERS = ["index", "middle", "ring", "pinky"] as const;

interface Hand {
  readonly index: number;
  readonly slot: VrInputSlot;
  readonly trail: PoseTrail;
  readonly fling: FlingDetector;
  /** Whether the hand is closed, and the throw it makes by opening. */
  readonly hold: HandGrip;
  readonly toss: GripThrow;
  readonly grip: Vector3;
  readonly tip: Vector3;
  readonly blob: Mesh<IcosahedronGeometry, ShaderMaterial>;
  readonly halo: Sprite;
  readonly strand: Strand;
  readonly dipAt: Vector2;
  readonly slimeColor: Color;
  tracked: boolean;
  /** Palette index of the blob stuck to this hand, or -1. */
  color: number;
  radius: number;
  /** Pot the hand is in, and the pot its thread still hangs from, or -1. */
  pot: number;
  strandPot: number;
  strandAge: number;
  /** How slimy the hand looks, 0 to 1. */
  slime: number;
  /** How hard the blob is squeezed, 0 to 1: it follows the closed hand, so the grip can be seen. */
  squeeze: number;
  /** Seconds left during which this hand, just off the slingshot, throws nothing by opening. */
  slung: number;
  /** Seconds since this hand came back into view. */
  seen: number;
  dripsLeft: number;
  dripIn: number;
}

const blobGeometry = new IcosahedronGeometry(1, 5);
const hands: Hand[] = input.slots.map((slot, index) => {
  const blob = new Mesh(blobGeometry, blobMaterial(PALETTE[0], 0.07));
  const halo = new Sprite(haloMaterial(PALETTE[0], 0.5));
  const strand = new Strand(PALETTE[0]);
  blob.visible = halo.visible = false;
  blob.frustumCulled = false;
  scene.add(blob, halo, strand.mesh);
  return {
    index, slot, trail: new PoseTrail(), fling: new FlingDetector({ ...FLING, lead: tuning.lead }), hold: new HandGrip(),
    toss: new GripThrow({ ...FLING, lead: tuning.lead }), grip: new Vector3(), tip: new Vector3(), blob, halo, strand,
    dipAt: new Vector2(), slimeColor: new Color(), tracked: false, color: -1, radius: 0, pot: -1, strandPot: -1, strandAge: 0,
    slime: 0, squeeze: 0, slung: 0, seen: 0, dripsLeft: 0, dripIn: 0,
  };
});

const joint = new Vector3();
/**
 * Where this hand would hold slime, and the lowest point of its fingers: a fingertip, or on a
 * closed hand the joint its fingers fold at. False when the hand is not seen.
 */
function readHand(hand: Hand): boolean {
  const slot = hand.slot;
  if (!slot.source) return false;
  if (!slot.source.hand) {
    if (!slot.grip.visible) return false;
    slot.grip.getWorldPosition(hand.grip);
    hand.tip.copy(hand.grip);
    return true;
  }
  if (!slot.hand.visible) return false;
  hand.grip.set(0, 0, 0);
  for (const name of HOLD) {
    const space = slot.hand.joints[name];
    if (!space?.visible) return false;
    hand.grip.add(space.getWorldPosition(joint));
  }
  hand.grip.multiplyScalar(1 / HOLD.length);
  hand.tip.copy(hand.grip);
  for (const name of ["index-finger-tip", "middle-finger-tip", "index-finger-phalanx-intermediate", "middle-finger-phalanx-intermediate"] as const) {
    const space = slot.hand.joints[name];
    if (space?.visible && space.getWorldPosition(joint).y < hand.tip.y) hand.tip.copy(joint);
  }
  return true;
}

/**
 * How open this hand is (gesture.ts, handOpenness), or null when it cannot be told. A controller
 * is a closed hand while its trigger or its squeeze is held.
 */
function readOpenness(hand: Hand): number | null {
  const slot = hand.slot;
  if (!slot.source) return null;
  if (!slot.source.hand) return slot.selecting || slot.grabbing ? 0 : 2;
  const wrist = slot.hand.joints.wrist;
  if (!wrist?.visible) return null;
  const fingers: { knuckle: Vec3; tip: Vec3 }[] = [];
  for (const finger of FINGERS) {
    const knuckle = slot.hand.joints[`${finger}-finger-phalanx-proximal`];
    const tip = slot.hand.joints[`${finger}-finger-tip`];
    if (knuckle?.visible && tip?.visible) fingers.push({ knuckle: asVec(knuckle.position), tip: asVec(tip.position) });
  }
  return handOpenness(asVec(wrist.position), fingers);
}

function paintHand(hand: Hand): void {
  hand.slot.modelRoot?.traverse((child) => {
    const material = (child as Mesh).material;
    for (const one of Array.isArray(material) ? material : [material]) {
      if (!(one instanceof MeshStandardMaterial)) continue;
      one.color.copy(HAND_COLOR).lerp(hand.slimeColor, hand.slime * 0.8);
      one.emissive.copy(HAND_GLOW).lerp(hand.slimeColor, hand.slime);
      one.emissiveIntensity = 0.35 + 1.1 * hand.slime;
    }
  });
}

function dropBlob(hand: Hand): void {
  hand.color = -1;
  hand.blob.visible = hand.halo.visible = false;
  hand.squeeze = 0;
  hand.fling.reset();
  hand.toss.reset();
}

/** True while this hand holds a handle of the slingshot. */
const onSling = (hand: Hand): boolean => sling.holders.some((holder) => holder.slot === hand.slot);

const launch = new Vector3();
const leftAt = new Vector3();
/** A blob is never put further along its flight than this, seconds, however late the hand slowed. */
const LATE = 0.16;
/** `since`: seconds since the blob left the hand, as its detector counts them (FlingDetector, GripThrow). */
function release(hand: Hand, velocity: Vec3, since: number): void {
  if (hand.color < 0) return;
  const thrown: Vec3 = [velocity[0] * tuning.gain, velocity[1] * tuning.gain, velocity[2] * tuning.gain];
  // The blob left when its direction was read. By now the hand has gone on and down into its
  // follow-through: the blob starts where that flight has taken it since, not on the hand.
  const age = tuning.lead > 0 ? Math.min(since + FIT_WINDOW / 2, LATE) : 0;
  const was = age > 0 ? hand.trail.at(TIME.value - age) : null;
  if (was) leftAt.set(...flightPoint(was, thrown, GRAVITY, age));
  else leftAt.copy(hand.blob.position);
  launch.set(...assisted(leftAt, thrown));
  shots.spawn(hand.color, hand.radius, leftAt, launch);
  audio.fling(leftAt, launch.length());
  threw("main", launch.length());
  hand.dripsLeft = 4;
  hand.dripIn = 0.12;
  dropBlob(hand);
}

const surfacePoint = new Vector3();
const wobble = new Vector3();
function updateHand(hand: Hand, dt: number, forward: Vec3): void {
  const wasTracked = hand.tracked;
  hand.tracked = readHand(hand);
  if (hand.slime > 0 || hand.color >= 0) {
    hand.slime = hand.color >= 0 ? 1 : Math.max(0, hand.slime - dt * 0.35);
    paintHand(hand);
  }
  if (!hand.tracked) {
    if (wasTracked) {
      // A swing fast enough to outrun the cameras still throws; anything slower keeps its blob.
      // With the grip that is a closed hand only: slime stuck to an open one waits to be held.
      if (tuning.hold === "fouet") {
        const out = hand.fling.update(null, forward, TIME.value);
        if (out) release(hand, out, hand.fling.since);
      } else {
        const out = hand.hold.closed && hand.slung <= 0 ? hand.toss.lost(TIME.value) : null;
        if (out) release(hand, out, hand.toss.since);
        hand.toss.reset();
      }
      // The grip stays as it was last seen: a hand that comes back open has opened.
      hand.hold.update(null, dt);
      hand.trail.clear();
      if (hand.pot >= 0) world.pots[hand.pot].dent(hand.index, 0, 0, 0);
      hand.pot = -1;
    }
    hand.blob.visible = hand.halo.visible = false;
    hand.strand.hide();
    hand.strandPot = -1;
    return;
  }
  hand.seen = wasTracked ? hand.seen + dt : 0;
  hand.trail.push(TIME.value, asVec(hand.grip));
  const velocity = hand.trail.velocity(TIME.value);
  const grip = hand.hold.update(readOpenness(hand), dt);

  // In a pot? The lowest point of the fingers decides: a pointed finger is enough, and so is a
  // fist. Not for a hand on the slingshot: the pouch is drawn back between the pots, low, and must
  // not come out dripping.
  const busy = onSling(hand);
  hand.slung = busy ? SLUNG : Math.max(0, hand.slung - dt);
  let dipped = -1;
  for (let index = 0; index < world.pots.length; index++) {
    const pot = world.pots[index];
    const depth = world.stationHeight + 0.02 - hand.tip.y;
    // The third pot stands where the pouch is drawn back to: a hand just off the slingshot takes nothing from it.
    const free = pot.ready && !busy && (pot !== third || hand.slung <= 0);
    const inside = free && Math.hypot(hand.tip.x - pot.x, hand.tip.z - pot.z) < pot.radius - 0.012 && depth > 0.008 && depth < 0.17;
    if (inside) {
      dipped = index;
      hand.dipAt.set(hand.tip.x - pot.x, hand.tip.z - pot.z);
      pot.dent(hand.index, hand.dipAt.x, hand.dipAt.y, Math.min(depth, 0.035));
    } else if (hand.pot === index) pot.dent(hand.index, 0, 0, 0);
  }
  if (dipped >= 0) {
    const pot = world.pots[dipped];
    if (hand.pot !== dipped) {
      pot.ripple(hand.dipAt.x, hand.dipAt.y, 0.006);
      audio.scoop(hand.tip);
      game.pot = dipped;
    }
    if (hand.color < 0) {
      hand.color = pot.color;
      hand.radius = BLOB_MIN;
      hand.fling.reset();
      hand.toss.reset();
      (hand.blob.material.uniforms.uColor.value as Color).copy(PALETTE[pot.color]);
      hand.halo.material.color.copy(PALETTE[pot.color]);
      hand.strand.tint(PALETTE[pot.color]);
    }
    // A longer dip takes a bigger blob.
    if (hand.color === pot.color) hand.radius = Math.min(BLOB_MAX, hand.radius + dt * 0.045);
    hand.slimeColor.copy(PALETTE[pot.color]);
    hand.slime = 1;
  } else if (hand.pot >= 0) {
    hand.strandPot = hand.pot;
    hand.strandAge = 0;
    world.pots[hand.pot].ripple(hand.dipAt.x, hand.dipAt.y, 0.008);
  }
  hand.pot = dipped;

  if (hand.color >= 0) {
    const speed = velocity ? Math.hypot(...velocity) : 0;
    // A blob in a closed hand is squeezed smaller and glows more, and squelches as the hand
    // closes: the blob hides the fingers, so this is how the player knows the grip has it.
    const held = tuning.hold === "main" && hand.hold.closed && !busy;
    if (held && grip === "closed") audio.scoop(hand.grip);
    hand.squeeze += ((held ? 1 : 0) - hand.squeeze) * Math.min(1, dt * 16);
    hand.blob.visible = hand.halo.visible = true;
    hand.blob.position.copy(hand.grip);
    hand.blob.scale.setScalar(hand.radius * (1 - SQUEEZE * hand.squeeze));
    if (velocity && speed > 0.25) hand.blob.quaternion.setFromUnitVectors(wobble.set(0, 0, 1), joint.set(...velocity).multiplyScalar(1 / speed));
    hand.blob.material.uniforms.uTail.value = Math.min(speed * 0.1, 0.45);
    hand.halo.position.copy(hand.grip);
    hand.halo.scale.setScalar(hand.radius * (7 + 2.5 * hand.squeeze));
    if (tuning.hold === "fouet") {
      if (dipped < 0 && velocity) {
        const out = hand.fling.update(velocity, forward, TIME.value);
        if (out) release(hand, out, hand.fling.since);
      }
    } else {
      if (velocity) hand.toss.track(velocity, forward, TIME.value);
      // The blob follows the grip: it leaves as the hand that held it opens. Not in a pot, where
      // an open hand only takes more, and not from a hand that lets go of the slingshot. A hand
      // read open as it comes back into view opened unseen: only a throw counts then.
      if (grip === "opened" && dipped < 0 && hand.slung <= 0) {
        const out = hand.toss.open(TIME.value, hand.hold.since, hand.seen < UNSEEN);
        if (out) release(hand, out, hand.toss.since);
      }
    }
  } else if (hand.dripsLeft > 0) {
    hand.dripIn -= dt;
    if (hand.dripIn <= 0) {
      hand.dripIn = 0.18 + Math.random() * 0.2;
      hand.dripsLeft--;
      droplets.emit(hand.grip, wobble.set((Math.random() - 0.5) * 0.4, -0.2, (Math.random() - 0.5) * 0.4), hand.slimeColor, 0.011, 1.5, leavesMark(hand.dripsLeft));
    }
  }

  // The thread back to the pot: it thins as it stretches, then snaps and drops a bead.
  if (hand.strandPot >= 0) {
    const pot = world.pots[hand.strandPot];
    surfacePoint.set(pot.x + hand.dipAt.x, world.stationHeight + 0.012, pot.z + hand.dipAt.y);
    const stretch = surfacePoint.distanceTo(hand.grip);
    hand.strandAge += dt;
    if (hand.color < 0 || stretch > 0.34 || hand.strandAge > 1.4) {
      if (hand.color >= 0) {
        pot.ripple(hand.dipAt.x, hand.dipAt.y, 0.007);
        droplets.emit(joint.copy(surfacePoint).lerp(hand.grip, 0.5), wobble.set(0, 0.2, 0), PALETTE[pot.color], 0.012, 1.2);
      }
      hand.strandPot = -1;
      hand.strand.hide();
    } else {
      const thin = 1 - stretch / 0.34;
      hand.strand.set(surfacePoint, hand.grip, stretch * 0.2, 0.022, hand.radius * 0.55, 0.003 + 0.012 * thin);
    }
  }
}

// ---------------------------------------------------------------- slingshot
/** A ball for two hands: four times the slime of a hand's blob. */
const AMMO = FORK.ball;
/** How close to a handle of the pouch a grip has to close, metres. */
const GRIP_REACH = 0.15;
const BAND = new Color("#7df5e6");
interface Holder {
  slot: VrInputSlot;
  action: VrInputAction["action"];
  /** -1 for the pouch's left handle, 1 for its right one. */
  side: number;
}
const sling = {
  /** The hands on the pouch's handles: none, one (a lob at most) or two (the full draw). */
  holders: [] as Holder[],
  /** Two hands have drawn it since it was last let go: a hand the headset then loses takes nothing back. */
  drawn: false,
  pouch: new Vector3(),
  /** The way the pouch lies, from its left handle to its right one. */
  axis: new Vector3(1, 0, 0),
  swing: new Vector3(),
  centre: new Vector3(),
  rest: new Vector3(),
  color: 2,
  ready: true,
  reload: 0,
  /** Mouse stand-in: the pouch pulls itself to `to`, then lets go. */
  auto: null as { to: Vector3; t: number } | null,
  ball: new Mesh(blobGeometry, blobMaterial(PALETTE[2], 0.06)),
  halo: new Sprite(haloMaterial(PALETTE[2], 0.45)),
  bands: [new Strand(BAND), new Strand(BAND)],
  cradle: new Strand(BAND),
  handles: [0, 1].map(() => new Mesh(new SphereGeometry(0.03, 14, 10), new MeshBasicMaterial({ color: BAND }))),
  dots: new InstancedMesh(new SphereGeometry(0.016, 8, 6), new MeshBasicMaterial({ color: "#eaffff", transparent: true, opacity: 0.7 }), 26),
};
sling.ball.frustumCulled = sling.dots.frustumCulled = false;
sling.dots.count = 0;
scene.add(sling.ball, sling.halo, sling.dots, sling.bands[0].mesh, sling.bands[1].mesh, sling.cradle.mesh, ...sling.handles);

function placeSling(): void {
  sling.centre.set(FORK.x, world.stationHeight + FORK.rise, FORK.z);
  sling.rest.copy(sling.centre).add(wobble.set(...FORK.pouch));
}
placeSling();
sling.pouch.copy(sling.rest);

const handleAt = new Vector3();
/** Where one of the pouch's two handles is. */
function handle(side: number): Vector3 {
  return handleAt.copy(sling.pouch).addScaledVector(sling.axis, side * FORK.grip);
}

/** The shot the pouch would make from where it is now, help included, or null if the pull is too short. */
function slingLaunch(): { velocity: Vec3; pull: number } | null {
  const made = slingshotLaunch(asVec(sling.pouch), asVec(sling.centre));
  return made && { pull: made.pull, velocity: assisted(sling.pouch, made.velocity, 0.6) };
}

function fire(): void {
  const made = sling.ready ? slingLaunch() : null;
  if (!made) return;
  launch.set(...made.velocity);
  shots.spawn(sling.color, AMMO, sling.pouch, launch);
  audio.twang(sling.pouch, made.pull / SLING.maxPull);
  threw("lance-pierre", launch.length());
  sling.swing.copy(launch).normalize().multiplyScalar(5);
  sling.ready = false;
  sling.reload = 0.5;
}

const pinch = new Vector3();
function onAction(event: VrInputAction): void {
  const slot = input.slots.find((candidate) => candidate.anchor === event.anchor);
  if (!slot) return;
  if (event.phase === "start") {
    if (!sling.ready || sling.holders.length > 1 || sling.holders.some((holder) => holder.slot === slot)) return;
    event.anchor.getWorldPosition(pinch);
    // The nearest handle that is still free.
    let side = 0;
    let nearest = GRIP_REACH;
    for (const candidate of [-1, 1]) {
      if (sling.holders.some((holder) => holder.side === candidate)) continue;
      const gap = pinch.distanceTo(handle(candidate));
      if (gap <= nearest) {
        nearest = gap;
        side = candidate;
      }
    }
    if (!side) return;
    sling.holders.push({ slot, action: event.action, side });
    sling.drawn ||= sling.holders.length > 1;
    sling.auto = null;
    return;
  }
  const index = sling.holders.findIndex((holder) => holder.slot === slot && holder.action === event.action);
  if (index < 0) return;
  // Lost tracking is never a shot: that hand is off the pouch, and the other one keeps the draw.
  if (event.cancelled) {
    sling.holders.splice(index, 1);
    sling.drawn &&= sling.holders.length > 0;
    return;
  }
  // One hand opening lets the pouch go, with whatever draw it had.
  sling.holders.length = 0;
  sling.drawn = false;
  fire();
}

/** Fill the pouch with slime of this colour, an index in the palette. */
function dyeSling(color: number): void {
  sling.color = color;
  (sling.ball.material.uniforms.uColor.value as Color).copy(PALETTE[color]);
  sling.halo.material.color.copy(PALETTE[color]);
}

function updateSling(dt: number): void {
  placeSling();
  const held = pouchBetween(sling.holders.map((holder) => ({ side: holder.side, at: asVec(holder.slot.anchor.getWorldPosition(pinch)) })), FORK.grip);
  if (held) {
    // One hand cannot draw the bands: the pouch stops short, and says so by straining.
    const reach = sling.drawn ? SLING.maxPull : SLING.soloPull;
    sling.pouch.set(...clampPull(held.centre, asVec(sling.centre), reach));
    sling.axis.set(...held.axis);
    sling.swing.set(0, 0, 0);
  } else if (sling.auto) {
    sling.auto.t += dt / 0.3;
    const eased = 1 - (1 - Math.min(1, sling.auto.t)) ** 3;
    sling.pouch.copy(sling.rest).lerp(sling.auto.to, eased);
    if (sling.auto.t >= 1.3) {
      sling.auto = null;
      fire();
    }
  } else {
    // An under-damped spring: after a shot the pouch overshoots and shivers back to rest.
    sling.swing.addScaledVector(pinch.copy(sling.rest).sub(sling.pouch), 420 * dt).multiplyScalar(Math.exp(-14 * dt));
    sling.pouch.addScaledVector(sling.swing, dt);
  }
  if (!held) sling.axis.lerp(pinch.set(1, 0, 0), Math.min(1, dt * 12)).normalize();
  // In the class the colour is the answer: the pouch takes the colour of the pot last touched, at
  // once, the left pot's before any; the third pot is no answer there. On the night the marmots ask
  // for colours it takes the last pot's too, any of the three. Anywhere else it goes through the
  // palette, shot after shot.
  const asked = clearing?.trait?.kind === "wish" && (night.phase === "round" || night.phase === "pause");
  const taught = school?.playing ? world.pots[game.pot === 1 ? 1 : 0].color : asked ? world.pots[Math.max(0, game.pot)].color : -1;
  if (!sling.ready && (sling.reload -= dt) <= 0) {
    sling.ready = true;
    dyeSling(taught >= 0 ? taught : (sling.color + 1) % PALETTE.length);
  } else if (taught >= 0 && sling.color !== taught) dyeSling(taught);
  const pull = sling.pouch.distanceTo(sling.centre) / SLING.maxPull;
  sling.ball.visible = sling.halo.visible = sling.ready;
  sling.ball.position.copy(sling.pouch);
  sling.ball.scale.setScalar(AMMO);
  sling.halo.position.copy(sling.pouch);
  sling.halo.scale.setScalar(AMMO * 7);
  for (const index of [0, 1]) {
    const side = index ? 1 : -1;
    const grip = sling.handles[index];
    grip.position.copy(handle(side));
    // A handle swells in the hand that holds it; the free one beats while the other is held.
    const taken = sling.holders.some((holder) => holder.side === side);
    const wanted = sling.holders.length === 1 && !taken;
    grip.scale.setScalar(taken ? 1.25 : wanted ? 1.15 + 0.35 * Math.sin(TIME.value * 9) : 1);
    grip.material.color.copy(wanted ? PALETTE[3] : BAND);
    pinch.copy(sling.centre).x += side * FORK.halfWidth;
    sling.bands[index].set(pinch, grip.position, 0, 0.013, 0.017, 0.005 + 0.011 * (1 - Math.min(1, pull)));
  }
  // The strap the ball sits in, from one handle to the other.
  sling.cradle.set(sling.handles[0].position, sling.handles[1].position, AMMO * 0.8, 0.014, 0.014, 0.02);
  // Dotted path of the shot while the pouch is pulled.
  const made = sling.holders.length || sling.auto ? slingLaunch() : null;
  sling.dots.count = 0;
  if (made && sling.ready) {
    for (let index = 1; index <= 26; index++) {
      const [still, y, z] = flightPoint(asVec(sling.pouch), made.velocity, GRAVITY, index * 0.035);
      // The path bends as the wind would bend the shot, if it went on blowing as it blows now.
      const x = still + windDrift(wind.push, index * 0.035);
      if (y < groundHeight(x, z)) break;
      sling.dots.setMatrixAt(sling.dots.count++, placed.makeTranslation(x, y, z));
    }
    sling.dots.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- readout beside the pots
const readout = document.createElement("canvas");
readout.width = 512;
readout.height = 192;
const readoutTexture = new CanvasTexture(readout);
readoutTexture.colorSpace = SRGBColorSpace;
const board = new Mesh(new PlaneGeometry(0.44, 0.165), new MeshBasicMaterial({ map: readoutTexture, transparent: true }));
board.position.set(-0.68, 0.14, -0.4);
board.rotation.set(-0.35, 0.8, 0, "YXZ");
// The bench's own instrument. The game shows no setting in the headset: its board is there only
// when the address asks for it (`?mesures=1`), to read a frame rate back.
board.visible = !GAME || params.get("mesures") === "1";
world.station.add(board);
function drawReadout(): void {
  if (!board.visible) return;
  const context = readout.getContext("2d")!;
  context.clearRect(0, 0, 512, 192);
  context.fillStyle = "rgba(8, 12, 34, 0.78)";
  context.beginPath();
  context.roundRect(0, 0, 512, 192, 28);
  context.fill();
  context.fillStyle = "#dfe6ff";
  context.font = "600 34px system-ui, sans-serif";
  context.fillText(stats.last || "Trempe une main dans un pot", 28, 60);
  context.font = "28px system-ui, sans-serif";
  context.fillStyle = "#9fb0e8";
  context.fillText(`${stats.splats} tache${stats.splats > 1 ? "s" : ""} · ${stats.hits} cible${stats.hits > 1 ? "s" : ""} touchée${stats.hits > 1 ? "s" : ""}`, 28, 108);
  context.fillText(`${stats.fps} images/s${stats.hz ? ` sur ${stats.hz}` : ""} · aide ${tuning.assist}`, 28, 152);
  readoutTexture.needsUpdate = true;
}
drawReadout();

// ---------------------------------------------------------------- session
let referenceSpace: "local-floor" | "local" = "local-floor";
/** Seconds since the headset started tracking; -1 once the station has been set to the player's height. */
let settle = -1;
function letGo(): void {
  input.setActive(false);
  sling.holders.length = 0;
  sling.drawn = false;
}
const session = new VrSessionController({
  xr: navigator.xr,
  secureContext: window.isSecureContext,
  bindSession: async (xr) => {
    // Standing play wants the floor; a runtime without it gets a seated origin at 1.6 m.
    try {
      await xr.requestReferenceSpace("local-floor");
      referenceSpace = "local-floor";
    } catch {
      referenceSpace = "local";
    }
    if (session.session !== xr) return;
    rig.position.y = referenceSpace === "local" ? 1.6 : 0;
    renderer.xr.setReferenceSpaceType(referenceSpace);
    await renderer.xr.setSession(xr);
    if (session.session !== xr) return;
    stats.hz = (await negotiateQuestRate(xr, PROFILE)).activeHz;
  },
  onStarted: (xr) => {
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    settle = 0;
    input.setActive(xr.visibilityState === "visible");
  },
  onInterrupted: letGo,
  onEnded: () => {
    letGo();
    rig.position.y = 0;
    stats.hz = null;
    seatCamera();
    resize();
  },
});

// ---------------------------------------------------------------- frame
const head = new Vector3();
const look = new Vector3();
let manual = false;
let frames = 0;
let window500 = 0;

/** Seconds the third pot takes to grow out of the ground, or to go back into it. */
const GROW = 1.6;
/**
 * The game's third pot: it grows between the two others once the first night has been played
 * through, with a sound and a spray of its slime the night it is earned, and goes back into the
 * ground for a lesson of the class.
 */
function updateThird(dt: number): void {
  if (!third || !clearing) return;
  const wanted = clearing.third && !school?.playing;
  const was = third.ready;
  bench.up = Math.min(1, Math.max(0, bench.up + (wanted ? dt : -dt) / GROW));
  const share = bench.up * bench.up * (3 - 2 * bench.up);
  third.group.position.y = (share - 1) * (world.stationHeight + 0.3);
  third.group.visible = share > 0.001;
  // No hand takes from it while it goes down: in a lesson the two other pots are the answers.
  third.ready = wanted && bench.up > 0.9;
  if (!clearing.gifted) {
    bench.sung = false;
    return;
  }
  spot.set(third.x, world.stationHeight + 0.04, third.z);
  if (wanted && !bench.sung) {
    bench.sung = true;
    audio.gift(spot);
  }
  // Grown: its slime leaps, so that it is seen by who was looking at the hill.
  if (third.ready && !was) droplets.burst(spot, lie.set(0, 1, 0), travel.set(0, 1, 0), PALETTE[third.color], 18, 3.4, 0.016);
}

function update(dt: number, tracking: boolean): void {
  TIME.value += dt;
  input.setActive(tracking);
  input.update(dt);
  const eye = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
  eye.getWorldPosition(head);
  eye.getWorldDirection(look);
  const flat = Math.hypot(look.x, look.z);
  const forward: Vec3 = flat > 0.2 ? [look.x / flat, 0, look.z / flat] : [0, 0, -1];
  if (tracking && settle >= 0 && (settle += dt) > 0.8) {
    // Slime at a comfortable reach whatever the player's height: about 60 cm below the eyes.
    world.setStationHeight(benchHeight(head.y));
    settle = -1;
  }
  for (const event of round.update(dt)) onRound(event);
  // Between two rounds the night waits for the gong, and ends by itself if nothing is thrown.
  if (night.update(dt)) closeNight();
  if (school) for (const event of school.update(dt)) onLesson(event);
  // A round clears the field: the discs and the gong go down into the hill, and come back after it.
  // So does a lesson of the class.
  const clear = round.phase === "countdown" || round.phase === "playing" || !!school?.playing;
  game.tucked = Math.min(1, Math.max(0, game.tucked + (clear ? dt : -dt) / 0.7));
  world.tuck(game.tucked * game.tucked * (3 - 2 * game.tucked));
  world.update(dt);
  // The marmots are the class's while any of its pupils shows, the night's otherwise.
  marmots.update(dt, school?.pupils ?? round);
  hillside.update(dt, night.phase, round);
  clearing?.update(dt, night, round, school?.board());
  school?.draw(dt, night.phase === "round" || night.phase === "pause", (burrow) => marmots.centre(burrow, creature).y - MARMOT.rise, hillside.sky.dawn);
  // The gong glows for a blob while nothing is being played.
  world.gongHalo.material.opacity = clear ? 0.06 : 0.3 + 0.16 * Math.sin(TIME.value * 3);
  updateThird(dt);
  // The night's weather. The wind blows only while marmots are being played, and its gusts wait with a marmot that waits.
  wind.update(dt, round.phase === "playing" && !round.waiting);
  const misty = game.misty && (night.phase === "round" || night.phase === "pause");
  if (weather) {
    weather.update(dt, (burrow) => (misty ? mist.veil(burrow) : 0), misty ? mist.left : 0, NIGHTLY.mist.density, wind.push);
    audio.gust(wind.strength > 0 ? Math.abs(wind.push) / wind.strength : 0, Math.sign(wind.push));
  }
  for (const hand of hands) updateHand(hand, dt, forward);
  updateSling(dt);
  shots.update(dt, GRAVITY, traceShot, impact, shed, wind.push);
  droplets.update(dt, GRAVITY, trace, land);
  splats.update();
  specks.update();
  drips.update();
  // Last, so the banner says what this frame's blobs did.
  const welcome = clearing?.welcome(round);
  scoreboard.show(round, night, game.record, game.fresh, welcome && school ? { ...welcome, said: school.banner() } : welcome);
  scoreboard.update(dt);
  audio.listener(head, look);
  frames++;
  if ((window500 += dt) >= 0.5) {
    stats.fps = Math.round(frames / window500);
    frames = window500 = 0;
    drawReadout();
  }
}

let previous = 0;
renderer.setAnimationLoop((time: number, frame?: XRFrame) => {
  const dt = Math.min(0.05, Math.max(0, (time - previous) / 1000));
  previous = time;
  if (!manual) update(dt, !!frame && session.session?.visibilityState === "visible");
  renderer.render(scene, camera);
});

function resize(): void {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

function clearSlime(): void {
  shots.clear();
  droplets.clear();
  splats.clear();
  specks.clear();
  drips.clear();
  stats.splats = stats.hits = stats.thrown = 0;
  stats.last = "";
}

// ---------------------------------------------------------------- mouse stand-in
const goal = new Vector3();
const from = new Vector3();
const next = new Vector3();
/** The first thing under the pointer, or a point ten metres out. */
function pointed(clientX: number, clientY: number): Vector3 {
  const bounds = canvas.getBoundingClientRect();
  camera.getWorldPosition(from);
  travel.set(((clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((clientY - bounds.top) / bounds.height) * 2, 0.5).unproject(camera).sub(from).normalize();
  const origin = from.clone();
  for (let stride = 1; stride <= 140; stride++) {
    next.copy(origin).addScaledVector(travel, stride * 0.25);
    const hit = traceShot(from, next, 0.01);
    if (hit) return goal.copy(hit.point);
    from.copy(next);
  }
  return goal.copy(origin).addScaledVector(travel, 10);
}

/** Direction and speed that reach a point, trying gentle speeds first. */
function reach(origin: Vector3, target: Vector3, speeds: readonly number[]): Vec3 {
  for (const speed of speeds) {
    const direction = aimDirection(asVec(origin), asVec(target), speed, GRAVITY);
    if (direction) return [direction[0] * speed, direction[1] * speed, direction[2] * speed];
  }
  const fast = speeds[speeds.length - 1];
  const straight = target.clone().sub(origin).normalize();
  return [straight.x * fast, straight.y * fast + 2, straight.z * fast];
}

let potTurn = 0;
/** The pot the keys 1, 2 and 3 chose for the clicks that follow, or -1: each in turn (0 gives the turn back). */
let keyPot = -1;
/** `which`: the pot to throw from; when it is not said, the one a key chose, or each pot that is there in turn. */
function throwFromPot(target: Vector3, which?: number): void {
  const there = world.pots.flatMap((pot, index) => (pot.ready ? [index] : []));
  if (which === undefined || !world.pots[which]?.ready) which = there.includes(keyPot) ? keyPot : there[potTurn++ % there.length];
  const pot = world.pots[which];
  game.pot = which;
  from.set(pot.x, world.stationHeight + 0.3, pot.z);
  launch.set(...reach(from, target, [7, 9, 11.5, 14.5, 18]));
  shots.spawn(pot.color, 0.05, from, launch);
  pot.ripple(0, 0, 0.007);
  audio.fling(from, launch.length());
  threw("souris", launch.length());
}

function slingAt(target: Vector3): void {
  if (!sling.ready || sling.holders.length) return;
  const speeds = [0.25, 0.35, 0.45, 0.55, SLING.maxPull].map((pull) => SLING.minSpeed + SLING.speedPerMetre * (pull - SLING.minPull));
  const velocity = reach(sling.centre, target, speeds);
  const speed = Math.hypot(...velocity);
  const pull = SLING.minPull + (speed - SLING.minSpeed) / SLING.speedPerMetre;
  const scale = -Math.min(pull, SLING.maxPull) / speed;
  sling.auto = { to: sling.centre.clone().add(pinch.set(velocity[0] * scale, velocity[1] * scale, velocity[2] * scale)), t: 0 };
}

canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("pointerdown", (event) => {
  audio.unlock();
  if (renderer.xr.isPresenting) return;
  const target = pointed(event.clientX, event.clientY);
  // In the class the colour is the answer: the left button throws from the left pot, the right
  // button from the right one, and the slingshot keeps Shift.
  if (school?.playing && !event.shiftKey) throwFromPot(target, event.button === 2 ? 1 : 0);
  else if (event.shiftKey || event.button === 2) slingAt(target);
  else throwFromPot(target);
});
window.addEventListener("keydown", (event) => {
  if (renderer.xr.isPresenting || event.repeat) return;
  if (event.code === "KeyR") clearSlime();
  // Without hands to dip, the keys 1, 2 and 3 choose the pot the next clicks throw from: the night of colours needs it.
  const digit = /^(?:Digit|Numpad)([0-3])$/.exec(event.code);
  if (digit && GAME) keyPot = Number(digit[1]) - 1;
  if (event.code === "Enter") strikeGong();
  // The page's panel covers part of the lantern, which a click then cannot reach.
  if (event.code === "KeyL") strikeLantern();
  if (event.code === "Space") {
    event.preventDefault();
    audio.unlock();
    for (let volley = 0; volley < 8; volley++) {
      const x = (Math.random() * 2 - 1) * 3.4;
      const z = -2.2 - Math.random() * 5.5;
      throwFromPot(goal.set(x, groundHeight(x, z) + Math.random() * 1.8, z));
    }
  }
});

// ---------------------------------------------------------------- page
const panel = document.querySelector<HTMLElement>("#panel")!;
const status = document.querySelector<HTMLElement>("#status")!;
const enter = document.querySelector<HTMLButtonElement>("#enter")!;
const FRENCH: Record<VrSessionPhase, string> = {
  checking: "Vérification de la réalité virtuelle…",
  unsupported: "Pas de VR ici. Ouvre cette page dans le navigateur du Quest, ou essaie à la souris.",
  ready: "Prêt. Mets le casque, pose les manettes et entre.",
  starting: GAME ? "Entrée dans la clairière…" : "Entrée dans le labo…",
  active: "En VR.",
  stopping: "Sortie de la VR…",
  error: "La VR n’a pas démarré. Vérifie les autorisations du casque et réessaie.",
  disposed: "Session terminée.",
};
session.subscribe(({ phase }) => {
  status.textContent = FRENCH[phase];
  enter.hidden = phase === "checking" || phase === "unsupported";
  enter.disabled = phase === "starting" || phase === "stopping";
  enter.textContent = session.session ? "Quitter la VR" : "Entrer en VR";
  panel.classList.toggle("quiet", phase === "active");
  document.querySelector<HTMLElement>("#recap")?.classList.toggle("quiet", phase === "active");
});
enter.addEventListener("click", () => {
  audio.unlock();
  void (session.session ? session.exit() : session.enter());
});
/**
 * The game's page tells a parent, out of the headset, what the night class has seen on this device
 * (recap.ts): written again whenever a lesson ends. Words only, and nothing is sent anywhere.
 */
function tellParent(): void {
  const told = document.querySelector<HTMLElement>("#recap-told");
  if (!school || !told) return;
  const recap = school.recap();
  const line = (tag: string, text: string, name = ""): HTMLElement => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (name) element.className = name;
    return element;
  };
  const parts: HTMLElement[] = [line("p", recap.intro)];
  if (recap.total) parts.push(line("p", recap.total, "total"));
  for (const group of recap.groups) {
    parts.push(line("h3", group.name));
    for (const rule of group.rules) {
      const item = document.createElement("div");
      item.className = "rule";
      item.dataset.rule = rule.rule;
      item.append(line("strong", rule.title), line("span", rule.examples, "examples"), line("span", `${rule.played} · ${rule.stars}`));
      if (rule.review) item.append(line("span", rule.review, "review"));
      parts.push(item);
    }
  }
  parts.push(line("p", recap.note, "note"));
  told.replaceChildren(...parts);
  told.dataset.empty = String(recap.empty);
}
tellParent();
// Each link flips one setting of the address, so nothing has to be typed in the headset.
for (const link of document.querySelectorAll<HTMLAnchorElement>("#panel a[data-param]")) {
  const name = link.dataset.param ?? "";
  const value = link.dataset.value ?? "";
  const address = new URLSearchParams(params);
  address.set(name, value);
  link.href = `${window.location.pathname}?${address.toString()}`;
  const current = params.get(name) ?? link.dataset.default;
  link.setAttribute("aria-current", String(current === value));
}
window.addEventListener("pagehide", () => void session.exit());
void session.checkSupport();

// ---------------------------------------------------------------- hooks for tests
const lab = {
  input,
  camera,
  world,
  tuning,
  sling,
  hands,
  /** Tests place the hands themselves: updates stop following the browser's frames. */
  manual(on: boolean): void {
    manual = on;
  },
  step(seconds: number): void {
    update(seconds, true);
  },
  clear: clearSlime,
  round,
  night,
  /** What a blob on the gong does: the night's next round, or a new night. */
  strikeGong,
  /** The game's clearing, or null on the lab's page; what slime on one of its moon stones does. */
  clearing,
  strikeStone,
  /** The game's third pot, or null on the lab's page; the mist and the wind of its nights, and what is drawn of them. */
  third,
  mist,
  wind,
  weather,
  /** The game's night class, or null on the lab's page; what slime on its lantern does, and on the lantern of a subject (0 to 3). */
  school,
  strikeLantern,
  chooseSubject,
  /** Nights started from now on replay the same marmots; no argument gives chance back its say. */
  seedRounds(seed?: number): void {
    game.seed = seed;
  },
  /** The gob on this burrow's marmot: its half-widths across the fur and out of it, metres. Null when it has none. */
  gobOf(burrow: number) {
    return marmots.gob(burrow);
  },
  /** Middle of the ball a blob has to meet to hit the marmot of this burrow, once it is fully out. */
  marmotAt(burrow: number): number[] {
    const { x, z } = BURROWS[burrow];
    return [x, groundHeight(x, z) + MARMOT.rise, z];
  },
  /** The mouse stand-ins, by coordinates. `pot`: the pot a blob is thrown from, each in turn when it is not said. */
  throwAt(x: number, y: number, z: number, pot?: number): void {
    throwFromPot(goal.set(x, y, z), pot);
  },
  slingAt(x: number, y: number, z: number): void {
    slingAt(goal.set(x, y, z));
  },
  /** A piece of slime as its pool holds it, 0 being the oldest. */
  piece(pool: "splats" | "specks" | "drips", index: number) {
    return { splats, specks, drips }[pool].piece(index);
  },
  /** Where the flow of a splat has got to, in metres, or will have `ahead` seconds from now (flow.ts). */
  flowOf(index: number, ahead = 0) {
    return describeFlow(FLOW_LEVELS[tuning.flow], splats.piece(index), TIME.value + ahead, { centre: wall.centre, up: wall.up, half: WALL.height / 2 });
  },
  /** What the last frame cost to draw: for reading what a lit hill adds. */
  cost() {
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  },
  state() {
    return {
      mode: renderer.xr.isPresenting ? "vr" : "desktop",
      time: TIME.value,
      stationHeight: world.stationHeight,
      thrown: stats.thrown,
      splats: splats.count,
      specks: specks.count,
      drips: drips.count,
      hits: stats.hits,
      flying: shots.flying,
      last: stats.last,
      fps: stats.fps,
      /** What lets a blob go: "main", the hand opens; "fouet", a fast swing. */
      hold: tuning.hold,
      hands: hands.map((hand) => ({
        tracked: hand.tracked, color: hand.color, radius: hand.radius, pot: hand.pot, thread: hand.strandPot >= 0, armed: hand.fling.armed,
        /** The hand is read as closed; its blob is squeezed by this share, 0 to 1. */
        closed: hand.hold.closed, squeeze: hand.squeeze,
      })),
      sling: { ready: sling.ready, held: sling.holders.length > 0, hands: sling.holders.length, color: sling.color, pull: sling.pouch.distanceTo(sling.centre), path: sling.dots.count },
      round: {
        phase: round.phase,
        left: round.left,
        score: round.score,
        hits: round.hits,
        escaped: round.escaped,
        /** Burrows open in this round, by index. */
        open: [...round.open],
        /** True while the discs and the gong are down in the hill. */
        fieldClear: game.tucked > 0.5,
        /** True while a marmot waits to be hit and the round's time stands still (the game's first night). */
        waiting: round.waiting,
        banner: scoreboard.text,
        floating: scoreboard.floating,
        /** Marmots out of their burrow, by burrow index. */
        out: round.marmots.flatMap((marmot, burrow) => (marmot.phase === "hidden" ? [] : [{ burrow, phase: marmot.phase, golden: marmot.golden, hittable: round.hittable(burrow) }])),
      },
      night: {
        phase: night.phase,
        /** Index of the round being played or just played, and its name. */
        stage: night.stage,
        name: night.current.name,
        /** Glows, marmots hit and marmots that came out, over the rounds finished this night. */
        glows: night.glows,
        hits: night.hits,
        out: night.out,
        moons: night.moons,
        short: night.short,
        /** Seconds of the pause gone by without a throw. */
        quiet: night.quiet,
        /** Best night on this device, in glows, and whether this night has just beaten it. */
        record: game.record,
        fresh: game.fresh,
      },
      /** What is lit on the hill and kept on this device, and the sky: the moon as a round's clock, the dawn. */
      hill: hillside.state(),
      /** The game's page only: its season, its moon stones and what is written on the slab. */
      ...(clearing ? { season: clearing.state() } : {}),
      /** The game's page only: what the night being played has of its own, as it stands now. */
      ...(clearing && third && weather ? {
        nightly: {
          /** The pots on the bench: the colour of each, whether a hand can be dipped in it, and how far the third one has grown, 0 to 1. */
          pots: world.pots.map((pot) => ({ color: pot.color, ready: pot.ready, at: [pot.x, pot.z], radius: pot.radius })),
          thirdUp: bench.up,
          /** The pot the last blob came from, thrown by the mouse or taken by a hand; -1 before any. */
          from: game.pot,
          /** Marmots out of their burrow, with what the night gave them: how far out (0 to 1), a twin's burrow, seconds left peeking, a colour asked for and whether it was given, which farewell of the Doyenne. */
          out: round.marmots.flatMap((marmot, burrow) => (marmot.phase === "hidden" ? [] : [{ burrow, phase: marmot.phase, far: marmot.out, golden: marmot.golden, twin: marmot.twin, peek: marmot.peek, wish: marmot.wish, granted: marmot.granted, bow: marmot.bow }])),
          /** The last hit of the round and what it earned on top, or null. */
          struck: round.struck,
          bows: round.bows,
          /** The mist: the burrows it lies over, how thick it still is over each burrow, what is left of it, and whether this night has any. */
          mist: { over: [...mist.over], veil: BURROWS.map((_, burrow) => mist.veil(burrow)), left: mist.left, on: game.misty },
          /** The wind: its push on slime in flight now (m/s², above 0 to the right), the gust's side and strength, and whether one blows. */
          wind: { push: wind.push, side: wind.side, gusting: wind.gusting, strength: wind.strength },
          /** What is drawn of them. */
          drawn: weather.state(),
        },
      } : {}),
      /** The game's page only: its night class, the lantern that opens it, the lesson being played and the sky of what is known. */
      ...(school ? { school: school.state() } : {}),
      axes: "metres, +x right, +y up, -z forward, player at the origin",
    };
  },
};
Object.assign(window, {
  __SLIME_LAB__: lab,
  render_game_to_text: () => JSON.stringify(lab.state()),
  advanceTime: (ms: number) => {
    if (!Number.isFinite(ms) || ms <= 0) return;
    manual = true;
    const steps = Math.ceil(Math.min(ms, 60000) / (1000 / 60));
    for (let index = 0; index < steps; index++) update(Math.min(ms, 60000) / steps / 1000, false);
  },
});
