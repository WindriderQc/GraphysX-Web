import { RenderDiagnostics } from "./render-diagnostics";
import { mountBallz2011Axes } from "./ballz-2011-axes";
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  Box3,
  CatmullRomCurve3,
  Clock,
  Color,
  CubeTexture,
  CubeTextureLoader,
  DirectionalLight,
  Fog,
  HemisphereLight,
  MathUtils,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Plane,
  PMREMGenerator,
  Raycaster,
  Scene,
  Sphere,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { arenaCameraPosition } from "./game-presentation";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  AgentWorldRuntime,
  GRAPHYSX_AGENT_DEMO_WORLD,
  type AgentWorldDefinition,
  type AgentWorldDayNight,
  type AgentWorldLighting,
  type AgentWorldPost,
  type GraphysXAgentWorldApi,
} from "./agent-world-runtime";
import { createAgentWorldApi } from "./agent-world-api";
import { AgentWorldAudioLayer } from "./agent-world-audio";
import { mountSillage } from "./sillage-app";
import { mountRebond } from "./rebond-app";
import { mountDuo } from "./duo-app";
import { mountDecale } from "./decale-app";
import { mountOrbitalShot } from "./orbital-shot-app";
import { routes as orbitalRoutes, orbitalId, probeId } from "./orbital-shot-scene";
import { mountHarbor } from "./harbor-app";
import { tug, voyages, voyageId, type Voyage } from "./harbor-scene";
import { mountImpact } from "./impact-app";
import { tableId, tables, type Table } from "./impact-scene";
import { mountBallzPlay, type BallzPlayOptions } from "./ballz-play";
import { BALLZ2015_LIFT } from "./ballz2015-slider";
import { arduinoProfile } from "./arduino-profiles";
import { registerArduinoRecord } from "./arduino-records";
import { createOverlaySketch, type AgentWorldOverlayId, type OverlaySketch } from "./agent-world-overlay";
import { createGraphysXAgentToolBridge, type GraphysXAgentToolBridge } from "./agent-world-bridge";
import { orientArchiveCubeTexture, retainNativeCubeTexture } from "./archive-skybox";
import { agentWorldSkyFaceUrls } from "./agent-world-skies";
import { resolveAgentWorldHdri } from "./agent-world-hdris";
import { installPlatformTheme } from "./platform-theme";
import { findWaterSurface, type AgentWorldWaterSurface } from "./agent-world-water";
// Type-only: the editor module (and the ~348 KB TransformControls gizmo stack it pulls in)
// is loaded on demand, so the showroom front door never pays for chrome it keeps hidden.
import type { PlatformEditor } from "./platform-editor";

/**
 * The three surfaces a scene can be shown on. They are deliberately exclusive: the same world
 * is being rendered, but what surrounds it says what the visitor is here to do.
 *
 * - `scene`  — the world on its own. No editor chrome, no HUD. The showroom and Browse Scenes.
 * - `editor` — authoring. Toolbar, scene tree, inspector, library.
 * - `play`   — a game or playground. Controls and a HUD, no authoring chrome, and a way back.
 *
 * Before this existed, playing happened *inside* the editor: a game HUD sat between a scene
 * tree and a library palette, so editing and playing looked identical. A mode is the smallest
 * thing that keeps them apart, and it stays in the host because the host owns the chrome.
 */
export type PlatformMode = "scene" | "editor" | "play";

export interface PlatformHostOptions {
  /** Initial world to render. Defaults to the built-in demonstration world. */
  world?: AgentWorldDefinition;
  /** Mount the human editing layer (toolbar, outliner, gizmo, click-select). Default true. */
  interactive?: boolean;
  /** Start with the editor chrome visible. Default true; the showroom passes false. */
  editorVisible?: boolean;
  /** Idle screensaver orbit (stops on first user interaction). Default false. */
  autoOrbit?: boolean;
  autoOrbitSpeed?: number;
  /** Called when the visitor leaves the editor, so the host page can restore the welcome. */
  onExitEditor?: () => void;
  /** Page-owned personal library entry; world loading remains on the ordinary API. */
  onOpenPersonalScenes?: () => void;
  onLocalSceneSaved?: (name: string) => void;
  editorExperience?: "simple" | "complete";
  /**
   * Called when the visitor leaves play. A level replaces the world, so "back" cannot simply
   * mean un-hiding chrome — the page has to decide what to show instead, usually the showroom.
   */
  onExitPlay?: () => void;
  /** Visible destination of the page-owned play exit. */
  playExitLabel?: () => string;
  /**
   * Initial camera framing. The default is a wide overview suited to the demo world; a
   * composed scene like the showroom wants its own, tighter framing.
   */
  framing?: { position: [number, number, number]; target: [number, number, number] };
  /**
   * Play an entry move on load: the camera eases from a wider, higher pose onto `framing`
   * while the exposure comes up from dark. Default false — only the front door asks for it,
   * and anything that loads straight into work (the editor, a level, a screenshot harness)
   * would be fighting it.
   *
   * Deliberately built on the same `focusMove` click-to-focus uses, so it inherits the two
   * behaviours that matter: a cubic in-out easing rather than a mechanical constant velocity,
   * and abandonment the instant the visitor grabs the camera. An intro you cannot interrupt
   * is a splash screen.
   */
  intro?: boolean | { durationSeconds: number; distanceScale: number; azimuthDegrees: number };
  /**
   * Force the post stack on regardless of what the loaded scene's `environment.post` says.
   * Default false — post remains a per-scene opt-in (§4: a pass must earn its frame budget),
   * and this switch exists so a route (`?post=bloom`) or a harness can demo the pipeline on
   * scenes that never asked. A scene's own `environment.post` tuning always wins over the
   * host default when both are present.
   */
  post?: boolean;
}

/**
 * The host's demo tuning for {@link PlatformHostOptions.post} / {@link PlatformHost.setPostEnabled}.
 * Deliberately subtle: threshold 0.85 keeps ordinary lit surfaces below the bloom knee so only
 * emissives (rings, gates, beacons) glow, and strength 0.35 is a halo rather than a fog.
 */
const HOST_DEMO_POST: AgentWorldPost = { bloom: { strength: 0.35, radius: 0.4, threshold: 0.85 } };
/** Six curated skies plus two active import/working slots; older GPU resources are released. */
const MAX_SKY_CACHE_ENTRIES = 8;
/** HDR PMREMs are larger than cube backdrops; the curated library is intentionally tighter. */
const MAX_HDRI_CACHE_ENTRIES = 4;

export type PlatformRenderProfileName = "high" | "balanced" | "mobile";

/** A lightweight observer driven by the host's one animation loop. */
export type PlatformFrameListener = (deltaSeconds: number) => void;

export type PlatformRenderProfile = Readonly<{
  name: PlatformRenderProfileName;
  maxDpr: number;
  shadowHz: number;
  reflectionHz: number;
  shadowMapSize: number;
}>;

const RENDER_PROFILES: Record<PlatformRenderProfileName, PlatformRenderProfile> = {
  high: Object.freeze({ name: "high", maxDpr: 2, shadowHz: 30, reflectionHz: 30, shadowMapSize: 2048 }),
  balanced: Object.freeze({ name: "balanced", maxDpr: 1.5, shadowHz: 30, reflectionHz: 20, shadowMapSize: 1024 }),
  mobile: Object.freeze({ name: "mobile", maxDpr: 1.5, shadowHz: 20, reflectionHz: 0, shadowMapSize: 1024 }),
};

/**
 * Opt-in renderer for browser journeys that check behaviour rather than looks. Such a journey
 * sets `window.__GRAPHYSX_LIGHT_RENDER__` from an init script before the page loads
 * (`useLightRender` in scripts/smoke-harness.mjs); the product never sets it. It keeps the
 * mobile tier at any width, which lightens the face and the shadow map, and it drops MSAA and
 * the post stack. Scene state, layout and the API are unchanged. The page is marked
 * `data-gx-light-render` so a capture taken this way is never read as the desktop look.
 *
 * `true` keeps full resolution; `{ resolution }` (0.25..1) also scales the drawing buffer, for a
 * journey that samples many live frames under the smokes' software WebGL (measured 2026-11-07:
 * one full-screen 1920x1080 frame of the Ballsy race costs ~2 s there).
 */
function lightRenderRequest(): { resolution: number } | null {
  if (typeof window === "undefined") return null;
  const value = (window as Window & { __GRAPHYSX_LIGHT_RENDER__?: unknown }).__GRAPHYSX_LIGHT_RENDER__;
  if (value === true) return { resolution: 1 };
  if (!value || typeof value !== "object") return null;
  const resolution = (value as { resolution?: unknown }).resolution;
  return { resolution: typeof resolution === "number" && Number.isFinite(resolution) ? Math.min(1, Math.max(0.25, resolution)) : 1 };
}

function lightRenderRequested(): boolean {
  return lightRenderRequest() !== null;
}

/**
 * Choose from stable, inspectable tiers rather than continuously degrading authored scene data.
 * Width makes the result deterministic in browser QA; explicit low-memory/CPU signals also keep
 * a large but modest device out of the expensive desktop path.
 */
function chooseRenderProfile(width: number, lightRender = false): PlatformRenderProfile {
  if (lightRender) return RENDER_PROFILES.mobile;
  const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches === true;
  if (width <= 700 || coarsePointer) return RENDER_PROFILES.mobile;
  const navigatorWithMemory = navigator as Navigator & { deviceMemory?: number };
  const constrainedHardware =
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
    (navigatorWithMemory.deviceMemory !== undefined && navigatorWithMemory.deviceMemory <= 4);
  if (width <= 1180 || constrainedHardware) return RENDER_PROFILES.balanced;
  return RENDER_PROFILES.high;
}

/**
 * Standalone renderer/host for the `graphysx.agent-world/v2` scene model.
 *
 * The {@link AgentWorldRuntime} already owns its Three.js scene-graph (`group`),
 * its Rapier physics world, behaviors, and deterministic `update(dt)` step.
 * This host lends it only the four things `race-scene.ts` used to: a renderer, a
 * camera, orbit controls, and ONE animation loop. It has no dependency on the
 * 388 KB race monolith — this is the clean spine the platform runs on.
 */
export class PlatformHost {
  readonly diagnostics = new RenderDiagnostics();
  private lastDiagnosticFrameTime: number | null = null;
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly world: AgentWorldRuntime;
  /** The full `window.__GRAPHYSX__` public API, wired straight to the runtime. */
  readonly api: GraphysXAgentWorldApi;
  /** The discoverable agent tool bridge over the same API. */
  readonly bridge: GraphysXAgentToolBridge;
  /**
   * The human editing layer. Null until it has been loaded — it is created eagerly when
   * the host starts with the editor visible, and lazily on {@link enterEditor} otherwise.
   * Await {@link editorReady} if you need it deterministically.
   */
  editor: PlatformEditor | null = null;

  private editorLoad: Promise<PlatformEditor | null> | null = null;
  private readonly skyCache = new Map<string, { background: CubeTexture; environmentTarget: WebGLRenderTarget }>();
  /** Attempt token per key: late face errors cannot clear a newer retry's in-flight guard. */
  private readonly pendingSkyKeys = new Map<string, symbol>();
  private readonly hdriCache = new Map<string, WebGLRenderTarget>();
  private readonly pendingHdriKeys = new Map<string, symbol>();
  private requestedSkyKey: string | null = null;
  private requestedSkyHorizon: string | null = null;
  /** Whether the current look wants a loaded sky to drive reflections as well as backdrop. */
  private requestedSkyLighting = false;
  /** Lighting and backdrop are independent: a late sky must never replace an active HDRI. */
  private requestedEnvironmentKey = "studio";
  private readonly pmremGenerator: PMREMGenerator;
  private readonly roomEnvironmentTarget: WebGLRenderTarget;
  /** Host-rendered descendant of the archived Sky.cpp / Atmosphere.cpp cycle. */
  private readonly dayNightSun = new DirectionalLight("#fff3d5", 0);
  private readonly dayNightMoon = new DirectionalLight("#8fb8ff", 0);
  private readonly dayNightHemi = new HemisphereLight("#dff4ff", "#0b1018", 0);
  private dayNightSunSprite: Sprite | null = null;
  private activeDayNight: AgentWorldDayNight | null = null;
  private activeDayNightLook: "day" | "night" | null = null;
  private dayNightReading: {
    phase: number;
    sunHeight: number;
    daylight: number;
    brightness: number;
    activeLook: "day" | "night";
    sky: string | null;
    hdri: string | null;
  } | null = null;
  private readonly dayNightColor = new Color();
  private readonly dayNightDayColor = new Color();
  private readonly dayNightNightColor = new Color();
  private readonly dayNightHemiSkyDay = new Color("#ffd6a1");
  private readonly dayNightHemiSkyNight = new Color("#dff4ff");
  private readonly dayNightHemiGroundDay = new Color("#4a3928");
  private readonly dayNightHemiGroundNight = new Color("#07101a");
  private readonly dayNightSunDirection = new Vector3();
  private readonly interactive: boolean;
  private readonly autoOrbit: boolean;
  private readonly onExitEditor?: () => void;
  private readonly onOpenPersonalScenes?: () => void;
  private readonly onLocalSceneSaved?: (name: string) => void;
  private readonly editorExperience?: "simple" | "complete";
  private readonly onExitPlay?: () => void;
  private readonly playExitLabel?: () => string;
  private readonly controls: OrbitControls;
  private readonly clock = new Clock();
  private readonly onResize = () => this.resize();
  private readonly resizeObserver: ResizeObserver | null;
  private readonly frameListeners = new Set<PlatformFrameListener>();
  private readonly afterRenderListeners = new Set<PlatformFrameListener>();
  private renderProfile: PlatformRenderProfile;
  /** See {@link lightRenderRequested}. Read once: a page never switches renderer mid-life. */
  private readonly lightRender = lightRenderRequested();
  private readonly lightResolution = lightRenderRequest()?.resolution ?? 1;
  private shadowRefreshElapsed = Number.POSITIVE_INFINITY;
  private reflectionRefreshElapsed = Number.POSITIVE_INFINITY;
  private auxiliaryPassTurn: "shadow" | "reflection" = "shadow";
  /** Cached on entity topology changes so the frame scheduler never traverses the scene. */
  private waterSurfaces: AgentWorldWaterSurface[] = [];
  /** Post stack — exists only while the scene's `environment.post` (or the host override) asks for one. */
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private outputPass: OutputPass | null = null;
  /** Host-side post request (option / `?post=bloom` / setPostEnabled). The scene's own wins. */
  private postOverride: AgentWorldPost | null = null;
  private frame = 0;
  private disposed = false;
  private cancelLoadedStudioFrame: (() => void) | null = null;
  private framesSuspended = false;
  private rendersOnDemand = false;
  private renderRequested = false;
  private immersiveCamera: PerspectiveCamera | null = null;
  private desktopControlsEnabled = true;
  private readonly unsubscribeEvents: () => void;
  /**
   * The audio half of `sound` entities: the runtime keeps a placed marker + config, this
   * layer plays it (the camera's listener and the gesture-gated AudioContext live here).
   * Synced in the one shared tick; event-driven, so it is a boolean check per frame.
   */
  readonly audio: AgentWorldAudioLayer;
  /** Teardown for the active play layer (arrow keys + HUD), when a playable world is loaded. */
  private restartingChallenge = false;
  private playLayer: (() => void) | null = null;
  /**
   * The chase-camera subject: the steerable ball, when the loaded world has one. Play mode
   * with a subject runs the follow camera in the one shared tick; without one it keeps the
   * fixed play framing. Null outside play.
   */
  private chaseTargetId: string | null = null;
  private presentationCameraFree = false;
  private presentationCameraInitialized = false;
  private presentationRestart: (() => void) | null = null;
  private presentationStudio: (() => void) | null = null;
  private presentationRaceActions: BallzPlayOptions["raceActions"];
  private presentationFov: number | null = null;
  /** The subject's world radius, for camera distances and the aim plane's height. */
  private chaseRadius = 0.5;
  /** Last horizontal travel heading in radians; held through rest and contact jitter. */
  private chaseHeading = 0;
  /** Scratch for the chase camera and mouse-aim raycast — no per-frame allocation. */
  private readonly chaseScratch = {
    desired: new Vector3(),
    look: new Vector3(),
    velocity: new Vector3(),
    ndc: new Vector2(),
    hit: new Vector3(),
    plane: new Plane(new Vector3(0, 1, 0), 0),
    raycaster: new Raycaster(),
  };
  // The generative 2D overlay: a canvas over the WebGL canvas, drawn in the SAME tick() as the
  // 3D scene. There is deliberately no second animation loop (§5).
  private readonly overlayCanvas: HTMLCanvasElement;
  private readonly overlayCtx: CanvasRenderingContext2D | null;
  private overlaySketch: OverlaySketch | null = null;
  private overlayId: AgentWorldOverlayId | null = null;
  private overlayElapsed = 0;
  private overlayWidth = 0;
  private overlayHeight = 0;
  /** Frames the overlay has drawn — smoke proves this tracks frameCount, i.e. one shared loop. */
  private overlayFrame = 0;
  private readonly homePosition = new Vector3();
  private readonly homeTarget = new Vector3();
  private currentMode: PlatformMode = "scene";
  /** Where to return when play ends — you came from somewhere, and should go back to it. */
  private modeBeforePlay: PlatformMode = "scene";
  /**
   * Entry move state. Only the exposure ramp lives here — the camera half is an ordinary
   * `focusMove`, so there is exactly one camera-move code path rather than two that can
   * disagree. `null` once the intro is done or was never asked for.
   */
  private intro: { elapsed: number; duration: number; fromExposure: number; toExposure: number } | null = null;
  private focusMove: {
    fromPosition: Vector3;
    toPosition: Vector3;
    fromTarget: Vector3;
    toTarget: Vector3;
    elapsed: number;
    duration: number;
    path?: { positions: CatmullRomCurve3; targets: CatmullRomCurve3 };
  } | null = null;

  constructor(private readonly container: HTMLElement, options: PlatformHostOptions = {}) {
    document.documentElement.dataset.gxMode = "scene";
    // Tokens + brand font for every DOM module this host mounts. Idempotent, so the host
    // is the one place that guarantees it rather than each overlay hoping another did.
    installPlatformTheme();
    this.renderProfile = chooseRenderProfile(this.container.clientWidth || window.innerWidth, this.lightRender);
    this.renderer = new WebGLRenderer({ antialias: !this.lightRender, powerPreference: "high-performance" });
    this.renderer.xr.addEventListener("sessionend", this.onResize);
    if (this.lightRender) document.documentElement.dataset.gxLightRender = "true";
    // `setSize(..., false)` deliberately leaves CSS sizing alone. The clean-host route does
    // not load the legacy `.viewport canvas` stylesheet, so without an explicit client size a
    // DPR 1.5 mobile backing buffer also became a 585×1266 CSS box and was cropped by the
    // 390×844 viewport. Keep CSS pixels and drawing-buffer pixels as separate concerns.
    Object.assign(this.renderer.domElement.style, {
      display: "block", width: "100%", height: "100%", touchAction: "none",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.renderProfile.maxDpr));
    this.publishRenderProfile();
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    // Drive shadow updates from the frame loop rather than from every `render()` call.
    // A reflective water entity renders the scene a second time each frame for its mirror
    // pass, and with autoUpdate on, three rebuilds the whole shadow map for that pass too —
    // twice the shadow cost for a byte-identical result, since a shadow map is computed in
    // light space and does not depend on the camera it will be sampled from. `tick()` arms
    // it once per frame instead, so the mirror pass reuses what the main pass just rendered.
    this.renderer.shadowMap.autoUpdate = false;
    this.container.append(this.renderer.domElement);

    // The 2D overlay canvas sits directly over the 3D canvas. pointer-events:none so it never
    // intercepts a click meant for the scene; z-index below the DOM chrome (HUD is z 6+).
    this.overlayCanvas = document.createElement("canvas");
    this.overlayCanvas.className = "gx-overlay-canvas";
    Object.assign(this.overlayCanvas.style, {
      position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
      pointerEvents: "none", zIndex: "1",
    });
    this.overlayCtx = this.overlayCanvas.getContext("2d");
    this.container.append(this.overlayCanvas);

    this.camera = new PerspectiveCamera(55, 1, 0.1, 260);
    this.camera.position.set(...(options.framing?.position ?? [0, 24, 34]));
    this.homePosition.copy(this.camera.position);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(...(options.framing?.target ?? [0, 3, 0]));
    this.homeTarget.copy(this.controls.target);
    this.controls.autoRotate = options.autoOrbit === true;
    this.controls.autoRotateSpeed = options.autoOrbitSpeed ?? 0.6;
    if (options.intro) this.beginIntro(typeof options.intro === "object" ? options.intro : undefined);
    this.controls.addEventListener("start", () => {
      this.controls.autoRotate = false;
      // A grab is the visitor taking the camera back; abandon any move in flight rather than
      // fighting them for it.
      this.focusMove = null;
      // Explicitly, rather than inferring it from `focusMove` having gone null: the camera
      // move and the exposure ramp share a duration, and `advanceFocus` runs first, so on the
      // final frame an inferring intro would see null and call its own completion an
      // interruption. It did — the ramp finished but never recorded that it had.
      this.cancelIntro();
    });

    // Neutral image-based lighting so PBR materials read well without any archive
    // skybox assets. The world still brings its own scene lights.
    this.pmremGenerator = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.roomEnvironmentTarget = this.pmremGenerator.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.roomEnvironmentTarget.texture;

    this.dayNightSun.visible = false;
    this.dayNightSun.castShadow = true;
    this.dayNightSun.shadow.mapSize.set(this.renderProfile.shadowMapSize, this.renderProfile.shadowMapSize);
    this.dayNightMoon.visible = false;
    this.dayNightHemi.visible = false;
    this.scene.add(this.dayNightSun, this.dayNightMoon, this.dayNightHemi);

    this.world = new AgentWorldRuntime(options.world ?? GRAPHYSX_AGENT_DEMO_WORLD, undefined, this.renderer);
    this.world.hostDiagnostics = () => this.diagnostics.snapshot();
    this.scene.add(this.world.group);
    this.refreshWaterSurfaces();
    this.audio = new AgentWorldAudioLayer(this.camera, this.world);
    // Before the first applyEnvironment, so an opted-in host renders its very first frame
    // through the composer rather than flickering the bare path for one frame.
    if (options.post === true) this.postOverride = HOST_DEMO_POST;
    this.applyEnvironment();

    // Parity gap, closed at the source. Before this subscription, `applyEnvironment()` was
    // reached through construction and caller-owned callbacks/manual calls. So a HUMAN picking
    // a sky in the inspector saw it applied, while an
    // AGENT doing the identical thing through `api.create` / `api.load` / `levels.play()` had
    // its environment stored in the runtime and silently never rendered — the sky was in the
    // document, the inspector agreed it was selected, and the viewport showed the old one.
    // That is exactly the invariant this product is built on, failing quietly.
    //
    // Subscribing to `world.loaded` fixes it for every caller at once rather than asking each
    // one to remember. Push-based, so it costs nothing per frame.
    this.unsubscribeEvents = this.world.subscribeEvents((event) => {
      if (event.type === "rules.lap" && this.currentMode === "play") {
        const profile = arduinoProfile(event.data.profile);
        if (profile) void registerArduinoRecord(profile, event.data.score);
      }
      if (event.type === "entity.spawned" || event.type === "entity.removed" || event.type === "world.loaded") {
        this.refreshWaterSurfaces();
      }
      // `environment.changed` is the same fix for a second entry point: an agent editing the
      // environment through `api.transaction([{ op: "set-environment" }])` never emits
      // `world.loaded`, so without this its new sky/background would be stored and never
      // rendered — exactly the parity gap the comment above describes.
      if (event.type === "environment.changed") {
        this.applyEnvironment();
        return;
      }
      if (event.type !== "world.loaded" || this.restartingChallenge) return;
      this.applyEnvironment();
      // A world that contains something to play IS a game, however it arrived — the human Play
      // button, an agent's levels.play(), or a stored scene. Keying on content rather than on
      // the caller is what keeps those three identical.
      // A bench stays in Studio during authoring. Its explicit replay keeps the play layer.
      const replayingBench = this.currentMode === "play" && this.api.query({ tag: "early-bench-player" }).length > 0;
      if (replayingBench || this.api.query({ tag: "player" }).length > 0) {
        this.setMode("play");
        // A newly loaded world needs a FRESH play layer. setMode early-returns when the mode
        // has not changed, so replaying a level kept the previous HUD alive and its ring count
        // carried across — a brand new level opening on "1 / 1 rings · FINISH". Defer the
        // remount one microtask: world.loaded deliberately fires before load() installs the
        // incoming rules block, and mounting synchronously can therefore inherit the previous
        // completed run (`won=true`) forever even though the new world itself is pristine.
        queueMicrotask(() => {
          if (!this.disposed && this.currentMode === "play") this.remountPlayLayer();
        });
      } else if (this.currentMode === "play") {
        // The world was replaced by something with nothing to play. Leaving the play surface up
        // over a scene with no ball would be a mode lying about what it contains.
        this.setMode(this.modeBeforePlay);
      }
    });

    // Full human/agent parity: the same validated API + discoverable bridge the
    // legacy race-scene path exposed, now sourced straight from the runtime.
    this.api = createAgentWorldApi(this.world);
    this.bridge = createGraphysXAgentToolBridge(this.api);

    // Interactive hosts that start with the editor showing need it immediately; the
    // showroom starts hidden and defers the load until the visitor enters the editor.
    this.interactive = options.interactive !== false;
    this.autoOrbit = options.autoOrbit === true;
    this.onExitEditor = options.onExitEditor;
    this.onOpenPersonalScenes = options.onOpenPersonalScenes;
    this.onLocalSceneSaved = options.onLocalSceneSaved;
    this.editorExperience = options.editorExperience;
    this.onExitPlay = options.onExitPlay;
    this.playExitLabel = options.playExitLabel;
    // The route decides the opening surface: the showroom opens on `scene`, the editor routes
    // open on `editor`. Set directly rather than through setMode, which would early-return on
    // the initial value and skip the editor load.
    if (this.interactive && options.editorVisible !== false) {
      this.currentMode = "editor";
      this.modeBeforePlay = "editor";
      void this.editorReady();
    }

    window.addEventListener("resize", this.onResize);
    this.resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(this.onResize);
    this.resizeObserver?.observe(this.container);
    this.resize();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  /**
   * Stop or restart the one shared frame loop: while suspended nothing steps, no frame listener
   * runs and nothing renders. For a page that draws only on request — the island image sidecar's
   * camera, which would otherwise software-render continuously between captures. Resuming does
   * not replay the suspended time: the next frame's delta starts at the resume.
   */
  setFramesSuspended(suspended: boolean): void {
    if (this.disposed || suspended === this.framesSuspended) return;
    this.framesSuspended = suspended;
    if (suspended) {
      this.renderer.setAnimationLoop(null);
      return;
    }
    this.clock.getDelta();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  /**
   * Draw only the frames that were asked for. Unlike {@link setFramesSuspended}, the loop keeps
   * running: the world steps and frame listeners still run every frame, and the scene is drawn
   * once after each {@link requestRender}. For a page whose clock a QA driver advances by hand
   * (`advanceTime`), where nothing visible changes between two advances. Measured 2026-11-07
   * under the smokes' software renderer: one 1280x720 frame of the volcano race costs ~1 s and
   * holds the page's main thread, so timers and relay fetches waited behind every redraw of the
   * same picture. An immersive session always draws every frame.
   */
  setRenderOnDemand(onDemand: boolean): void {
    if (this.disposed || onDemand === this.rendersOnDemand) return;
    this.rendersOnDemand = onDemand;
    this.renderRequested = true;
  }

  /** Ask for one drawn frame while {@link setRenderOnDemand} is on; every frame draws otherwise. */
  requestRender(): void {
    this.renderRequested = true;
  }

  /** True while {@link setFramesSuspended} holds the frame loop. */
  get framesAreSuspended(): boolean {
    return this.framesSuspended;
  }

  /** XR adapters lend a tracked camera to the same renderer and frame loop. */
  setImmersiveCamera(camera: PerspectiveCamera | null): void {
    if (camera === this.immersiveCamera) return;
    if (camera && !this.immersiveCamera) this.desktopControlsEnabled = this.controls.enabled;
    this.immersiveCamera = camera;
    this.controls.enabled = camera ? false : this.desktopControlsEnabled;
    this.audio.setCamera(camera ?? this.camera);
    // Our end listener may run before WebXRManager restores its desktop framebuffer.
    if (!camera) queueMicrotask(() => { if (!this.disposed) this.resize(); });
  }

  /** Frames rendered since construction (used by smoke tests to prove the loop runs). */
  get frameCount(): number {
    return this.frame;
  }

  /** Active renderer budget, exposed so diagnostics can verify the adaptive path. */
  get qualityProfile(): PlatformRenderProfile {
    return this.renderProfile;
  }

  /**
   * Subscribe work that must advance with the renderer without creating another rAF loop.
   * The returned disposer is idempotent.
   */
  subscribeFrame(listener: PlatformFrameListener): () => void {
    if (this.disposed) return () => undefined;
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  }

  /** Composite additional views in the same canvas after the main camera and its effects. */
  subscribeAfterRender(listener: PlatformFrameListener): () => void {
    if (this.disposed) return () => undefined;
    this.afterRenderListeners.add(listener);
    return () => this.afterRenderListeners.delete(listener);
  }

  /** Frames the 2D overlay has drawn. Tracks frameCount when an overlay is active — the proof
   *  that the 2D layer runs in the single shared loop rather than a second one. */
  get overlayFrameCount(): number {
    return this.overlayFrame;
  }

  /** The active overlay id, or null. */
  get activeOverlay(): AgentWorldOverlayId | null {
    return this.overlayId;
  }

  /** Concise live atmosphere state for HUDs, browser drivers and smoke tests. */
  get dayNightState(): Readonly<NonNullable<typeof this.dayNightReading>> | null {
    return this.dayNightReading ? { ...this.dayNightReading } : null;
  }

  /**
   * Load the human editing layer if it isn't loaded yet. Resolves to null on a host
   * constructed with `interactive: false`. Safe to call repeatedly — one load is shared.
   */
  editorReady(): Promise<PlatformEditor | null> {
    if (!this.interactive) return Promise.resolve(null);
    this.editorLoad ??= import("./platform-editor").then(({ PlatformEditor }) => {
      if (this.disposed) return null;
      this.editor = new PlatformEditor({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        orbit: this.controls,
        world: this.world,
        api: this.api,
        container: this.container,
        onEnvironmentChanged: () => this.applyEnvironment(),
        onPlay: () => { this.setMode("play"); this.api.pause(false); },
        // Only offer a way out when there is a showroom to go back to.
        onExit: this.onExitEditor ? () => this.exitEditor() : undefined,
        onOpenPersonalScenes: this.onOpenPersonalScenes,
        onLocalSceneSaved: this.onLocalSceneSaved,
        experience: this.editorExperience,
      });
      // The editor arrives via a dynamic import, so the mode can move on while it is in flight.
      // A level played before the chunk resolved would otherwise have the authoring chrome pop
      // in on top of the running game — the editor constructs visible and knew nothing about
      // modes. Apply whatever the mode is *now*, not what it was when the load started.
      this.editor.setVisible(this.currentMode === "editor");
      return this.editor;
    });
    return this.editorLoad;
  }

  /** Reveal the editor and stop the showroom's idle orbit. */
  async enterEditor(): Promise<void> {
    this.setMode("editor");
    await this.editorReady();
  }

  /** Hide the editor and hand control back to the showroom. */
  exitEditor(): void {
    this.setMode("scene");
    this.onExitEditor?.();
  }

  /** The camera's current orbit pivot. Exposed so callers can tell that a focus landed. */
  get orbitTarget(): Vector3 {
    return this.controls.target.clone();
  }

  /** Application camera ownership, while retaining the single host OrbitControls instance. */
  get orbitEnabled(): boolean { return this.controls.enabled; }
  setOrbitEnabled(enabled: boolean): void {
    this.desktopControlsEnabled = enabled;
    this.controls.enabled = enabled && !this.immersiveCamera;
  }

  /** An owning application may handle replay through its normal source composer. */
  bindPresentationRestart(action: () => void): () => void {
    this.presentationRestart = action;
    return () => { if (this.presentationRestart === action) this.presentationRestart = null; };
  }
  bindPresentationStudio(action: () => void): () => void {
    this.presentationStudio = action;
    return () => { if (this.presentationStudio === action) this.presentationStudio = null; };
  }
  bindRaceActions(action: NonNullable<BallzPlayOptions["raceActions"]>): () => void {
    this.presentationRaceActions = action;
    return () => { if (this.presentationRaceActions === action) this.presentationRaceActions = undefined; };
  }

  /** True while a {@link focusOn} move is still easing. */
  get focusing(): boolean {
    return this.focusMove !== null;
  }

  /** True while the idle screensaver orbit is running. */
  get autoRotating(): boolean {
    return this.controls.autoRotate;
  }

  /**
   * Ease the camera onto a point in the world — PRODUCT_SPEC §5's "clicking focuses the
   * camera (the recovered CubX behavior)".
   *
   * Both the orbit pivot *and* the camera position are interpolated, because moving only the
   * pivot swings the world past the viewer in a way that reads as a glitch rather than as a
   * camera move. The new position keeps the visitor's current viewing direction — the camera
   * dollies along the line it is already on rather than teleporting to a canonical angle, so
   * a focus never disorients them about which way they are facing. Distance is derived from
   * the subject's own size so a tree and a terrain ridge both end up filling a similar amount
   * of frame.
   *
   * Easing is a cubic in-out over {@link duration}: slow out, quick through the middle, slow
   * in. Constant-velocity interpolation is what makes a camera move read as mechanical.
   *
   * The idle orbit is suspended for the move and re-armed at the end, so the screensaver
   * resumes circling the *new* subject. That is the whole point of the feature — click a
   * thing and the showroom starts showing you that thing.
   */
  focusOn(point: Vector3, subjectRadius = 2, duration = 1.5, maxDistance = 46, viewDirection?: Vector3): void {
    const target = point.clone();
    // Interactive showroom focus stays capped at 46 by default. Large authored courses can
    // raise the cap explicitly so the camera does not land inside a mesh whose span is wider
    // than the showroom itself.
    const distance = Math.min(Math.max(46, maxDistance), Math.max(5.5, subjectRadius * 3.4 + 3));
    const direction = viewDirection?.clone() ?? this.camera.position.clone().sub(this.controls.target);
    if (direction.lengthSq() < 1e-6) direction.set(0, 0.45, 1);
    direction.normalize();
    // Never dive below a shallow rake: the showroom's ground is a heightfield, and a focus
    // that ends underneath it shows the visitor the inside of a hill.
    if (direction.y < 0.18) direction.y = 0.18;
    direction.normalize();
    const toPosition = target.clone().addScaledVector(direction, distance);
    toPosition.y = Math.max(toPosition.y, target.y + 1.2);
    this.controls.autoRotate = false;
    this.focusMove = {
      fromPosition: this.camera.position.clone(),
      toPosition,
      fromTarget: this.controls.target.clone(),
      toTarget: target,
      elapsed: 0,
      duration: Math.max(0.15, duration),
    };
  }

  /** Move to an explicit authored view through the same eased camera path as click focus. */
  frameView(
    position: [number, number, number],
    target: [number, number, number],
    duration = 0.9,
  ): void {
    const toPosition = new Vector3(...position);
    const toTarget = new Vector3(...target);
    this.controls.autoRotate = false;
    if (duration === 0) {
      this.focusMove = null;
      this.camera.position.copy(toPosition);
      this.controls.target.copy(toTarget);
      // Clear leftover pointer damping so a skipped entrance really settles here.
      const damping = this.controls.enableDamping;
      this.controls.enableDamping = false;
      this.controls.update();
      this.controls.enableDamping = damping;
      // OrbitControls recomposes spherical coordinates during update. Finish at the
      // authored coordinates exactly, rather than returning its round-trip approximation.
      this.camera.position.copy(toPosition);
      this.camera.lookAt(toTarget);
      return;
    }
    this.focusMove = {
      fromPosition: this.camera.position.clone(),
      toPosition,
      fromTarget: this.controls.target.clone(),
      toTarget,
      elapsed: 0,
      duration: Math.max(0.15, duration),
    };
  }

  /** Travel through authored views in the existing focus tick. */
  framePath(views: readonly { position: [number, number, number]; target: [number, number, number] }[], duration = 3): void {
    const last = views.at(-1);
    if (!last) return;
    this.cancelIntro();
    if (duration === 0) { this.frameView(last.position, last.target, 0); return; }
    this.controls.autoRotate = false;
    this.focusMove = {
      fromPosition: this.camera.position.clone(), toPosition: new Vector3(...last.position),
      fromTarget: this.controls.target.clone(), toTarget: new Vector3(...last.target), elapsed: 0, duration: Math.max(0.15, duration),
      path: {
        positions: new CatmullRomCurve3([this.camera.position.clone(), ...views.map((view) => new Vector3(...view.position))]),
        targets: new CatmullRomCurve3([this.controls.target.clone(), ...views.map((view) => new Vector3(...view.target))]),
      },
    };
  }

  cancelCameraMove(): void {
    this.focusMove = null;
    this.controls.autoRotate = false;
    this.cancelIntro();
  }

  /** Return to the product's authored front-door composition after Editor or Play. */
  resetFraming(duration = 0.9): void {
    this.frameView(
      [this.homePosition.x, this.homePosition.y, this.homePosition.z],
      [this.homeTarget.x, this.homeTarget.y, this.homeTarget.z],
      duration,
    );
  }

  /** Fit an arbitrary loaded scene before its editor opens, so Browse never lands on empty sky. */
  frameWorld(duration = 0.9): boolean {
    const box = new Box3().setFromObject(this.world.group);
    if (box.isEmpty()) return false;
    const bounds = box.getBoundingSphere(new Sphere());
    if (!Number.isFinite(bounds.radius) || bounds.radius <= 0.01) return false;
    const verticalFov = MathUtils.degToRad(this.camera.fov);
    const distance = Math.max(8, bounds.radius / Math.sin(verticalFov / 2)) * 1.08;
    const direction = new Vector3(0.62, 0.48, 1).normalize();
    const position = bounds.center.clone().addScaledVector(direction, distance);
    position.y = Math.max(position.y, bounds.center.y + bounds.radius * 0.32);
    this.frameView(
      [position.x, position.y, position.z],
      [bounds.center.x, bounds.center.y, bounds.center.z],
      duration,
    );
    return true;
  }

  /** Fit a personal scene after native model bounds arrive, without stealing a later edit. */
  frameLoadedStudio(): void {
    this.cancelLoadedStudioFrame?.();
    const initial = this.api.state();
    if (!initial || this.mode !== "editor" || !this.editor) return;
    const canvas = this.renderer.domElement;
    let unsubscribe = () => {}, cancelled = false;
    const cancel = () => {
      if (cancelled) return; cancelled = true; unsubscribe();
      canvas.removeEventListener("pointerdown", cancel, true); canvas.removeEventListener("wheel", cancel, true);
      if (this.cancelLoadedStudioFrame === cancel) this.cancelLoadedStudioFrame = null;
    };
    const fit = () => {
      const current = this.api.state();
      if (this.disposed || this.mode !== "editor" || !current || current.world.id !== initial.world.id || current.revision !== initial.revision) { cancel(); return; }
      if (current.entities.some(entity => entity.type === "model" && entity.asset?.status === "loading")) return;
      cancel(); this.cancelCameraMove(); this.editor?.frameVisibleWorld();
    };
    this.cancelLoadedStudioFrame = cancel;
    canvas.addEventListener("pointerdown", cancel, true); canvas.addEventListener("wheel", cancel, { capture: true, passive: true });
    unsubscribe = this.subscribeFrame(fit); fit();
  }

  /** True while the entry move is still playing. Goes false when it lands or is interrupted. */
  get introPlaying(): boolean {
    return this.intro !== null;
  }

  /**
   * True once an entry move has run to completion. Distinct from `!introPlaying`, which is
   * also true when no intro was ever requested — a smoke needs to tell "the intro finished"
   * from "there was never an intro", and measuring camera movement from page load cannot:
   * by the time a harness has finished its setup the 2.6s move is already over.
   */
  get introCompleted(): boolean {
    return this.introDone;
  }
  private introDone = false;

  /**
   * The front-door entry move: pull back and up from the authored framing, then ease onto it
   * while the exposure comes up from near-dark.
   *
   * The start pose is derived from the framing rather than hard-coded, so a scene that chooses
   * its own framing gets an intro composed for *it* — the alternative is a fixed start pose
   * that flies through the ground in a scene framed tighter than the showroom's.
   */
  private beginIntro(settings?: { durationSeconds: number; distanceScale: number; azimuthDegrees: number }): void {
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    // Start wider and higher, looking at the same point. 1.7x out and 1.35x up reads as
    // "arriving at" the scene; much more and the opening frame is an empty horizon.
    const duration = settings?.durationSeconds ?? 2.6;
    const startOffset = offset.clone().applyAxisAngle(new Vector3(0, 1, 0), (settings?.azimuthDegrees ?? 0) * Math.PI / 180);
    const start = target.clone().add(startOffset.multiplyScalar(settings?.distanceScale ?? 1.7));
    start.y = target.y + offset.y * 1.35 + 6;
    this.camera.position.copy(start);

    const toExposure = this.renderer.toneMappingExposure;
    this.renderer.toneMappingExposure = toExposure * 0.22;
    this.intro = { elapsed: 0, duration, fromExposure: toExposure * 0.22, toExposure };

    // The camera half is a plain focusMove, which also means a visitor grabbing the camera
    // cancels it through the existing "start" handler with no extra wiring.
    this.controls.autoRotate = false;
    this.focusMove = {
      fromPosition: start,
      toPosition: target.clone().add(offset),
      fromTarget: target.clone(),
      toTarget: target,
      elapsed: 0,
      duration,
    };
  }

  /**
   * Abandon the entry move and restore full exposure immediately. A visitor who grabbed the
   * camera has skipped the intro; leaving the scene dimmed after that would be a bug rather
   * than a flourish. `introDone` stays false — the intro was skipped, not completed.
   */
  private cancelIntro(): void {
    if (!this.intro) return;
    this.renderer.toneMappingExposure = this.intro.toExposure;
    this.intro = null;
  }

  /** Advance the exposure ramp on its own timer. Interruption is signalled by `cancelIntro`. */
  private updateIntro(delta: number): void {
    const intro = this.intro;
    if (!intro) return;
    intro.elapsed += delta;
    const t = Math.min(1, intro.elapsed / intro.duration);
    // Quadratic ease-out: the lights come up quickly and settle, rather than staying dark for
    // half the move and then snapping.
    const eased = 1 - Math.pow(1 - t, 2);
    this.renderer.toneMappingExposure = intro.fromExposure + (intro.toExposure - intro.fromExposure) * eased;
    if (t >= 1) {
      this.renderer.toneMappingExposure = intro.toExposure;
      this.intro = null;
      this.introDone = true;
    }
  }

  /** Re-read background/sky/fog/envelope from the runtime's environment (call after env edits). */
  applyEnvironment(): void {
    const environment = this.world.getEnvironment();
    this.scene.background = new Color(environment.background);
    // The scene's envelope wins over the host defaults, which are tuned to the ~36-unit
    // showroom. The recovered archive worlds span 56–1135 units; without this a ported
    // world is fogged out or clipped by a far plane it never chose.
    const envelope = environment.envelope;
    this.scene.fog = new Fog(environment.background, envelope?.fogNear ?? 34, envelope?.fogFar ?? 130);
    const cameraFar = envelope?.cameraFar ?? 260;
    if (this.camera.far !== cameraFar) {
      this.camera.far = cameraFar;
      this.camera.updateProjectionMatrix();
    }
    this.activeDayNight = environment.dayNight;
    this.activeDayNightLook = null;
    if (this.activeDayNight) {
      this.dayNightSun.visible = true;
      this.dayNightMoon.visible = true;
      this.dayNightHemi.visible = true;
      this.ensureDayNightSunSprite().visible = true;
      this.updateDayNight(true);
    } else {
      this.dayNightSun.visible = false;
      this.dayNightMoon.visible = false;
      this.dayNightHemi.visible = false;
      if (this.dayNightSunSprite) this.dayNightSunSprite.visible = false;
      this.dayNightReading = null;
      this.applyLighting(environment.lighting);
      this.applySky(environment.sky, environment.lighting);
    }
    // The scene document's request wins — it is tuned for that scene. The host override only
    // fills in when the scene is silent, so `?post=bloom` demos the stack without ever
    // overriding an author's numbers.
    this.applyPost(environment.post ?? this.postOverride);
    this.applyOverlay(environment.overlay);
  }

  /**
   * Turn the host-side post stack on or off at runtime (`window.__GRAPHYSX_HOST__.setPostEnabled(true)`
   * from a console, or any embedding page). Same precedence as the `post` option: a scene whose
   * own `environment.post` is set keeps its tuning; this only covers scenes that asked for nothing.
   */
  setPostEnabled(enabled: boolean): void {
    this.postOverride = enabled ? HOST_DEMO_POST : null;
    this.applyEnvironment();
  }

  /** True when frames are currently drawn through the composer rather than the bare renderer. */
  get postActive(): boolean {
    return this.composer !== null;
  }

  /**
   * Build, retune, or drop the post stack to match `environment.post`. Null tears the
   * composer down entirely — the bare-renderer path stays byte-identical to what it always
   * was, so a scene that never asks pays nothing (§4's frame-budget rule, applied to
   * shader passes).
   */
  private applyPost(post: AgentWorldPost | null): void {
    if (!post || this.lightRender) {
      this.teardownComposer();
      return;
    }
    if (!this.composer) {
      const size = this.renderer.getSize(new Vector2());
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(size.x, size.y);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(size.clone(), post.bloom.strength, post.bloom.radius, post.bloom.threshold);
      this.composer.addPass(this.bloomPass);
      // The composer renders into plain (non-multisampled) targets, so the context's own MSAA
      // is lost the moment post turns on; SMAA buys the edges back for one screen-space pass.
      // It works in linear space, so it must sit BEFORE the OutputPass (its own contract).
      this.smaaPass = new SMAAPass();
      this.composer.addPass(this.smaaPass);
      // Tone mapping + sRGB conversion move here once a composer owns the frame; without
      // this pass the composed output is linear and reads washed out.
      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
    }
    if (this.bloomPass) {
      this.bloomPass.strength = post.bloom.strength;
      this.bloomPass.radius = post.bloom.radius;
      this.bloomPass.threshold = post.bloom.threshold;
    }
  }

  /** Drop the post stack and its GPU targets — `composer.dispose()` does not dispose passes. */
  private teardownComposer(): void {
    if (!this.composer) return;
    this.bloomPass?.dispose();
    this.smaaPass?.dispose();
    this.outputPass?.dispose();
    this.composer.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.smaaPass = null;
    this.outputPass = null;
  }

  /** Mount the scene's 2D overlay sketch, or clear the canvas when the scene asks for none. */
  private applyOverlay(overlay: AgentWorldOverlayId | null): void {
    if (overlay === this.overlayId) return;
    this.overlayId = overlay;
    this.overlaySketch = overlay ? createOverlaySketch(overlay) : null;
    this.overlayElapsed = 0;
    // An inactive transparent canvas does not need a full-DPR backing store. Re-size when the
    // state changes so active generative overlays remain crisp while ordinary 3D scenes keep
    // only a one-CSS-pixel buffer behind the invisible layer.
    this.resize();
    // A removed overlay must leave nothing behind; a new one starts from a clean frame.
    if (this.overlayCtx) this.overlayCtx.clearRect(0, 0, this.overlayWidth, this.overlayHeight);
  }

  /**
   * Resolve `environment.sky` to a cube map. Each descriptor declares whether its pixels
   * use the archive's TV3D convention (left/right swap plus quarter-turned poles) or a
   * native cube convention. Keeping that choice beside the asset prevents silent seams.
   *
   * Loading and the generated image-based lighting are cached per set. A scene that switches
   * while a load is pending records the desired cache key, so a slow response can never
   * overwrite a newer selection and an A -> B -> A sequence still reuses the one A request.
   */
  private applyLighting(lighting: AgentWorldLighting | null): void {
    const yawRadians = ((lighting?.yawDegrees ?? 0) * Math.PI) / 180;
    this.scene.environmentIntensity = lighting?.intensity ?? 1;
    this.scene.environmentRotation.set(0, yawRadians, 0);
    this.scene.backgroundIntensity = lighting?.backgroundIntensity ?? 1;
    this.scene.backgroundRotation.set(0, yawRadians, 0);
    this.scene.backgroundBlurriness = lighting?.backgroundBlur ?? 0;
  }

  private applySky(skyId: string | null, lighting: AgentWorldLighting | null): void {
    this.requestedSkyLighting = (lighting === null || lighting.source === "sky") && !!skyId;
    const hdri = lighting?.source === "hdri" ? resolveAgentWorldHdri(lighting.hdri) : null;
    this.requestedEnvironmentKey = hdri ? `hdri:${hdri.url}` : "studio";
    // Never let the previous look linger while a new PMREM is in flight.
    this.scene.environment = this.roomEnvironmentTarget.texture;
    if (hdri) this.requestHdri(hdri.url, hdri.id);
    if (!skyId) {
      this.requestedSkyKey = null;
      this.requestedSkyHorizon = null;
      return;
    }
    const descriptor = this.world.listSkies().find((sky) => sky.id === skyId);
    if (!descriptor) {
      this.requestedSkyKey = null;
      this.requestedSkyHorizon = null;
      this.scene.environment = this.roomEnvironmentTarget.texture;
      return;
    }

    const faceUrls = agentWorldSkyFaceUrls(descriptor);
    // Key on the FACES, not the id. An imported set lives in the asset store, which
    // reuses an id as soon as one is freed (asset-store.mjs `uniqueId`), so a
    // remove-then-reimport legitimately puts different pixels behind the same sky id —
    // and an id-keyed cache would then render the old cubemap for the life of the tab.
    // That is the same stale-serve `media-r1` already paid for once at the HTTP layer;
    // this is the in-memory instance of it.
    const orientation = descriptor.orientation ?? "archive-tv3d";
    const cacheKey = `${orientation}|${faceUrls.join("|")}`;
    this.requestedSkyKey = cacheKey;
    this.requestedSkyHorizon = descriptor.horizonColor;
    if (this.requestedSkyLighting) this.requestedEnvironmentKey = `sky:${cacheKey}`;
    const cached = this.skyCache.get(cacheKey);
    if (cached) {
      // Map insertion order is the LRU order. A hit is recent and moves to the tail.
      this.skyCache.delete(cacheKey);
      this.skyCache.set(cacheKey, cached);
      this.activateSky(cached, cacheKey);
      return;
    }
    // Do not light a newly requested sky with the previous sky while its faces are loading.
    if (this.pendingSkyKeys.has(cacheKey)) return;
    const attempt = Symbol(cacheKey);
    this.pendingSkyKeys.set(cacheKey, attempt);
    const loader = new CubeTextureLoader();
    // Imported faces are served cross-origin from the asset store (a different port).
    // TV3D sets rotate poles through a 2D canvas, so anonymous loading keeps it untainted.
    // The store already sends
    // `access-control-allow-origin: *`, so anonymous is all that is missing. Harmless
    // for the same-origin curated sets.
    loader.setCrossOrigin("anonymous");
    loader.load(
      faceUrls,
      (texture) => {
        if (this.pendingSkyKeys.get(cacheKey) !== attempt) {
          texture.dispose();
          return;
        }
        this.pendingSkyKeys.delete(cacheKey);
        if (this.disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        let resource: { background: CubeTexture; environmentTarget: WebGLRenderTarget };
        try {
          const oriented = orientation === "native-cubemap"
            ? retainNativeCubeTexture(texture)
            : orientArchiveCubeTexture(texture);
          // A defensive guard for loader implementations that complete the same request twice.
          const existing = this.skyCache.get(cacheKey);
          if (existing) {
            oriented.dispose();
            this.skyCache.delete(cacheKey);
            this.skyCache.set(cacheKey, existing);
            this.activateSky(existing, cacheKey);
            return;
          }
          resource = {
            background: oriented,
            environmentTarget: this.pmremGenerator.fromCubemap(oriented),
          };
        } catch (error) {
          texture.dispose();
          console.warn(`Could not prepare sky "${descriptor.id}" for image lighting.`, error);
          return;
        }
        // Ownership transfers only after both the raw cube and its PMREM target exist.
        this.skyCache.set(cacheKey, resource);
        this.trimSkyCache();
        this.activateSky(resource, cacheKey);
      },
      undefined,
      () => {
        if (this.pendingSkyKeys.get(cacheKey) !== attempt) return;
        this.pendingSkyKeys.delete(cacheKey);
        console.warn(`Could not load sky "${descriptor.id}" from ${faceUrls[0]}`);
      },
    );
  }

  /**
   * Advance the archived atmosphere curves on simulation time, then bind the matching
   * shipped sky/HDRI endpoint. The endpoint changes only at the source sun-visibility
   * threshold; intensity, colour, fog and celestial motion stay continuous every frame.
   */
  private updateDayNight(force = false): void {
    const config = this.activeDayNight;
    if (!config) return;
    const elapsed = this.world.getElapsedSeconds();
    const turns = ((elapsed / config.cycleSeconds) + config.phaseOffset) % 1;
    const phase = turns * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(phase);
    const daylight = MathUtils.clamp(((sunHeight + 1 - 0.2) / 2) * 2, 0, 1);
    const brightness = 1 / (1 + Math.exp(-(daylight - 0.6) / 0.05));
    const horizonWarmth = MathUtils.clamp(1 - Math.abs(sunHeight) * 1.7, 0, 1);
    const lookName: "day" | "night" = sunHeight > -0.12 ? "day" : "night";
    const look = config[lookName];
    if (force || lookName !== this.activeDayNightLook) {
      this.activeDayNightLook = lookName;
      this.applyLighting(look.lighting);
      this.applySky(look.sky, look.lighting);
    }

    const endpointEnergy = lookName === "day"
      ? 0.24 + brightness * 0.76
      : 0.38 + (1 - brightness) * 0.62;
    this.scene.environmentIntensity = look.lighting.intensity * endpointEnergy;
    this.scene.backgroundIntensity = look.lighting.backgroundIntensity * (0.32 + endpointEnergy * 0.68);

    this.dayNightSun.intensity = 0.12 + brightness * 2.1;
    this.dayNightSun.color.setRGB(1, 1 - horizonWarmth * 0.32, 1 - horizonWarmth * 0.55);
    this.dayNightMoon.intensity = 0.08 + (1 - brightness) * 0.82;
    this.dayNightHemi.intensity = 0.2 + daylight * 0.72;
    this.dayNightHemi.color.copy(this.dayNightHemiSkyNight).lerp(this.dayNightHemiSkyDay, horizonWarmth * 0.36);
    this.dayNightHemi.groundColor.copy(this.dayNightHemiGroundNight).lerp(this.dayNightHemiGroundDay, daylight * 0.4);

    this.dayNightSunDirection.set(Math.cos(phase) * 0.55, sunHeight, Math.sin(phase)).normalize();
    this.dayNightSun.position.copy(this.dayNightSunDirection).multiplyScalar(30);
    this.dayNightMoon.position.copy(this.dayNightSunDirection).multiplyScalar(-30);
    const sprite = this.ensureDayNightSunSprite();
    sprite.visible = sunHeight > -0.12;
    sprite.position.copy(this.camera.position).addScaledVector(this.dayNightSunDirection, 140);
    (sprite.material as SpriteMaterial).opacity = MathUtils.clamp(0.15 + brightness * 0.85, 0, 1);

    this.dayNightDayColor.set(config.day.background);
    this.dayNightNightColor.set(config.night.background);
    this.dayNightColor.copy(this.dayNightNightColor).lerp(this.dayNightDayColor, daylight);
    if (!look.sky) this.scene.background = this.dayNightColor;
    if (this.scene.fog instanceof Fog) this.scene.fog.color.copy(this.dayNightColor);

    this.dayNightReading = {
      phase: Number(turns.toFixed(4)),
      sunHeight: Number(sunHeight.toFixed(4)),
      daylight: Number(daylight.toFixed(4)),
      brightness: Number(brightness.toFixed(4)),
      activeLook: lookName,
      sky: look.sky,
      hdri: look.lighting.source === "hdri" ? look.lighting.hdri : null,
    };
  }

  private ensureDayNightSunSprite(): Sprite {
    if (this.dayNightSunSprite) return this.dayNightSunSprite;
    const material = new SpriteMaterial({
      map: new TextureLoader().load("/assets/textures/sun.jpg"),
      blending: AdditiveBlending,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.dayNightSunSprite = new Sprite(material);
    this.dayNightSunSprite.scale.setScalar(26);
    this.scene.add(this.dayNightSunSprite);
    return this.dayNightSunSprite;
  }

  /** Bound imported-sky churn without ever evicting the backdrop currently in use. */
  private trimSkyCache(): void {
    while (this.skyCache.size > MAX_SKY_CACHE_ENTRIES) {
      const candidate = [...this.skyCache.keys()].find((key) => key !== this.requestedSkyKey);
      if (!candidate) return;
      const resource = this.skyCache.get(candidate);
      this.skyCache.delete(candidate);
      resource?.environmentTarget.dispose();
      resource?.background.dispose();
    }
  }

  private activateSky(
    resource: { background: CubeTexture; environmentTarget: WebGLRenderTarget },
    cacheKey: string,
  ): void {
    if (this.disposed || cacheKey !== this.requestedSkyKey) return;
    this.scene.background = resource.background;
    if (this.requestedEnvironmentKey === `sky:${cacheKey}`) {
      this.scene.environment = resource.environmentTarget.texture;
    }
    // Keep distance fog, tinted to the sky's horizon, so ground fades into the skyline
    // instead of ending at a hard plane edge. Dropping the fog here was a mistake: fog
    // does not fight a skybox, fog of the wrong colour does. The sky-path defaults sit
    // slightly deeper than the flat-background pair; a scene envelope overrides both.
    const envelope = this.world.getEnvironment().envelope;
    this.scene.fog = new Fog(this.requestedSkyHorizon ?? "#101820", envelope?.fogNear ?? 38, envelope?.fogFar ?? 138);
  }

  /** Load, prefilter, cache, and latest-request-guard a reflection-only HDR environment. */
  private requestHdri(url: string, id: string): void {
    const key = `hdri:${url}`;
    const cached = this.hdriCache.get(url);
    if (cached) {
      this.hdriCache.delete(url);
      this.hdriCache.set(url, cached);
      if (!this.disposed && this.requestedEnvironmentKey === key) this.scene.environment = cached.texture;
      return;
    }
    if (this.pendingHdriKeys.has(url)) return;
    const attempt = Symbol(url);
    this.pendingHdriKeys.set(url, attempt);
    new RGBELoader().load(
      url,
      (texture) => {
        if (this.pendingHdriKeys.get(url) !== attempt || this.disposed) {
          texture.dispose();
          return;
        }
        this.pendingHdriKeys.delete(url);
        let target: WebGLRenderTarget;
        try {
          target = this.pmremGenerator.fromEquirectangular(texture);
        } catch (error) {
          texture.dispose();
          console.warn(`Could not prepare HDRI "${id}" for image lighting.`, error);
          return;
        }
        texture.dispose();
        const existing = this.hdriCache.get(url);
        if (existing) {
          target.dispose();
          target = existing;
          this.hdriCache.delete(url);
        }
        this.hdriCache.set(url, target);
        this.trimHdriCache();
        if (!this.disposed && this.requestedEnvironmentKey === key) this.scene.environment = target.texture;
      },
      undefined,
      () => {
        if (this.pendingHdriKeys.get(url) !== attempt) return;
        this.pendingHdriKeys.delete(url);
        console.warn(`Could not load HDRI "${id}" from ${url}`);
      },
    );
  }

  private trimHdriCache(): void {
    while (this.hdriCache.size > MAX_HDRI_CACHE_ENTRIES) {
      const requestedUrl = this.requestedEnvironmentKey.startsWith("hdri:")
        ? this.requestedEnvironmentKey.slice("hdri:".length)
        : null;
      const candidate = [...this.hdriCache.keys()].find((url) => url !== requestedUrl);
      if (!candidate) return;
      this.hdriCache.get(candidate)?.dispose();
      this.hdriCache.delete(candidate);
    }
  }

  /**
   * Mount the play layer when the loaded world contains something to play, drop it when it does
   * not. Keyed on a `player`-tagged entity rather than on "was levels.play() called", so the
   * human Play button, an agent's api.levels.play(), and a stored scene loaded from the browser
   * all behave identically — a level is playable because of what it contains, not how it arrived.
   */
  /** The surface currently shown. */
  get mode(): PlatformMode {
    return this.currentMode;
  }

  /**
   * Switch surfaces. Each mode owns a definite answer for every piece of chrome, so modes
   * cannot half-apply — the bug this replaces was a HUD mounted on top of the editor because
   * nothing was responsible for saying "playing means the authoring chrome is gone".
   */
  setMode(mode: PlatformMode): void {
    if (this.disposed || mode === this.currentMode) return;
    if (mode === "play") this.modeBeforePlay = this.currentMode;
    this.currentMode = mode;
    this.world.setLapTraceVisible(mode === "play");
    this.presentationCameraFree = false;
    this.presentationCameraInitialized = false;
    if (mode !== "play") this.restorePresentationFov();
    document.documentElement.dataset.gxMode = mode;

    // Idle orbit is a screensaver for an unattended scene; it fights both authoring and play.
    this.controls.autoRotate = this.autoOrbit && mode === "scene";

    // Re-check the mode when the load resolves rather than assuming it still wants the editor:
    // the same race, from the other direction.
    if (mode === "editor") void this.editorReady().then((editor) => editor?.setVisible(this.currentMode === "editor"));
    else this.editor?.setVisible(false);

    this.playLayer?.();
    this.playLayer = null;
    if (mode === "play" && this.api.rules.get()?.presentation?.sourceId === "ballz2015-early") {
      // Resolve the Studio's latest ring inventory and start at the authored mark.
      this.api.rules.reset();
    }
    if (mode === "play") this.remountPlayLayer();
    // Leaving play hands the camera back to the orbit controls from wherever the chase
    // left it; the target is already synced to the subject, so there is no snap.
    else this.chaseTargetId = null;
  }

  /** Tear down and rebuild the play layer against whatever world is loaded right now. */
  private remountPlayLayer(): void {
    this.playLayer?.();
    // Test the edited challenge with its own controls, without campaign records.
    if (this.currentMode === "play") {
      const rules = this.api.rules.get();
      const source = rules?.presentation?.sourceId;
      const sillage = this.api.query({ tag: "sillage-plane" }).length > 0;
      const rebond = this.api.query({ tag: "rebond-puck" }).length > 0;
      const duo = this.api.query({ tag: "duo-card" }).length > 0;
      if (sillage || rebond || duo || this.api.query({ tag: "decale-pilot" }).length) {
        this.chaseTargetId = null;
        const back = () => this.exitPlay();
        this.playLayer = (sillage ? mountSillage : rebond ? mountRebond : duo ? mountDuo : mountDecale)(this.container, this, back, back, true).dispose;
        return;
      }
      const table = (Object.keys(tables) as Table[]).find(key => tableId(key) === source);
      const voyage = rules?.subjectId === tug && rules.finish && rules.timer?.limitSeconds
        ? (Object.keys(voyages) as Voyage[]).find(key => voyageId(key) === source)
        : undefined;
      const probe = rules?.subjectId === probeId ? this.api.query({ ids: [probeId] })[0] : undefined;
      const route = probe?.steering && probe.physics?.mode === "dynamic" && rules?.finish && rules.timer?.limitSeconds
        ? orbitalRoutes.find(id => orbitalId(id) === source)
        : undefined;
      if (table || voyage || route) {
        this.chaseTargetId = null;
        const back = () => this.exitPlay();
        // Rebuild the authored poses, including overturned cylinders. Keep
        // this play layer mounted during its own synchronous document reload.
        // The steering visual tracks the live boat, so capture its original
        // pose before the first frame of this Studio test.
        const startingDocument = voyage || route ? this.api.exportDocument() : null;
        const reload = () => {
          const document = startingDocument ?? this.api.exportDocument();
          if (!document) throw Error("Missing challenge scene");
          this.restartingChallenge = true;
          try { return this.api.create(document); }
          finally { this.restartingChallenge = false; }
        };
        if (route) {
          this.playLayer = mountOrbitalShot(this.container, this, back, back, { route, reload }).dispose;
          return;
        }
        this.playLayer = voyage
          ? mountHarbor(this.container, this, back, back, { voyage, reload }).dispose
          : mountImpact(this.container, this, back, back, { table: table!, reload }).dispose;
        return;
      }
    }
    this.playLayer = this.currentMode === "play"
      ? mountBallzPlay(this.api, this.container, () => this.exitPlay(), {
          mathHost: this.api.rules.get()?.presentation?.sourceId === "math-csharp" ? this : undefined,
          exitLabel: this.modeBeforePlay === "editor" ? "← Scene Editor" : this.onExitPlay
            ? this.playExitLabel?.() ?? "← Back"
            : "← Scene",
          screenToGround: (clientX, clientY, groundY) => this.screenToGround(clientX, clientY, groundY),
          subscribeInputFrame: (listener) => this.subscribeFrame(delta => listener(delta, this.world.getClock().paused)),
          onCameraToggle: () => { this.presentationCameraFree = !this.presentationCameraFree; },
          daylight: () => this.dayNightState?.daylight,
          stageBench: id => {
            const target = this.world.getEntityObject(id);
            if (!target) return;
            const box = new Box3().setFromObject(target);
            if (box.isEmpty()) return;
            const position = box.getCenter(new Vector3());
            position.y = box.max.y + .035;
            this.world.stageRunSubject(position.toArray());
            this.presentationCameraInitialized = false;
            // A close chase camera sees only the checkerboard on this broad platform.
            // Offer an orbit view of the moving plate, with C returning to the source chase.
            this.presentationCameraFree = id === BALLZ2015_LIFT;
            if (this.presentationCameraFree) {
              const distance = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * Math.max(1, .8 / this.camera.aspect);
              const [x, y, z] = position.toArray();
              // The source stack of ten cubes sits at x=2, between the positive-X view and the ball.
              this.frameView([x - distance, y + .8 * distance, z + .65 * distance], [x, y + .1 * distance, z - .15 * distance], 0);
            }
          },
          isFreeCamera: () => this.presentationCameraFree,
          onRestart: () => { if (!this.presentationRestart || !this.api.rules.get()?.presentation) return false; this.presentationRestart(); return true; },
          raceActions: () => this.presentationRaceActions?.(),
          onStudio: () => { if (this.presentationStudio && this.api.rules.get()?.presentation) this.presentationStudio(); else void this.enterEditor(); },
        })
      : null;
    // A steerable subject gets the chase camera (it eases in from wherever the camera is,
    // so there is no separate entry move to fight); anything else keeps the fixed framing.
    const subject = this.currentMode === "play" ? this.findChaseSubject() : null;
    if (this.playLayer && subject && this.api.rules.get()?.presentation?.sourceId === "ballz-2011-level0") {
      const ball = this.world.getEntityObject(subject.id);
      if (ball) {
        const removeLayer = this.playLayer;
        const removeAxes = mountBallz2011Axes(this.scene, ball, update => this.subscribeFrame(update));
        this.playLayer = () => { removeAxes(); removeLayer(); };
      }
    }
    this.chaseTargetId = subject?.id ?? null;
    // Use the authored aim only to frame a fresh spawn before it has any motion.
    this.chaseHeading = subject ? (this.world.steeringHeadingOf(subject.id) ?? 0) * Math.PI / 180 : 0;
    this.chaseRadius = subject
      ? Math.max(0.2, subject.geometry.radius * Math.max(subject.scale[0], subject.scale[1], subject.scale[2]))
      : 0.5;
    if (this.currentMode === "play" && !this.chaseTargetId) this.frameOnPlay();
  }

  /**
   * The entity the play camera should live behind: the rules subject when it steers, else
   * the single steerable player. Null means "no chase" — the fixed framing is the fallback,
   * exactly as the play layer falls back to the four-direction pushes.
   */
  private findChaseSubject(): { id: string; geometry: { radius: number }; scale: [number, number, number] } | null {
    const subjectId = this.api.rules.get()?.subjectId ?? null;
    const candidates = subjectId ? this.api.query({ ids: [subjectId] }) : this.api.query({ tag: "player" });
    const steerable = candidates.filter((entity) => entity.steering);
    return steerable.length > 0 ? steerable[0] : null;
  }

  /**
   * Raycast a client-space point onto the play plane (the ground under the steerable ball),
   * for mouse aiming. The host owns this because it owns the camera; what the play layer
   * does with the point is an ordinary `api.steer`.
   */
  private screenToGround(clientX: number, clientY: number, groundY?: number): [number, number, number] | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scratch = this.chaseScratch;
    scratch.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    scratch.raycaster.setFromCamera(scratch.ndc, this.camera);
    const subject = this.chaseTargetId ? this.world.getEntityObject(this.chaseTargetId) : null;
    const planeY = groundY ?? (subject ? subject.position.y - this.chaseRadius : 0);
    scratch.plane.constant = -planeY;
    const hit = scratch.raycaster.ray.intersectPlane(scratch.plane, scratch.hit);
    return hit ? [hit.x, hit.y, hit.z] : null;
  }

  /**
   * The follow camera (the original BallZ chase): behind-and-above the caged ball, offset
   * yaw following the outer body's horizontal velocity, independent of the inner aim ball.
   * Hold the last travel heading at rest and ease the pose with exponential damping. Runs in the one
   * shared tick — never a second loop — and replaces `controls.update()` for the frame, so
   * the orbit spherical state cannot fight the follow pose. The orbit target is kept synced
   * to the ball, which is what makes leaving play (or losing the subject) seamless.
   */
  private restorePresentationFov(): void {
    if (this.presentationFov === null) return;
    this.camera.fov = this.presentationFov;
    this.presentationFov = null;
    this.camera.updateProjectionMatrix();
  }

  private updatePresentationCamera(delta: number): boolean {
    const rules = this.api.rules.get();
    const config = rules?.presentation?.camera;
    if (this.currentMode !== "play" || !config) { this.restorePresentationFov(); return false; }
    if (config.fov === undefined) this.restorePresentationFov();
    else if (this.camera.fov !== config.fov) {
      this.presentationFov ??= this.camera.fov;
      this.camera.fov = config.fov;
      this.camera.updateProjectionMatrix();
    }
    if (config.mode === "free" && !this.presentationCameraInitialized) {
      this.camera.position.fromArray(config.position);
      if (config.target) this.controls.target.fromArray(config.target);
      this.camera.lookAt(this.controls.target);
      this.presentationCameraInitialized = true;
    }
    if (this.presentationCameraFree || config.mode === "free") { this.controls.update(); return true; }
    const subjectId = rules?.subjectId;
    const subject = subjectId ? this.world.getEntityObject(subjectId) : null;
    const scratch = this.chaseScratch;
    if (config.mode === "arena-orbit" && config.orbit && subject) {
      subject.getWorldPosition(scratch.look);
      arenaCameraPosition(config.orbit, scratch.look, scratch.desired);
    } else {
      if (config.target) scratch.look.fromArray(config.target);
      else if (subject) subject.getWorldPosition(scratch.look);
      else return false;
      scratch.desired.fromArray(config.position);
      if (config.mode === "follow" && subject) scratch.desired.add(subject.getWorldPosition(scratch.velocity));
    }
    this.focusMove = null;
    const bench = rules?.presentation?.sourceId === "ballz2015-early";
    if (config.smoothing && ((!bench && config.mode !== "arena-orbit") || this.presentationCameraInitialized)) this.camera.position.lerp(scratch.desired, 1 - Math.exp(-config.smoothing * delta));
    else this.camera.position.copy(scratch.desired);
    if (config.mode === "arena-orbit" || bench) this.presentationCameraInitialized = true;
    this.controls.target.copy(scratch.look);
    this.camera.lookAt(scratch.look);
    return true;
  }

  private updateChase(delta: number): void {
    const subject = this.chaseTargetId ? this.world.getEntityObject(this.chaseTargetId) : null;
    if (!subject) {
      this.controls.update();
      return;
    }
    // The chase owns the camera; an entry/focus move still in flight would fight it.
    this.focusMove = null;
    const scratch = this.chaseScratch;
    const velocity = this.world.readLinearVelocityOf(this.chaseTargetId!, scratch.velocity);
    // Ignore tiny contact corrections and vertical bounces; neither defines a travel yaw.
    if (Math.hypot(velocity.x, velocity.z) > 0.25) {
      this.chaseHeading = Math.atan2(velocity.x, -velocity.z);
    }
    const dirX = Math.sin(this.chaseHeading);
    const dirZ = -Math.cos(this.chaseHeading);
    // Steeper than the classic 30°: at ~38° elevation the aim arrow reads ahead of the ball
    // instead of hiding behind it, and a spawn beside an arena wall is seen over the wall
    // rather than through it (screenshot-verified both ways).
    const radius = this.chaseRadius;
    const distance = Math.max(6.5, radius * 12);
    const height = Math.max(4.6, radius * 9.5);
    scratch.desired.set(
      subject.position.x - dirX * distance,
      subject.position.y + height,
      subject.position.z - dirZ * distance,
    );
    // Softly to the pose, faster onto the subject: the ball stays pinned near frame centre
    // while the orbit direction swings with a beat of lag, which is what reads as "chasing".
    const positionBlend = 1 - Math.exp(-4.2 * delta);
    const targetBlend = 1 - Math.exp(-9 * delta);
    this.camera.position.lerp(scratch.desired, positionBlend);
    scratch.look.set(
      subject.position.x + dirX * radius * 2,
      subject.position.y + radius,
      subject.position.z + dirZ * radius * 2,
    );
    this.controls.target.lerp(scratch.look, targetBlend);
    this.camera.lookAt(this.controls.target);
  }

  /**
   * Frame the camera on the authored play footprint when play begins.
   *
   * Grid levels already expose `ballz-floor`. Composed games do not: World 1, Skybox Spiral,
   * and Great Slide have entirely different geometry, so hard-coding the grid slab left them
   * at the showroom camera. A hidden ordinary box tagged `playfield` is the scene-native answer:
   * its centre and width/depth describe what should fit, without teaching the host any course
   * ids or waiting for async model bounds. Existing grid levels remain the fallback.
   */
  private frameOnPlay(): void {
    const floor = this.api.query({ tag: "playfield" })[0] ?? this.api.query({ ids: ["ballz-floor"] })[0];
    if (!floor) return;
    const center = new Vector3(...floor.position);
    const width = floor.geometry.width * floor.scale[0];
    const depth = floor.geometry.depth * floor.scale[2];

    // Fit each authored axis against the field of view it actually occupies. The previous
    // single-span calculation fit a 58×18 slide's width into the *vertical* FOV, shrinking the
    // course to a strip in the middle of a widescreen view.
    const vfov = (this.camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const distance = Math.max(
      (width * 0.5) / Math.tan(hfov / 2),
      (depth * 0.5) / Math.tan(vfov / 2),
    ) * 1.18;

    // One consistent game angle: from +z and well above, looking down the board. A fixed
    // direction is the point — every level opens the same way, so the control scheme (up = away)
    // always matches what the player sees.
    const direction = new Vector3(0, 0.82, 0.9).normalize();
    const toPosition = center.clone().addScaledVector(direction, distance);

    this.controls.autoRotate = false;
    this.focusMove = {
      fromPosition: this.camera.position.clone(),
      toPosition,
      fromTarget: this.controls.target.clone(),
      toTarget: center,
      elapsed: 0,
      duration: 0.9,
    };
  }

  /** Leave play and go back where you came from. */
  exitPlay(): void {
    if (this.currentMode !== "play") return;
    const returnToEditor = this.modeBeforePlay === "editor";
    this.setMode(this.modeBeforePlay);
    if (!returnToEditor) this.onExitPlay?.();
  }

  private tick(): void {
    if (this.disposed) return;
    const cpuStarted = performance.now();
    const delta = this.clock.getDelta();
    // Freeze simulation while the gizmo is dragging (matches the reference behavior).
    if (!this.editor?.isTransforming()) this.world.update(delta);
    this.editor?.updateDiagnostics();
    for (const listener of this.frameListeners) {
      try {
        listener(delta);
      } catch (error) {
        console.error("GraphysX frame listener failed", error);
      }
    }
    this.updateDayNight();
    this.audio.sync();
    if (!this.immersiveCamera) this.advanceFocus(delta);
    // After advanceFocus, so an intro whose camera move landed (or was grabbed away) this
    // frame settles the exposure in the same frame rather than a frame late.
    if (!this.immersiveCamera) this.updateIntro(delta);
    // The chase camera replaces the orbit update for the frame while play has a steerable
    // subject; every other surface keeps OrbitControls exactly as before.
    if (!this.immersiveCamera) {
      if (this.updatePresentationCamera(delta)) { /* saved camera owns this shared frame */ }
      else if (this.currentMode === "play" && this.chaseTargetId) this.updateChase(delta);
      else this.controls.update();
    }
    const onDemand = this.rendersOnDemand && !this.immersiveCamera && !this.renderer.xr.isPresenting;
    if (onDemand && !this.renderRequested) return;
    this.renderRequested = false;
    const auxiliaryPasses = this.scheduleAuxiliaryPasses(delta);
    // Shadow maps and planar water both re-render scene geometry. Their independent budgets
    // are arbitrated here so they never land on the same main frame and create a long spike.
    // A requested frame may follow any amount of advanced time, so it refreshes both.
    this.renderer.shadowMap.needsUpdate = onDemand || auxiliaryPasses.shadow;
    for (const surface of this.waterSurfaces) {
      const refresh = auxiliaryPasses.reflection && (this.renderProfile.reflectionHz > 0 || surface.refracting);
      surface.setReflectionRefreshEnabled(!this.immersiveCamera && (onDemand || refresh), onDemand);
    }
    // One render call either way — the composer's RenderPass is the same scene/camera
    // draw, followed by the passes the scene opted into.
    // Count the complete main frame, including composer/reflection/shadow passes.
    // Restore the caller's setting before independent after-render inset consumers run.
    const previousAutoReset = this.renderer.info.autoReset;
    this.renderer.info.autoReset = false;
    this.renderer.info.reset();
    try {
      if (this.composer && !this.immersiveCamera) this.composer.render();
      else this.renderer.render(this.scene, this.immersiveCamera ?? this.camera);
    } finally { this.renderer.info.autoReset = previousAutoReset; }
    const renderedInterval = this.lastDiagnosticFrameTime === null ? 0 : cpuStarted - this.lastDiagnosticFrameTime;
    this.lastDiagnosticFrameTime = cpuStarted;
    this.diagnostics.record(this.immersiveCamera ? "immersive-vr" : "desktop", renderedInterval, performance.now() - cpuStarted, {
      calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures,
    });
    // Desktop insets can change scissor/viewport and render extra cameras. Never send them
    // into the headset framebuffer. They resume unchanged when the XR adapter exits.
    for (const listener of this.immersiveCamera ? [] : this.afterRenderListeners) {
      try { listener(delta); }
      catch (error) { console.error("Post-render subscriber failed", error); }
    }
    // The 2D layer draws in THIS frame, right after the 3D render — one shared loop, never a
    // second rAF. It is the last thing composited, so it sits over the scene.
    if (!this.immersiveCamera && this.overlaySketch && this.overlayCtx && this.overlayWidth > 0) {
      this.overlayElapsed += delta;
      this.overlaySketch.draw(this.overlayCtx, delta, this.overlayElapsed, this.overlayWidth, this.overlayHeight);
      this.overlayFrame += 1;
    }
    this.frame += 1;
  }

  /**
   * Drive one frame of the focus move, ahead of `controls.update()` so orbit damping smooths
   * the hand-off instead of being overwritten by it.
   *
   * Headless software GL runs this loop at a few fps, so the move is advanced by elapsed
   * *time*, not by frame count — at 3 fps it still completes in 1.5 seconds rather than
   * taking half a minute.
   */
  private advanceFocus(delta: number): void {
    const move = this.focusMove;
    if (!move) return;
    move.elapsed += delta;
    const t = Math.min(1, move.elapsed / move.duration);
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    if (move.path) {
      move.path.positions.getPoint(eased, this.camera.position);
      move.path.targets.getPoint(eased, this.controls.target);
    } else {
      this.camera.position.lerpVectors(move.fromPosition, move.toPosition, eased);
      this.controls.target.lerpVectors(move.fromTarget, move.toTarget, eased);
    }
    if (t >= 1) {
      this.focusMove = null;
      this.controls.autoRotate = this.autoOrbit && !this.editor?.isVisible();
    }
  }

  /** Keep the small water list in sync with topology changes, not by traversing every frame. */
  private refreshWaterSurfaces(): void {
    const surfaces: AgentWorldWaterSurface[] = [];
    this.world.group.traverse((object) => {
      const surface = findWaterSurface(object);
      if (surface) surfaces.push(surface);
    });
    this.waterSurfaces = surfaces;
  }

  /**
   * Independent target rates with one arbitration rule: a shadow rebuild and a planar
   * reflection never share a main frame. If both are due, the deferred pass remains due and
   * wins on the next frame instead of losing its accumulated time.
   */
  private scheduleAuxiliaryPasses(delta: number): { shadow: boolean; reflection: boolean } {
    const shadowInterval = 1 / this.renderProfile.shadowHz;
    // The archived effect needs both sides of the surface even on the mobile tier.
    // Its low-rate captures still alternate in the same slot used by ordinary water.
    const reflectionHz = this.renderProfile.reflectionHz
      || (this.waterSurfaces.some((surface) => surface.refracting) ? 12 : 0);
    const hasReflectiveWater = reflectionHz > 0 && this.waterSurfaces.some((surface) => surface.reflecting);
    const reflectionInterval = hasReflectiveWater ? 1 / reflectionHz : Number.POSITIVE_INFINITY;

    this.shadowRefreshElapsed += delta;
    if (hasReflectiveWater) this.reflectionRefreshElapsed += delta;
    else this.reflectionRefreshElapsed = 0;

    let shadow = this.shadowRefreshElapsed >= shadowInterval;
    let reflection = hasReflectiveWater && this.reflectionRefreshElapsed >= reflectionInterval;
    if (shadow && reflection) {
      if (this.auxiliaryPassTurn === "shadow") reflection = false;
      else shadow = false;
      this.auxiliaryPassTurn = this.auxiliaryPassTurn === "shadow" ? "reflection" : "shadow";
    }

    if (shadow) {
      this.shadowRefreshElapsed = Number.isFinite(this.shadowRefreshElapsed)
        ? this.shadowRefreshElapsed % shadowInterval
        : 0;
    }
    if (reflection) {
      this.reflectionRefreshElapsed = Number.isFinite(this.reflectionRefreshElapsed)
        ? this.reflectionRefreshElapsed % reflectionInterval
        : 0;
    }
    return { shadow, reflection };
  }

  /** Apply a new tier without editing or exporting any scene/entity field. */
  private applyRenderProfile(profile: PlatformRenderProfile): void {
    const profileChanged = profile.name !== this.renderProfile.name;
    this.renderProfile = profile;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, profile.maxDpr) * this.lightResolution;
    if (this.renderer.getPixelRatio() !== pixelRatio) {
      this.renderer.setPixelRatio(pixelRatio);
      this.composer?.setPixelRatio(pixelRatio);
    }
    if (!profileChanged) return;

    if (this.dayNightSun.shadow.mapSize.x !== profile.shadowMapSize) {
      this.dayNightSun.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      this.dayNightSun.shadow.map?.dispose();
      this.dayNightSun.shadow.map = null;
    }
    this.shadowRefreshElapsed = Number.POSITIVE_INFINITY;
    this.reflectionRefreshElapsed = Number.POSITIVE_INFINITY;
    this.publishRenderProfile();
  }

  /** Publish to both JS diagnostics and the canvas-owned showroom lighting rig. */
  private publishRenderProfile(): void {
    document.documentElement.dataset.gxRenderProfile = this.renderProfile.name;
    this.renderer.domElement.dataset.gxRenderProfile = this.renderProfile.name;
    this.renderer.domElement.dispatchEvent(new CustomEvent("graphysx-render-profile-change"));
  }

  private resize(): void {
    if (this.renderer.xr.isPresenting) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.applyRenderProfile(chooseRenderProfile(width, this.lightRender));
    this.renderer.setSize(width, height, false);
    // Resizing clears the drawing buffer; an on-demand page must not keep a blank canvas.
    this.renderRequested = true;
    this.composer?.setSize(width, height);
    this.camera.aspect = width / height || 1;
    this.camera.updateProjectionMatrix();
    // Match the overlay buffer to the viewport at device resolution, then scale the context so
    // sketches draw in CSS pixels and stay crisp on hi-dpi. A resize reseeds size-derived state.
    if (!this.overlaySketch) {
      this.overlayCanvas.width = 1;
      this.overlayCanvas.height = 1;
      this.overlayWidth = 1;
      this.overlayHeight = 1;
      this.overlayCtx?.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    const dpr = this.renderer.getPixelRatio();
    this.overlayCanvas.width = Math.round(width * dpr);
    this.overlayCanvas.height = Math.round(height * dpr);
    this.overlayWidth = width;
    this.overlayHeight = height;
    if (this.overlayCtx) {
      this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.overlayCtx.clearRect(0, 0, width, height);
    }
  }

  dispose(): void {
    this.cancelLoadedStudioFrame?.();
    if (this.disposed) return;
    this.disposed = true;
    delete document.documentElement.dataset.gxMode;
    if (document.documentElement.dataset.gxRenderProfile === this.renderProfile.name) {
      delete document.documentElement.dataset.gxRenderProfile;
    }
    this.renderer.setAnimationLoop(null);
    this.frameListeners.clear();
    this.afterRenderListeners.clear();
    this.unsubscribeEvents();
    this.audio.dispose();
    this.playLayer?.();
    this.overlayCanvas.remove();
    window.removeEventListener("resize", this.onResize);
    this.renderer.xr.removeEventListener("sessionend", this.onResize);
    this.resizeObserver?.disconnect();
    this.editor?.dispose();
    this.bridge.dispose();
    this.controls.dispose();
    this.teardownComposer();
    if (this.dayNightSunSprite) {
      const material = this.dayNightSunSprite.material as SpriteMaterial;
      material.map?.dispose();
      material.dispose();
      this.scene.remove(this.dayNightSunSprite);
      this.dayNightSunSprite = null;
    }
    this.scene.background = null;
    this.scene.environment = null;
    for (const resource of this.skyCache.values()) {
      resource.environmentTarget.dispose();
      resource.background.dispose();
    }
    this.skyCache.clear();
    this.pendingSkyKeys.clear();
    for (const target of this.hdriCache.values()) target.dispose();
    this.hdriCache.clear();
    this.pendingHdriKeys.clear();
    this.roomEnvironmentTarget.dispose();
    this.pmremGenerator.dispose();
    this.scene.remove(this.world.group);
    this.world.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
