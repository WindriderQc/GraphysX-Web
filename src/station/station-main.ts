/**
 * Nestor VR — the station page (lot NVR-C1, the WebXR foundation).
 *
 * A standalone page, like Cyber Race: its own renderer and its own single frame loop. It
 * enters immersive VR on the Quest with hand tracking (controllers as a fallback), shows a
 * still star field, a beacon to pinch and an in-headset panel with the measured frame rate.
 * No AgentX data yet: the Earth, the station and its satellites arrive in later lots.
 * Design and lots: agentx-home backlog/architecture/2026-12-19-nestor-vr/.
 */
import {
  AdditiveBlending, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, SRGBColorSpace,
  Vector3, WebGLRenderer,
} from "three";
import { VrInputRig, type VrInputAction } from "../xr/vr-input";
import { VrSessionController, type VrSessionPhase } from "../xr/vr-session";
import { QUEST_PROFILES, negotiateQuestRate } from "../xr/quest-profile";
import { FrameMeter } from "./frame-meter";
import { createStarField } from "./star-field";

const PROFILE = "quality" as const;

// ---------------------------------------------------------------- renderer and scene
const canvas = document.getElementById("station-canvas") as HTMLCanvasElement;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
renderer.xr.setFoveation(QUEST_PROFILES[PROFILE].foveation);

const scene = new Scene();
scene.background = new Color("#010205");
// On a screen the camera steps back a little; in the headset the XR pose replaces it.
const camera = new PerspectiveCamera(60, 1, 0.05, 2000);
camera.position.set(0, 0.08, 1.1);

// Seated: in the "local" space the origin is the head at session start, so everything the
// person interacts with sits slightly below eye level and about an arm's length away.
const rig = new Group();
rig.name = "Station.Rig";
scene.add(rig);
scene.add(new HemisphereLight("#9fb8ff", "#05070c", 0.5));
// One directional key light: the future Sun (lot C2 places it at its real position).
const sun = new DirectionalLight("#fff4e0", 2.2);
sun.position.set(-3, 2, 1.5);
scene.add(sun);

const stars = createStarField();
scene.add(stars.group);

// The beacon: something to point at and pinch, so the first validation is about hands.
const beaconMaterial = new MeshStandardMaterial({ color: "#3a5cff", emissive: "#2747ff", emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.35, flatShading: true });
const beacon = new Mesh(new IcosahedronGeometry(0.09, 2), beaconMaterial);
beacon.name = "Station.Beacon";
beacon.position.set(0, -0.12, -0.75);
rig.add(beacon);
const halo = new Mesh(
  new RingGeometry(0.12, 0.135, 64),
  new MeshBasicMaterial({ color: "#7fa6ff", transparent: true, opacity: 0.55, side: DoubleSide, blending: AdditiveBlending, depthWrite: false }),
);
halo.position.copy(beacon.position);
rig.add(halo);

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
panelCanvas.height = 288;
const panelTexture = new CanvasTexture(panelCanvas);
panelTexture.colorSpace = SRGBColorSpace;
const panel = new Mesh(
  new PlaneGeometry(0.48, 0.18),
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
let beaconFlash = 0;
const anchorPoint = new Vector3();

const xrInput = new VrInputRig(renderer, onXrAction);
rig.add(xrInput.group);

function onXrAction(event: VrInputAction): void {
  if (event.phase !== "start" || event.cancelled) return;
  pinches += 1;
  lastPinchHand = event.handedness;
  beaconFlash = 1;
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
  context.fillText("Station · socle WebXR", 36, 70);
  context.font = "500 34px system-ui, sans-serif";
  const ok = fps !== null && fps >= target - 2;
  context.fillStyle = fps === null ? "#9aa6c4" : ok ? "#7ff0b8" : "#ffb35c";
  context.fillText(`${fps ?? "–"} images/s  (cible ${target})`, 36, 132);
  context.fillStyle = "#c9d3ee";
  context.fillText(`Pire image : ${reading.worstMs ?? "–"} ms`, 36, 184);
  const sources = hands ? `${hands} main${hands > 1 ? "s" : ""}` : controllers ? `${controllers} manette${controllers > 1 ? "s" : ""}` : "aucune main";
  context.fillText(`${sources} · ${pinches} pincement${pinches > 1 ? "s" : ""}`, 36, 236);
  panelTexture.needsUpdate = true;
}

// ---------------------------------------------------------------- the one frame loop
let previous = performance.now();
let elapsed = 0;
function frame(time: number, xrFrame?: XRFrame): void {
  const now = performance.now();
  const seconds = Math.min(0.1, (now - previous) / 1000);
  previous = now;
  elapsed += seconds;
  meter.tick(time);

  xrInput.setActive(!!xrFrame);
  panel.visible = renderer.xr.isPresenting; // The page chrome already says this on a screen.
  xrInput.update(seconds);

  // The sky stays still in the headset (comfort); on a screen it drifts very slowly.
  if (!renderer.xr.isPresenting) stars.group.rotation.y = elapsed * 0.004;

  beaconFlash = Math.max(0, beaconFlash - seconds * 2.5);
  beacon.rotation.y += seconds * 0.35;
  beacon.rotation.x += seconds * 0.12;
  beaconMaterial.emissiveIntensity = 0.25 + beaconFlash * 2.6 + Math.sin(elapsed * 2) * 0.06;
  halo.scale.setScalar(1 + beaconFlash * 0.5);

  for (const pulse of pulses) {
    if (pulse.age >= 1) continue;
    pulse.age = Math.min(1, pulse.age + seconds * 2.2);
    pulse.mesh.scale.setScalar(1 + pulse.age * 3);
    (pulse.mesh.material as MeshBasicMaterial).opacity = 0.9 * (1 - pulse.age);
    pulse.mesh.visible = pulse.age < 1;
  }

  panelTimer -= seconds;
  if (panelTimer <= 0) {
    panelTimer = 0.25;
    paintPanel();
    const reading = meter.reading();
    readout.textContent = `${reading.fps ?? "–"} images/s · ${pinches} pincement${pinches > 1 ? "s" : ""}`;
  }

  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

// ---------------------------------------------------------------- read-only probe for smokes
declare global {
  interface Window {
    graphysxStation?: { state(): Record<string, unknown> };
  }
}
window.graphysxStation = {
  state: () => ({
    lot: "NVR-C1",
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
  }),
};
