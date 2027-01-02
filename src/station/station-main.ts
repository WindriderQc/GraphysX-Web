/**
 * Nestor VR — the station page.
 *
 * A standalone page, like Cyber Race: its own renderer and its own single frame loop. It
 * enters immersive VR on the Quest with hand tracking (controllers as a fallback).
 *
 * - NVR-C1: the WebXR foundation (session, hands, refresh rate, frame meter, pinch feedback).
 * - NVR-C2: the real sky. The observer sits on the Moon; the Sun keeps a fixed direction and
 *   the Earth turns so that the point where the Sun is overhead right now faces it, giving the
 *   real day and night, city lights on the night side and a warm light on Québec City.
 *   `?at=<ISO date>` freezes the clock (for checks and screenshots).
 *
 * - NVR-C3/C4: the station in low orbit, one module per machine of the dated ecosystem map and
 *   one reactor per GPU. Live states and GPU telemetry come only from Core: through
 *   `window.graphysxStation.setLiveState / setGpuStatus` (a host page), or by polling Core's
 *   same-origin routes when Core serves this page (`?live=core`, lot NVR-B2). Without them the
 *   halos and reactors stay grey: nothing is shown healthy that was not observed.
 *   `?view=station` frames the station on a screen (checks and screenshots).
 * - NVR-C5: the satellites, one per recurring job of Core's agentx.orbit-live/v1 contract
 *   (`setOrbitState`, or `/api/nerve-center/orbits/live` with `?live=core`).
 * - NVR-C6: the hands. The observer orbits what they look at: the left hand moves the view, the
 *   right hand turns it around the subject, both hands spread to
 *   zoom (capped); aim and pinch the station from the Moon to dive into it, the Moon beacon from
 *   the station to come back; pinch a satellite and hold to read its screen, release to close.
 *   Controllers do the same with the trigger. Every gesture is also a `graphysxStation` call.
 * - NVR-C7: the entry (station-entry.ts). Black, then the Moon with the fleet beside it and the
 *   Earth behind, the Sun coming out from behind it; the eye then flies to the seat
 *   while the satellites light one by one. Replayed on entering the headset, cut short by any
 *   gesture (`?intro=0` skips it). Short jumps last two eased seconds with the edges of the view
 *   darkened; long or turning ones go through black and arrive straight (BLINK, station-nav.ts).
 * - NVR-B3 (scene side): with `?live=core` the clouds are Core's dated map (`/api/station/clouds`),
 *   checked every ten minutes, shown with its date and "Contains modified EUMETSAT data"; until
 *   then, and whenever Core has none, the fixed map stays and says so.
 * - `?demo=1`: made-up satellites and reactors to try the headset without Core, labelled DÉMO
 *   everywhere; ignored when `?live=core`.
 * Design and lots: agentx-home backlog/architecture/2026-12-19-nestor-vr/.
 */
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, Matrix4, Mesh,
  MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster, RingGeometry, Scene, ShaderMaterial, SphereGeometry, Vector2,
  Path, Shape, ShapeGeometry, SRGBColorSpace, Sprite, SpriteMaterial, TextureLoader, Vector3, WebGLRenderer, BackSide, type Object3D,
} from "three";
import { VrInputRig, type VrInputAction } from "../xr/vr-input";
import { faceButton, keyAction, stickValue } from "./station-gestures";
import { VrSessionController, type VrSessionPhase } from "../xr/vr-session";
import { QUEST_PROFILES, negotiateQuestRate } from "../xr/quest-profile";
import { createMoonBall, createSun } from "./celestial";
import { createRealSky } from "./sky";
import { HOME, STATION_TEXTURES } from "./station-assets";
import { createRealIss } from "./iss";
import { groundDistanceKm, passLabel, passLines, searchPasses, type NextPasses } from "./iss-passes";
import { createEarthMoon, moonShares, MOON_CHANGE_SECONDS } from "./earth-moon";
import { createEarth } from "./earth";
import { FrameMeter } from "./frame-meter";
import { createNestorBoard } from "./nestor-board";
import { createNestor, type StationGuide } from "./nestor-voice";
import { placeNamed, spokenWay, type SpokenWay } from "./spoken-places";
import { earthFixedVector, earthOrientation, subsolarPoint, type SubsolarPoint } from "./sun-position";
import { createStationModel, STATION_GPUS } from "./station-model";
import { cadenceShort, createOrbitLiveState, gpuFor, stationLiveCatalog, parseCloudMeta, parseGpuStatus, reactorLook, unwrapCoreEnvelope, type GpuStatus } from "./station-data";
import { createSatellites, shownOnClock } from "./satellites";
import { demoGpus, demoOrbits } from "./station-demo";
import { HANDS, type HelpRow, type LegendSign } from "./help-sheet";
import { createSatelliteScreen, type ScreenCard } from "./satellite-screen";
import { clearFacing, createNavigator } from "./station-nav";
import { behindEarth, createEntry, ENTRY_HOLD_SECONDS, ENTRY_SECONDS } from "./station-entry";
import { createHouseLiveState, houseItemCard, houseSummary, lanternsInOrder, deviceState, sensorSuspect } from "./house-data";
import { demoHouse } from "./house-demo";
import { createHouseModel, LANTERN_LOOK } from "./house-model";
import { createHandRail, earthQuiet, ease, followRail, gazeHitsBall, handPrecision, pairMotion, sharedStep, wristsLead, wristsTip, type WristLead, palmFacesHead, pickByAngle, stepGain, type AimCandidate, type HandRail, type PairMotion } from "./station-gestures";
import { createEcosystemLiveState } from "../ecosystem-live-state";
import { agedInventory, parseHostInventory, sampleInventory, stackCard, type HostInventory } from "./inventory";
import { ECOSYSTEM_NODES, ecoNode } from "../ecosystem-data";
import { clockTime, archivesCard, armCard, armLoads, containerCard, convoyCard, deliveredCard, dockCard, dockRibbon, createDockLiveState, DOCK_LOOK, liveCard, pileCard } from "./dock-data";
import { demoDock } from "./dock-demo";
import { createDockModel } from "./dock-model";
import { createDockTwin } from "./dock-twin";
import { PLACES, PLACE_SLOTS, placeLabel, placeRow, type Place, type PlaceId } from "./places";
import { createStationTable, type TableModelId } from "./station-table";

const PROFILE = "quality" as const;
const params = new URLSearchParams(window.location.search);
const pollCore = params.get("live") === "core";
/** The same station, served by Core: the only one with the home's data and Nestor. Private to the home. */
const CORE_STATION = "https://agentx.specialblend.icu/station";
const frozenAt = (() => {
  const raw = params.get("at");
  if (!raw) return null;
  const at = Date.parse(raw);
  return Number.isFinite(at) ? at : null;
})();
const now = (): Date => new Date(frozenAt ?? Date.now());

// ---------------------------------------------------------------- renderer and scene
const canvas = document.getElementById("station-canvas") as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
renderer.xr.setFoveation(QUEST_PROFILES[PROFILE].foveation);

const scene = new Scene();
scene.background = new Color("#000104");
// On a screen the camera steps back a little; in the headset the XR pose replaces it.
const camera = new PerspectiveCamera(60, 1, 0.05, 2000);
camera.position.set(0, 0.08, 1.1);
camera.lookAt(0, 1.4, -10);

// Seated: in the "local" space the origin is the head at session start.
const rig = new Group();
rig.name = "Station.Rig";
rig.rotation.order = "YXZ"; // Turned about the vertical first, then tipped about its own left-right axis.
scene.add(rig);
rig.add(camera);

// The Sun keeps one direction in the scene: from the left, a little above the horizon, so the
// Earth shows its terminator and its night side to the observer.
const SUN_DIRECTION = new Vector3(-1, 0.2, 0.06).normalize();
const sunNow = SUN_DIRECTION.clone();
scene.add(new HemisphereLight("#8aa2d8", "#0a0a0c", 0.18));
const sunlight = new DirectionalLight("#fff3e2", 2.6);
sunlight.position.copy(SUN_DIRECTION).multiplyScalar(50);
scene.add(sunlight);

// Eighth headset test: the invented star field (thousands of random points and a Milky Way on an
// arbitrary circle) outshone the real sky, put big fake stars inside real constellations, and read
// as a ball of stars when zoomed far out. The sky is the real one only (sky.ts) until a real Milky
// Way, placed on the galactic plane, replaces the band.
const sun = createSun(SUN_DIRECTION);
scene.add(sun.group);

// Scale (after the first headset test): far enough that the eyes read a planet, not a ball in
// the room. The Earth is 24 m in radius, 126 m away: 22 degrees wide above the lunar horizon (an
// artistic distance; the real one would make it 2 degrees). The Moon keeps its true proportion
// to it (0.273), as a ball under the seat that shows once the observer leaves. The station is a
// 3.4 m model, made to be looked at and reached.
const SKY_SCALE = 7.5;
const EARTH_RADIUS = 3.2 * SKY_SCALE;
// 24 Dec: "the Moon-Earth-station view from the seat is superb; it could be closer to the Earth".
const EARTH_DISTANCE = 100;
/** The closest the eye comes to the Moon's surface (metres). */
const MOON_CLEARANCE = 1.2;
const MOON_RADIUS = EARTH_RADIUS * 0.273;
const STATION_WORLD_SCALE = 2;
// The fleet with its great clock (eighth headset test: one station per machine).
const STATION_SPAN = 3.6 * STATION_WORLD_SCALE;
/** Where cards show around the station: above it and to the viewer's right, in station spans. */
const CARD_ABOVE = 0.42 * STATION_SPAN;
const CARD_RIGHT = 0.45 * STATION_SPAN;
const cardRight = new Vector3();
const cardQuaternion = new Quaternion();
const earth = createEarth({ radius: 3.2, sunDirection: SUN_DIRECTION });
earth.group.scale.setScalar(SKY_SCALE);
earth.group.position.set(0, 2.6, -10).normalize().multiplyScalar(EARTH_DISTANCE); // A little above the horizon.
scene.add(earth.group);
// The lunar complex (fourth headset test): the observer no longer sits on the Moon, whose map is
// too coarse up close, but beside it with the station: the Moon lower left, the station ahead,
// the Earth and the sky behind. The station is ours, parked by the Moon; the real ISS keeps the
// Earth's low orbit to itself.
const MOON_CENTRE = new Vector3(-9, -5, -20);
const STATION_PARKING = new Vector3(-1.5, -1, -11);
const moonBall = createMoonBall(MOON_RADIUS, STATION_TEXTURES.moon, STATION_TEXTURES.moonFallback);
moonBall.mesh.position.copy(MOON_CENTRE);
// The map's centre (the near side, its maria) sits on the sphere's +X: turn it toward the seat.
moonBall.mesh.rotation.y = Math.atan2(MOON_CENTRE.z, -MOON_CENTRE.x);
moonBall.setOpacity(1);
scene.add(moonBall.mesh);
// The other Moon, at its true distance, seen only from far enough back (earth-moon.ts).
const earthMoon = createEarthMoon({ earthCentre: earth.group.position, earthRadius: EARTH_RADIUS, moonMap: STATION_TEXTURES.moon, moonFallback: STATION_TEXTURES.moonFallback });
scene.add(earthMoon.group);
// Never contact the public TLE proxy from Core, including on the six-hour refresh.
const iss = createRealIss(3.2, 0.17, STATION_TEXTURES.iss);
earth.group.add(iss.group);
if (params.get("iss") !== "0") {
  // Every six hours, but every minute until the first answer: a page opened while Core restarted had
  // no ISS and no pass until the next refresh.
  const refreshIss = async (): Promise<void> => {
    const loaded = await iss.load(now().getTime(), pollCore ? "core" : "sbqc");
    window.setTimeout(() => { void refreshIss(); }, loaded || iss.record() ? 6 * 3600_000 : 60_000);
  };
  void refreshIss();
}
// The real sky, turned with the Earth (stars, figures, planets; adapted from ArtX).
const realSky = createRealSky(1500, STATION_TEXTURES.milkyWay);
scene.add(realSky.group);
let subsolar: SubsolarPoint = subsolarPoint(now());
const orientation = new Quaternion();
function orientEarth(): void {
  subsolar = subsolarPoint(now());
  earth.setOrientation(earthOrientation(subsolar, SUN_DIRECTION, undefined, orientation));
  realSky.update(now(), orientation);
  earthMoon.update(now(), orientation);
}
orientEarth();
earth.ready.catch(() => { /* status() reports the failure; the sky stays usable. */ });

// ---------------------------------------------------------------- the station (C3, C4)
// Parked beside the Moon (see MOON_CENTRE). Sixth headset test: flat, the station was always
// seen edge-on and its orbits crossed the wings. It now stands upright like a clock face (the
// satellites are a clock: satellites.ts), facing away from the Earth, so the dive, which looks
// at it with the Earth behind, meets it face on. It no longer turns on itself: the satellites move.
// 23 Dec: seen face on, the Earth and the Moon stood right behind the fleet and hid it. The fleet
// now faces open sky: of the directions the seat still sees its face from (within 40 degrees),
// the one whose background is furthest from both discs (about 33 degrees clear of their edges).
// 24 Dec, in the headset: "the view plunges too much". The clearest sky was 28 degrees up, so the eye
// arrived 50 degrees above its subject. Almost upright, the Earth is still 37 degrees off the centre.
const FLEET_LEAN = (5 * Math.PI) / 180;
const STATION_FACE = clearFacing({
  station: STATION_PARKING,
  seat: new Vector3(),
  bodies: [{ centre: earth.group.position, radius: EARTH_RADIUS }, { centre: MOON_CENTRE, radius: MOON_RADIUS }],
  maxPitch: FLEET_LEAN,
  maxOffSeat: (58 * Math.PI) / 180, // 24 Dec: the Moon in a corner of the station view, not half of it.
}).face;
const orbit = new Group();
orbit.name = "Station.Parking";
orbit.position.copy(STATION_PARKING);
// The model's face ends up on the parking group's −z (see the rotation below): point −z at the eye.
orbit.lookAt(STATION_PARKING.clone().sub(STATION_FACE));
scene.add(orbit);
const station = createStationModel();
station.group.scale.setScalar(STATION_WORLD_SCALE);
station.group.rotation.x = -Math.PI / 2; // The model's face (+y) toward the observer, +z up.
orbit.add(station.group);
const viewStation = params.get("view") === "station";

const live = createEcosystemLiveState(stationLiveCatalog);
const orbits = createOrbitLiveState();
const satellites = createSatellites(station.group);
const screen = createSatelliteScreen();
scene.add(screen.mesh);
let screenHeldBy: XRHandedness | "api" | null = null;
function applyOrbits(): void {
  const view = orbits.view();
  satellites.update(view.satellites, view.status);
}
function setOrbitState(value: unknown): boolean {
  const accepted = orbits.set(value);
  if (accepted) applyOrbits();
  return accepted;
}
let gpuStatus: GpuStatus | null = null;
let gpuReceivedAt: number | null = null;
/** Whether an object and all its parents are visible. */
function shownInWorld(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}
function applyLive(): void {
  const view = live.view();
  for (const id of station.moduleIds) {
    const node = view?.nodes.find((entry) => entry.id === id);
    station.setNodeColour(id, node ? node.colour : null);
  }
}
function applyGpu(): void {
  // A reading older than a minute is not shown as current.
  const fresh = gpuReceivedAt !== null && Date.now() - gpuReceivedAt < 60_000 ? gpuStatus : null;
  for (const [hostId, cards] of Object.entries(STATION_GPUS)) {
    cards.forEach((_, index) => station.setReactor(hostId, index, reactorLook(gpuFor(fresh, hostId, index))));
  }
}
applyLive();
applyGpu();
function setLiveState(value: unknown): boolean {
  const accepted = live.set(value === null ? null : unwrapCoreEnvelope(value));
  if (accepted) applyLive();
  return accepted;
}
function setGpuStatus(value: unknown): boolean {
  if (value === null) { gpuStatus = null; gpuReceivedAt = null; applyGpu(); return true; }
  const parsed = parseGpuStatus(value);
  if (!parsed) return false;
  gpuStatus = parsed;
  gpuReceivedAt = Date.now();
  applyGpu();
  return true;
}
// What runs on each machine (Core's agentx.host-inventory/v1): one pod per stack in its district.
let inventory: HostInventory | null = null;
function setHostInventory(value: unknown): boolean {
  if (value === null) { inventory = null; station.setInventory(null); return true; }
  const parsed = parseHostInventory(value);
  if (!parsed) return false;
  inventory = parsed;
  station.setInventory(parsed);
  applyLive(); // The map's service pods that came back take their live light again.
  return true;
}
/** With no new answer, the last inventory greys by itself; its pods stay where they are. */
function ageInventory(): void {
  if (!inventory) return;
  const aged = agedInventory(inventory, Date.now());
  if (aged === inventory) return;
  inventory = aged;
  station.setInventory(aged);
  applyLive();
}
// When Core serves this page (lot NVR-B2), read its routes on the same origin every ten seconds.
const demo = !pollCore && params.get("demo") === "1";
const POLL_TIMEOUT_MS = 8_000;
let polling = false;
async function pollOnce(): Promise<void> {
  // One round at a time: after a network cut, old requests failing late greyed the new readings.
  if (polling) return;
  polling = true;
  try { await Promise.all(pollRoutes()); } finally { polling = false; }
}
function pollRoutes(): Promise<void>[] {
  const read = async (url: string): Promise<unknown> => {
    const response = await fetch(url, { credentials: "same-origin", headers: { accept: "application/json" }, signal: AbortSignal.timeout(POLL_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
  };
  const route = async (url: string, take: (value: unknown) => unknown, silent: () => void): Promise<void> => {
    let value: unknown;
    try { value = await read(url); } catch { silent(); return; }
    take(value);
  };
  return [
    route("/api/nerve-center/ecosystem/live", setLiveState, () => setLiveState(null)),
    route("/api/nerve-center/inference/gpu-status", setGpuStatus, () => setGpuStatus(null)),
    route("/api/nerve-center/orbits/live", setOrbitState, () => setOrbitState(null)),
    route("/api/nerve-center/inventory/live", setHostInventory, ageInventory),
    // V3D-C3: the dock, from the work cockpit's projection (AgentX V3D-A1). Core answers
    // { state: "unavailable" } when it could not read its own sources: that is silence, not data.
    route("/owner/work/data/dock", (answer) => {
      const silent = !!answer && typeof answer === "object" && (answer as { state?: unknown }).state !== "read";
      setDockState(silent ? null : answer);
    }, () => setDockState(null)),
    // V3D-F1: the house, from the same cockpit. A Core that lacks the route leaves home as a light.
    route("/owner/work/data/house", (answer) => {
      const silent = !!answer && typeof answer === "object" && (answer as { state?: unknown }).state !== "read";
      setHouseState(silent ? null : answer);
    }, () => setHouseState(null)),
  ];
}
// The dock (vues 3D, V3D-C1): Core's Pipeline and Coding Team, moored on UGAlien's side.
const dockLive = createDockLiveState();
const dock = createDockModel();
station.group.add(dock.group);
let dockSeen = "";
function applyDock(): void {
  const view = dockLive.view();
  // Rebuilt only when the reading or its freshness changes: the frame loop never allocates for it.
  const key = `${view.status}|${view.dock?.observedAt ?? ""}`;
  if (key === dockSeen) return;
  dockSeen = key;
  dock.update(view.dock, view.status, Date.now());
  renderTwin();
}
/** Put the eye at the bridge's entrance, looking down its length: behind the machines, so through black. */
const DOCK_VIEW_METRES = 3.1;
function focusDock(): boolean {
  const at = dock.positionOf("dock");
  const mouth = new Vector3(0, 1, 0).transformDirection(station.group.matrixWorld);
  return !!at && approach(at, DOCK_VIEW_METRES, "dock", mouth, true);
}
/** Fly up to one thing of the fleet; from then on the view, and one hand, turn about it. */
function approach(at: Vector3, metres: number, id: string, face?: Vector3, cut = false): boolean {
  // Through black, the eye lands right in front of it, a little above; otherwise it comes from where it is.
  const from = cut && face ? at.clone().addScaledVector(face, metres).add(new Vector3(0, 0.25, 0))
    : nav.focus() === "station" ? rig.position : nav.overviewEye(fleetAim().clone());
  if (!nav.approach(from, at, metres, face, cut)) return false;
  selected = { kind: "station", id };
  pivotOffset.copy(at).sub(fleetAim());
  pivotFocus = "station";
  return true;
}
// The dock's twin (V3D-C2): the same objects as buttons, the keys, the sentence, reduced motion.
const motionQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
let reducedMotion = params.get("motion") === "reduced" || !!motionQuery?.matches;
dock.setReducedMotion(reducedMotion);
function setReducedMotion(on: boolean): boolean {
  reducedMotion = on;
  dock.setReducedMotion(on);
  house.setReducedMotion(on);
  return true;
}
motionQuery?.addEventListener("change", (event) => setReducedMotion(event.matches));
/** A dock object's fiche, from Core's words; on a screen, also as text with its link into Core. */
function dockItemCard(id: string): { card: ScreenCard; reference: string | null } | null {
  const view = dockLive.view();
  const data = view.dock;
  if (id === "dock") return { card: dockCard(data, view.status), reference: null };
  if (!data) return null;
  if (id.startsWith("dock:task:")) {
    const task = data.waiting.find((row) => row.pipelineId === id.slice(10));
    return task ? { card: containerCard(task, data, Date.now(), view.status), reference: task.nextAction.reference } : null;
  }
  if (id.startsWith("dock:convoy:")) {
    const convoy = data.heavyWork?.convoys.find((row) => row.id === id.slice(12));
    return convoy ? { card: convoyCard(convoy, data, view.status), reference: null } : null;
  }
  if (id.startsWith("dock:live:")) {
    const job = data.heavyWork?.live.find((row) => row.id === id.slice(10));
    return job ? { card: liveCard(job, data, view.status), reference: null } : null;
  }
  if (id.startsWith("dock:arm:")) {
    const card = armCard(id, data, view.status, Date.now());
    return card && { card, reference: null };
  }
  if (id === "dock:archives") return { card: archivesCard(data, view.status), reference: null };
  if (id === "dock:delivered") return { card: deliveredCard(data, view.status, Date.now()), reference: null };
  const target = dock.targets().find((entry) => entry.id === id);
  if (!target) return null;
  if (target.kind === "pile") return { card: pileCard(id.slice(10), Number.parseInt(target.name, 10), data, view.status), reference: null };
  const summary = dockCard(data, view.status);
  return { card: { ...summary, title: target.name }, reference: null };
}
function openDockItem(id: string, by: XRHandedness | "api" = "api", cardId = id): boolean {
  const found = dockItemCard(id);
  if (!found || (id !== "dock" && !dock.positionOf(id))) return false;
  leaveDockCard();
  screen.openCard(cardId, found.card);
  screenHeldBy = by;
  twin.showCard(found.card, found.reference);
  dock.setFocus(id === "dock" ? null : id);
  return true;
}
function focusDockItem(id: string | null): boolean {
  dock.setFocus(id);
  // The keyboard walks the dock: the view comes to it the first time.
  if (id && nav.focus() !== "station") focusDock();
  return true;
}
const twin = createDockTwin({
  openDockItem: (id) => (id.startsWith("house") ? openHouseItem(id) : openDockItem(id, "api")),
  focusDockItem: (id) => (id?.startsWith("house") ? nav.focus() === "home" || focusHome() : focusDockItem(id)),
  closeSatellite: () => closeSatellite(),
  back: () => nav.back(),
  orbit: (yaw, pitch) => nav.orbit(yaw, pitch),
  zoom: (factor) => nav.zoom(factor),
  help: () => pressNavButton("help"),
  focusRibbon: () => twin.focusRibbon(),
  setReducedMotion,
}, { reducedMotion });
function renderTwin(): void {
  const view = dockLive.view();
  twin.render(view.dock, view.status, dock.targets(), Date.now());
  refreshTable();
}
// The house on the Earth (V3D-F1): a doll's house floating over home's light, its north to the north.
// It only exists with data (today `?demo=1`), and only shows close by: from afar home stays a light.
const house = createHouseModel();
const houseLive = createHouseLiveState();
const HOUSE_SCALE = 0.2; // Metres in the sky per metre of the plan: the house is about two metres wide.
const HOUSE_NEAR = 16;
const houseRoot = new Group();
const houseUp = earthFixedVector(HOME.latDeg, HOME.lonDeg);
{
  const north = earthFixedVector(90, 0);
  const south = north.clone().addScaledVector(houseUp, -north.dot(houseUp)).normalize().negate();
  houseRoot.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(houseUp, south), houseUp, south));
  houseRoot.position.copy(houseUp).multiplyScalar((EARTH_RADIUS * 1.012 + 0.15) / SKY_SCALE); // Just over the clouds.
  houseRoot.scale.setScalar(HOUSE_SCALE / SKY_SCALE);
}
houseRoot.visible = false;
houseRoot.add(house.group);
earth.globe.add(houseRoot);
house.setReducedMotion(reducedMotion);
let houseSeen = "";
let houseOpen = 0; // 0 folded, 1 open: it rises as the eye comes near.
const HOUSE_RISE_SECONDS = 0.8;
function applyHouse(): void {
  const { house: data, status } = houseLive.view();
  const nowMs = Date.now();
  // Drawn again only when something shown changes, not at every reading: a label is a texture.
  const key = data ? JSON.stringify([status, data.boxes.length, data.rooms, data.mailbox, data.demo, data.devices.map((row) => [row.id, row.label, row.position, deviceState(row, nowMs), sensorSuspect(row)]),
    data.actions && lanternsInOrder(data.actions, nowMs).map((row) => [row.action.id, row.action.title, row.lantern]),
    data.day?.map((event) => [event.startAt, event.endAt, Date.parse(event.endAt) <= nowMs])]) : status;
  if (key !== houseSeen) { houseSeen = key; house.update(data, status, nowMs); }
  twin.renderHouse(data ? houseSummary(data, status, nowMs) : null, house.targets());
}
function setHouseState(value: unknown): boolean {
  const accepted = houseLive.set(value);
  if (accepted) { applyHouse(); refreshTable(); }
  return accepted;
}
/** Down to home; when the house is there, from the south and a little above, so that every room shows. */
function focusHome(): boolean {
  refreshNavTargets();
  if (!navInputs.homeCentre) return false;
  if (!houseLive.view().house) return nav.focusHome(navInputs.homeCentre);
  const turn = houseRoot.getWorldQuaternion(new Quaternion());
  return nav.focusHome(navInputs.homeCentre, { from: new Vector3(0, 0.85, 1).normalize().applyQuaternion(turn), up: new Vector3(0, 1, 0).applyQuaternion(turn), metres: 3.2 });
}
function openHouseItem(id: string, by: XRHandedness | "api" = "api"): boolean {
  const { house: data, status } = houseLive.view();
  const card = houseItemCard(id, data, status, Date.now());
  if (!card || !house.positionOf(id)) return false;
  if (by === "api" && nav.focus() !== "home") focusHome();
  leaveDockCard();
  screen.openCard(id, card);
  screenHeldBy = by;
  twin.showCard(card, null);
  return true;
}
// The table at the lunar seat (V3D-C5): the dock and the station as maquettes, the house and the
// city announced, and the ribbon of action. It stands at the seat, in front of the eyes.
const table = createStationTable();
const TABLE_SETTLE = 0.6; // Seconds at the seat before the table takes the head's heading.
const seatOrigin = new Vector3();
const seatGaze = new Vector3();
let seatedFor = 0;
scene.add(table.group);
function refreshTable(): void {
  const view = dockLive.view();
  const data = view.dock;
  const liveNodes = live.view()?.nodes ?? [];
  const fresh = gpuReceivedAt !== null && Date.now() - gpuReceivedAt < 60_000 ? gpuStatus : null;
  const orbitView = orbits.view();
  table.update({
    dock: { waiting: data ? data.waitingCount : null, armBusy: data?.executors ? armLoads(data).some((load) => load.task) : null, demo: !!data?.demo, stale: view.status === "stale" },
    station: {
      halos: ["ugbrutal", "ugfrank", "ugalien"].map((id) => liveNodes.find((node) => node.id === id)?.colour ?? null),
      reactorsLit: station.reactors().filter((reactor) => gpuFor(fresh, reactor.hostId, reactor.index)).length,
      reactors: station.reactors().length,
      failed: orbitView.status === "available" || orbitView.status === "stale" ? orbitView.satellites.filter((entry) => shownOnClock(entry) && entry.observed && entry.lastResult === "failure").length : null,
      demo,
    },
    house: houseReading(),
    houseUnread: houseLive.view().status === "waiting" ? "lecture en cours" : "Core non lu",
    ribbon: dockRibbon(data, Date.now()),
  });
}
function houseReading(): { words: string; stale: boolean; lanterns: string[] } | null {
  const { house: data, status } = houseLive.view();
  if (!data) return null;
  const lanterns = lanternsInOrder(data.actions ?? [], Date.now());
  const late = lanterns.filter((row) => row.lantern === "late").length;
  const stale = status !== "available";
  const words = data.actions === null ? "actions non lues" : late ? `${late} en retard` : `${data.actions.length} action${data.actions.length > 1 ? "s" : ""}`;
  return { words: `${data.demo ? "Démo · " : ""}${words}${stale ? " · périmé" : ""}`, stale, lanterns: lanterns.slice(0, 3).map((row) => (stale ? "#6d7688" : LANTERN_LOOK[row.lantern].colour)) };
}
/** Dive from the table into a maquette: the dock, the station or the house. */
function diveModel(id: TableModelId): boolean {
  table.lift(null);
  if (screen.shown()) closeSatellite(); // The card of another place does not come along.
  if (id === "dock") return focusDock();
  if (id === "house") return focusHome() && openHouseItem("house");
  if (id === "station") { station.group.getWorldPosition(stationCentre); return nav.dive(stationCentre) && openStationCard("api"); }
  return false;
}
/** The table is there and its maquettes answer: at the seat, and a step away from it. */
function atTable(): boolean { return table.group.visible && (nav.home() || tableShare() > 0.6); }
/** It goes out between half a metre and a metre and a half from the seat. */
function tableShare(): number { return 1 - ease((rig.position.length() - 0.5) / 1); }
function liftModel(id: TableModelId | null): boolean {
  if (!atTable()) return false;
  return table.lift(id);
}
applyDock();
function setDockState(value: unknown): boolean {
  const accepted = dockLive.set(value);
  if (accepted) applyDock();
  return accepted;
}
if (demo) {
  const feed = () => { setOrbitState(demoOrbits(Date.now())); setGpuStatus(demoGpus(Date.now())); setHostInventory(sampleInventory(Date.now())); setDockState(demoDock(Date.now())); setHouseState({ ...demoHouse(houseBorn), observedAt: new Date().toISOString() }); };
  const houseBorn = Date.now(); // Its made-up hours stay put, only the reading is new.
  feed();
  window.setInterval(feed, 10_000);
}
// ---------------------------------------------------------------- real clouds (B3)
type CloudState = { source: "fixed" | "core"; acquiredAt: string | null; stale: boolean; attribution: string | null };
const cloudState: CloudState = { source: "fixed", acquiredAt: null, stale: false, attribution: null };
const cloudLoader = new TextureLoader();
let cloudLoading: string | null = null;
/** Apply a same-origin cloud image with its Core meta. Resolves false if either is refused. */
async function setCloudMap(url: string, meta: unknown): Promise<boolean> {
  const parsed = parseCloudMeta(meta);
  if (!parsed || typeof url !== "string") return false;
  let target: URL;
  try { target = new URL(url, window.location.href); } catch { return false; }
  if (target.origin !== window.location.origin && target.protocol !== "blob:") return false;
  if (cloudLoading === parsed.acquiredAt || (cloudState.source === "core" && cloudState.acquiredAt === parsed.acquiredAt)) {
    cloudState.stale = parsed.stale;
    return true;
  }
  cloudLoading = parsed.acquiredAt;
  try {
    const texture = await cloudLoader.loadAsync(target.href);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    earth.setCloudMap(texture);
    Object.assign(cloudState, { source: "core", acquiredAt: parsed.acquiredAt, stale: parsed.stale, attribution: parsed.attribution });
    return true;
  } catch {
    return false; // The previous map stays: a failed load never replaces a good one.
  } finally {
    cloudLoading = null;
  }
}
async function pollClouds(): Promise<void> {
  try {
    const metaResponse = await fetch("/api/station/clouds/meta", { credentials: "same-origin", headers: { accept: "application/json" } });
    if (!metaResponse.ok) return;
    const meta = parseCloudMeta(await metaResponse.json());
    if (!meta) return;
    if (cloudState.source === "core" && cloudState.acquiredAt === meta.acquiredAt) { cloudState.stale = meta.stale; return; }
    const image = await fetch("/api/station/clouds", { credentials: "same-origin" });
    if (!image.ok) return;
    // The header dates these exact bytes, in case a newer map was published between the two reads.
    const acquiredAt = image.headers.get("x-clouds-acquired-at") ?? meta.acquiredAt;
    const blobUrl = URL.createObjectURL(await image.blob());
    try { await setCloudMap(blobUrl, { ...meta, acquiredAt }); } finally { URL.revokeObjectURL(blobUrl); }
  } catch { /* Core unreachable: keep the map we have, with its date. */ }
}
if (pollCore) {
  void pollClouds();
  window.setInterval(() => { void pollClouds(); }, 600_000);
}
function cloudWords(): string {
  if (cloudState.source !== "core" || !cloudState.acquiredAt) return "image fixe";
  // The same clock as the rest of the panel: home's, not UTC's.
  const at = new Date(cloudState.acquiredAt);
  const words = `${at.getDate()} ${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][at.getMonth()]} ${clockTime(cloudState.acquiredAt)}`;
  return cloudState.stale ? `${words} (périmés)` : words;
}
if (pollCore) {
  void pollOnce();
  window.setInterval(() => { void pollOnce(); }, 10_000);
}

// Pinch feedback: a short expanding ring where the pinch happened. A small fixed pool.
/**
 * A light between the fingers for as long as the station holds their pinch: the headset may draw them
 * apart when they are not, and this says what counts.
 */
const contactLights = (["left", "right"] as const).map((handedness) => {
  const mesh = new Mesh(new SphereGeometry(0.007, 12, 8), new MeshBasicMaterial({ color: "#3ff4ff", transparent: true, opacity: 0.95, depthTest: false }));
  mesh.name = `Station.ContactLight:${handedness}`;
  mesh.renderOrder = 30;
  mesh.visible = false;
  scene.add(mesh);
  return { handedness, mesh };
});
const pulses = Array.from({ length: 4 }, () => {
  const mesh = new Mesh(
    new RingGeometry(0.018, 0.024, 40),
    new MeshBasicMaterial({ color: "#9ff3dc", transparent: true, opacity: 0, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }),
  );
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, age: 1, follow: null as Object3D | null };
});

// ---------------------------------------------------------------- where the observer stands (C6, C7)
const earthCentre = earth.group.position.clone();
// The station is first seen from its sunlit side.
const nav = createNavigator({
  earthCentre,
  earthRadius: EARTH_RADIUS,
  stationYaw: Math.atan2(SUN_DIRECTION.x, SUN_DIRECTION.z),
  stationSpan: STATION_SPAN,
  keepOut: { centre: moonBall.mesh.position, distance: MOON_RADIUS + MOON_CLEARANCE },
  // The ISS is seen from about 3 m: its picture stays sharp instead of filling the view.
  issSpan: 2.4,
  stationFace: STATION_FACE,
});
const stationCentre = new Vector3();
const issCentre = new Vector3();
const homeCentre = new Vector3();
const homeLight = earth.globe.getObjectByName("Station.HomeLight");
/** Where the view orbits around the station: its centre, or a point a grab chose (pivotOffset). */
const pivotOffset = new Vector3();
const navCentre = new Vector3();
const fleetUp = new Vector3();
const STATION_AIM_LIFT = 0.7; // Metres above the fleet's centre, toward the clock's top.
const fleetAimPoint = new Vector3();
/** Where the resting view aims: above the fleet's centre. Grab and pick pivots are offsets from it. */
function fleetAim(): Vector3 {
  station.group.getWorldPosition(fleetAimPoint);
  fleetUp.set(0, 0, 1).transformDirection(station.group.matrixWorld);
  return fleetAimPoint.addScaledVector(fleetUp, STATION_AIM_LIFT);
}
/** What pivotOffset belongs to: it is dropped when the view changes subject. */
let pivotFocus = nav.focus();
const navInputs: { stationCentre: Vector3; issCentre: Vector3 | null; homeCentre: Vector3 | null; offset: Vector3; chairYaw: number; system: ReturnType<typeof earthMoon.view> } = {
  system: earthMoon.view(SUN_DIRECTION),
  stationCentre: navCentre,
  offset: pivotOffset,
  issCentre: null,
  homeCentre: null,
  chairYaw: 0,
};
function refreshNavTargets(): void {
  const issAt = iss.worldPosition();
  navInputs.issCentre = issAt ? issCentre.fromArray(issAt) : null;
  navInputs.homeCentre = houseLive.view().house ? houseRoot.localToWorld(homeCentre.set(0, 0.8, 0)) : homeLight ? homeLight.getWorldPosition(homeCentre) : null;
  navInputs.system = earthMoon.view(SUN_DIRECTION);
}
if (viewStation) { station.group.updateWorldMatrix(true, false); nav.dive(station.group.getWorldPosition(stationCentre)); nav.settle(); }

// The Moon beacon: where the observer sat. Seen from the station, pinch it to come back.
const beacon = new Mesh(
  new RingGeometry(0.16, 0.22, 48),
  new MeshBasicMaterial({ color: "#cfe4ff", transparent: true, opacity: 0.8, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }),
);
beacon.name = "Station.MoonBeacon";
// Sixth test: the beacon stood where the eyes sat, not on the Moon. It now lies on the Moon's
// surface, on the side that faces the seat; pinching it still brings the observer back.
{
  const towardSeat = new Vector3().sub(MOON_CENTRE).normalize();
  beacon.position.copy(MOON_CENTRE).addScaledVector(towardSeat, MOON_RADIUS * 1.01);
  beacon.lookAt(beacon.position.clone().add(towardSeat));
}
scene.add(beacon);

// One veil around the eyes: black for the entry, the edges only while diving.
const veilMaterial = new ShaderMaterial({
  uniforms: { amount: { value: 0 }, centre: { value: 1 } },
  vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "uniform float amount; uniform float centre; varying vec3 vDir;"
    + " void main(){ float edge = smoothstep(0.06, 0.55, 1.0 + vDir.z); float a = amount * mix(centre, 1.0, edge); gl_FragColor = vec4(0.0, 0.0, 0.004, clamp(a, 0.0, 1.0)); }",
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: BackSide,
});
const veil = new Mesh(new SphereGeometry(0.25, 24, 16), veilMaterial);
veil.name = "Station.Veil";
veil.renderOrder = 1000;
veil.frustumCulled = false;
camera.add(veil);

const INTRO_SECONDS = ENTRY_SECONDS;
// Reduced motion: no flight, the seat at once.
const introWanted = params.get("intro") !== "0" && !reducedMotion;
let introElapsed = introWanted ? 0 : INTRO_SECONDS;
// 24 Dec, live test: the entry opened on the station; it now opens on the whole scene, the Earth
// first, and the eye travels to the seat. Any gesture cuts it short (two seconds to the seat).
const entry = createEntry({ earth: earthCentre, earthRadius: EARTH_RADIUS, moon: MOON_CENTRE, station: STATION_PARKING, seat: new Vector3() });
const SUN_FAR = 700;
/** Hidden behind the Earth from the first view: the Sun comes out past its limb, to its real place. */
const SUN_BEHIND_EARTH = behindEarth(entry.vista, earthCentre, SUN_FAR);
function restartIntro(): void {
  if (!introWanted) return;
  introElapsed = 0;
  if (!viewStation) nav.enter(entry);
}
/** The pinch that pressed « Entrer » may still be closing: nothing cuts the first second, in the dark. */
function userTookOver(): void { if (introElapsed > 1) nav.skipEntry(); }
restartIntro();
function applyIntro(seconds: number): number {
  introElapsed = Math.min(INTRO_SECONDS, introElapsed + seconds);
  const t = introElapsed;
  // 0–1.6 s out of black; 0.6–4.8 s the Sun comes out; near the seat the satellites light up.
  const sweep = ease((t - 0.6) / 4.2);
  sunNow.copy(SUN_BEHIND_EARTH).lerp(SUN_DIRECTION, sweep).normalize();
  earth.setSunDirection(sunNow);
  sunlight.position.copy(sunNow).multiplyScalar(50);
  sunlight.intensity = 2.6 * (0.15 + 0.85 * sweep);
  sun.group.position.copy(sunNow).multiplyScalar(SUN_FAR);
  // The jump of a cut entry takes two seconds: what lights up on arrival then lights at once.
  if (!viewStation && !nav.entering()) introElapsed = Math.max(introElapsed, Math.min(INTRO_SECONDS, introElapsed + seconds * 4));
  satellites.setReveal((t - ENTRY_HOLD_SECONDS - 4) / 4);
  return 1 - ease(t / 1.6);
}

// ---------------------------------------------------------------- in-headset panel
const panelCanvas = document.createElement("canvas");
panelCanvas.width = 768;
panelCanvas.height = 336;
const panelTexture = new CanvasTexture(panelCanvas);
panelTexture.colorSpace = SRGBColorSpace;
const panel = new Mesh(
  new PlaneGeometry(0.48, 0.21),
  new MeshBasicMaterial({ map: panelTexture, transparent: true, depthWrite: false }),
);
panel.name = "Station.Panel";
// Fifth headset test: the dashboard sat in the middle of the view. Lower and to the right,
// turned toward the eyes.
// Sixth test: still too central; twice as far to the right, turned to face the eyes.
// Ninth test (21 Dec): out of the first view, within reach. Off to the right (about 70 degrees),
// at chest height, a forearm away, so a fingertip presses its buttons; facing the eyes.
// 23 Dec: "a little too close and a little too low": 8 cm higher and 4 cm further, tilted less.
// 24 Dec: "the place is good; a little higher still, not much": 4 cm more.
// 24 Dec, live test: "it overlaps the console; 15 cm higher", and "easily 20 to 30 degrees more to
// the right": 81 degrees off the table's middle (it was 56), at the same reach.
const PANEL_AT = new Vector3(0.574, -0.07, -0.091);
panel.scale.setScalar(0.8);
let panelYaw = 0;
/** `?panel=1`: the headset's panel on a screen too, before the camera, to look at it and press it. */
const panelOnScreen = params.get("panel") === "1";
/** Beside the table wherever the chair faces: the heading and the head the table turned to (rig frame). */
function placePanel(heading: number, head: Vector3): void {
  panelYaw = heading;
  panel.position.copy(PANEL_AT).applyAxisAngle(panel.up, heading);
  // Square to the line of sight, whatever its height.
  panel.rotation.set(Math.atan2(PANEL_AT.y, Math.hypot(PANEL_AT.x, PANEL_AT.z)), Math.atan2(-panel.position.x, -panel.position.z), 0, "YXZ");
  panel.position.x += head.x;
  panel.position.z += head.z;
  nestor?.face(heading, head);
  nestorBoard?.face(heading, head);
}
/** What Nestor may ask of the view: where the visitor is, a place by its name, a whole spoken order. */
const guide: StationGuide = {
  here: () => { const here = placeHere(); return { here: here ? placeLabel(here) : "vue de départ", places: PLACES.filter(placeThere).map(placeLabel) }; },
  go: (name) => { const place = placeNamed(name); return !!place && follow(place); },
  hear: (words) => { const way = spokenWay(words); return !!way && follow(way); },
};
/** Nestor, only where Core serves this page: his own page is on the same origin (nestor-voice.ts). */
const nestor = pollCore ? createNestor(undefined, guide) : null;
if (nestor) rig.add(nestor.group);
/** What he shows and what he asks, in the headset only (nestor-board.ts). */
const nestorBoard = nestor ? createNestorBoard() : null;
if (nestorBoard) rig.add(nestorBoard.group);
/** The fingertips as they are on this frame. A hand out of sight, pinching or holding the view answers nothing. */
const boardForward = new Vector3();
function tickNestorBoard(seconds: number): void {
  if (!nestor || !nestorBoard) return;
  const tips = xrInput.slots.flatMap((slot) => {
    if (!slot.source) return [];
    const hand = slot.source.handedness;
    const tip = slot.source.hand ? (slot.hand as unknown as { joints?: Record<string, Object3D | undefined> }).joints?.["index-finger-tip"] : slot.grip;
    const seen = !!tip?.visible && (!slot.source.hand || slot.hand.visible) && !holds.has(hand);
    return [{ hand, tip: seen && tip ? tip.getWorldPosition(new Vector3()) : null }];
  });
  const head = renderer.xr.isPresenting && !nav.entering() ? { position: camera.position, forward: boardForward.set(0, 0, -1).applyQuaternion(camera.quaternion) } : null;
  nestorBoard.tick(seconds, nestor.voice(), head, tips);
}
placePanel(0, new Vector3());
rig.add(panel);
/**
 * Which way the chair faces, in the rig: where the head has mostly been looking these last seconds. A
 * glance at the panel, to press it, does not count, or every jump would arrive over there.
 */
let chairYaw = 0;
const CHAIR_SECONDS = 3;
const chairGaze = new Vector3();
const panelWay = new Vector3();
function chairHeading(seconds: number): number {
  if (!renderer.xr.isPresenting) return 0;
  chairGaze.set(0, 0, -1).applyQuaternion(camera.quaternion);
  // Straight up or down gives no heading; a jump under way keeps the one it left with.
  if (nav.moving() || Math.hypot(chairGaze.x, chairGaze.z) < 0.35) return chairYaw;
  panelWay.copy(panel.position).sub(camera.position);
  if (panelShown() && chairGaze.angleTo(panelWay) < 0.6) return chairYaw;
  const turn = Math.atan2(-chairGaze.x, -chairGaze.z) - chairYaw;
  chairYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-seconds / CHAIR_SECONDS));
  return chairYaw;
}
/** The chair has turned since the panel was placed: it comes along during a jump, under the veil. */
function bringPanel(): void {
  if (!renderer.xr.isPresenting || Math.abs(Math.atan2(Math.sin(chairYaw - panelYaw), Math.cos(chairYaw - panelYaw))) < 0.5) return;
  placePanel(chairYaw, panelHead.set(camera.position.x, 0, camera.position.z));
}
const panelHead = new Vector3();

// Navigation buttons under the dashboard (third headset test: "hard to backtrack"), aimed and
// pinched like anything else: back to the previous view, the Moon seat, the station, the Earth.
// 23 Dec: « Poste » and « Station » felt like the same thing: one « Station » button (the seat
// stays the starting view, and « Retour » walks back to it); its place goes to « Aide », the gestures.
type PlaceSlot = `place:${number}`;
type NavButton = { id: "back" | "station" | "earth" | "house" | "help" | "nestor" | "hermes" | "upright" | PlaceSlot; label: string; mesh: Mesh; material: MeshBasicMaterial; enabled: boolean; glow: MeshBasicMaterial; pressedUntil: number; near: number; paint(label: string, role?: Place["role"]): void };
// 24 Dec: "no feedback at all when we touch or come near" (the halo behind the buttons did not show).
// Now a lit frame drawn over the button (never hidden by the panel), the button swelling toward
// the finger, and a ring under the fingertip on the panel that tightens as the finger comes in.
const frameShape = new Shape();
frameShape.moveTo(-0.053, -0.026).lineTo(0.053, -0.026).lineTo(0.053, 0.026).lineTo(-0.053, 0.026).lineTo(-0.053, -0.026);
const frameHole = new Path();
frameHole.moveTo(-0.046, -0.019).lineTo(-0.046, 0.019).lineTo(0.046, 0.019).lineTo(0.046, -0.019).lineTo(-0.046, -0.019);
frameShape.holes.push(frameHole);
const glowGeometry = new ShapeGeometry(frameShape);
// 1 January 2027: a second row under them, the places: what is above, where the eye is, what is inside.
/** The fixed buttons, over the row of places. */
const FIXED_BUTTONS = 5;
const navButtons: NavButton[] = ([
  ["back", "← Retour"], ["station", "Station"], ["earth", "Terre"], ["house", "Maison"], ["help", "Aide"],
  ...Array.from({ length: PLACE_SLOTS }, (_, slot): [PlaceSlot, string] => [`place:${slot}`, ""]),
  // Under them, alone: it opens the microphone, and no finger on its way elsewhere should meet it.
  ...(nestor ? [["nestor", "Nestor"], ["hermes", "Vers Hermes"]] : []),
  ["upright", "Redresser"],
] as [NavButton["id"], string][]).map(([id, label], index) => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 104;
  const context = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  let painted = "";
  const paint = (words: string, role?: Place["role"]) => {
    const key = `${role ?? ""}|${words}`;
    if (!context || key === painted) return;
    painted = key;
    context.clearRect(0, 0, 256, 104);
    // Here: lit. Above: squarer, as a step of the path. Inside: as the buttons.
    context.fillStyle = role === "here" ? "rgba(46, 108, 176, 0.96)" : role === "above" ? "rgba(32, 40, 62, 0.92)" : "rgba(14, 26, 54, 0.92)";
    context.beginPath();
    context.roundRect(4, 4, 248, 96, role === "above" ? 12 : 40);
    context.fill();
    context.strokeStyle = "rgba(127, 166, 255, 0.8)";
    context.lineWidth = 4;
    context.stroke();
    context.fillStyle = "#eef3ff";
    context.font = "600 40px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(role === "above" ? `↑ ${words}` : words, 128, 54, 226);
    texture.needsUpdate = true;
  };
  paint(label);
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
  const mesh = new Mesh(new PlaneGeometry(0.088, 0.036), material);
  mesh.name = `Station.NavButton:${id}`;
  const ofPlaces = index >= FIXED_BUTTONS;
  const under = id === "nestor" ? 0 : id === "hermes" ? 2 : id === "upright" ? 5 : null;
  if (under !== null) mesh.position.set(-0.235 + under * 0.094, -0.24, 0.002);
  else mesh.position.set(-0.235 + (ofPlaces ? index - FIXED_BUTTONS : index) * 0.094, ofPlaces ? -0.186 : -0.14, 0.002);
  panel.add(mesh);
  // 23 Dec: "a feedback when the finger reaches the button": a halo behind it that brightens as the
  // fingertip comes near, and turns green when it presses.
  const glow = new MeshBasicMaterial({ color: "#7fe3ff", transparent: true, opacity: 0, depthWrite: false, depthTest: false });
  const halo = new Mesh(glowGeometry, glow);
  halo.name = `Station.NavButtonGlow:${id}`;
  halo.position.set(mesh.position.x, mesh.position.y, 0.004);
  halo.renderOrder = 20;
  panel.add(halo);
  return { id, label, mesh, material, enabled: true, glow, pressedUntil: 0, near: 0, paint };
});
// The fingertip's ring on the panel: shown within 10 cm of the panel's face, over it.
const fingerRingMaterial = new MeshBasicMaterial({ color: "#7fe3ff", transparent: true, opacity: 0, depthWrite: false, depthTest: false, side: DoubleSide });
const fingerRings = (["left", "right"] as const).map((side) => {
  const ring = new Mesh(new RingGeometry(0.008, 0.011, 32), fingerRingMaterial.clone());
  ring.name = `Station.FingerRing:${side}`;
  ring.renderOrder = 21;
  ring.visible = false;
  panel.add(ring);
  return { side, ring };
});
const panelLocal = new Vector3();
// A fingertip (or a controller's tip) pressing a button: it must come from in front of the button
// and cross its face, then lift off before the button can be pressed again.
const touchTip = new Vector3();
const touchLocal = new Vector3();
const touchArmed = new Map<string, boolean>();
const NAV_BUTTON_SIZE = { width: 0.088, height: 0.036 };
function pokeNavButtons(): void {
  const proximity = new Map<NavButton, number>();
  const nowMs = performance.now();
  const showGlows = () => {
    for (const button of navButtons) {
      const pressed = nowMs < button.pressedUntil;
      const near = button.enabled ? (proximity.get(button) ?? 0) : 0;
      button.near += (near - button.near) * 0.35;
      button.glow.color.set(pressed ? "#6dffa8" : "#7fe3ff");
      button.glow.opacity = pressed ? 1 : button.near;
      // The button swells toward the finger (up to 12 %), and takes the frame's tint.
      if (!pressed) button.mesh.scale.setScalar(1 + 0.12 * button.near);
      button.material.color.setRGB(1 - 0.35 * button.near, 1 - 0.08 * button.near, 1);
    }
  };
  for (const { ring } of fingerRings) ring.visible = false;
  if (!panelShown()) { showGlows(); return; }
  for (const slot of xrInput.slots) {
    if (!slot.source) continue;
    const handedness = slot.source.handedness;
    const tip = slot.source.hand ? (slot.hand as unknown as { joints?: Record<string, Object3D | undefined> }).joints?.["index-finger-tip"] : slot.grip;
    if (!tip || !tip.visible) continue;
    tip.getWorldPosition(touchTip);
    // The fingertip's ring, on the panel under the finger (panel units: the panel is scaled 0.8).
    const fingerRing = fingerRings.find((entry) => entry.side === handedness)?.ring;
    if (fingerRing) {
      panelLocal.copy(touchTip);
      panel.worldToLocal(panelLocal);
      const overPanel = Math.abs(panelLocal.x) < 0.3 && panelLocal.y > -0.28 && panelLocal.y < 0.12;
      if (overPanel && panelLocal.z < 0.12 && panelLocal.z > -0.03) {
        const closeness = 1 - Math.min(1, Math.max(0, panelLocal.z) / 0.12);
        fingerRing.visible = true;
        fingerRing.position.set(panelLocal.x, panelLocal.y, 0.005);
        fingerRing.scale.setScalar(1.8 - 1.1 * closeness);
        (fingerRing.material as MeshBasicMaterial).opacity = 0.35 + 0.6 * closeness;
      }
    }
    let touching: NavButton | null = null;
    let near = false;
    for (const button of navButtons) {
      touchLocal.copy(touchTip);
      button.mesh.worldToLocal(touchLocal);
      // worldToLocal undoes the panel's scale, so compare in the button's own units.
      const inside = Math.abs(touchLocal.x) < NAV_BUTTON_SIZE.width / 2 && Math.abs(touchLocal.y) < NAV_BUTTON_SIZE.height / 2;
      if (inside && touchLocal.z < 0.05) near = true;
      // Within 8 cm in front of the face, over the button (a little margin): the halo comes up.
      const over = Math.abs(touchLocal.x) < NAV_BUTTON_SIZE.width * 0.6 && Math.abs(touchLocal.y) < NAV_BUTTON_SIZE.height * 0.7;
      if (over && touchLocal.z < 0.08 && touchLocal.z > -0.03) {
        proximity.set(button, Math.max(proximity.get(button) ?? 0, 0.3 + 0.7 * (1 - Math.max(0, touchLocal.z) / 0.08)));
      }
      if (inside && touchLocal.z < 0.004 && touchLocal.z > -0.03) touching = button;
    }
    const key = handedness;
    // A hand that holds the universe may sweep over the panel: it presses nothing, and must move clear first.
    if (holds.has(handedness)) { touchArmed.set(key, false); continue; }
    if (touching && touching.enabled && touchArmed.get(key) !== false) {
      touchArmed.set(key, false);
      touching.mesh.scale.setScalar(0.88);
      touching.pressedUntil = nowMs + 350;
      pressNavButton(touching.id);
      refreshNavButtons();
    } else if (!near) {
      touchArmed.set(key, true);
    }
  }
  showGlows();
}
/** The whole Earth is framed: its button then goes on to the Earth and the Moon together. */
function atEarth(): boolean { return nav.focus() === "earth" && !nav.home() && !nav.looking(); }
/** Where the eye is among the places; null at the seat. */
function placeHere(): PlaceId | null {
  const focus = nav.focus();
  if (nav.home()) return null;
  if (focus !== "station" || nav.overview()) return focus;
  const id = selected?.kind === "station" ? selected.id ?? "" : "";
  if (id.startsWith("dock")) return "dock";
  const host = id.startsWith("module:") ? id.slice(7) : "";
  return host === "ugbrutal" || host === "ugfrank" || host === "ugalien" ? host : "station";
}
function goToPlace(id: PlaceId): boolean {
  if (id === "system") return focusEarthMoon();
  if (id === "earth") return showEarth();
  if (id === "home") return focusHome();
  if (id === "station") return pressNavButton("station");
  if (id === "dock") return focusDock();
  if (id === "iss") { refreshNavTargets(); return !!navInputs.issCentre && nav.focusIss(rig.position, navInputs.issCentre) && openIssCard("api"); }
  return approachMachine(id);
}
/** A place from anywhere: a button offers only what is near, words name all of them. */
function goAnywhere(id: PlaceId): boolean {
  const anchor = nav.focus() === "station" ? null : station.anchorOf(id);
  if (!anchor || STATION_GPUS[id] === undefined) return goToPlace(id);
  const face = new Vector3(0, 1, 0).transformDirection(anchor.matrixWorld);
  return approach(anchor.getWorldPosition(new Vector3()), 0.8 * anchor.getWorldScale(new Vector3()).x, `module:${id}`, face, true);
}
/** An order given by voice: known is enough to have been heard, even when the eye is there already. */
function follow(way: SpokenWay): boolean {
  if (way !== "back" && way !== "upright" && !placeThere(way)) return false;
  if (way === "back") nestor?.note(nav.back() ? "Vue précédente" : "Pas de vue avant celle-ci");
  else if (way === "upright") { straighten(); nestor?.note("Vue droite"); }
  else nestor?.note(goAnywhere(way) || placeHere() === way ? placeLabel(way) : `${placeLabel(way)} : pas tout de suite`);
  refreshNavButtons();
  return true;
}
let places: Place[] = [];
const placeThere = (id: PlaceId) => id !== "iss" || !!navInputs.issCentre;
function refreshNavButtons(): void {
  places = placeRow(placeHere(), placeThere);
  for (const button of navButtons) {
    if (button.id.startsWith("place:")) {
      const place = places[Number(button.id.slice(6))];
      button.mesh.visible = !!place;
      // Where the eye already is: a press frames it again once the view has wandered.
      button.enabled = !!place && (place.role !== "here" || nav.looking() || (place.id === "station" && !nav.overview()));
      button.label = place?.label ?? "";
      if (place) button.paint(place.label, place.role);
      button.material.opacity = 1;
      continue;
    }
    if (button.id === "nestor") {
      const open = !["off", "failed"].includes(nestor?.view().mood ?? "off");
      button.paint(open ? "Pause Nestor" : "Nestor", open ? "here" : undefined);
      continue;
    }
    if (button.id === "hermes") {
      button.enabled = button.mesh.visible = nestor?.canUseHermes() === true; // There only while he speaks with another engine.
      continue;
    }
    if (button.id === "upright") {
      button.enabled = button.mesh.visible = Math.abs(nav.lean()) > 0.03; // There only while the view leans.
      continue;
    }
    button.enabled = button.id === "help" ? true : button.id === "back" ? nav.canGoBack()
      : button.id === "station" ? !nav.overview() : button.id === "house" ? nav.focus() !== "home" : true;
    // Already at the Earth, its button goes on to the Earth and the Moon together.
    if (button.id === "earth") button.paint(atEarth() ? "Terre–Lune" : "Terre");
    button.material.opacity = button.enabled ? 1 : 0.3;
  }
}
function pressNavButton(id: NavButton["id"] | "home"): boolean {
  station.group.getWorldPosition(stationCentre);
  if (id.startsWith("place:")) {
    const place = places[Number(id.slice(6))];
    return !!place && goToPlace(place.id);
  }
  if (id === "back") return nav.back();
  if (id === "home") return nav.surface(); // The seat: keyboard and controller keys keep it.
  if (id === "station") return nav.dive(stationCentre);
  // 1 January 2027: "my house, my house… where am I?": straight to it, from anywhere.
  if (id === "house") return focusHome();
  if (id === "nestor") { nestor?.toggle(); return !!nestor; }
  if (id === "hermes") return nestor?.useHermes() === true;
  if (id === "upright") return straighten();
  if (id === "help") {
    if (screen.shown() === "help") closeSatellite(); else openHelp("api");
    return true;
  }
  return atEarth() ? focusEarthMoon() : showEarth();
}
/** The whole Earth, home's side toward the observer ("I am not on the right side of the Earth"). */
function showEarth(): boolean {
  refreshNavTargets();
  return nav.focusEarth(rig.position, navInputs.homeCentre);
}
/** Back off until the Earth and the Moon are both in view, at their true distance. */
function focusEarthMoon(): boolean {
  refreshNavTargets();
  return nav.focusSystem();
}

// ---------------------------------------------------------------- state
const meter = new FrameMeter(1000);
let pinches = 0;
let lastPinchHand: XRHandedness | null = null;
let hands = 0;
let controllers = 0;
let requestedHz: number | null = null;
let activeHz: number | null = null;
let rateNote: string | null = null;
const anchorPoint = new Vector3();

// 24 Dec headset test: the pinch still let go while the fingers stayed together. The station keeps a
// pinch until the fingertips have really parted (1.5 cm more than at their closest, for a tenth of
// a second), and through 0.4 s without tracking.
// 1 January 2027: "at some camera angles I see my two fingers come apart when they have not". It now
// takes 2 cm for a quarter of a second, and 0.6 s without tracking; meanwhile the view stands still
// (applyHolds), so a hand that really lets go drags nothing along.
const xrInput = new VrInputRig(renderer, onXrAction, undefined, { pinchHold: { openMetres: 0.02, openSeconds: 0.25, lostSeconds: 0.6 } });
rig.add(xrInput.group);

// A held pinch: what it grabbed, and where the hand was (in the tracking space of the rig).
type Chosen = { kind: FlightSubject; id?: string } | null;
type Hold = {
  mode: "turn" | "satellite" | "module" | "station" | "beacon" | "earth" | "iss" | "home" | "button" | "dock" | "table" | "house";
  /** `smooth` follows the hand through a short low-pass filter: tracked fingers jitter by millimetres. */
  anchor: Object3D; start: Vector3; last: Vector3; smooth: Vector3; at: number; target?: string;
  /** The wrist behind the fingers, through the same filter, and where it was on the last frame. */
  wrist?: { at: Vector3; turn: Quaternion; lastAt: Vector3; lastTurn: Quaternion };
  /** What started it: a pinch (or a controller's trigger), or a controller's grip grabbing the world. */
  kind?: "pinch" | "grip";
  /** Set once a hand alone has started to move the observer. */
  begun?: boolean;
  /** The one direction it moves the observer along, and how far, alone. */
  rail?: HandRail;
  gain?: { side: number; pull: number };
  /** How long the palm has faced the eyes without a break, in seconds (see applyHolds). */
  palmFacing?: number;
  /** Set once the hand has travelled: a moving pinch is navigation, never the system menu. */
  travelled?: boolean;
  /** When a hand's pinch was released (performance.now()); the hold lingers RELEASE_GRACE_MS. */
  releasedAt?: number;
  /** It was part of a two-hand gesture: its release is never a tap. */
  paired?: boolean;
  /** What was chosen before this pinch landed on something: given back if it becomes a two-hand gesture. */
  before?: Chosen;
  /** Where the hand was on the last frame, and how far the filter was behind it. */
  seen?: Vector3;
  /** Where the thing it started on was (world), if any: a drag from it orbits and pulls toward it. */
  point?: Vector3;
};
/**
 * Both hands: each part of the gesture starts once clearly meant (its travel passes the threshold),
 * so holding still moves nothing and a zoom does not also turn; then the parts combine.
 */
const TWO_HAND_START = { spread: 0.06, pull: 0.02, twist: 0.08, rise: 0.02, side: 0.025, roll: 0.14, grips: 0.12 };
type TwoHandPart = keyof typeof TWO_HAND_START;
let twoHands: Record<TwoHandPart, { travel: number; on: boolean }> | null = null;
const holds = new Map<XRHandedness, Hold>();
const rayOrigin = new Vector3();
const rayDirection = new Vector3();
const rayQuaternion = new Quaternion();
const TAP_SECONDS = 0.75; // The quarter of a second a pinch takes to end is part of it.
/** How long a still pinching hand must show its palm to the eyes before it counts as the system gesture. */
const SYSTEM_GESTURE_SECONDS = 0.25;
/** How long a dragging hand's released pinch waits for the pinch to come back. */
const RELEASE_GRACE_MS = 350;
const TAP_METRES = 0.05;
const EMPTY_TAP_METRES = 0.02;
/** Faster than a hand goes (metres a second): the headset lost it and found it again elsewhere. */
const HAND_LEAP = 4;

/** How close the fingers must be to a maquette's middle, or to a card of the ribbon, to take it (metres). */
const TABLE_TOUCH = { model: 0.17, ribbon: 0.06 };
/**
 * What the fingers are on, on the table. 1 January 2027: "everything takes me to the station, even if I
 * pull the house; if I try to pinch the house, nothing happens". A hand over a maquette points past it,
 * and the ray took what lies behind, often the station. What is under the fingers comes first.
 */
function atFingers(fingers: Vector3): AimResult | null {
  if (!atTable()) return null;
  let best: AimResult | null = null;
  let least = 1;
  for (const target of table.targets()) {
    const share = target.position.distanceTo(fingers) / TABLE_TOUCH[target.kind];
    if (share < least) { least = share; best = { mode: "table", target: target.id, position: target.position, size: target.size, name: target.name }; }
  }
  return best;
}
type AimResult = { mode: Hold["mode"]; target?: string; position?: Vector3; size?: number; name?: string };

/**
 * What a ray would pick. Small things first (satellites and modules while orbiting the station,
 * the station, the Moon beacon), with generous cones so a near miss lands; then the Earth's
 * disc. Nothing: the pinch orbits. The result carries where and how big the target is, for the
 * highlight that follows the pointing ray.
 */
function aimAt(origin: Vector3, direction: Vector3, fingers: Vector3 | null = null): AimResult {
  if (nav.moving()) return { mode: "turn" };
  if (nestorBoard?.blocks(origin, direction)) return { mode: "button" }; // Nothing behind a request is taken through it.
  const near = fingers && atFingers(fingers);
  if (near) return near;
  station.group.getWorldPosition(stationCentre);
  const small: (AimResult & { candidate: AimCandidate })[] = [];
  if (panelShown()) {
    for (const button of navButtons) {
      if (!button.enabled) continue;
      const position = button.mesh.getWorldPosition(new Vector3());
      small.push({ mode: "button", target: button.id, position, size: 0.06, name: button.label, candidate: { position, maxAngle: 0.07 } });
    }
  }
  const pictured = nestorBoard?.picture();
  if (pictured) small.push({ mode: "button", target: "picture", position: pictured.position, size: 0.2, name: "Fermer l'image", candidate: { position: pictured.position, maxAngle: 0.2 } });
  const stationScale = STATION_WORLD_SCALE;
  if (nav.focus() === "station") {
    for (const entry of satellites.targets()) {
      // Eighth headset test: the name says how often the job runs, since one ring holds a band.
      const name = `${entry.satellite.name} · ${cadenceShort(entry.satellite.cadenceSeconds)}`;
      small.push({ mode: "satellite", target: entry.id, position: entry.position, size: 0.06 * stationScale, name, candidate: { position: entry.position, maxAngle: 0.08 } });
    }
    for (const id of station.moduleIds) {
      const anchor = station.anchorOf(id);
      // A service pod is only a target while its district is open (the eye close to its machine).
      if (!anchor || !shownInWorld(anchor)) continue;
      const position = anchor.getWorldPosition(new Vector3());
      const host = STATION_GPUS[id] !== undefined;
      small.push({ mode: "module", target: id, position, size: (host ? 0.2 : 0.06) * stationScale, name: ecoNode(id)?.name ?? id, candidate: { position, maxAngle: host ? 0.12 : 0.07 } });
    }
    // The dock (V3D-C4): from afar it is one target, its sign; from the overview on, each object.
    const glance = dock.level() === "glance";
    for (const target of dock.targets()) {
      if (glance !== (target.kind === "dock")) continue;
      const maxAngle = target.kind === "dock" ? 0.12 : target.kind === "task" ? 0.045 : 0.06;
      // 24 December, live test: pinching the words « MCP Inbox » flew to the Earth behind them. The
      // words over an object now answer for it, like its body.
      for (const grip of target.grips) small.push({ mode: "dock", target: target.id, position: target.position, size: target.size, name: target.name, candidate: { position: grip, maxAngle } });
    }
  } else {
    small.push({ mode: "station", position: stationCentre.clone(), size: STATION_SPAN * 0.6, name: "La station", candidate: { position: stationCentre, maxAngle: 0.14 } });
  }
  refreshNavTargets();
  if (navInputs.issCentre && nav.focus() !== "iss") {
    const position = navInputs.issCentre.clone();
    small.push({ mode: "iss", position, size: 1.1, name: "ISS · en direct", candidate: { position, maxAngle: 0.1 } });
  }
  if (navInputs.homeCentre && nav.focus() !== "home" && nav.focus() !== "station") {
    const position = navInputs.homeCentre.clone();
    small.push({ mode: "home", position, size: 0.6, name: "Maison · Québec", candidate: { position, maxAngle: 0.06 } });
  }
  if (houseRoot.visible && houseOpen > 0.9) {
    for (const target of house.targets()) {
      small.push({ mode: "house", target: target.id, position: target.position, size: target.size * HOUSE_SCALE, name: target.hint ?? target.name, candidate: { position: target.position, maxAngle: target.kind === "house" || target.kind === "day" ? 0.07 : 0.05 } });
    }
  }
  if (atTable()) {
    for (const target of table.targets()) {
      small.push({ mode: "table", target: target.id, position: target.position, size: target.size, name: target.name, candidate: { position: target.position, maxAngle: target.kind === "model" ? 0.12 : 0.05 } });
    }
  }
  if (!nav.home()) {
    const position = beacon.getWorldPosition(new Vector3());
    // It marks the observation seat beside the Moon, not the Moon itself (fifth headset test).
    small.push({ mode: "beacon", position, size: 0.3 * beacon.scale.x, name: "Retour au poste", candidate: { position, maxAngle: 0.12 } });
  }
  // Eighth headset test: pointing at the Earth picked the ISS on its far side. Anything the Earth
  // hides from this ray (beyond where the ray meets the globe) cannot be picked through it.
  const toCentre = earthCentre.clone().sub(origin);
  const along = toCentre.dot(direction);
  const miss = toCentre.lengthSq() - along * along;
  const hit = miss < EARTH_RADIUS * EARTH_RADIUS ? along - Math.sqrt(EARTH_RADIUS * EARTH_RADIUS - miss) : Number.POSITIVE_INFINITY;
  // Nor through the dock: a near miss on a pile is not a wish to leave for the Earth or the ISS.
  const behindDock = nav.focus() === "station" && dock.blocks(origin, direction);
  const visible = small.filter((entry) => !(behindDock && (entry.mode === "iss" || entry.mode === "beacon"))
    && !(hit > 0 && origin.distanceTo(entry.candidate.position) > hit + EARTH_RADIUS * 0.02));
  const index = pickByAngle(origin, direction, visible.map((entry) => entry.candidate));
  if (index >= 0) {
    const { candidate: _candidate, ...picked } = visible[index];
    return picked;
  }
  // Sixth test: from the seat the Earth could not be pinched (it was already the focus). Eighth:
  // close to it, it showed no highlight and a pinch did nothing; it is always a target now (a
  // pinch while it is the focus frames it again).
  if (!behindDock) {
    const distance = Math.max(EARTH_RADIUS * 1.01, origin.distanceTo(earthCentre));
    if (pickByAngle(origin, direction, [{ position: earthCentre, maxAngle: Math.asin(EARTH_RADIUS / distance) }]) === 0) {
      return { mode: "earth", name: "La Terre", position: earthCentre.clone(), size: EARTH_RADIUS * 1.06 };
    }
  }
  return { mode: "turn" };
}

// ---------------------------------------------------------------- what the ray points at
// One ring and one name per hand, on whatever its pointing ray would pick right now, so a pinch
// is never a guess.
function nameTag(): { sprite: Sprite; canvas: HTMLCanvasElement; texture: CanvasTexture; text: string } {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  sprite.renderOrder = 30;
  sprite.center.set(0.5, 0);
  return { sprite, canvas, texture, text: "" };
}
const highlightGeometry = new RingGeometry(0.86, 1, 64);
const highlights = (["left", "right"] as const).map((handedness, index) => {
  const material = new MeshBasicMaterial({ color: index ? "#bfa9ff" : "#6df3ce", transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: DoubleSide, blending: AdditiveBlending });
  const ring = new Mesh(highlightGeometry, material);
  ring.renderOrder = 29;
  ring.visible = false;
  const tag = nameTag();
  tag.sprite.visible = false;
  scene.add(ring, tag.sprite);
  return { handedness, ring, material, tag, target: null as string | null };
});
const highlightOrigin = new Vector3();
const highlightDirection = new Vector3();
const highlightQuaternion = new Quaternion();
const highlightEye = new Vector3();
function paintTag(tag: ReturnType<typeof nameTag>, text: string, colour: string): void {
  if (tag.text === text) return;
  tag.text = text;
  const context = tag.canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, tag.canvas.width, tag.canvas.height);
  // Seventh headset test: names were cut at 26 characters ("Archivage des reçus de la…").
  // The whole name now shows: the type shrinks to fit, and a long name breaks onto two lines.
  const room = tag.canvas.width - 48;
  let size = 44;
  context.font = `600 ${size}px Inter, system-ui, sans-serif`;
  while (size > 32 && context.measureText(text).width > room) {
    size -= 2;
    context.font = `600 ${size}px Inter, system-ui, sans-serif`;
  }
  let lines = [text];
  if (context.measureText(text).width > room) {
    size = 34;
    context.font = `600 ${size}px Inter, system-ui, sans-serif`;
    const words = text.split(" ");
    let best = 1;
    let bestGap = Number.POSITIVE_INFINITY;
    for (let cut = 1; cut < words.length; cut += 1) {
      const gap = Math.abs(context.measureText(words.slice(0, cut).join(" ")).width - context.measureText(words.slice(cut).join(" ")).width);
      if (gap < bestGap) { bestGap = gap; best = cut; }
    }
    lines = words.length > 1 ? [words.slice(0, best).join(" "), words.slice(best).join(" ")] : [text];
  }
  const width = Math.min(tag.canvas.width - 8, Math.max(...lines.map((line) => context.measureText(line).width)) + 40);
  const height = lines.length === 1 ? 72 : 84;
  context.fillStyle = "rgba(6, 12, 26, 0.8)";
  context.beginPath();
  context.roundRect((tag.canvas.width - width) / 2, (tag.canvas.height - height) / 2, width, height, 30);
  context.fill();
  context.fillStyle = colour;
  context.textAlign = "center";
  context.textBaseline = "middle";
  if (lines.length === 1) context.fillText(text, tag.canvas.width / 2, 49, room);
  else lines.forEach((line, index) => context.fillText(line, tag.canvas.width / 2, 30 + index * 36, room));
  tag.texture.needsUpdate = true;
}
/**
 * What is chosen wears four thin corners: one hand turns round it. 1 January 2027: nothing said whether
 * one hand was about to turn round something or to move the observer. Bright as it is chosen and while
 * a hand turns it, then faint ("once something is selected, it must not spoil the view").
 */
const chosenSign = (() => {
  const geometry = new BufferGeometry();
  const corners = 4, steps = 8;
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(corners * steps * 18), 3));
  let drawn = 0;
  /** As thin in the eye round the whole fleet as round a pod: `thickness` is a share of the radius. */
  const draw = (thickness: number) => {
    if (Math.abs(thickness - drawn) < drawn * 0.1) return;
    drawn = thickness;
    const position = geometry.attributes.position;
    let index = 0;
    const at = (angle: number, radius: number) => { position.setXYZ(index, Math.cos(angle) * radius, Math.sin(angle) * radius, 0); index += 1; };
    for (let corner = 0; corner < corners; corner += 1) {
      const middle = Math.PI / 4 + (corner * Math.PI) / 2;
      for (let step = 0; step < steps; step += 1) {
        const a = middle + (step / steps - 0.5) * 0.5, b = a + 0.5 / steps, inner = 1 - thickness;
        at(a, inner); at(a, 1); at(b, 1); at(a, inner); at(b, 1); at(b, inner);
      }
    }
    position.needsUpdate = true;
  };
  draw(0.03);
  const material = new MeshBasicMaterial({ color: "#eaf4ff", transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: DoubleSide });
  const mesh = new Mesh(geometry, material);
  mesh.name = "Station.Chosen";
  mesh.renderOrder = 28;
  mesh.visible = false;
  scene.add(mesh);
  mesh.frustumCulled = false;
  return { mesh, material, draw, key: "", at: 0 };
})();
const CHOSEN_BRIGHT_SECONDS = 2.5;
/** How far what is chosen reaches from its centre, in metres. */
function chosenReach(chosen: NonNullable<Chosen>): number {
  const { kind, id } = chosen;
  if (kind === "earth") {
    // Seen from close by, a globe's limb stands wider than its own radius.
    const away = Math.max(EARTH_RADIUS * 1.02, highlightEye.distanceTo(earthCentre));
    return Math.min(EARTH_RADIUS * 2, (1.03 * EARTH_RADIUS * away) / Math.sqrt(away * away - EARTH_RADIUS * EARTH_RADIUS));
  }
  if (kind === "iss") return 1.1;
  if (kind === "home") return houseRoot.visible ? 1.75 : 0.6;
  if (!id) return STATION_SPAN * 0.4;
  if (id.startsWith("module:")) return (STATION_GPUS[id.slice(7)] !== undefined ? 0.45 : 0.1) * STATION_WORLD_SCALE;
  if (id === "dock") return 1.2;
  return id.startsWith("dock:") ? (dock.targets().find((target) => target.id === id)?.size ?? 0.2) * 1.4 : 0.1 * STATION_WORLD_SCALE;
}
function updateChosenSign(): void {
  const point = nav.moving() ? null : selectedPoint();
  const { mesh, material } = chosenSign;
  mesh.visible = !!point && !!selected && screen.shown() !== "help"; // Nothing over the page being read.
  if (!point || !selected) { chosenSign.key = ""; return; }
  const key = `${selected.kind}:${selected.id ?? ""}`;
  if (key !== chosenSign.key) { chosenSign.key = key; chosenSign.at = elapsed; }
  const bright = 1 - ease((elapsed - chosenSign.at - CHOSEN_BRIGHT_SECONDS) / 1);
  material.opacity = 0.22 + 0.68 * bright;
  mesh.position.copy(point);
  mesh.quaternion.copy(camera.getWorldQuaternion(highlightQuaternion));
  const away = point.distanceTo(highlightEye);
  const radius = Math.max(chosenReach(selected), away * 0.03);
  mesh.scale.setScalar(radius);
  chosenSign.draw(Math.min(0.08, (away * 0.0035) / radius));
}
const traced = new Set<string>();
function updateHighlights(): void {
  camera.getWorldPosition(highlightEye);
  traced.clear();
  const card = screen.shown();
  if (card) traced.add(card);
  for (const highlight of highlights) {
    const slot = xrInput.slots.find((entry) => entry.source?.handedness === highlight.handedness);
    let aim: AimResult = { mode: "turn" };
    if (renderer.xr.isPresenting && slot?.source && !systemGesture(slot.source)) {
      if (slot.ray.visible) {
        slot.ray.getWorldPosition(highlightOrigin);
        slot.ray.getWorldQuaternion(highlightQuaternion);
        highlightDirection.set(0, 0, -1).applyQuaternion(highlightQuaternion);
        aim = aimAt(highlightOrigin, highlightDirection, slot.source.hand ? slot.anchor.getWorldPosition(new Vector3()) : null);
      }
    } else if (!renderer.xr.isPresenting && highlight.handedness === "right" && mouseInside && !drag) {
      // On a screen, the mouse is the right hand: hovering shows what a click would pick.
      mouseRay(highlightOrigin, highlightDirection);
      aim = aimAt(highlightOrigin, highlightDirection);
    }
    const held = holds.get(highlight.handedness);
    if (held && held.mode !== "turn") aim = { ...aim, ...held };
    if (aim.mode === "satellite" && aim.target) traced.add(aim.target);
    // Fifth headset test: the ring around a big target hid the Earth behind it, and stayed on a
    // subject whose card was already open. A card's subject now shows neither ring nor name, the
    // Earth only its name, and a ring never spans more than about 11 degrees of view.
    const cardId = aim.mode === "satellite" || aim.mode === "dock" ? aim.target : aim.mode === "module" && aim.target ? `module:${aim.target}` : aim.mode === "iss" ? "iss" : null;
    const opened = !!cardId && screen.shown() === cardId;
    // 24 Dec: "once something is selected and we're on it, the ray must not light it up, it
    // spoils the view; the same for its parent" (earthQuiet: the ISS or home chosen, the Earth stays quiet).
    const focus = nav.focus();
    const focused = (aim.mode === "earth" && earthQuiet(focus, selected?.kind ?? null, card))
      || (aim.mode === "iss" && focus === "iss")
      || (aim.mode === "module" && !!aim.target && screen.shown() === `module:${aim.target}`);
    const shown = aim.mode !== "turn" && aim.position && aim.size && !opened && !focused;
    highlight.ring.visible = !!shown;
    highlight.tag.sprite.visible = !!shown;
    if (!shown || !aim.position || !aim.size) continue;
    const distance = aim.position.distanceTo(highlightEye);
    highlight.ring.position.copy(aim.position);
    highlight.ring.quaternion.copy(camera.getWorldQuaternion(highlightQuaternion));
    // The ring circles its target and never covers it: a small Pi pod turned the hand's colour
    // under a ring its own size (fifth headset test, "it went from red to green").
    // The Earth's ring sits just outside its limb, so it frames the globe without covering it.
    const ringRadius = aim.mode === "earth" ? aim.size * 1.12 : Math.min(Math.max(aim.size * 1.35, distance * 0.03), distance * 0.1);
    highlight.ring.scale.setScalar(ringRadius);
    highlight.material.opacity = 0.65 + 0.3 * Math.sin(elapsed * 6);
    paintTag(highlight.tag, aim.name ?? "", highlight.handedness === "left" ? "#9ff7df" : "#d9ccff");
    highlight.tag.sprite.position.copy(aim.position);
    highlight.tag.sprite.position.y += (aim.mode === "earth" ? Math.max(aim.size, distance * 0.02) : ringRadius) * 1.15;
    const tagHeight = distance * 0.045;
    highlight.tag.sprite.scale.set(tagHeight * (512 / 96), tagHeight, 1);
  }
  satellites.trace(traced);
  updateChosenSign();
}

/** The station's own card, opened by the dive (fifth headset test: "what am I looking at?"). */
function stationCard(): ScreenCard {
  const view = live.view();
  // What the eye can find: devX's jobs have no satellite.
  const { satellites: all, status: jobStatus } = orbits.view();
  const jobs = all.filter(shownOnClock);
  const old = jobStatus === "available" ? "" : jobStatus === "stale" ? "Lecture ancienne : " : "Non lus : ";
  const count = (test: (satellite: (typeof jobs)[number]) => boolean) => jobs.filter(test).length;
  const fresh = gpuReceivedAt !== null && Date.now() - gpuReceivedAt < 60_000 ? gpuStatus : null;
  const lit = station.reactors().filter((reactor) => gpuFor(fresh, reactor.hostId, reactor.index)).length;
  return {
    title: "La station · le homelab",
    status: view ? (view.status === "available" ? "États observés" : "États périmés") : demo ? "Démo · non observé" : "États non observés",
    colour: view?.status === "available" ? "#7fe0c4" : "#8e98ad",
    lines: [
      "Trois machines : UGBrutal, UGFrank, UGAlien",
      inventory ? `${inventory.hosts.reduce((sum, host) => sum + host.stacks.length, 0)} services et machines virtuelles autour${inventory.hosts.some((host) => host.stale) ? " (relevé périmé)" : ""}` : "Services : non lus, le plan seulement",
      `${lit} réacteur${lit > 1 ? "s" : ""} sur ${station.reactors().length} avec mesure : les GPU`,
      `${old}${jobs.length} automatismes en orbite${demo ? " (démo)" : ""}`,
      `${count((s) => s.observed && s.lastResult === "success")} réussis · ${count((s) => s.observed && s.lastResult === "failure")} en échec · ${count((s) => s.lastResult === "missed" || s.lastResult === "fenced")} ratés ou bloqués`,
      `${count((s) => !s.observed && s.lastResult !== "missed" && s.lastResult !== "fenced")} jamais observés · midi = l'heure du passage`,
    ],
  };
}
/**
 * What the shapes and colours here mean. 1 January 2027: one for each place, and drawn: "it would take
 * a legend somewhere". Each line starts with the thing itself, in its colour.
 */
type LegendPlace = "seat" | "station" | "dock" | "house" | "sky";
function legendPlace(): LegendPlace {
  const focus = nav.focus();
  return nav.home() ? "seat" : placeHere() === "dock" ? "dock" : focus === "station" ? "station" : focus === "home" && houseLive.view().house ? "house" : "sky";
}
const LEGENDS: Record<LegendPlace, { status: string; rows: HelpRow<LegendSign>[] }> = {
  station: { status: "Lire la station", rows: [
    [{ draw: "orbits", colour: "#9fc2ff" }, "Un anneau par fréquence", "1 min au centre, 1 sem. au bord"],
    [{ draw: "satellite", colour: "#35d6b0" }, "Réussi", "il revient en haut à l'heure due"],
    [{ draw: "satellite", colour: "#ff667a" }, "Échec", "le dernier passage a échoué"],
    [{ draw: "satellite", colour: "#ffb13b" }, "En retard", "ou raté, ou bloqué"],
    [{ draw: "skipped", colour: "#9aa8be" }, "Passage sauté", "en fil de fer : jamais vu"],
    [{ draw: "reactor", colour: "#ff9a4d" }, "Un GPU", "vitesse : charge ; couleur : chaleur"],
  ] },
  dock: { status: "Lire le pont", rows: [
    [{ draw: "crate", colour: DOCK_LOOK.review.colour }, "Le sas", "attend ton geste ; rouge : bloqué"],
    [{ draw: "pile", colour: "#6f86a8" }, "Une pile", "les tâches en file d'un projet"],
    [{ draw: "pile", colour: DOCK_LOOK.archived.colour }, "De côté", "pas finies, mais rien à faire"],
    [{ draw: "star", colour: "#9fd0ff" }, "Livrée", "clignote : il y a moins de 10 min"],
    [{ draw: "capsule", colour: DOCK_LOOK.review.colour, word: "×4" }, "Gros travaux", "orange : ils attendent ton geste"],
    [{ draw: "capsule", colour: "#7f9cd6", word: "×223" }, "Gros travaux", "bleu : ils partiront tout seuls"],
  ] },
  house: { status: "Lire la maison", rows: [
    [{ draw: "lantern", colour: LANTERN_LOOK.late.colour, word: "!" }, "En retard", "une tâche par lanterne"],
    [{ draw: "lantern", colour: LANTERN_LOOK.soon.colour, word: "" }, "Bientôt", "dans les 24 heures"],
    [{ draw: "lantern", colour: LANTERN_LOOK.calm.colour }, "Plus tard", "ou sans date"],
    [{ draw: "lantern", colour: LANTERN_LOOK.calm.colour, word: "?" }, "Encore utile ?", "sa date est passée depuis longtemps"],
    [{ draw: "day", colour: "#7fb0ff" }, "Ta journée", "minuit au nord ; flèche : maintenant"],
    [{ draw: "lamp", colour: "#ffe2a0" }, "Lampe allumée", "anneau gris : appareil muet"],
  ] },
  seat: { status: "Lire la table", rows: [
    [{ draw: "crate", colour: DOCK_LOOK.blocked.colour }, "Bloqué", "il attend ton geste"],
    [{ draw: "crate", colour: DOCK_LOOK.review.colour }, "À vérifier", "il attend ta décision"],
    [{ draw: "crate", colour: DOCK_LOOK.stale.colour }, "Lecture ancienne", "ou rien de lu"],
    [{ draw: "lift", colour: "#ffd27a" }, "Pincer une maquette", "la soulève ; la tirer y plonge"],
    [{ draw: "ribbon", colour: "#6fd3ff" }, "Le ruban", "tes décisions, dans l'ordre"],
  ] },
  sky: { status: "Lire le ciel", rows: [
    [{ draw: "home", colour: "#3ff4ff" }, "La maison", "sa lumière, à Québec"],
    [{ draw: "track", colour: "#ffd27a" }, "Le chemin de l'ISS", "la vraie, en direct"],
    [{ draw: "night", colour: "#ffd9a0" }, "La nuit", "et les lumières des villes"],
    [{ draw: "cloud", colour: "#eef3ff" }, "Les nuages", "leur date est sur le panneau"],
  ] },
};
/** One card for both: what is seen here, and what the hands do ("legend and help should be combined"). */
function helpCard(): ScreenCard {
  const { status, rows } = LEGENDS[legendPlace()];
  return { title: "Aide", status, colour: "#9fc2ff", lines: [], sheet: { signs: rows, hands: HANDS } };
}
function openHelp(by: XRHandedness | "api"): boolean {
  leaveDockCard();
  setGazePoint();
  screen.openCard("help", helpCard());
  screenHeldBy = by;
  return true;
}
function openStationCard(by: XRHandedness | "api"): boolean {
  leaveDockCard();
  screen.openCard("station", stationCard());
  screenHeldBy = by;
  return true;
}

/** A module's fiche: what the map knows, plus what is observed now (or says it is not). */
function moduleCard(id: string): ScreenCard {
  if (id.startsWith("stack:")) {
    for (const host of inventory?.hosts ?? []) {
      const stack = host.stacks.find((entry) => `stack:${entry.id}` === id);
      if (stack) {
        const card = stackCard(stack, host);
        return demo ? { ...card, status: `Démo · ${card.status}` } : card;
      }
    }
  }
  const node = ecoNode(id);
  const liveNode = live.view()?.nodes.find((entry) => entry.id === id);
  const services = ECOSYSTEM_NODES.filter((entry) => entry.host === id && entry.kind === "service").map((entry) => entry.name);
  const fresh = gpuReceivedAt !== null && Date.now() - gpuReceivedAt < 60_000 ? gpuStatus : null;
  const gpuLines = (STATION_GPUS[id] ?? []).map((name, index) => {
    const reading = gpuFor(fresh, id, index);
    return reading
      ? `${reading.name} · ${reading.utilizationPct} % · ${reading.temperatureC} °C · ${(reading.vramUsedMiB / 1024).toFixed(1)}/${(reading.vramTotalMiB / 1024).toFixed(0)} Go`
      : `${name} · sans télémétrie`;
  });
  const jobs = orbits.view().satellites.filter((satellite) => satellite.hostId === id).length;
  const lines = [
    node?.subtitle ?? "",
    ...gpuLines,
    services.length ? `Services : ${services.slice(0, 4).join(", ")}${services.length > 4 ? "…" : ""}` : "",
    `${jobs} automatisme${jobs > 1 ? "s" : ""} en orbite${demo ? " (démo)" : ""}`,
  ].filter(Boolean);
  return {
    title: node?.name ?? id,
    status: liveNode ? liveNode.label : demo ? "Démo · état non observé" : "État non observé",
    colour: liveNode ? liveNode.colour : "#8e98ad",
    lines,
  };
}

function openModule(id: string, by: XRHandedness | "api"): boolean {
  const anchor = station.anchorOf(id);
  if (!anchor) return false;
  leaveDockCard();
  screen.openCard(`module:${id}`, moduleCard(id));
  screenHeldBy = by;
  // A hand that pinches it may be starting a drag or a flight: the view only comes once it lets go
  // (tapOn). A click or a key means it at once.
  if (by === "api") approachMachine(id);
  return true;
}
/**
 * A machine picked from the fleet: the view comes to it (22 Dec: "selecting an element just puts
 * the camera at a nice distance; then full control"), close enough that its district opens.
 */
function approachMachine(id: string): boolean {
  const anchor = station.anchorOf(id);
  if (!anchor || STATION_GPUS[id] === undefined || nav.focus() !== "station" || (nav.moving() && !nav.approaching())) return false;
  // Its name is on the front and on the back of its hull: the anchor's +y looks at the observer.
  const face = new Vector3(0, 1, 0).transformDirection(anchor.matrixWorld);
  return approach(anchor.getWorldPosition(new Vector3()), 0.8 * anchor.getWorldScale(new Vector3()).x, `module:${id}`, face);
}

/** The ISS's card: where it is now, and how old its elements are. */
/** The ISS's next passes over home, searched a few positions per frame (iss-passes.ts). */
let issPasses: NextPasses | null = null;
let issPassSearch: { record: ReturnType<typeof iss.record>; steps: ReturnType<typeof searchPasses> } | null = null;
let issPassRecord: ReturnType<typeof iss.record> = null;
function searchIssPasses(): void {
  const record = iss.record();
  if (!record) { issPasses = null; issPassSearch = issPassRecord = null; return; }
  if (!issPassSearch || issPassSearch.record !== record) {
    const nowMs = now().getTime();
    const over = [issPasses?.next?.set.atMs, issPasses?.nextVisible?.visible?.end.atMs].some((end) => end !== undefined && end < nowMs);
    if (record === issPassRecord && issPasses && !over && nowMs - issPasses.fromMs < 6 * 3_600_000 && nowMs >= issPasses.fromMs) return;
    if (record !== issPassRecord) issPasses = null;
    issPassSearch = { record, steps: searchPasses(record, HOME, nowMs) };
  }
  // At most a millisecond of each frame: the headset has eleven for everything.
  const until = performance.now() + 1;
  do {
    const step = issPassSearch.steps.next();
    if (!step.done) continue;
    issPasses = step.value;
    issPassRecord = record;
    issPassSearch = null;
    if (screen.shown() === "iss") screen.openCard("iss", issCard());
    return;
  } while (performance.now() < until);
}

function openEarthMoonCard(): void {
  const { distanceKm, earths } = earthMoon.reading();
  leaveDockCard();
  screen.openCard("earth-moon", {
    title: "La Terre et la Lune",
    status: "À l'échelle : tailles et distance vraies",
    colour: "#8fb4ff",
    lines: [
      `Entre elles, en ce moment : ${distanceKm.toLocaleString("fr-CA")} km`,
      `${earths} Terres tiendraient entre les deux`,
      "La Lune fait un peu plus du quart de la Terre",
      `Sa lumière met ${(distanceKm / 299_792).toLocaleString("fr-CA", { maximumFractionDigits: 1 })} s à nous arriver`,
      "Partout ailleurs, la Lune est rapprochée",
    ],
  });
  screenHeldBy = "api";
}

function issCard(): ScreenCard {
  const reading = iss.reading();
  const away = reading.latDeg === null || reading.lonDeg === null ? "–"
    : `${(Math.round(groundDistanceKm({ latDeg: reading.latDeg, lonDeg: reading.lonDeg }, HOME) / 10) * 10).toLocaleString("fr-CA")} km`;
  const lat = reading.latDeg === null ? "–" : `${Math.abs(reading.latDeg).toFixed(1)}° ${reading.latDeg >= 0 ? "N" : "S"}`;
  const lon = reading.lonDeg === null ? "–" : `${Math.abs(reading.lonDeg).toFixed(1)}° ${reading.lonDeg >= 0 ? "E" : "O"}`;
  return {
    title: "ISS · en direct",
    status: reading.status === "fresh" ? "Position calculée (SGP4)" : reading.status === "stale" ? "Éléments périmés" : "Sans éléments",
    colour: reading.status === "fresh" ? "#ffd27a" : "#8e98ad",
    lines: [
      `Au-dessus de ${lat}, ${lon} · à ${away} d'ici`,
      `Altitude ${reading.altKm ?? "–"} km (dessinée ×3) · ${reading.speedKmh?.toLocaleString("fr-CA") ?? "–"} km/h`,
      ...(reading.latDeg === null ? [] : passLines(issPasses, now().getTime())),
      `Si le ciel est clair · éléments d'il y a ${reading.ageHours?.toLocaleString("fr-CA") ?? "–"} h`,
    ],
  };
}
function openIssCard(by: XRHandedness | "api"): boolean {
  if (!iss.worldPosition()) return false;
  leaveDockCard();
  screen.openCard("iss", issCard());
  screenHeldBy = by;
  return true;
}

/** Where the open screen's subject is now, or null when it is gone. */
function screenSubject(id: string): Vector3 | null {
  if (id.startsWith("module:")) return station.anchorOf(id.slice(7))?.getWorldPosition(new Vector3()) ?? null;
  if (id === "iss") { const at = iss.worldPosition(); return at ? new Vector3().fromArray(at) : null; }
  if (id === "station") return station.group.getWorldPosition(new Vector3());
  if (id.startsWith("dock")) return dock.positionOf(id);
  if (id.startsWith("house")) return house.positionOf(id);
  if (id.startsWith("ribbon:")) return table.targets().find((target) => target.id === id.slice(7))?.position ?? null;
  if (id === "earth-moon") return navInputs.system.centre.clone();
  if (id === "help") return rig.localToWorld(gazePoint.clone());
  return satellites.targets().find((target) => target.id === id)?.position ?? null;
}

function openSatellite(id: string, by: XRHandedness | "api"): boolean {
  const entry = satellites.targets().find((target) => target.id === id) ?? null;
  if (!entry) return false;
  leaveDockCard();
  screen.open(entry.satellite, Date.now(), orbits.view().status);
  screenHeldBy = by;
  return true;
}
/** The help is about no object: its sheet opens where the eyes are. */
const gazePoint = new Vector3(0, 0, -3);
function setGazePoint(): void {
  rig.updateMatrixWorld(true);
  camera.getWorldDirection(gazePoint).multiplyScalar(3).add(camera.getWorldPosition(new Vector3()));
  rig.worldToLocal(gazePoint);
}
/** Another card takes over, or none: the dock's ring, name and page text do not stay behind. */
function leaveDockCard(): void {
  if (/^(dock|ribbon:|house)/.test(screen.shown() ?? "")) { twin.showCard(null); dock.setFocus(null); }
}
/**
 * The open card, told again from the latest reading: a card opened green stayed green after its
 * machine dropped or Core went silent (24 Dec, review). Drawn only when a word changed.
 */
function refreshCard(): void {
  const id = screen.shown();
  if (!id) return;
  if (id === "iss") screen.openCard(id, issCard()); // It moves 7.7 km each second.
  else if (id === "station") screen.openCard(id, stationCard());
  else if (id.startsWith("module:")) screen.openCard(id, moduleCard(id.slice(7)));
  else if (id.startsWith("house")) {
    const { house: data, status } = houseLive.view();
    const card = houseItemCard(id, data, status, Date.now());
    if (card) { screen.openCard(id, card); twin.showCard(card, null); } else closeSatellite();
  } else if (id.startsWith("dock") || id.startsWith("ribbon:")) {
    const found = dockItemCard(id.startsWith("ribbon:") ? id.slice(7) : id);
    if (!found) return;
    screen.openCard(id, found.card);
    twin.showCard(found.card, found.reference);
  } else {
    const entry = satellites.targets().find((target) => target.id === id);
    if (entry) screen.open(entry.satellite, Date.now(), orbits.view().status);
  }
}
function closeSatellite(): void {
  leaveDockCard();
  screen.close();
  screenHeldBy = null;
}

/** A hand turned palm toward the eyes is making the Quest's system gesture: leave it alone. */
const jointWrist = new Vector3();
const jointIndex = new Vector3();
const jointLittle = new Vector3();
function systemGesture(source: XRInputSource): boolean {
  if (!source.hand) return false;
  const slot = xrInput.slots.find((entry) => entry.source === source);
  const joints = slot?.hand.joints as Record<string, Object3D | undefined> | undefined;
  const wrist = joints?.["wrist"], index = joints?.["index-finger-metacarpal"], little = joints?.["pinky-finger-metacarpal"];
  if (!wrist?.visible || !index?.visible || !little?.visible) return false;
  // Joints sit in the hand space, which sits in the rig like the camera: one shared space.
  return palmFacesHead(source.handedness, jointWrist.copy(wrist.position), jointIndex.copy(index.position), jointLittle.copy(little.position), camera.position);
}

function onXrAction(event: VrInputAction): void {
  // With hands, the Quest's pinch reaches the rig as a "grab" (VrInputRig maps a hand's native
  // select there); with controllers, the trigger is "select" and the grip button is ignored.
  const pinch = event.source.hand ? event.action === "grab" : event.action === "select";
  // Gesture map (gestes.md): a controller's grip, held, grabs the world and turns it; two grips
  // zoom and turn together, like two hands.
  const grip = !event.source.hand && event.action === "grab";
  if (!pinch && !grip) return;
  const kind = grip ? "grip" : "pinch";
  if (event.phase === "end") {
    const hold = holds.get(event.handedness);
    if (!hold || (hold.kind ?? "pinch") !== kind) return;
    const tap = (performance.now() - hold.at) / 1000 < TAP_SECONDS && hold.start.distanceTo(event.anchor.position) < TAP_METRES;
    // Ninth headset test: a moving pinch could drop out mid-gesture. A hand's pinch flickers off for
    // a frame or two when the fingers turn away from the cameras; a dragging hold now lingers a
    // moment and picks up again if the pinch comes back, instead of ending at once. A hand lost
    // altogether (its source replaced) lingers the same way.
    if (!(tap && !event.cancelled) && event.source.hand && hold.travelled) {
      hold.releasedAt = performance.now();
      return;
    }
    holds.delete(event.handedness);
    if (event.cancelled) return;
    // On empty space, a short stroke is a turn, not a tap: it used to close the card, then let go of
    // what was chosen, and the next one moved the observer instead (24 Dec, review).
    const stroke = hold.mode === "turn" && (hold.paired || hold.start.distanceTo(event.anchor.position) > EMPTY_TAP_METRES);
    if (tap && kind === "pinch" && !stroke) tapOn(hold);
    return;
  }
  if (event.cancelled) return;
  const lingering = holds.get(event.handedness);
  if (lingering?.releasedAt !== undefined && (lingering.kind ?? "pinch") === kind) {
    lingering.releasedAt = undefined; // The same pinch, back: carry on, from where the hand is now.
    lingering.anchor = event.anchor; // The hand may have come back as a new source.
    resumeHold(lingering);
    return;
  }
  if (holds.has(event.handedness)) return; // Trigger and grip of one controller: the first wins.
  userTookOver();
  if (systemGesture(event.source)) { systemPinches += 1; return; }
  if (event.ray.visible) {
    event.ray.getWorldPosition(rayOrigin);
    event.ray.getWorldQuaternion(rayQuaternion);
    rayDirection.set(0, 0, -1).applyQuaternion(rayQuaternion);
  } else {
    // No valid pointing ray (a hand held low or turned in): aim from the eyes through the fingers.
    camera.getWorldPosition(rayOrigin);
    event.anchor.getWorldPosition(rayDirection).sub(rayOrigin).normalize();
  }
  let aim: AimResult = grip ? { mode: "turn" } : aimAt(rayOrigin, rayDirection, event.anchor.getWorldPosition(anchorPoint));
  // A second hand joining a pinch makes it a two-hand gesture, whatever either hand points at
  // (fourth headset test: two-hand zoom did nothing, the pinches landed on satellites and modules).
  const other = [...holds.entries()].find(([handedness]) => handedness !== event.handedness);
  if (other) {
    aim = { mode: "turn" };
    const [otherHand, otherHold] = other;
    if (otherHold.mode !== "turn") {
      const openedByIt = (otherHold.mode === "satellite" || otherHold.mode === "module" || otherHold.mode === "dock") && screenHeldBy === otherHand;
      if (openedByIt && performance.now() - otherHold.at < 1500) { closeSatellite(); selected = otherHold.before ?? null; }
      otherHold.mode = "turn";
      otherHold.target = undefined;
      otherHold.last.copy(otherHold.anchor.position);
      otherHold.smooth.copy(otherHold.anchor.position);
    }
  }
  holds.set(event.handedness, {
    ...aim, anchor: event.anchor, start: event.anchor.position.clone(), last: event.anchor.position.clone(),
    smooth: event.anchor.position.clone(), at: performance.now(), kind, point: aim.position?.clone(), before: selected, paired: !!other,
  });
  if (other) other[1].paired = true;
  pressOn(aim, event.handedness);
  pinches += 1;
  lastPinchHand = event.handedness;
  event.anchor.getWorldPosition(anchorPoint);
  const pulse = pulses.find((entry) => entry.age >= 1) ?? pulses[0];
  pulse.mesh.position.copy(anchorPoint);
  pulse.follow = event.anchor;
  pulse.mesh.quaternion.copy(camera.quaternion);
  pulse.mesh.visible = true;
  pulse.age = 0;
}

/** What a pinch does the moment it lands: a satellite or a module opens its card (or closes it). */
function pressOn(aim: AimResult, by: XRHandedness | "api"): void {
  const cardId = aim.mode === "satellite" || aim.mode === "dock" || aim.mode === "house" ? aim.target : aim.mode === "module" && aim.target ? `module:${aim.target}` : null;
  if (cardId && aim.mode !== "house") selected = { kind: "station", id: cardId };
  if (cardId && screen.shown() === cardId) closeSatellite();
  else if (aim.mode === "dock" && aim.target === "dock") { if (by === "api") focusDock(); } // From afar: go to the dock (a hand, once it lets go: tapOn).
  else if (aim.mode === "dock" && aim.target) openDockItem(aim.target, by);
  else if (aim.mode === "table" && aim.target?.startsWith("table:")) {
    const id = aim.target.slice(6) as TableModelId;
    liftModel(table.lifted() === id ? null : id);
  } else if (aim.mode === "table" && aim.target) {
    const cardId = `ribbon:${aim.target}`;
    if (screen.shown() === cardId) closeSatellite(); else openDockItem(aim.target, by, cardId);
  }
  else if (aim.mode === "house" && aim.target) { selected = { kind: "home" }; openHouseItem(aim.target, by); }
  else if (aim.mode === "satellite" && aim.target) openSatellite(aim.target, by);
  else if (aim.mode === "module" && aim.target) openModule(aim.target, by);
}
/** What a quick tap does when it is released: one meaning per target, for hands, controllers and the mouse. */
function tapOn(hold: Pick<AimResult, "mode" | "target">): void {
  station.group.getWorldPosition(stationCentre);
  // Cards stay open once opened (a moving hand used to lose them): a quick tap on empty space
  // closes the card, as does a tap on its own subject.
  // With no card open, it lets go of what was chosen.
  if (hold.mode === "turn") { if (screen.shown()) closeSatellite(); else selected = null; }
  if (hold.mode === "module" && hold.target && screen.shown() === `module:${hold.target}`) approachMachine(hold.target);
  if (hold.mode === "dock" && hold.target === "dock") focusDock();
  if (hold.mode === "earth" || hold.mode === "station" || hold.mode === "iss" || hold.mode === "home") selected = { kind: hold.mode };
  if (hold.mode === "station" && nav.dive(stationCentre)) openStationCard("api");
  if (hold.mode === "button" && hold.target === "picture") nestorBoard?.closePicture();
  else if (hold.mode === "button" && hold.target) pressNavButton(hold.target as NavButton["id"]);
  if (hold.mode === "beacon") nav.surface();
  if (hold.mode === "earth") showEarth();
  if (hold.mode === "iss" && navInputs.issCentre && nav.focusIss(rig.position, navInputs.issCentre)) openIssCard("api");
  if (hold.mode === "home") focusHome();
}

// ---------------------------------------------------------------- controllers' sticks and buttons
// Gesture map (gestes.md): right stick turns around the subject and climbs or drops; left stick
// forward and back comes closer or steps away. A, B on the right: hide the dashboard, go back.
// X, Y on the left: the help, back to the seat. Grips and triggers come through onXrAction.
const STICK_TURN = 1.1; // Radians per second at full tilt.
const STICK_CLIMB = 0.8;
const STICK_ZOOM = 1.2; // Doubling or halving of the distance per second at full tilt, roughly.
let dashboardHidden = false;
/** In the headset, once arrived: the first view is the scene's alone. */
function panelShown(): boolean { return (renderer.xr.isPresenting || panelOnScreen) && !dashboardHidden && !nav.entering(); }
const pressedButtons = new Set<string>();
function readControllers(seconds: number): void {
  const session = renderer.xr.getSession();
  if (!session) return;
  for (const source of session.inputSources) {
    const pad = source.gamepad;
    if (source.hand || !pad || source.handedness === "none") continue;
    const x = stickValue(pad.axes[2]);
    const y = stickValue(pad.axes[3]);
    if (x || y) userTookOver();
    if (!nav.moving()) {
      if (source.handedness === "right" && (x || y)) nav.orbit(-x * STICK_TURN * seconds, y * STICK_CLIMB * seconds);
      if (source.handedness === "left" && y) nav.zoom(Math.exp(-y * STICK_ZOOM * seconds));
    }
    for (const index of [4, 5]) {
      const key = `${source.handedness}:${index}`;
      const down = !!pad.buttons[index]?.pressed;
      if (down && !pressedButtons.has(key)) {
        pressedButtons.add(key);
        userTookOver();
        const action = faceButton(source.handedness, index);
        if (action === "hide-dashboard") dashboardHidden = !dashboardHidden;
        else if (action) pressNavButton(action);
      } else if (!down) {
        pressedButtons.delete(key);
      }
    }
  }
}

// ---------------------------------------------------------------- mouse and keyboard (on a screen)
// Gesture map (gestes.md): hover shows what a click would pick; click picks; drag turns around the
// subject; the wheel comes closer or steps away. Keys: arrows turn and climb, + and − zoom,
// Échap closes a card, Retour arrière goes back, Début returns to the seat, L opens the help (and ?, from the page's list),
// Entrée dives into the station.
const mouse = new Vector2();
let mouseInside = false;
const raycaster = new Raycaster();
let drag: { x: number; y: number; at: number; moved: number } | null = null;
function mouseRay(origin: Vector3, direction: Vector3): void {
  raycaster.setFromCamera(mouse, camera);
  origin.copy(raycaster.ray.origin);
  direction.copy(raycaster.ray.direction);
}
function setMouse(event: PointerEvent): void {
  const box = renderer.domElement.getBoundingClientRect();
  mouse.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
  mouseInside = true;
}
renderer.domElement.addEventListener("pointerdown", (event) => {
  if (renderer.xr.isPresenting || event.button !== 0) return;
  userTookOver();
  setMouse(event);
  drag = { x: event.clientX, y: event.clientY, at: performance.now(), moved: 0 };
  renderer.domElement.setPointerCapture(event.pointerId);
});
renderer.domElement.addEventListener("pointermove", (event) => {
  if (renderer.xr.isPresenting) return;
  setMouse(event);
  if (!drag) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  drag.moved += Math.hypot(dx, dy);
  drag.x = event.clientX;
  drag.y = event.clientY;
  // Grab and spin, as a hand does: dragging right turns the subject right.
  if (drag.moved > 4 && !nav.moving()) nav.orbit(-dx * 0.005, dy * 0.004);
});
renderer.domElement.addEventListener("pointerup", (event) => {
  if (renderer.xr.isPresenting || !drag) return;
  const click = drag.moved <= 4 && performance.now() - drag.at < 600;
  drag = null;
  if (!click) return;
  setMouse(event);
  mouseRay(rayOrigin, rayDirection);
  const aim = aimAt(rayOrigin, rayDirection);
  if (aim.mode === "satellite" || aim.mode === "module" || aim.mode === "dock" || aim.mode === "table" || aim.mode === "house") pressOn(aim, "api");
  else tapOn(aim);
});
renderer.domElement.addEventListener("pointerleave", () => { mouseInside = false; });
// A drag the browser takes back (a system gesture, a lost capture) ends without a pointerup: left
// set, hover stayed off and the view kept turning with no button held.
renderer.domElement.addEventListener("pointercancel", () => { drag = null; });
renderer.domElement.addEventListener("lostpointercapture", () => { drag = null; });
renderer.domElement.addEventListener("wheel", (event) => {
  if (renderer.xr.isPresenting) return;
  event.preventDefault();
  userTookOver();
  nav.zoom(Math.exp(-event.deltaY * 0.0012));
}, { passive: false });
window.addEventListener("keydown", (event) => {
  if (renderer.xr.isPresenting || event.altKey || event.ctrlKey || event.metaKey) return;
  const target = event.target as HTMLElement | null;
  if (target && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName)) return;
  // The table's maquettes, 1 to 4 (V3D-C5); Enter dives into the one lifted.
  if (/^[1-4]$/.test(event.key)) {
    event.preventDefault();
    liftModel((["dock", "station", "house", "city"] as const)[Number(event.key) - 1]);
    return;
  }
  if (event.key === "Enter" && table.lifted()) {
    event.preventDefault();
    diveModel(table.lifted() as TableModelId);
    return;
  }
  const action = keyAction(event.key);
  if (!action) return;
  event.preventDefault();
  userTookOver();
  if (action.kind === "orbit") nav.orbit(action.yaw, action.pitch);
  else if (action.kind === "zoom") nav.zoom(action.factor);
  else if (action.kind === "close") closeSatellite();
  else if (action.kind === "dive") tapOn({ mode: "station" }); // As a click on the station: dive, then its card.
  else pressNavButton(action.kind);
});

function countSources(session: XRSession | null): void {
  hands = 0;
  controllers = 0;
  for (const source of session?.inputSources ?? []) {
    if (source.hand) hands += 1;
    else if (source.targetRayMode === "tracked-pointer") controllers += 1;
  }
}

const xrSession = new VrSessionController({
  xr: navigator.xr,
  secureContext: window.isSecureContext,
  bindSession: async (session) => {
    renderer.xr.setReferenceSpaceType("local");
    await renderer.xr.setSession(session);
    if (xrSession.session !== session) return;
    session.addEventListener("inputsourceschange", () => countSources(session));
    countSources(session);
    const rate = await negotiateQuestRate(session, PROFILE);
    requestedHz = rate.requestedHz;
    activeHz = rate.activeHz;
    rateNote = rate.error;
  },
  onStarted: (session) => {
    meter.reset();
    holds.clear();
    closeSatellite(); // A card left open last time covered the arrival.
    chairYaw = 0;
    // The headset's own recentring: the table and the panel turn to the new front, like on sitting down.
    renderer.xr.getReferenceSpace()?.addEventListener("reset", () => { holds.clear(); seatedFor = 0; });
    restartIntro();
    xrInput.setActive(session.visibilityState === "visible");
  },
  onInterrupted: () => {
    xrInput.setActive(false);
    // The headset came off: nobody is there to talk. Its own menu, over the scene, leaves him listening.
    if (xrSession.session?.visibilityState === "hidden") nestor?.pause();
  },
  onEnded: () => {
    xrInput.setActive(false);
    nestor?.pause();
    meter.reset();
    hands = 0;
    controllers = 0;
    holds.clear();
    // Once three has let go of the session too: until then the page kept the headset's projection.
    window.setTimeout(resize, 0);
  },
});

// ---------------------------------------------------------------- page chrome
const status = document.getElementById("station-status") as HTMLElement;
const enterButton = document.getElementById("station-enter") as HTMLButtonElement;
const readout = document.getElementById("station-readout") as HTMLElement;
// Mode buttons: each toggles one option of the address, so nothing has to be typed on the Quest.
// `?at=` and `?live=` are kept as they are.
for (const link of document.querySelectorAll<HTMLAnchorElement>("#station-modes a[data-param]")) {
  const name = link.dataset.param ?? "";
  const value = link.dataset.value ?? "";
  const on = params.get(name) === value;
  const next = new URLSearchParams(params);
  if (on) next.delete(name); else next.set(name, value);
  const query = next.toString();
  link.href = `${window.location.pathname}${query ? `?${query}` : ""}`;
  link.setAttribute("aria-pressed", String(on));
}

const FRENCH: Record<VrSessionPhase, string> = {
  checking: "Vérification de la réalité virtuelle…",
  unsupported: "Ce navigateur n’offre pas la VR immersive. Ouvre cette page dans le navigateur du Quest.",
  ready: "Prêt. Mets le casque et entre dans la station.",
  starting: "Entrée dans la station…",
  active: "Dans la station.",
  stopping: "Sortie de la station…",
  error: "La VR n’a pas pu démarrer. Réessaie.",
  disposed: "Session terminée.",
};

xrSession.subscribe((snapshot) => {
  document.body.dataset.xr = snapshot.phase;
  const insecure = snapshot.phase === "unsupported" && !window.isSecureContext;
  status.textContent = insecure ? "La VR exige HTTPS ou localhost." : FRENCH[snapshot.phase];
  enterButton.disabled = !["ready", "error"].includes(snapshot.phase);
  enterButton.hidden = snapshot.phase === "unsupported";
});
enterButton.addEventListener("click", () => { void xrSession.enter(); });
void xrSession.checkSupport();
// 2 January 2027: "I see nothing to talk to Nestor, and AgentX's data look disconnected". The public page
// has neither, and did not say so.
if (!pollCore) {
  const away = document.createElement("p");
  away.id = "station-public";
  away.textContent = demo ? "Démonstration : données inventées, sans Nestor. " : "Page publique : elle n'est pas reliée à AgentX, donc ni tes données ni Nestor. ";
  const link = document.createElement("a");
  link.href = CORE_STATION;
  link.textContent = "Ouvrir la station reliée à AgentX";
  away.append(link);
  enterButton.before(away);
}
// Nestor, before the headset: the browser asks for the microphone here, where its question can be read.
if (nestor) {
  const talk = document.createElement("button");
  talk.type = "button";
  talk.id = "station-nestor";
  talk.addEventListener("click", () => nestor.toggle());
  enterButton.after(talk);
  const hermes = document.createElement("button");
  hermes.type = "button";
  hermes.id = "station-hermes";
  hermes.hidden = true;
  hermes.textContent = "Passer à Hermes : CloudX y répond (nouvelle conversation)";
  hermes.addEventListener("click", () => nestor.useHermes());
  talk.after(hermes);
  const say = () => {
    const { mood, words, detail } = nestor.view();
    const text = mood === "off" ? "Parler à Nestor" : mood === "failed" ? `${words}. ${detail} Réessayer` : nestor.voice()?.approval?.()?.answered === false ? "Nestor attend ton accord : réponds dans le casque" : `${words} · fermer le micro`;
    if (talk.textContent !== text) talk.textContent = text;
    hermes.hidden = !nestor.canUseHermes();
  };
  say();
  window.setInterval(say, 250);
  // On a screen, a hidden page is nobody listening; in the headset, the session itself tells.
  document.addEventListener("visibilitychange", () => { if (document.hidden && !renderer.xr.isPresenting) nestor.pause(); });
}

function resize(): void {
  if (renderer.xr.isPresenting) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// ---------------------------------------------------------------- panel painting
const fmt = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 });
function latLonWords(point: SubsolarPoint): string {
  const lat = `${fmt.format(Math.abs(point.latDeg))}° ${point.latDeg >= 0 ? "N" : "S"}`;
  const lon = `${fmt.format(Math.abs(point.lonDeg))}° ${point.lonDeg >= 0 ? "E" : "O"}`;
  return `${lat} · ${lon}`;
}
function clockWords(): string {
  const date = now();
  const local = new Intl.DateTimeFormat("fr-CA", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(date);
  return frozenAt === null ? local : `${local} (figée)`;
}

function stationWords(): string {
  const view = live.view();
  if (!view) return "sans télémétrie";
  if (view.status === "available") return "états en direct";
  return view.status === "stale" ? "états périmés" : "source indisponible";
}

let panelTimer = 0;
function paintPanel(): void {
  const context = panelCanvas.getContext("2d");
  if (!context) return;
  const reading = meter.reading();
  const fps = reading.fps;
  const target = QUEST_PROFILES[PROFILE].targetHz;
  context.clearRect(0, 0, panelCanvas.width, panelCanvas.height);
  context.fillStyle = "rgba(6, 12, 26, 0.78)";
  context.beginPath();
  context.roundRect(4, 4, panelCanvas.width - 8, panelCanvas.height - 8, 28);
  context.fill();
  context.strokeStyle = "rgba(127, 166, 255, 0.55)";
  context.lineWidth = 3;
  context.stroke();
  context.fillStyle = "#e8eeff";
  context.font = "600 40px system-ui, sans-serif";
  context.fillText(demo ? "DÉMO · données fictives" : pollCore ? "Station · ciel réel" : "Page publique · sans AgentX ni Nestor", 36, 66, panelCanvas.width - 72);
  context.font = "500 30px system-ui, sans-serif";
  const ok = fps !== null && fps >= target - 2;
  context.fillStyle = fps === null ? "#9aa6c4" : ok ? "#7ff0b8" : "#ffb35c";
  context.fillText(`${fps ?? "–"} images/s (cible ${target}) · pire ${reading.worstMs ?? "–"} ms`, 36, 118);
  context.fillStyle = "#c9d3ee";
  context.fillText(`${clockWords()} · Soleil au zénith : ${latLonWords(subsolar)}`, 36, 166);
  context.fillText(`Nuages : ${cloudWords()} · Station : ${stationWords()}`, 36, 214, panelCanvas.width - 72);
  const sources = hands ? `${hands} main${hands > 1 ? "s" : ""}` : controllers ? `${controllers} manette${controllers > 1 ? "s" : ""}` : "aucune main";
  const orbitSummary = satellites.summary();
  context.fillText(`${sources} · ${pinches} pincement${pinches > 1 ? "s" : ""} · ${orbitSummary.count} satellite${orbitSummary.count > 1 ? "s" : ""}`, 36, 262);
  if (cloudState.attribution) {
    context.font = "22px system-ui, sans-serif";
    context.fillStyle = "#8f9bb8";
    context.fillText(cloudState.attribution, 36, 304);
  }
  panelTexture.needsUpdate = true;
}

// ---------------------------------------------------------------- the one frame loop
let previous = performance.now();
let elapsed = 0;
let orientTimer = 10;
let liveTimer = 1;
const stationPoint = new Vector3();
const viewerPoint = new Vector3();
const headPoint = new Vector3();
// V3D-C5: on a screen the table is the default view, three-quarters from above, the Earth beyond.
const DESK_MOON_CAMERA = new Vector3(0, 0.2, 0.16);
const DESK_MOON_TARGET = new Vector3(0, -0.4, -0.8);
const entryGaze = new Vector3();
const deskGaze = new Vector3();

// Hand motion goes through a low-pass filter before it moves the view (fifth headset test: shaky), and a
// slow hand moves it finely (handPrecision): 24 Dec, "everything is far too sensitive; there was not
// enough before, now a little too much".
/** Out by the Earth and the Moon: radians over them per metre both hands rise. */
const ORBIT_GAIN_VERTICAL = 3; // It was 1.7. Radians per metre of hand travel.
const SMOOTH_SECONDS = 0.05;
/** A pinch on one of these that moves past a tap turns the view, as on empty space (fifth test). */
// Ninth headset test: a pinch that started on a satellite or a module could not move the view,
// so navigating through a crowded clock meant avoiding every object. Any pinch that moves turns
// the view now; only a tap picks.
const DRAG_TURNS: ReadonlySet<Hold["mode"]> = new Set(["earth", "station", "iss", "home", "beacon", "satellite", "module", "dock", "house"]);
// 24 Dec: "pinch and push, it moves back, but far too little, far too slow; it must be much more
// reactive" (both ways). 20 cm pulled in was 1.6 times closer, then 3.3; now 2.2.
const PULL_GAIN = 4;
/** Both hands spread: 1 would bring the subject closer exactly as much as the hands part. */
const SPREAD_GAIN = 0.75;
/**
 * 23 Dec: "no way to move sideways; every axis must be possible, and explained". 24 Dec: both hands
 * move the observer. The move scales with the distance to what is looked at, so the same hand crosses the fleet from afar and
 * a module up close.
 */
// 24 Dec, in the headset: "sideways could be more reactive; next to turning or zooming, the move is
// short". 10 cm of hand slid what is looked at by 2 degrees, then by 7; now by about 4.
const MOVE_GAIN_PER_METRE = 0.65;
const MOVE_GAIN_MIN = 0.8;
const MOVE_LIMIT_SPANS = 3; // The view never wanders further than this from the fleet's centre.
/** The same limit around the other subjects, in metres. */
const MOVE_LIMIT_METRES = { earth: EARTH_RADIUS * 2, iss: 12, home: 12, system: EARTH_RADIUS * 12 } as const;
/** Slide the point the view turns about, and the eye with it, within its subject's limit. */
function slidePivot(delta: Vector3, gain: number, reachLimit = 0): void {
  const before = pivotOffset.length();
  pivotOffset.addScaledVector(delta, gain);
  const focus = nav.focus();
  // A gaze may have chosen a point beyond the limit: it can only come back from there.
  const limit = Math.max(before, reachLimit, focus === "station" ? STATION_SPAN * MOVE_LIMIT_SPANS : MOVE_LIMIT_METRES[focus]);
  if (pivotOffset.length() > limit) pivotOffset.setLength(limit);
}
/** Move the view around the fleet (metres, along the view: right, up, forward), as a hand would. */
function moveView(right: number, up: number, forward: number): boolean {
  if (nav.focus() !== "station" || nav.moving()) return false;
  // Moving the view right is the world moving left under the hand.
  slidePivot(moveDelta.set(right, up, -forward).applyQuaternion(rig.quaternion), 1);
  return true;
}
const moveDelta = new Vector3();
const lookPoint = new Vector3();
/** Horizontal distance from the head, in the rig's tracking space. */
function reach(point: Vector3): number {
  return Math.hypot(point.x - headPoint.x, point.z - headPoint.z);
}
let systemPinches = 0;
/** Metres the view slides per metre of hand, sideways and up. */
function sideGain(): number {
  const { distance } = nav.snapshot();
  // Near the ground, what is looked at is the ground, not the Earth's centre a radius below it.
  const seen = nav.focus() === "earth" ? Math.max(distance - EARTH_RADIUS, distance * 0.35) : distance;
  return Math.max(MOVE_GAIN_MIN, seen * MOVE_GAIN_PER_METRE);
}
/**
 * What is chosen: the subject of the last jump, or the thing last picked. It wears the corners, and sets
 * the pace of one hand (stepGain). Flying with both hands leaves it chosen. Null at the seat, or after a tap on empty space.
 */
let selected: Chosen = null;
function selectedPoint(): Vector3 | null {
  if (!selected) return null;
  refreshNavTargets();
  return (selected.id ? screenSubject(selected.id) : null) ?? subjectAt(selected.kind);
}
/** How far what is chosen is, to its surface; null with nothing chosen. */
function chosenAway(): number | null {
  const point = selectedPoint();
  if (!point || !selected) return null;
  return Math.max(0, rig.position.distanceTo(point) - (selected.kind === "earth" && !selected.id ? EARTH_RADIUS : 0));
}
/**
 * One hand moves the observer step by step, one direction at a time (followRail), chosen thing or not:
 * see stepGain. 1 January 2027: it went at the pace of both hands, set by the Earth a hundred metres
 * away, and "up, down, it is difficult". Long ways are for both hands, or for a button.
 */
const STEP_SPEED = { side: 1.15, pull: 0.67 }; // At most, in metres a second, for each unit of gain.
function travelWithHand(hold: Hold, precision: number, seconds: number): void {
  if (!hold.travelled) return; // A pinch that only trembles is a tap.
  if (!hold.begun) { hold.begun = true; hold.rail = createHandRail(); hold.gain = stepGain(chosenAway()); chooseFlightCentre(); }
  hold.rail ??= createHandRail();
  const gain = hold.gain ?? stepGain(null);
  const now = followRail(hold.rail, pairMotion(hold.last, hold.last, hold.smooth, hold.smooth, headPoint));
  if (!flying) {
    // The Earth and the Moon at their true distance: closer or back, and aside or up without turning.
    nav.zoom(Math.exp(now.pull * PULL_GAIN * precision));
    if (now.side === 0 && now.rise === 0) return;
    nav.leaveSeat();
    slidePivot(moveDelta.copy(now.right).multiplyScalar(now.side * precision).setY(now.rise * precision).applyQuaternion(rig.quaternion), -sideGain());
    return;
  }
  const capped = (metres: number, way: keyof typeof STEP_SPEED) => {
    const most = STEP_SPEED[way] * gain[way] * seconds;
    return Math.min(most, Math.max(-most, metres * gain[way] * precision));
  };
  moveDelta.copy(now.right).multiplyScalar(-capped(now.side, "side")).setY(-capped(now.rise, "side")).applyQuaternion(rig.quaternion);
  flyBy(moveDelta.addScaledVector(camera.getWorldDirection(gazeAlong), capped(now.pull, "pull")));
}
/** Radians round the gaze where a part of the fleet counts as looked at: before the sky, before a globe. */
const GAZE_CONE = { sky: 0.2, globe: 0.09 };
const FLEET_CONE = 0.45;
/**
 * Turn about what these eyes look at (24 Dec, live test: "the two-hand rotation is no longer on what
 * we are looking at right now; its centre is the furthest point": from the seat the subject was the
 * Earth, 100 m away, whatever the eyes were on). In order: a part of the fleet, the globe or the
 * Moon the gaze falls on, the fleet at large, else a point straight ahead as far as the fleet is.
 */
/** Where a subject stands now, without the offset a move or a gaze chose. */
function subjectAt(kind: FlightSubject): Vector3 | null {
  return kind === "station" ? fleetAim().clone() : kind === "earth" ? earthCentre : kind === "iss" ? navInputs.issCentre : navInputs.homeCentre;
}
type FlightSubject = Parameters<typeof nav.turnAbout>[0];
/** Up close, the small things count too: a job's satellite, a container on the dock (metres). */
const SMALL_NEAR = 5;
const ISS_CONE = 0.06;
/**
 * The ISS or home itself, not the point a former flight carried along: otherwise its distance never
 * grew, and backing off to see the ISS's path went on at the pace of the close-up.
 */
function turnAboutOwn(kind: "iss" | "home", at: Vector3): boolean {
  if (!nav.turnAbout(kind, at)) return false;
  pivotOffset.set(0, 0, 0);
  pivotFocus = kind;
  return true;
}
function turnAboutGaze(origin: Vector3, direction: Vector3): boolean {
  // Out by the Earth and the Moon at their true distance, the pair is the subject.
  if (nav.moving() || nav.focus() === "system") return false;
  refreshNavTargets();
  const fleet = fleetAim().clone();
  const ground = gazeHitsBall(origin, direction, { centre: earthCentre, radius: EARTH_RADIUS });
  const moon = gazeHitsBall(origin, direction, { centre: MOON_CENTRE, radius: MOON_RADIUS });
  const wall = Math.min(ground ?? Infinity, moon ?? Infinity);
  // The real ISS and home are subjects of their own, right by the globe: looked at, they stay so. The
  // ISS is one from anywhere it shows; home, from afar, is only a light on the Earth.
  const focus = nav.focus();
  const own = focus === "iss" || focus === "home" ? subjectAt(focus) : null;
  if (own && (focus === "iss" || focus === "home")) {
    if (own.clone().sub(origin).angleTo(direction) < FLEET_CONE) return turnAboutOwn(focus, own);
  }
  const maxAngle = wall < Infinity ? GAZE_CONE.globe : GAZE_CONE.sky;
  const parts: AimCandidate[] = [];
  const add = (position: Vector3) => { if (origin.distanceTo(position) < wall) parts.push({ position, maxAngle }); };
  for (const id of station.moduleIds) {
    const anchor = station.anchorOf(id);
    if (anchor && shownInWorld(anchor)) add(anchor.getWorldPosition(new Vector3()));
  }
  const pier = dock.positionOf("dock");
  if (pier) add(pier);
  const addNear = (position: Vector3) => { if (origin.distanceTo(position) < SMALL_NEAR) add(position); };
  for (const target of dock.targets()) addNear(target.position);
  for (const target of satellites.targets()) addNear(target.position);
  const part = pickByAngle(origin, direction, parts);
  let kind: FlightSubject = "station";
  let point: Vector3;
  if (part >= 0) point = parts[part].position.clone();
  else if (navInputs.issCentre && origin.distanceTo(navInputs.issCentre) < wall && navInputs.issCentre.clone().sub(origin).angleTo(direction) < ISS_CONE) {
    kind = "iss";
    point = navInputs.issCentre.clone();
  } else if (ground !== null && ground === wall) { kind = "earth"; point = earthCentre.clone(); }
  else if (moon !== null) point = MOON_CENTRE.clone();
  else if (fleet.clone().sub(origin).angleTo(direction) < FLEET_CONE) point = fleet;
  else point = origin.clone().addScaledVector(direction, Math.min(30, Math.max(1.5, origin.distanceTo(fleet))));
  if (!nav.turnAbout(kind, point)) return false;
  pivotOffset.copy(point).sub(subjectAt(kind) ?? point);
  pivotFocus = kind; // The frame loop drops an offset whose subject has just changed.
  return true;
}
const gazeFrom = new Vector3();
const gazeAlong = new Vector3();

/**
 * Both hands move the observer through the universe (24 Dec, live test: "as if we controlled our own
 * position, not an object"). The hands hold the universe and pull themselves along it: toward you
 * flies ahead, where the eyes look, past things rather than up to them; up, down and sideways the
 * same way. Turning the pair turns round what the eyes are on; spreading it comes closer to that.
 */
const FLY_GAIN = 2.2; // 20 cm pulled in covers 44 % of the way to what is looked at.
const FLY_GAIN_MIN = 2;
/**
 * How much further the view turns than the pair of hands. "I can't turn it all to end up behind my
 * station" (24 Dec): at the one-hand gain that took four or five grabs from the seat; now three.
 */
const TWIST_GAIN = 1.5;
/**
 * 2 January 2027, in the headset: "the new axis of rotation with the hands is the wrong one, and I think
 * we must think rotation in the three axes". One hand up and the other down used to go over the subject;
 * hands that do that hold a steering wheel, and the scene now leans as they do, one for one. Going over is
 * both wrists rolled together, like a motorcycle's grips: back toward you, seen from above.
 */
const WHEEL_GAIN = 1;
const GRIPS_GAIN = 1.6;
/** Hands that let go nearly upright meant upright. */
const UPRIGHT_WITHIN = 0.14;
const UPRIGHT_SECONDS = 0.6;
const FLY_LIMIT_METRES = 200;
/**
 * How far what the eyes were on was as the grab chose its centre: it sets the pace of the whole grab.
 * Following the distance as it shrinks braked before every object, and never went past one.
 */
let flightAway = 0;
const lookedAt = new Vector3();
let flying = false;
function chooseFlightCentre(): void {
  if (renderer.xr.isPresenting) {
    flying = turnAboutGaze(camera.getWorldPosition(gazeFrom), camera.getWorldDirection(gazeAlong));
  } else {
    // On a screen the camera always faces the subject: that is what the eyes are on.
    const focus = nav.focus();
    const at = focus === "system" ? null : subjectAt(focus);
    if (at && (focus === "iss" || focus === "home")) flying = turnAboutOwn(focus, at);
    else flying = focus !== "system" && !!at && nav.turnAbout(focus, at.clone().add(pivotOffset));
    pivotFocus = nav.focus();
  }
  const focus = nav.focus();
  const at = focus === "system" ? null : subjectAt(focus);
  flying &&= !!at;
  if (!flying || !at) return;
  lookedAt.copy(at).add(pivotOffset);
  flightAway = Math.max(0, rig.position.distanceTo(lookedAt) - (focus === "earth" ? EARTH_RADIUS : lookedAt.distanceTo(MOON_CENTRE) < 0.01 ? MOON_RADIUS : 0));
}
const wristLead: WristLead = { turn: 0, arm: 0 };
function navigateWithBoth(left: Hold, right: Hold, precision: number, seconds: number): void {
  const pair = pairMotion(left.last, right.last, left.smooth, right.smooth, headPoint);
  const a = left.wrist, b = right.wrist;
  const now = { ...pair, grips: a && b ? wristsTip(a.lastTurn, b.lastTurn, a.turn, b.turn, pair.right) : 0 };
  // A wrist that rolls swings the fingers, or drops under fingers that hold still, as on a throttle: the
  // arms travel only as far as both the wrists and the fingers do.
  const wrists = a && b ? pairMotion(a.lastAt, b.lastAt, a.at, b.at, headPoint) : pair;
  const part = () => ({ travel: 0, on: false });
  twoHands ??= { spread: part(), pull: part(), twist: part(), rise: part(), side: part(), roll: part(), grips: part() };
  let begins = false;
  // The wrists, or the arms: raising the arms turns the wrists too, and must not tip the view.
  const travelled = { pull: sharedStep(wrists.pull, pair.pull), rise: sharedStep(wrists.rise, pair.rise), side: sharedStep(wrists.side, pair.side) };
  if (wristsLead(wristLead, now.grips, Math.hypot(travelled.pull, travelled.rise), seconds)) now.pull = now.rise = now.side = 0;
  else now.grips = 0;
  for (const part of Object.keys(TWO_HAND_START) as TwoHandPart[]) {
    const state = twoHands[part];
    state.travel += part === "pull" || part === "rise" || part === "side" ? travelled[part] : now[part];
    if (!state.on && Math.abs(state.travel) >= TWO_HAND_START[part]) { state.on = true; begins = true; }
    if (!state.on) now[part] = 0;
  }
  // Each part of the gesture takes what the eyes are on as it begins, and keeps it until the hands let go.
  if (begins) chooseFlightCentre();
  nav.zoom(Math.exp(now.spread * SPREAD_GAIN * precision));
  nav.orbit(-now.twist * TWIST_GAIN * precision, now.grips * GRIPS_GAIN);
  if (now.roll !== 0) lean(now.roll * WHEEL_GAIN);
  travel(now, precision);
}
/** Lean the view; the edges darken meanwhile, for the stomach. */
function lean(angle: number): boolean {
  if (!nav.roll(angle)) return false;
  leanVeil.wanted = 0.55;
  return true;
}
const leanVeil = { wanted: 0, now: 0 };
let uprighting: { angle: number; elapsed: number } | null = null;
/** The head up again, without leaving the place: what « Redresser » does. */
function straighten(): boolean {
  const angle = -nav.lean();
  if (Math.abs(angle) < 1e-3) return false;
  uprighting = { angle, elapsed: 0 };
  return true;
}
function keepUprighting(seconds: number): void {
  if (uprighting) {
    const share = () => ease((uprighting?.elapsed ?? 0) / UPRIGHT_SECONDS);
    const before = share();
    uprighting.elapsed += seconds;
    if (!lean(uprighting.angle * (share() - before)) || uprighting.elapsed >= UPRIGHT_SECONDS) uprighting = null;
  }
  leanVeil.now += (leanVeil.wanted - leanVeil.now) * (1 - Math.exp(-seconds / 0.15));
  leanVeil.wanted = 0;
}
/** The observer's own movement: ahead where the eyes look, up and down, to the sides. */
function travel(now: PairMotion, precision: number): void {
  if (!flying) {
    // Out by the Earth and the Moon at their true distance: the pair stays the subject.
    nav.zoom(Math.exp(now.pull * PULL_GAIN * precision));
    nav.orbit(0, -now.rise * ORBIT_GAIN_VERTICAL * precision);
    if (now.side !== 0) {
      nav.leaveSeat();
      slidePivot(moveDelta.copy(now.right).multiplyScalar(now.side * precision).applyQuaternion(rig.quaternion), -sideGain());
    }
    return;
  }
  if (now.pull === 0 && now.rise === 0 && now.side === 0) return;
  // The pace follows how far what is looked at is: fast across the void, slow beside a pod.
  const across = Math.max(MOVE_GAIN_MIN, flightAway * MOVE_GAIN_PER_METRE);
  moveDelta.copy(now.right).multiplyScalar(now.side).setY(now.rise).applyQuaternion(rig.quaternion).multiplyScalar(-across);
  moveDelta.addScaledVector(camera.getWorldDirection(gazeAlong), now.pull * Math.max(FLY_GAIN_MIN, flightAway * FLY_GAIN));
  flyBy(moveDelta.multiplyScalar(precision));
}
/**
 * The eye goes this way. Into a globe, it stops at its surface and slides along it. What it turns
 * about used to go on through, and threw the eye out on the far side.
 */
function flyBy(delta: Vector3): void {
  const steps = 8;
  delta.multiplyScalar(1 / steps);
  flightEye.copy(rig.position);
  for (let step = 0; step < steps; step += 1) nav.keepClear(flightEye.add(delta));
  slidePivot(flightEye.sub(rig.position), 1, FLY_LIMIT_METRES);
}
const flightEye = new Vector3();
/** Hands made up by the page's API (smokes, desktop): each slides from one point to another. */
type MadeUpHand = { tip: number; anchor: Group; from: Vector3; to: Vector3; via: Vector3 | null; elapsed: number; seconds: number };
const madeUpHands = new Map<XRHandedness, MadeUpHand>();
function dragHand(handedness: "left" | "right", from: [number, number, number], to: [number, number, number], seconds = 0.5, via: [number, number, number] | null = null, tip = 0): boolean {
  if (renderer.xr.isPresenting || holds.has(handedness) || nav.moving()) return false;
  const anchor = new Group();
  anchor.position.set(...from);
  madeUpHands.set(handedness, { tip, anchor, from: new Vector3(...from), to: new Vector3(...to), via: via && new Vector3(...via), elapsed: 0, seconds });
  // As a real hand: on a maquette, it takes it.
  rig.updateMatrixWorld(true);
  const aim = atFingers(rig.localToWorld(new Vector3(...from))) ?? { mode: "turn" as const };
  if (aim.mode === "table") pressOn(aim, handedness);
  holds.set(handedness, { mode: aim.mode, target: aim.target, anchor, start: anchor.position.clone(), last: anchor.position.clone(), smooth: anchor.position.clone(), at: performance.now() });
  return true;
}
function moveMadeUpHands(seconds: number): void {
  for (const [handedness, hand] of madeUpHands) {
    hand.elapsed += seconds;
    const share = Math.min(1, hand.elapsed / hand.seconds);
    hand.anchor.rotation.x = hand.tip * share;
    if (!hand.via) hand.anchor.position.lerpVectors(hand.from, hand.to, share);
    else if (share < 0.5) hand.anchor.position.lerpVectors(hand.from, hand.via, share * 2);
    else hand.anchor.position.lerpVectors(hand.via, hand.to, share * 2 - 1);
    if (hand.elapsed < hand.seconds + 0.4) continue; // The filter catches up before the release.
    madeUpHands.delete(handedness);
    holds.delete(handedness);
  }
}
/** The hand is back: its gesture goes on from here, as if it had not moved meanwhile. */
function resumeHold(hold: Hold): void {
  hold.smooth.copy(hold.anchor.position);
  hold.last.copy(hold.smooth);
  hold.seen = hold.anchor.position.clone();
  hold.wrist = undefined; // Taken again where it is now.
}
function applyHolds(seconds: number): void {
  // A hand that turns its palm to the eyes mid-pinch is going for the system menu: let go.
  // Ninth headset test: the pinch "got lost" mid-gesture while the fingers stayed visibly pinched.
  // A hand pulling the world toward the face, or turning it, shows its palm for a moment; that
  // dropped the hold. Now only a still hand (it has not travelled) that keeps its palm to the eyes
  // for a quarter of a second lets go: that is how the system gesture is made.
  for (const [handedness, hold] of holds) {
    if (hold.releasedAt !== undefined && performance.now() - hold.releasedAt > RELEASE_GRACE_MS) {
      holds.delete(handedness);
      continue;
    }
    if (!hold.travelled && hold.anchor.position.distanceTo(hold.start) >= TAP_METRES) hold.travelled = true;
    const slot = xrInput.slots.find((entry) => entry.source?.handedness === handedness);
    const facing = !!slot?.source && systemGesture(slot.source);
    hold.palmFacing = facing ? (hold.palmFacing ?? 0) + seconds : 0;
    if (!hold.travelled && hold.palmFacing >= SYSTEM_GESTURE_SECONDS) {
      holds.delete(handedness);
      if (hold.mode === "turn") systemPinches += 1;
    }
  }
  const follow = 1 - Math.exp(-seconds / SMOOTH_SECONDS);
  let waiting = false;
  for (const [handedness, hold] of holds) {
    // Let go, or out of the headset's sight: a hand that drops or comes back elsewhere moves nothing.
    // Nor one whose fingers seem to part: either it is letting go, or the headset sees it badly.
    const slot = xrInput.slots.find((entry) => entry.source?.handedness === handedness);
    const lost = !!slot && (slot.pinchLostFor > 0 || slot.pinchOpenFor > 0);
    if (hold.releasedAt !== undefined || lost) { waiting = true; continue; }
    hold.seen ??= hold.anchor.position.clone();
    if (hold.seen.distanceTo(hold.anchor.position) > Math.max(0.05, HAND_LEAP * seconds)) resumeHold(hold);
    hold.seen.copy(hold.anchor.position);
    hold.smooth.lerp(hold.anchor.position, follow);
    const wrist = slot?.source?.hand ? slot.hand.joints["wrist"] : undefined;
    const arm = wrist?.visible ? wrist : slot?.source?.hand ? null : hold.anchor;
    if (!arm) hold.wrist = undefined;
    else if (!hold.wrist) hold.wrist = { at: arm.position.clone(), turn: arm.quaternion.clone(), lastAt: arm.position.clone(), lastTurn: arm.quaternion.clone() };
    else { hold.wrist.at.lerp(arm.position, follow); hold.wrist.turn.slerp(arm.quaternion, follow); }
    // A maquette held and pulled toward oneself (8 cm): dive into it (V3D-C5).
    if (hold.mode === "table" && hold.target?.startsWith("table:") && reach(hold.start) - reach(hold.smooth) > 0.08) {
      diveModel(hold.target.slice(6) as TableModelId);
      hold.mode = "turn";
      hold.target = undefined;
    }
    if (DRAG_TURNS.has(hold.mode) && hold.smooth.distanceTo(hold.start) >= TAP_METRES) {
      hold.mode = "turn";
      hold.target = undefined;
    }
  }
  headPoint.copy(camera.position);
  const precisionOf = (hold: Hold) => handPrecision(hold.smooth.distanceTo(hold.last) / Math.max(seconds, 1e-3));
  const left = holds.get("left");
  const right = holds.get("right");
  const both = left?.mode === "turn" && right?.mode === "turn";
  if (!both) {
    if (twoHands?.roll.on && Math.abs(nav.lean()) < UPRIGHT_WITHIN) straighten();
    twoHands = null;
  } else left.begun = right.begun = false; // The hand that stays takes its own centre again.
  if (nav.moving() || (both && waiting)) {
    // A jump is under way, or one of the two hands is away: the hands wait.
  } else if (both) {
    uprighting = null;
    navigateWithBoth(left, right, Math.max(precisionOf(left), precisionOf(right)), seconds);
  } else {
    for (const hold of holds.values()) {
      if (hold.mode !== "turn") continue;
      travelWithHand(hold, precisionOf(hold), seconds);
    }
  }
  for (const hold of holds.values()) {
    hold.last.copy(hold.smooth);
    hold.wrist?.lastAt.copy(hold.wrist.at);
    hold.wrist?.lastTurn.copy(hold.wrist.turn);
  }
}

let lastFocus = nav.focus();
/** 0: the near Moon, beside the fleet. 1: the true one, in the view of the Earth and the Moon. */
let moonChange = 0;
function frame(time: number, xrFrame?: XRFrame): void {
  const nowMs = performance.now();
  const frameMs = nowMs - previous;
  const seconds = Math.min(0.1, frameMs / 1000);
  previous = nowMs;
  elapsed += seconds;
  meter.tick(time);

  xrInput.setActive(!!xrFrame);
  xrInput.update(seconds);
  panel.visible = panelShown(); // The page chrome already says this on a screen.
  pokeNavButtons();
  readControllers(seconds);

  // The Earth turns at its real rate: re-aim it every ten seconds (a 2.5-arcminute step).
  orientTimer -= seconds;
  if (orientTimer <= 0) {
    orientTimer = 10;
    orientEarth();
  }
  earth.tick(elapsed);
  const black = applyIntro(seconds);
  moveMadeUpHands(seconds);
  applyHolds(seconds);
  keepUprighting(seconds);
  orbit.updateMatrixWorld(true);
  station.group.getWorldPosition(stationCentre);
  // The pivot a grab or a move chose stays until the view changes subject or jumps.
  if (nav.focus() !== pivotFocus || (nav.moving() && !nav.approaching())) pivotOffset.set(0, 0, 0);
  // A jump chooses its subject; the seat, and the Earth and Moon together, choose nothing.
  if (nav.moving() && !nav.approaching()) {
    const kind = nav.focus();
    selected = nav.home() || kind === "system" ? null : { kind };
  }
  pivotFocus = nav.focus();
  // 24 Dec: "a slightly plunging view, raised, so that I don't see all the bottom of the clock but
  // very well its top trigger point and the 3D beauty of the station". The view aims above the
  // fleet's centre, toward the hand at noon, and looks down on it (STATION_VIEW.lift).
  navCentre.copy(fleetAim()).add(pivotOffset);
  // On a screen the camera looks at what the view turns about (the dock, a machine), not always the fleet's centre.
  stationPoint.copy(navCentre);
  // Every frame: once a second, the eye that follows it hopped along with everything else in view.
  iss.move(now().getTime(), orientation);
  refreshNavTargets();
  refreshNavButtons();
  navInputs.chairYaw = chairHeading(seconds);
  const pose = nav.update(seconds, navInputs);
  rig.position.copy(pose.position);
  rig.quaternion.copy(pose.turn);
  if (pose.moving && pose.entry === null && (pose.fade > 0.55 || (pose.black > 0.9 && !pose.leaving))) bringPanel();
  camera.up.set(0, 1, 0).applyQuaternion(rig.quaternion); // On a screen, over a pole too.
  if (!renderer.xr.isPresenting && !pose.leaving) {
    // On a screen: a step back on the Moon at home, otherwise straight at the focus.
    if (pose.home && !pose.moving) {
      camera.position.copy(DESK_MOON_CAMERA);
      camera.lookAt(DESK_MOON_TARGET);
    } else if (pose.entry !== null) {
      // The arrival looks at its own subject, and lowers its eyes to the table as it sits down.
      const landed = ease((pose.entry - 0.7) / 0.3);
      rig.rotation.y = 0;
      camera.position.copy(DESK_MOON_CAMERA).multiplyScalar(landed);
      rig.updateMatrixWorld(true);
      camera.getWorldPosition(viewerPoint);
      deskGaze.copy(DESK_MOON_TARGET).sub(DESK_MOON_CAMERA).normalize();
      camera.lookAt(entry.gaze(pose.entry, entryGaze).lerp(deskGaze, landed).add(viewerPoint));
    } else {
      camera.position.set(0, 0, 0);
      const focusPoint = pose.focus === "station" ? stationPoint : pose.focus === "iss" && navInputs.issCentre ? navInputs.issCentre
        : pose.focus === "home" && navInputs.homeCentre ? navInputs.homeCentre : pose.focus === "system" ? navInputs.system.centre : pose.home ? DESK_MOON_TARGET : earthCentre;
      camera.lookAt(pose.focus === "station" || pose.home ? focusPoint : lookPoint.copy(focusPoint).add(pivotOffset));
    }
  }
  const closed = Math.max(black, pose.black);
  veilMaterial.uniforms.amount.value = Math.max(closed, pose.fade, leanVeil.now);
  if (panelOnScreen && !renderer.xr.isPresenting) {
    panel.quaternion.copy(camera.quaternion);
    panel.position.set(0, 0.05, -0.55).applyQuaternion(camera.quaternion).add(camera.position);
  }
  veilMaterial.uniforms.centre.value = closed > pose.fade ? 1 : 0.12;
  veil.visible = veilMaterial.uniforms.amount.value > 0.002;
  // One Moon at a time: the change belongs to the view of the pair, never to the distance alone.
  moonChange = Math.min(1, Math.max(0, moonChange + (pose.focus === "system" ? seconds : -seconds) / MOON_CHANGE_SECONDS));
  const moons = moonShares(moonChange);
  earthMoon.setShare(moons.far);
  moonBall.setOpacity(moons.near);
  orbit.visible = moonChange < 0.5;
  const farShare = earthMoon.share(pose.position);
  // The Sun's disc stays in its direction, never a lamp standing between the eye and the Earth.
  sun.group.position.copy(sunNow).multiplyScalar(SUN_FAR).addScaledVector(pose.position, farShare);
  beacon.visible = (!pose.home || pose.moving) && pose.entry === null && moonChange < 0.5;
  // The beacon keeps a readable size from afar: about two degrees of view wherever the eye is.
  beacon.scale.setScalar(Math.min(60, Math.max(1, pose.position.distanceTo(beacon.position) / 6)));
  camera.getWorldPosition(viewerPoint);
  // The sky is around the observer wherever they go: never a ball seen from outside (ninth test).
  realSky.group.position.copy(viewerPoint);
  nestor?.tick(seconds);
  tickNestorBoard(seconds);
  station.setSun(sunNow);
  station.tick(elapsed, viewerPoint, selected?.id?.startsWith("module:") ? selected.id.slice(7) : null);
  satellites.tick(seconds, Date.now());
  dock.tick(elapsed, seconds, viewerPoint);
  const houseClose = !!houseLive.view().house && moonChange < 0.5 && homeCentre.distanceTo(viewerPoint) < HOUSE_NEAR;
  houseOpen = reducedMotion ? Number(houseClose) : Math.min(1, Math.max(0, houseOpen + (houseClose ? seconds : -seconds) / HOUSE_RISE_SECONDS));
  houseRoot.visible = houseOpen > 0.01;
  if (homeLight) homeLight.visible = !houseRoot.visible; // The house takes the light's place.
  if (houseRoot.visible) { house.group.scale.setScalar(Math.max(0.01, ease(houseOpen))); house.tick(seconds, Date.now()); }
  // 24 Dec: the table looked skewed when the chair did not face the scene's front. In the headset
  // it turns once to where the head looks, just after sitting down or coming back; then it stays.
  if (!renderer.xr.isPresenting) { seatedFor = 0; table.face(0, seatOrigin); }
  else if (!pose.home || pose.moving) seatedFor = 0;
  else if (seatedFor < TABLE_SETTLE) {
    seatedFor += seconds;
    if (seatedFor >= TABLE_SETTLE) {
      camera.getWorldDirection(seatGaze);
      // Looking straight up or down gives no heading: wait for the next frame.
      if (Math.hypot(seatGaze.x, seatGaze.z) < 0.35) seatedFor = TABLE_SETTLE - 0.001;
      else {
        const heading = Math.atan2(-seatGaze.x, -seatGaze.z);
        table.face(heading, viewerPoint);
        chairYaw = heading;
        placePanel(heading, viewerPoint); // The rig sits at the origin, unturned: the same frame.
      }
    }
  }
  // The table belongs to the seat: it goes out as the observer really leaves it, not at the first
  // tremble of a hand (1 January 2027: "I just move my hands, and hop, the console disappears").
  table.setShare(tableShare());
  table.group.visible = tableShare() > 0.01;
  if (!table.group.visible) table.lift(null);
  if (table.group.visible) table.tick(seconds, introWanted ? ease((introElapsed - ENTRY_HOLD_SECONDS - 6) / 3) : 1, viewerPoint);
  const shown = screen.shown();
  if (shown) {
    const subject = screenSubject(shown);
    // Sixth test: around the station, every card shows in one fixed place above it.
    let pinAt: Vector3 | null = null;
    // A dock fiche stands beside the dock (it is a fleet span away from the fleet's centre).
    // 24 Dec: close to a machine, a pod's fiche opened by the fleet's centre, beyond the orbits:
    // "I have to turn my head very far to see it" (and picking another pod seemed to do nothing).
    // The fixed place is for the overview only; once the view has moved in, the fiche opens near
    // the eye, beside its subject, like everywhere else.
    if (nav.focus() === "station" && !shown.startsWith("dock") && shown !== "help" && pivotOffset.lengthSq() < 0.01) {
      cardRight.set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(cardQuaternion));
      // The observer's own up, not the scene's: over the pole, the card slid off to the edge.
      cardRight.addScaledVector(camera.up, -cardRight.dot(camera.up));
      if (cardRight.lengthSq() < 1e-6) cardRight.set(1, 0, 0).applyQuaternion(rig.quaternion);
      pinAt = stationCentre.clone().addScaledVector(cardRight.normalize(), CARD_RIGHT).addScaledVector(camera.up, CARD_ABOVE);
    }
    if (subject) screen.place(subject, camera, pinAt, nav.moving()); else closeSatellite();
  }
  updateHighlights();
  if (iss.reading().latDeg !== null) searchIssPasses();
  // The pair's card comes with the view, and leaves with it.
  // The help speaks of the place the eye is in: it follows.
  if (screen.shown() === "help") screen.openCard("help", helpCard());
  if (pose.focus !== lastFocus) {
    if (pose.focus === "system") openEarthMoonCard();
    else if (screen.shown() === "earth-moon") closeSatellite();
    lastFocus = pose.focus;
  }

  for (const { handedness, mesh } of contactLights) {
    const hold = renderer.xr.isPresenting ? holds.get(handedness) : undefined;
    mesh.visible = !!hold && hold.releasedAt === undefined;
    if (hold && mesh.visible) hold.anchor.getWorldPosition(mesh.position);
  }
  for (const pulse of pulses) {
    if (pulse.age >= 1) continue;
    pulse.age = Math.min(1, pulse.age + seconds * 2.2);
    pulse.mesh.scale.setScalar(1 + pulse.age * 3);
    // It stays on the fingers: the rig moves while orbiting, the fingers move with it.
    if (pulse.follow) pulse.follow.getWorldPosition(pulse.mesh.position);
    (pulse.mesh.material as MeshBasicMaterial).opacity = 0.9 * (1 - pulse.age);
    pulse.mesh.visible = pulse.age < 1;
  }

  liveTimer -= seconds;
  if (liveTimer <= 0) {
    liveTimer = 1;
    applyLive(); // Freshness changes with the clock, even without a new read.
    applyGpu();
    applyOrbits();
    ageInventory();
    applyDock();
    applyHouse();
    renderTwin(); // The sentence waits its minute; the ribbon follows the data.
    // Ninth headset test: selected, the ISS shows its way ahead and its track over the ground.
    iss.setSelected(nav.focus() === "iss" || screen.shown() === "iss");
    const pass = issPasses?.next ?? null;
    iss.setHomePass(pass && { riseMs: pass.rise.atMs, topMs: pass.top.atMs, setMs: pass.set.atMs, ...HOME, label: passLabel(pass) });
    iss.update(now().getTime(), orientation);
    iss.setTagVisible(nav.focus() !== "iss"); // Up close, its card says it all.
    refreshCard();
  }

  panelTimer -= seconds;
  if (panelTimer <= 0) {
    panelTimer = 1; // A canvas upload: once a second is plenty and spares the frame budget.
    paintPanel();
    const reading = meter.reading();
    const cloudNote = cloudState.attribution ? ` · Nuages : ${cloudWords()} · ${cloudState.attribution}` : "";
    readout.textContent = `${demo ? "DÉMO, données fictives · " : ""}${reading.fps ?? "–"} images/s · Soleil au zénith : ${latLonWords(subsolar)}${cloudNote}`;
  }

  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

// ---------------------------------------------------------------- read-only probe for smokes
declare global {
  interface Window {
    graphysxStation?: {
      state(): Record<string, unknown>;
      /** Core's agentx.ecosystem-live payload, or null when the source is unavailable. */
      setLiveState(value: unknown): boolean;
      /** Core's GPU telemetry (gpu-status shape), or null when unavailable. */
      setGpuStatus(value: unknown): boolean;
      /** Core's agentx.orbit-live/v1 payload, or null when unavailable. */
      setOrbitState(value: unknown): boolean;
      setHostInventory(value: unknown): boolean;
      /** Core's dock projection (AgentX V3D-A1, `/owner/work/data/dock`), or null when Core is silent. */
      setDockState(value: unknown): boolean;
      /** Go to the dock: dive to the fleet if needed, then frame the dock. */
      focusDock(): boolean;
      /** Open a dock object's fiche (`dock`, `dock:task:<id>`, `dock:convoy:<id>`, `dock:pile:<epic>`, …). */
      openDockItem(id: string): boolean;
      /** The keyboard's focus ring on a dock object (null clears it). */
      focusDockItem(id: string | null): boolean;
      /** Keyboard focus to the ribbon of action (key R). */
      focusRibbon(): boolean;
      /** Stop pulses and rotations (also follows the system's reduced-motion preference). */
      setReducedMotion(on: boolean): boolean;
      /** The dock's objects where they are now (world), as a ray would aim at them. */
      dockTargets(): { id: string; kind: string; position: [number, number, number]; grips: [number, number, number][] }[];
      /** A quick pinch along a ray (world origin, direction): what a hand or a trigger does on release. */
      pinch(origin: [number, number, number], direction: [number, number, number]): { mode: string; target?: string };
      /** Lift a maquette of the table (overview), or put it back with null. */
      liftModel(id: "dock" | "station" | "house" | "city" | null): boolean;
      /** Dive from the table into the dock or the station. */
      diveModel(id: "dock" | "station" | "house" | "city"): boolean;
      /** The table's targets where they are now (world). */
      tableTargets(): { id: string; kind: string; position: [number, number, number] }[];
      /** Gestures as calls: dive into the station, come back to the Moon, turn, zoom. */
      dive(): boolean;
      /** Back to the previous view (the Retour button). */
      back(): boolean;
      surface(): boolean;
      nestorReach(id: string): { button: number[]; finger: number[] | null } | null;
      turn(radians: number): void;
      /** Orbit the focus (radians, around the vertical, then up or down). */
      orbit(yaw: number, pitch: number): void;
      /** Make the Earth the focus. */
      focusEarth(): boolean;
      focusHouse(): boolean;
      goToPlace(id: PlaceId): boolean;
      /** Back off until the Earth and the Moon are both in view, at their true distance. */
      focusEarthMoon(): boolean;
      zoom(factor: number): void;
      move(right: number, up: number, forward: number): boolean;
      /** A made-up pinching hand sliding from one point to another (metres, from the head), as the gestures read it. */
      /** What both hands do in the headset as they start: turn about what is seen in this direction (world). */
      lookToward(direction: [number, number, number]): boolean;
      dragHand(handedness: "left" | "right", from: [number, number, number], to: [number, number, number], seconds?: number, via?: [number, number, number] | null, tip?: number): boolean;
      /** The head up again, where the view is. */
      straighten(): boolean;
      /** Open a satellite's screen (as a held pinch would), or close it. */
      openSatellite(id: string): boolean;
      /** Open a module's fiche (ugfrank, ugalien, ugbrutal, or an edge pod). */
      openModule(id: string): boolean;
      modulePosition(id: string): [number, number, number] | null;
      eyePosition(): [number, number, number];
      help(): boolean;
      /** Orbit the real ISS (false when it is not drawn). */
      focusIss(): boolean;
      /** Fly down to home, Québec City's light on the globe. */
      focusHome(): boolean;
      /** The house on the Earth, as Core will serve it (V3D-F1); null when it is silent. */
      setHouseState(value: unknown): boolean;
      openHouseItem(id: string): boolean;
      houseTargets(): { id: string; kind: string; name: string; position: number[]; size: number }[];
      /** Nothing chosen any more, as a tap on empty space; or this subject, as a tap on it, without the jump. */
      letGo(): void;
      /** Where the fleet's centre stands on the picture, from -1 to 1 both ways. */
      fleetInView(): [number, number];
      choose(kind: "earth" | "station" | "iss" | "home"): void;
      closeSatellite(): void;
      /** Flash a satellite, its beam and its machine's moon, as if its job had just run. */
      pulseSatellite(id: string): boolean;
      /** What a ray (world origin, direction) would pick right now. */
      aim(origin: [number, number, number], direction: [number, number, number]): { mode: string; target?: string };
      /** Core's dated cloud map: a same-origin image and its `/api/station/clouds/meta` answer. */
      setCloudMap(url: string, meta: unknown): Promise<boolean>;
      /** The ISS's orbital elements (a TLE body), as the SBQC proxy serves them. */
      setIssTle(text: string): Promise<boolean>;
    };
  }
}
window.graphysxStation = {
  state: () => ({
    lot: "NVR-C7",
    nestor: nestor && { ...nestor.view(), shown: nestor.group.visible },
    nestorBoard: nestorBoard?.state() ?? null,
    xr: xrSession.snapshot.phase,
    frames: meter.reading().frames,
    fps: meter.reading().fps,
    pinches,
    lastPinchHand,
    hands,
    controllers,
    requestedHz,
    activeHz,
    rateNote,
    earth: earth.status(),
    earthMaps: earth.mapWidths(),
    inventory: inventory ? inventory.hosts.map((host) => ({ id: host.id, stale: host.stale, stacks: host.stacks.length })) : null,
    frozenAt: frozenAt === null ? null : new Date(frozenAt).toISOString(),
    subsolar: { latDeg: Number(subsolar.latDeg.toFixed(3)), lonDeg: Number(subsolar.lonDeg.toFixed(3)) },
    station: { modules: station.moduleIds.length, reactors: station.reactors(), districts: station.districts(), links: station.links(), live: live.view()?.status ?? "none", pollCore },
    satellites: satellites.summary(),
    dock: { ...dock.summary(), twin: twin.summary() },
    table: table.summary(),
    house: { ...house.summary(), visible: houseRoot.visible, open: houseOpen },
    nav: nav.snapshot(),
    eye: rig.position.toArray().map((value) => Number(value.toFixed(3)) + 0),
    facing: { yaw: rig.rotation.y + 0, tilt: rig.rotation.x + 0, roll: rig.rotation.z + 0 }, // No minus zero.
    selected: selected ? selected.id ?? selected.kind : null,
    chosenSign: chosenSign.mesh.visible,
    lean: nav.lean(),
    places: places.map(({ id, role }) => `${role}:${id}`),
    lit: highlights.filter((highlight) => highlight.ring.visible).map((highlight) => highlight.tag.text),
    pivot: pivotOffset.toArray().map((value) => Number(value.toFixed(3)) + 0),
    intro: Number((introElapsed / INTRO_SECONDS).toFixed(3)),
    screen: screen.shown(),
    screenOff: screen.shown() ? Number((camera.getWorldDirection(new Vector3()).angleTo(screen.mesh.position.clone().sub(camera.getWorldPosition(new Vector3()))) * 180 / Math.PI).toFixed(1)) : null,
    screenDegrees: screen.shown() ? Number(screen.apparentDegrees(camera).toFixed(1)) : null,
    screenOpenedBy: screenHeldBy,
    holds: holds.size,
    clouds: { ...cloudState },
    sky: realSky.summary(),
    iss: { ...iss.reading(), world: iss.worldPosition(), passes: issPasses, homeWay: iss.homeWay() },
    earthMoon: { ...earthMoon.reading(), moons: moonShares(moonChange) },
    scale: { earthRadius: EARTH_RADIUS, earthDistance: EARTH_DISTANCE, moonRadius: Number(MOON_RADIUS.toFixed(3)), stationSpan: STATION_SPAN },
    demo,
  }),
  setCloudMap,
  setIssTle: (text) => iss.setTle(text, now().getTime()),
  dive: () => nav.dive(station.group.getWorldPosition(stationCentre)),
  back: () => nav.back(),
  surface: () => nav.surface(),
  /** A button of Nestor's request and the right fingertip, in the rig's frame, for the checks. */
  nestorReach: (id) => {
    const at = nestorBoard?.buttonAt(id);
    const tip = xrInput.slots.find((slot) => slot.source?.hand && slot.source.handedness === "right")?.hand.joints["index-finger-tip"];
    return at ? { button: rig.worldToLocal(at).toArray(), finger: tip ? rig.worldToLocal(tip.getWorldPosition(new Vector3())).toArray() : null } : null;
  },
  turn: (radians) => nav.orbit(radians, 0),
  orbit: (deltaYaw, deltaPitch) => nav.orbit(deltaYaw, deltaPitch),
  focusEarth: showEarth,
  focusHouse: () => pressNavButton("house"),
  goToPlace: (id) => places.some((place) => place.id === id) && goToPlace(id),
  zoom: (factor) => nav.zoom(factor),
  move: moveView,
  dragHand,
  straighten,
  lookToward: (direction) => turnAboutGaze(rig.position.clone(), new Vector3(...direction).normalize()),
  openSatellite: (id) => openSatellite(id, "api"),
  openModule: (id) => openModule(id, "api"),
  modulePosition: (id) => station.anchorOf(id)?.getWorldPosition(new Vector3()).toArray() ?? null,
  eyePosition: () => camera.getWorldPosition(new Vector3()).toArray(),
  help: () => pressNavButton("help"),
  focusIss: () => { refreshNavTargets(); return !!navInputs.issCentre && nav.focusIss(rig.position, navInputs.issCentre) && openIssCard("api"); },
  focusEarthMoon,
  letGo: () => { selected = null; },
  fleetInView: () => {
    const { x, y } = fleetAim().clone().project(camera);
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
  },
  choose: (kind) => { selected = { kind }; },
  focusHome,
  setHouseState,
  openHouseItem: (id) => openHouseItem(id),
  houseTargets: () => house.targets().map((target) => ({ ...target, position: target.position.toArray() })),
  closeSatellite,
  pulseSatellite: (id) => satellites.pulse(id),
  aim: (origin, direction) => aimAt(new Vector3(...origin), new Vector3(...direction).normalize()),
  setLiveState,
  setGpuStatus,
  setOrbitState,
  setHostInventory,
  setDockState,
  focusDock,
  openDockItem: (id) => openDockItem(id, "api"),
  focusDockItem,
  focusRibbon: () => twin.focusRibbon(),
  setReducedMotion,
  dockTargets: () => dock.targets().map((target) => ({ id: target.id, kind: target.kind, position: target.position.toArray().map((value) => Number(value.toFixed(4))) as [number, number, number], grips: target.grips.map((grip) => grip.toArray()) })),
  liftModel,
  diveModel,
  tableTargets: () => table.targets().map((target) => ({ id: target.id, kind: target.kind, position: target.position.toArray().map((value) => Number(value.toFixed(4))) as [number, number, number] })),
  pinch: (origin, direction) => {
    const aim = aimAt(new Vector3(...origin), new Vector3(...direction).normalize());
    if (aim.mode === "satellite" || aim.mode === "module" || aim.mode === "dock" || aim.mode === "table" || aim.mode === "house") pressOn(aim, "api");
    else tapOn(aim);
    return { mode: aim.mode, target: aim.target };
  },
};
