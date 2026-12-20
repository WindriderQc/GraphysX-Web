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
 * Design and lots: agentx-home backlog/architecture/2026-12-19-nestor-vr/.
 */
import {
  AdditiveBlending, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, RingGeometry, Scene, SRGBColorSpace, Vector3,
  WebGLRenderer,
} from "three";
import { VrInputRig, type VrInputAction } from "../xr/vr-input";
import { VrSessionController, type VrSessionPhase } from "../xr/vr-session";
import { QUEST_PROFILES, negotiateQuestRate } from "../xr/quest-profile";
import { createMoonGround, createSun } from "./celestial";
import { createEarth } from "./earth";
import { FrameMeter } from "./frame-meter";
import { createStarField } from "./star-field";
import { earthOrientation, subsolarPoint, type SubsolarPoint } from "./sun-position";
import { createStationModel, STATION_GPUS } from "./station-model";
import { createOrbitLiveState, gpuFor, parseGpuStatus, reactorLook, unwrapCoreEnvelope, type GpuStatus } from "./station-data";
import { createSatellites } from "./satellites";
import { createEcosystemLiveState } from "../ecosystem-live-state";

const PROFILE = "quality" as const;
const params = new URLSearchParams(window.location.search);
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

// The Sun keeps one direction in the scene: from the left, a little above the horizon, so the
// Earth shows its terminator and its night side to the observer.
const SUN_DIRECTION = new Vector3(-1, 0.2, 0.06).normalize();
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

// The Earth, big above the lunar horizon (an artistic scale: the real one would be 2 degrees).
const earth = createEarth({ radius: 3.2, sunDirection: SUN_DIRECTION });
earth.group.position.set(0, 2.6, -10); // Clear of the curved horizon, a little above eye level.
scene.add(earth.group);
let subsolar: SubsolarPoint = subsolarPoint(now());
const orientation = new Quaternion();
function orientEarth(): void {
  subsolar = subsolarPoint(now());
  earth.setOrientation(earthOrientation(subsolar, SUN_DIRECTION, undefined, orientation));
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
station.group.position.set(ORBIT_RADIUS, 0, 0);
station.group.rotation.y = Math.PI / 2;
orbit.add(station.group);
const viewStation = params.get("view") === "station";

const live = createEcosystemLiveState();
const orbits = createOrbitLiveState();
const satellites = createSatellites(station.group, (id) => station.anchorOf(id));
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
const pollCore = params.get("live") === "core";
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

function onXrAction(event: VrInputAction): void {
  if (event.phase !== "start" || event.cancelled) return;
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
  context.fillText("Station · ciel réel", 36, 66);
  context.font = "500 30px system-ui, sans-serif";
  const ok = fps !== null && fps >= target - 2;
  context.fillStyle = fps === null ? "#9aa6c4" : ok ? "#7ff0b8" : "#ffb35c";
  context.fillText(`${fps ?? "–"} images/s (cible ${target}) · pire ${reading.worstMs ?? "–"} ms`, 36, 118);
  context.fillStyle = "#c9d3ee";
  context.fillText(`${clockWords()} · Soleil au zénith : ${latLonWords(subsolar)}`, 36, 166);
  context.fillText(`Nuages : image fixe · Station : ${stationWords()}`, 36, 214);
  const sources = hands ? `${hands} main${hands > 1 ? "s" : ""}` : controllers ? `${controllers} manette${controllers > 1 ? "s" : ""}` : "aucune main";
  const orbitSummary = satellites.summary();
  context.fillText(`${sources} · ${pinches} pincement${pinches > 1 ? "s" : ""} · ${orbitSummary.count} satellite${orbitSummary.count > 1 ? "s" : ""}`, 36, 262);
  panelTexture.needsUpdate = true;
}

// ---------------------------------------------------------------- the one frame loop
let previous = performance.now();
let elapsed = 0;
let orientTimer = 10;
let liveTimer = 1;
const stationPoint = new Vector3();
const viewerPoint = new Vector3();
const STATION_VIEW_OFFSET = new Vector3(-0.55, 0.4, 1.25);
const viewOffset = new Vector3();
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
  if (viewStation && !renderer.xr.isPresenting) {
    // From the station's front, on its sunlit side.
    station.group.getWorldPosition(stationPoint);
    camera.position.copy(station.group.localToWorld(viewOffset.copy(STATION_VIEW_OFFSET)));
    camera.lookAt(stationPoint);
  }
  camera.getWorldPosition(viewerPoint);
  station.tick(elapsed, viewerPoint);
  satellites.tick(seconds, Date.now());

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
  }

  panelTimer -= seconds;
  if (panelTimer <= 0) {
    panelTimer = 0.25;
    paintPanel();
    const reading = meter.reading();
    readout.textContent = `${reading.fps ?? "–"} images/s · Soleil au zénith : ${latLonWords(subsolar)}`;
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
    };
  }
}
window.graphysxStation = {
  state: () => ({
    lot: "NVR-C5",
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
  }),
  setLiveState,
  setGpuStatus,
  setOrbitState,
};
