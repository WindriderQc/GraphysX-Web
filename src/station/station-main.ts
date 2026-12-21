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
 * - NVR-C6: the hands. The observer orbits what they look at: pinch empty space and drag to orbit;
 *   pinch with both hands and spread to
 *   zoom (capped); aim and pinch the station from the Moon to dive into it, the Moon beacon from
 *   the station to come back; pinch a satellite and hold to read its screen, release to close.
 *   Controllers do the same with the trigger. Every gesture is also a `graphysxStation` call.
 * - NVR-C7: the entry. Black, the Sun rises behind the Earth, the satellites light one by one,
 *   in eight seconds, replayed on entering the headset (`?intro=0` skips it). The dive lasts two
 *   seconds, eased, with the edges of the view darkened while moving.
 * - NVR-B3 (scene side): with `?live=core` the clouds are Core's dated map (`/api/station/clouds`),
 *   checked every ten minutes, shown with its date and "Contains modified EUMETSAT data"; until
 *   then, and whenever Core has none, the fixed map stays and says so.
 * - `?demo=1`: made-up satellites and reactors to try the headset without Core, labelled DÉMO
 *   everywhere; ignored when `?live=core`.
 * Design and lots: agentx-home backlog/architecture/2026-12-19-nestor-vr/.
 */
import {
  AdditiveBlending, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, RingGeometry, Scene, ShaderMaterial, SphereGeometry,
  SRGBColorSpace, TextureLoader, Vector3, WebGLRenderer, BackSide, type Object3D,
} from "three";
import { VrInputRig, type VrInputAction } from "../xr/vr-input";
import { VrSessionController, type VrSessionPhase } from "../xr/vr-session";
import { QUEST_PROFILES, negotiateQuestRate } from "../xr/quest-profile";
import { createMoonBall, createMoonGround, createSun, fadeGround } from "./celestial";
import { createRealSky } from "./sky";
import { createRealIss } from "./iss";
import { createEarth } from "./earth";
import { FrameMeter } from "./frame-meter";
import { createStarField } from "./star-field";
import { earthOrientation, subsolarPoint, type SubsolarPoint } from "./sun-position";
import { createStationModel, STATION_GPUS } from "./station-model";
import { createOrbitLiveState, gpuFor, parseCloudMeta, parseGpuStatus, reactorLook, unwrapCoreEnvelope, type GpuStatus } from "./station-data";
import { createSatellites } from "./satellites";
import { demoGpus, demoOrbits } from "./station-demo";
import { createSatelliteScreen } from "./satellite-screen";
import { createNavigator } from "./station-nav";
import { ease, pickByAngle, pinchScale, yawDelta, type AimCandidate } from "./station-gestures";
import { createEcosystemLiveState } from "../ecosystem-live-state";

const PROFILE = "quality" as const;
const params = new URLSearchParams(window.location.search);
const pollCore = params.get("live") === "core";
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
scene.add(rig);
rig.add(camera);

// The Sun keeps one direction in the scene: from the left, a little above the horizon, so the
// Earth shows its terminator and its night side to the observer.
const SUN_DIRECTION = new Vector3(-1, 0.2, 0.06).normalize();
// Entry scene: the Sun starts hidden behind the Earth and rises past its left limb.
const SUN_BEHIND_EARTH = new Vector3(-0.08, 0.24, -1).normalize();
const sunNow = SUN_DIRECTION.clone();
scene.add(new HemisphereLight("#8aa2d8", "#0a0a0c", 0.18));
const sunlight = new DirectionalLight("#fff3e2", 2.6);
sunlight.position.copy(SUN_DIRECTION).multiplyScalar(50);
scene.add(sunlight);

const stars = createStarField();
scene.add(stars.group);
const sun = createSun(SUN_DIRECTION);
scene.add(sun.group);
const ground = createMoonGround();
scene.add(ground.mesh);

// Scale (after the first headset test): far enough that the eyes read a planet, not a ball in
// the room. The Earth is 24 m in radius, 126 m away: 22 degrees wide above the lunar horizon (an
// artistic distance; the real one would make it 2 degrees). The Moon keeps its true proportion
// to it (0.273), as a ball under the seat that shows once the observer leaves. The station is a
// 3.4 m model, made to be looked at and reached.
const SKY_SCALE = 7.5;
const EARTH_RADIUS = 3.2 * SKY_SCALE;
const EARTH_DISTANCE = 126;
const SEAT_HEIGHT = 1.25;
const MOON_RADIUS = EARTH_RADIUS * 0.273;
const STATION_WORLD_SCALE = 2;
const STATION_SPAN = 1.7 * STATION_WORLD_SCALE;
const earth = createEarth({ radius: 3.2, sunDirection: SUN_DIRECTION });
earth.group.scale.setScalar(SKY_SCALE);
earth.group.position.set(0, 2.6, -10).normalize().multiplyScalar(EARTH_DISTANCE); // A little above the horizon.
scene.add(earth.group);
const moonBall = createMoonBall(MOON_RADIUS);
moonBall.mesh.position.set(0, -SEAT_HEIGHT - MOON_RADIUS, 0);
moonBall.setOpacity(0);
scene.add(moonBall.mesh);
// Never contact the public TLE proxy from Core, including on the six-hour refresh.
const iss = createRealIss(3.2);
earth.group.add(iss.group);
if (params.get("iss") !== "0") {
  const refreshIss = () => { void iss.load(now().getTime(), pollCore ? "core" : "sbqc"); };
  refreshIss();
  window.setInterval(refreshIss, 6 * 3600_000);
}
// The real sky, turned with the Earth (stars, figures, planets; adapted from ArtX).
const realSky = createRealSky(1500);
scene.add(realSky.group);
let subsolar: SubsolarPoint = subsolarPoint(now());
const orientation = new Quaternion();
function orientEarth(): void {
  subsolar = subsolarPoint(now());
  earth.setOrientation(earthOrientation(subsolar, SUN_DIRECTION, undefined, orientation));
  realSky.update(now(), orientation);
}
orientEarth();
earth.ready.catch(() => { /* status() reports the failure; the sky stays usable. */ });

// ---------------------------------------------------------------- the station (C3, C4)
// Low orbit, inclined like the ISS. An artistic period of ten minutes: it moves, but slowly
// enough to follow and, later, to reach for.
const ORBIT_RADIUS = 4.3;
const ORBIT_PERIOD_S = 600;
const orbit = new Group();
orbit.name = "Station.Orbit";
orbit.rotation.z = (51.6 * Math.PI) / 180;
orbit.rotation.y = 0.6;
earth.group.add(orbit);
const station = createStationModel();
station.group.scale.setScalar(STATION_WORLD_SCALE / SKY_SCALE);
station.group.position.set(ORBIT_RADIUS, 0, 0);
station.group.rotation.y = Math.PI / 2;
orbit.add(station.group);
const viewStation = params.get("view") === "station";

const live = createEcosystemLiveState();
const orbits = createOrbitLiveState();
const satellites = createSatellites(station.group, (id) => station.anchorOf(id));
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
// When Core serves this page (lot NVR-B2), read its routes on the same origin every ten seconds.
const demo = !pollCore && params.get("demo") === "1";
async function pollOnce(): Promise<void> {
  const read = async (url: string): Promise<unknown> => {
    const response = await fetch(url, { credentials: "same-origin", headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
  };
  try { setLiveState(await read("/api/nerve-center/ecosystem/live")); } catch { setLiveState(null); }
  try { setGpuStatus(await read("/api/nerve-center/inference/gpu-status")); } catch { setGpuStatus(null); }
  try { setOrbitState(await read("/api/nerve-center/orbits/live")); } catch { setOrbitState(null); }
}
if (demo) {
  const feed = () => { setOrbitState(demoOrbits(Date.now())); setGpuStatus(demoGpus(Date.now())); };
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
  const at = new Date(cloudState.acquiredAt);
  const words = `${at.getUTCDate()} ${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][at.getUTCMonth()]} ${String(at.getUTCHours()).padStart(2, "0")} h ${String(at.getUTCMinutes()).padStart(2, "0")} UTC`;
  return cloudState.stale ? `${words} (périmés)` : words;
}
if (pollCore) {
  void pollOnce();
  window.setInterval(() => { void pollOnce(); }, 10_000);
}

// Pinch feedback: a short expanding ring where the pinch happened. A small fixed pool.
const pulses = Array.from({ length: 4 }, () => {
  const mesh = new Mesh(
    new RingGeometry(0.018, 0.024, 40),
    new MeshBasicMaterial({ color: "#9ff3dc", transparent: true, opacity: 0, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }),
  );
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, age: 1 };
});

// ---------------------------------------------------------------- where the observer stands (C6, C7)
const earthCentre = earth.group.position.clone();
// The station is first seen from its sunlit side.
const nav = createNavigator({
  earthCentre,
  earthRadius: EARTH_RADIUS,
  stationYaw: Math.atan2(SUN_DIRECTION.x, SUN_DIRECTION.z),
  stationSpan: STATION_SPAN,
  keepOut: { centre: moonBall.mesh.position, distance: MOON_RADIUS + SEAT_HEIGHT },
});
const stationCentre = new Vector3();
const navInputs = {
  stationCentre,
};
if (viewStation) { nav.dive(); nav.settle(); }

// The Moon beacon: where the observer sat. Seen from the station, pinch it to come back.
const beacon = new Mesh(
  new RingGeometry(0.16, 0.22, 48),
  new MeshBasicMaterial({ color: "#cfe4ff", transparent: true, opacity: 0.8, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }),
);
beacon.name = "Station.MoonBeacon";
beacon.position.set(0, -0.35, 0);
beacon.rotation.x = -Math.PI / 2;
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

const INTRO_SECONDS = 8;
const introWanted = params.get("intro") !== "0";
let introElapsed = introWanted ? 0 : INTRO_SECONDS;
function restartIntro(): void { if (introWanted) introElapsed = 0; }
function applyIntro(seconds: number): number {
  introElapsed = Math.min(INTRO_SECONDS, introElapsed + seconds);
  const t = introElapsed;
  // 0–1.6 s out of black; 0.6–5.5 s the Sun rises past the Earth; 4–7.5 s satellites light up.
  const sweep = ease((t - 0.6) / 4.9);
  sunNow.copy(SUN_BEHIND_EARTH).lerp(SUN_DIRECTION, sweep).normalize();
  earth.setSunDirection(sunNow);
  sunlight.position.copy(sunNow).multiplyScalar(50);
  sunlight.intensity = 2.6 * (0.15 + 0.85 * sweep);
  sun.group.position.copy(sunNow).multiplyScalar(700);
  satellites.setReveal((t - 4) / 3.5);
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
panel.position.set(0, -0.42, -0.7);
panel.rotation.x = -0.45;
rig.add(panel);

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

const xrInput = new VrInputRig(renderer, onXrAction);
rig.add(xrInput.group);

// A held pinch: what it grabbed, and where the hand was (in the tracking space of the rig).
type Hold = { mode: "turn" | "satellite" | "station" | "beacon" | "earth"; anchor: Object3D; start: Vector3; last: Vector3; at: number; target?: string };
const holds = new Map<XRHandedness, Hold>();
let zoomBase: { distance: number; applied: number } | null = null;
const rayOrigin = new Vector3();
const rayDirection = new Vector3();
const rayQuaternion = new Quaternion();
const TAP_SECONDS = 0.6;
const TAP_METRES = 0.05;

/**
 * What a ray would pick. Small things first (satellites while orbiting the station, the station,
 * the Moon beacon), with generous cones so a near miss lands; then the Earth's disc. Nothing:
 * the pinch orbits.
 */
function aimAt(origin: Vector3, direction: Vector3): { mode: Hold["mode"]; target?: string } {
  if (nav.moving()) return { mode: "turn" };
  station.group.getWorldPosition(stationCentre);
  const small: { mode: Hold["mode"]; target?: string; candidate: AimCandidate }[] = [];
  if (nav.focus() === "station") {
    for (const entry of satellites.targets()) small.push({ mode: "satellite", target: entry.id, candidate: { position: entry.position, maxAngle: 0.09 } });
  } else {
    small.push({ mode: "station", candidate: { position: stationCentre, maxAngle: 0.14 } });
  }
  if (!nav.home()) small.push({ mode: "beacon", candidate: { position: beacon.getWorldPosition(new Vector3()), maxAngle: 0.12 } });
  const index = pickByAngle(origin, direction, small.map((entry) => entry.candidate));
  if (index >= 0) return { mode: small[index].mode, target: small[index].target };
  if (nav.focus() !== "earth") {
    const distance = Math.max(EARTH_RADIUS * 1.01, origin.distanceTo(earthCentre));
    if (pickByAngle(origin, direction, [{ position: earthCentre, maxAngle: Math.asin(EARTH_RADIUS / distance) }]) === 0) return { mode: "earth" };
  }
  return { mode: "turn" };
}

function openSatellite(id: string, by: XRHandedness | "api"): boolean {
  const entry = satellites.targets().find((target) => target.id === id) ?? null;
  if (!entry) return false;
  screen.open(entry.satellite, Date.now());
  screenHeldBy = by;
  return true;
}
function closeSatellite(): void {
  screen.close();
  screenHeldBy = null;
}

function onXrAction(event: VrInputAction): void {
  // With hands, the Quest's pinch reaches the rig as a "grab" (VrInputRig maps a hand's native
  // select there); with controllers, the trigger is "select" and the grip button is ignored.
  const pinch = event.source.hand ? event.action === "grab" : event.action === "select";
  if (!pinch) return;
  if (event.phase === "end") {
    const hold = holds.get(event.handedness);
    holds.delete(event.handedness);
    zoomBase = null;
    if (!hold || event.cancelled) { if (screenHeldBy === event.handedness) closeSatellite(); return; }
    const tap = (performance.now() - hold.at) / 1000 < TAP_SECONDS && hold.start.distanceTo(event.anchor.position) < TAP_METRES;
    if (hold.mode === "satellite" && screenHeldBy === event.handedness) closeSatellite();
    if (hold.mode === "station" && tap) nav.dive();
    if (hold.mode === "beacon" && tap) nav.surface();
    if (hold.mode === "earth" && tap) nav.focusEarth(rig.position);
    return;
  }
  if (event.cancelled) return;
  if (event.ray.visible) {
    event.ray.getWorldPosition(rayOrigin);
    event.ray.getWorldQuaternion(rayQuaternion);
    rayDirection.set(0, 0, -1).applyQuaternion(rayQuaternion);
  } else {
    // No valid pointing ray (a hand held low or turned in): aim from the eyes through the fingers.
    camera.getWorldPosition(rayOrigin);
    event.anchor.getWorldPosition(rayDirection).sub(rayOrigin).normalize();
  }
  const aim = aimAt(rayOrigin, rayDirection);
  holds.set(event.handedness, {
    ...aim, anchor: event.anchor, start: event.anchor.position.clone(), last: event.anchor.position.clone(), at: performance.now(),
  });
  if (aim.mode === "satellite" && aim.target) openSatellite(aim.target, event.handedness);
  pinches += 1;
  lastPinchHand = event.handedness;
  event.anchor.getWorldPosition(anchorPoint);
  const pulse = pulses.find((entry) => entry.age >= 1) ?? pulses[0];
  pulse.mesh.position.copy(anchorPoint);
  pulse.mesh.quaternion.copy(camera.quaternion);
  pulse.mesh.visible = true;
  pulse.age = 0;
}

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
    restartIntro();
    xrInput.setActive(session.visibilityState === "visible");
  },
  onInterrupted: () => xrInput.setActive(false),
  onEnded: () => {
    xrInput.setActive(false);
    meter.reset();
    hands = 0;
    controllers = 0;
    resize();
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
  context.fillText(demo ? "DÉMO · données fictives" : "Station · ciel réel", 36, 66);
  context.font = "500 30px system-ui, sans-serif";
  const ok = fps !== null && fps >= target - 2;
  context.fillStyle = fps === null ? "#9aa6c4" : ok ? "#7ff0b8" : "#ffb35c";
  context.fillText(`${fps ?? "–"} images/s (cible ${target}) · pire ${reading.worstMs ?? "–"} ms`, 36, 118);
  context.fillStyle = "#c9d3ee";
  context.fillText(`${clockWords()} · Soleil au zénith : ${latLonWords(subsolar)}`, 36, 166);
  context.fillText(`Nuages : ${cloudWords()} · Station : ${stationWords()}`, 36, 214);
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
const DESK_MOON_CAMERA = new Vector3(0, 0.08, 1.1);
const DESK_MOON_TARGET = new Vector3(0, 1.4, -10);

/** Sweeps and spreads of held pinches on empty space. */
const ORBIT_GAIN = 3;
const ORBIT_GAIN_VERTICAL = 3.5; // Radians per metre of hand travel.
function applyHolds(): void {
  const turning = [...holds.values()].filter((hold) => hold.mode === "turn");
  headPoint.copy(camera.position);
  if (turning.length >= 2) {
    const distance = turning[0].anchor.position.distanceTo(turning[1].anchor.position);
    if (!zoomBase) zoomBase = { distance, applied: 1 };
    const scale = pinchScale(zoomBase.distance, distance);
    nav.zoom(scale / zoomBase.applied);
    zoomBase.applied = scale;
  } else if (turning.length === 1 && !nav.moving()) {
    const hold = turning[0];
    // Grab what is looked at and turn it: the hand going right or up spins it that way, so the
    // observer orbits the other way around it.
    nav.orbit(yawDelta(hold.last, hold.anchor.position, headPoint) * ORBIT_GAIN, -(hold.anchor.position.y - hold.last.y) * ORBIT_GAIN_VERTICAL);
  }
  for (const hold of turning) hold.last.copy(hold.anchor.position);
}

function frame(time: number, xrFrame?: XRFrame): void {
  const nowMs = performance.now();
  const seconds = Math.min(0.1, (nowMs - previous) / 1000);
  previous = nowMs;
  elapsed += seconds;
  meter.tick(time);

  xrInput.setActive(!!xrFrame);
  xrInput.update(seconds);
  panel.visible = renderer.xr.isPresenting; // The page chrome already says this on a screen.

  // The Earth turns at its real rate: re-aim it every ten seconds (a 2.5-arcminute step).
  orientTimer -= seconds;
  if (orientTimer <= 0) {
    orientTimer = 10;
    orientEarth();
  }
  earth.tick(elapsed);
  orbit.rotation.y = 0.6 + ((Date.now() / 1000) % ORBIT_PERIOD_S) / ORBIT_PERIOD_S * Math.PI * 2;
  const black = applyIntro(seconds);
  applyHolds();
  orbit.updateMatrixWorld(true);
  station.group.getWorldPosition(stationCentre);
  stationPoint.copy(stationCentre);
  const pose = nav.update(seconds, navInputs);
  rig.position.copy(pose.position);
  rig.rotation.y = pose.yaw;
  if (!renderer.xr.isPresenting) {
    // On a screen: a step back on the Moon at home, otherwise straight at the focus.
    if (pose.home && !pose.moving) {
      camera.position.copy(DESK_MOON_CAMERA);
      camera.lookAt(DESK_MOON_TARGET);
    } else {
      camera.position.set(0, 0, 0);
      camera.lookAt(pose.focus === "station" ? stationPoint : pose.home ? DESK_MOON_TARGET : earthCentre);
    }
  }
  veilMaterial.uniforms.amount.value = Math.max(black, pose.fade);
  veilMaterial.uniforms.centre.value = black > pose.fade ? 1 : 0.12;
  veil.visible = veilMaterial.uniforms.amount.value > 0.002;
  beacon.visible = !pose.home || pose.moving;
  // Leaving the seat: the ground fades into the Moon's ball, and the beacon keeps a readable size.
  const fromSeat = pose.position.length();
  const away = Math.min(1, Math.max(0, (fromSeat - 1.5) / 8.5));
  const awayEased = away * away * (3 - 2 * away);
  fadeGround(ground.mesh, 1 - awayEased);
  moonBall.setOpacity(awayEased);
  beacon.scale.setScalar(Math.min(12, Math.max(1, fromSeat / 4)));
  camera.getWorldPosition(viewerPoint);
  station.tick(elapsed, viewerPoint);
  satellites.tick(seconds, Date.now());
  const shown = screen.shown();
  if (shown) {
    const entry = satellites.targets().find((target) => target.id === shown);
    if (entry) screen.place(entry.position, camera); else closeSatellite();
  }

  for (const pulse of pulses) {
    if (pulse.age >= 1) continue;
    pulse.age = Math.min(1, pulse.age + seconds * 2.2);
    pulse.mesh.scale.setScalar(1 + pulse.age * 3);
    (pulse.mesh.material as MeshBasicMaterial).opacity = 0.9 * (1 - pulse.age);
    pulse.mesh.visible = pulse.age < 1;
  }

  liveTimer -= seconds;
  if (liveTimer <= 0) {
    liveTimer = 1;
    applyLive(); // Freshness changes with the clock, even without a new read.
    applyGpu();
    applyOrbits();
    iss.update(now().getTime(), orientation);
  }

  panelTimer -= seconds;
  if (panelTimer <= 0) {
    panelTimer = 0.25;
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
      /** Gestures as calls: dive into the station, come back to the Moon, turn, zoom. */
      dive(): boolean;
      surface(): boolean;
      turn(radians: number): void;
      /** Orbit the focus (radians, around the vertical, then up or down). */
      orbit(yaw: number, pitch: number): void;
      /** Make the Earth the focus. */
      focusEarth(): boolean;
      zoom(factor: number): void;
      /** Open a satellite's screen (as a held pinch would), or close it. */
      openSatellite(id: string): boolean;
      closeSatellite(): void;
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
    stars: stars.counts,
    earth: earth.status(),
    frozenAt: frozenAt === null ? null : new Date(frozenAt).toISOString(),
    subsolar: { latDeg: Number(subsolar.latDeg.toFixed(3)), lonDeg: Number(subsolar.lonDeg.toFixed(3)) },
    station: { modules: station.moduleIds.length, reactors: station.reactors(), live: live.view()?.status ?? "none", pollCore },
    satellites: satellites.summary(),
    nav: nav.snapshot(),
    intro: Number((introElapsed / INTRO_SECONDS).toFixed(3)),
    screen: screen.shown(),
    holds: holds.size,
    clouds: { ...cloudState },
    sky: realSky.summary(),
    iss: { ...iss.reading(), world: iss.worldPosition() },
    scale: { earthRadius: EARTH_RADIUS, earthDistance: EARTH_DISTANCE, moonRadius: Number(MOON_RADIUS.toFixed(3)), stationSpan: STATION_SPAN },
    demo,
  }),
  setCloudMap,
  setIssTle: (text) => iss.setTle(text, now().getTime()),
  dive: () => nav.dive(),
  surface: () => nav.surface(),
  turn: (radians) => nav.orbit(radians, 0),
  orbit: (deltaYaw, deltaPitch) => nav.orbit(deltaYaw, deltaPitch),
  focusEarth: () => nav.focusEarth(rig.position),
  zoom: (factor) => nav.zoom(factor),
  openSatellite: (id) => openSatellite(id, "api"),
  closeSatellite,
  aim: (origin, direction) => aimAt(new Vector3(...origin), new Vector3(...direction).normalize()),
  setLiveState,
  setGpuStatus,
  setOrbitState,
};
