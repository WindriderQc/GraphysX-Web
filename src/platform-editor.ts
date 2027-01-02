import { Box3, MathUtils, Object3D, Raycaster, Vector2, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { Scene3dDiagnostics } from "./scene3d-diagnostics";
import { activeXmlDocument, DOMINUS_WORLD_ID, exportXmlPositions, importXmlPositions, supportsXmlPositions, XML_WORLDS_SOURCE, type XmlWorldsSource } from "./archive-xml-worlds-scene";
import { appendSceneXml, openScene3dTools, scene3dTarget, type TargetAction } from "./scene3d-tools";
import { editorViews, SCENE3D_EDITOR, scene3dCube } from "./scene3d-editor";
import { LOCAL_SCENE_PREFIX } from "./local-scenes";
import { visibleSceneBounds } from "./visible-scene-bounds";
import { LEGACY_EDITOR_DRAFT_KEY, EDITOR_DRAFT_PREFIX, EDITOR_SLOT_INDEX_KEY, readEditorDraft, type EditorDraft, type PersonalSceneEntry } from "./personal-scenes";
import { listSceneLibrary, readSceneLibrary, saveLibraryScene, type SceneLibraryReference } from "./scene-library";
import { mountSceneSaveDialog } from "./personal-scenes-view";
import { mountSimpleStudio, type SimpleStudio, type StudioAction } from "./studio-simple";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls, type TransformControlsMode } from "three/examples/jsm/controls/TransformControls.js";
import type { AgentWorldRuntime } from "./agent-world-runtime";
import type {
  AgentWorldEntityPatch,
  AgentWorldEntityState,
  AgentWorldEntityType,
  AgentWorldDefinition,
  AgentWorldEnvelope,
  AgentWorldLighting,
  AgentWorldPost,
  AgentWorldMaterial,
  AgentWorldModelMaterialOverride,
  AgentWorldModelMaterialSlot,
  AgentWorldResult,
  AgentWorldColliderKind,
  AgentWorldPhysicsMode,
  GraphysXAgentWorldApi,
} from "./agent-world-runtime";
import { modelMaterialPresetsFor } from "./agent-world-model-materials";
import { lastLapTraceOption, type AgentWorldRulesDefinition } from "./agent-world-rules";
import type { AgentLevelState, GraphysXAgentLevelApi } from "./agent-level-library";
import type { AgentMediaFileEntry, AgentMediaListing, AgentWorldMediaDescriptor } from "./agent-world-media";
import type { MapEditorTile } from "./map-editor-tiles";
import { GRAPHYSX_AGENT_WORLD_HDRIS, resolveAgentWorldHdri } from "./agent-world-hdris";

type AgentWorldEnvironmentDefinition = NonNullable<AgentWorldDefinition["environment"]>;
const cycleSkyOption = ":day-night";

export interface PlatformEditorDeps {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  orbit: OrbitControls;
  world: AgentWorldRuntime;
  api: GraphysXAgentWorldApi;
  container: HTMLElement;
  /** Called after the world is replaced/cleared so the host can re-read env (sky/fog). */
  onEnvironmentChanged?: () => void;
  onPlay?: () => void;
  /** Leave the editor and return to the showroom. Omit to hide the exit control. */
  onExit?: () => void;
  /** Open the page's personal scene library; this does not change world authority. */
  onOpenPersonalScenes?: () => void;
  onLocalSceneSaved?: (name: string) => void;
  experience?: "simple" | "complete";
}

const round = (n: number): number => Math.round(n * 1000) / 1000;

type LibraryTab = "prefabs" | "models" | "effects" | "terrain" | "life" | "textures" | "media";

const LIBRARY_TABS: ReadonlyArray<{ id: LibraryTab; label: string }> = [
  { id: "prefabs", label: "Prefabs" },
  { id: "models", label: "Models" },
  { id: "effects", label: "Effects" },
  { id: "terrain", label: "Terrain" },
  { id: "life", label: "Life" },
  { id: "textures", label: "Textures" },
  { id: "media", label: "Media" },
];

/** Gizmo snap increments the toolbar offers; the middle set is the construction default. */
const SNAP_STEPS = [
  { id: "fine", label: "0.1", translate: 0.1, rotateDegrees: 5, scale: 0.05 },
  { id: "default", label: "0.25", translate: 0.25, rotateDegrees: 15, scale: 0.1 },
  { id: "coarse", label: "1.0", translate: 1, rotateDegrees: 45, scale: 0.25 },
] as const;

/** Named looks use values already proven by shipped scenes; "custom" remains lossless. */
const BLOOM_PRESETS: Record<string, readonly [number, number, number]> = {
  subtle: [0.35, 0.85, 0.4],
  cinematic: [0.48, 0.62, 0.35],
  neon: [0.65, 0.6, 0.4],
};

/** Image-lighting looks that stay restrained enough for the shipped PBR scenes. */
const IBL_PRESETS: Record<string, readonly [number, number, number, number]> = {
  natural: [1, 0, 1, 0],
  soft: [0.9, 15, 0.9, 0.15],
  hero: [1.25, -35, 0.75, 0.28],
};

const matchIblPreset = (values: readonly number[]): string => {
  for (const [id, preset] of Object.entries(IBL_PRESETS)) {
    if (preset.every((value, index) => Math.abs(value - (values[index] ?? Infinity)) < 0.0001)) return id;
  }
  return "custom";
};

const matchBloomPreset = (values: readonly number[]): string => {
  for (const [id, preset] of Object.entries(BLOOM_PRESETS)) {
    if (preset.every((value, index) => Math.abs(value - (values[index] ?? -1)) < 0.0001)) return id;
  }
  return "custom";
};

/** Keyboard map, rendered by the help overlay so the list can never drift from the code. */
const SHORTCUTS: ReadonlyArray<[string, string]> = [
  ["W / E / R", "Move / Rotate / Scale gizmo"],
  ["F", "Frame the selection"],
  ["Ctrl+D", "Duplicate the selection"],
  ["Ctrl+Z", "Undo the last edit"],
  ["Ctrl+Shift+Z / Ctrl+Y", "Redo the last undone edit"],
  ["Ctrl+K", "Open the command palette"],
  ["Del / Backspace", "Delete the selection"],
  ["Esc", "Close a panel, else deselect"],
];

function newEditorDraftKey(): string {
  return EDITOR_DRAFT_PREFIX + crypto.getRandomValues(new Uint32Array(4)).join("-");
}

/** One glyph per entity type so a scene tree row is scannable without reading the id. */
const TYPE_GLYPHS: Record<AgentWorldEntityType, string> = {
  group: "▤",
  "formula-field": "∫",
  "dna-tree": "♣",
  crowd: "☗",
  sound: "♪",
  agent: "☻",
  box: "▧",
  sphere: "●",
  icosahedron: "◈",
  cylinder: "▮",
  cone: "▲",
  torus: "◎",
  plane: "▬",
  spline: "∿",
  model: "⬡",
  mesh: "△",
  emitter: "✷",
  terrain: "⛰",
  water: "≈",
  flock: "⋙",
  "force-field": "❋",
  "ambient-light": "○",
  "directional-light": "☀",
  "point-light": "✦",
};

/** Paint one cell at a time, or drag a rectangle and hand it to `levels.fill`. */
type LevelTool = "paint" | "fill";

/**
 * Colour + ink per tile id, so a BallZ grid reads as a map rather than a wall of letters.
 * This is presentation only — the glyphs themselves come from the level API's own ASCII
 * legend (`exportAscii().legend`) so the palette can never drift from the data format.
 */
const LEVEL_TILE_COLORS: Record<MapEditorTile, { fill: string; ink: string }> = {
  floor: { fill: "#122c37", ink: "#4d7f92" },
  wall: { fill: "#6f93a4", ink: "#08202b" },
  start: { fill: "#46d47f", ink: "#06251a" },
  ring: { fill: "#f4c33c", ink: "#3a2a00" },
  half: { fill: "#43b7f0", ink: "#04222f" },
  finish: { fill: "#f06fa8", ink: "#360f22" },
  hazard: { fill: "#f08a3c", ink: "#33180a" },
  fire: { fill: "#ef5350", ink: "#3a0c0c" },
  ice: { fill: "#9be8f5", ink: "#0b2f38" },
};

/** `fill`/`resize` refuse these — the level model allows at most one of each. */
const LEVEL_SINGLETONS: ReadonlySet<MapEditorTile> = new Set<MapEditorTile>(["start", "half", "finish"]);

/** Live element references for the levels workbench, resolved once when the shell is built. */
interface LevelsWorkbenchUi {
  panel: HTMLElement;
  meta: HTMLElement;
  list: HTMLElement;
  canvas: HTMLElement;
  palette: HTMLElement;
  status: HTMLElement;
  ascii: HTMLTextAreaElement;
  importId: HTMLInputElement;
  newId: HTMLInputElement;
  newWidth: HTMLInputElement;
  newHeight: HTMLInputElement;
  resizeWidth: HTMLInputElement;
  resizeHeight: HTMLInputElement;
  raceLaps: HTMLInputElement;
  raceRequireRings: HTMLInputElement;
  raceRequireHalfway: HTMLInputElement;
  toolButtons: Map<LevelTool, HTMLButtonElement>;
}

/** Entity types the runtime refuses to give a rigid body (see `resolvePhysics`). */
const PHYSICS_FORBIDDEN_TYPES = new Set<AgentWorldEntityType>([
  "group",
  "spline",
  "emitter",
  "sound",
  "terrain",
  "water",
  "flock",
  "crowd",
  "force-field",
  "formula-field",
  "dna-tree",
  "ambient-light",
  "directional-light",
  "point-light",
]);

/**
 * The human editing layer for {@link PlatformHost}: click-selection, a transform gizmo
 * that commits validated `update()`s, and a three-surface editor shell — a top toolbar,
 * a scene-tree rail, an inspector rail, and a tabbed library drawer. It drives the exact
 * same runtime/API an agent uses — every control is an ordinary API call — so human and
 * agent edits share one revision history.
 */
export class PlatformEditor {
  private readonly diagnostics: Scene3dDiagnostics;
  private scene3dDialog?: HTMLDialogElement;
  private scene3dPick: { action: TargetAction; id: string } | null = null;
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private readonly gizmo: TransformControls;
  private selectedId: string | null = null;
  private selectedObject: Object3D | null = null;
  private start: { position: Vector3; rotation: Vector3; scale: Vector3 } | null = null;
  private down: { x: number; y: number } | null = null;
  private addCounter = 0;
  private enabled = true;
  private experience: "simple" | "complete" = new URLSearchParams(window.location.search).get("studio") === "simple" ? "simple" : "complete";
  private simpleStudio!: SimpleStudio;
  private namedScene: PersonalSceneEntry | null = null;
  private closeSaveDialog: (() => void) | null = null;
  private disposed = false;
  private savingScene = false;
  private slotRefresh = 0;
  private documentGeneration = 0;

  /** Remembered in memory for the session — the drawer reopens on the tab you left. */
  private libraryTab: LibraryTab = "prefabs";
  private libraryFilter = "";
  private treeFilter = "";
  // ---- gizmo settings surfaced in the toolbar (previously hardcoded) ----
  private snapEnabled = true;
  private snapStep: (typeof SNAP_STEPS)[number] = SNAP_STEPS[1];
  private gizmoSpace: "world" | "local" = "world";
  // ---- media import dialog state ----
  private mediaDialogOpen = false;
  private mediaPath = "";
  private mediaListing: AgentMediaListing | null = null;
  private readonly mediaSelection = new Set<string>();
  private mediaBusy = false;
  private mediaDialog!: HTMLElement;
  private mediaCrumb!: HTMLElement;
  private mediaFolders!: HTMLElement;
  private mediaFiles!: HTMLElement;
  private mediaStatus!: HTMLElement;
  private mediaImportButton!: HTMLButtonElement;
  /** One shared preview player, so two sound previews never overlap. */
  private mediaAudio: HTMLAudioElement | null = null;
  private helpOverlay: HTMLElement | null = null;
  private commandOverlay: HTMLElement | null = null;
  private toolbarStatus!: HTMLElement;
  private pauseButton!: HTMLButtonElement;
  private recoveryButton!: HTMLButtonElement;
  private recoverySelect!: HTMLSelectElement;
  private slotSelect!: HTMLSelectElement;
  private mobileNav!: HTMLElement;
  private mobilePanels!: { scene: HTMLElement; inspector: HTMLElement; library: HTMLElement };
  private readonly mobileButtons = new Map<"viewport" | "scene" | "inspector" | "library", HTMLButtonElement>();
  private savedSignature: string | null = null;
  private dirty = false;
  private replacingDocument = false;
  private draftKey = newEditorDraftKey();
  private recoveredDraft: { key: string; raw: string } | null = null;
  private draftTimer: number | null = null;
  private pendingDraftWrite: (() => boolean) | null = null;
  private readonly flushDraft = (): boolean => this.pendingDraftWrite?.() ?? true;
  private toolbarNoticeTimer: number | null = null;
  private toolbarNotice = "";
  /**
   * Friction/restitution are accepted by `update()` but are not reported back on
   * `AgentWorldEntityState.physics`, so the inspector remembers what the human set
   * rather than inventing a value it cannot read.
   */
  private readonly physicsExtras = new Map<string, { friction?: number; restitution?: number }>();
  /** Slot cards keep their disclosure state across event-driven inspector rebuilds. */
  private readonly expandedMaterialSlots = new Set<string>();

  // ---- levels workbench state (all of it view state; tiles live only in `api.levels`) ----
  private levelsOpen = false;
  private levelId = "";
  private readonly unsubscribeEvents: () => void;
  private refreshQueued = false;
  /** The Environment sky dropdown, held so `refresh()` can re-read the world into it. */
  private skySelect: HTMLSelectElement | null = null;
  /** Joined sky ids the dropdown was last built from, so it only rebuilds when they change. */
  private skyOptionSignature = "";
  private overlaySelect: HTMLSelectElement | null = null;
  /** Envelope controls, held for the same reason as `skySelect` — see that comment. */
  private envelopeToggle: HTMLInputElement | null = null;
  private envelopeInputs: HTMLInputElement[] = [];
  private postToggle: HTMLInputElement | null = null;
  private postInputs: HTMLInputElement[] = [];
  private postPreset: HTMLSelectElement | null = null;
  private postState: HTMLElement | null = null;
  private postControls: HTMLElement | null = null;
  private lightingSource: HTMLSelectElement | null = null;
  private lightingPreset: HTMLSelectElement | null = null;
  private lightingInputs: HTMLInputElement[] = [];
  private lightingState: HTMLElement | null = null;
  private lightingControls: HTMLElement | null = null;
  private levelTile: MapEditorTile = "wall";
  private levelTool: LevelTool = "paint";
  /** Cell elements indexed `y * width + x`, so a drag can repaint one cell without a rebuild. */
  private levelCells: HTMLElement[] = [];
  private levelPainting = false;
  private levelAnchor: { x: number; y: number } | null = null;
  private levelCursor: { x: number; y: number } | null = null;
  private levelMarked: HTMLElement[] = [];
  /** Glyphs are read back from the API's own ASCII legend rather than restated here. */
  private levelLegend: Readonly<Record<MapEditorTile, string>> | null = null;
  /** True once the ASCII textarea holds a hand-edited draft rather than a plain export. */
  private levelAsciiDirty = false;
  private levelUi!: LevelsWorkbenchUi;
  private levelsButton!: HTMLButtonElement;

  /** Toolbar, scene-tree rail, inspector rail, library drawer, levels workbench. */
  private readonly roots: HTMLElement[];
  private readonly outliner: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly treeCount: HTMLElement;
  private readonly inspector: HTMLElement;
  private readonly libraryChips: HTMLElement;
  private readonly libraryTabButtons = new Map<LibraryTab, HTMLButtonElement>();

  constructor(private readonly deps: PlatformEditorDeps) {
    this.diagnostics = new Scene3dDiagnostics(deps.scene, deps.world);
    this.experience = deps.experience ?? this.experience;
    this.gizmo = new TransformControls(deps.camera, deps.renderer.domElement);
    this.gizmo.setMode("translate");
    this.gizmo.setSpace(this.gizmoSpace);
    this.applySnap();
    this.gizmo.setSize(0.82);
    this.gizmo.setColors("#ff6f61", "#63e08e", "#5aa9ff", "#fff2a8");
    deps.scene.add(this.gizmo.getHelper());

    this.gizmo.addEventListener("dragging-changed", (event) => {
      deps.orbit.enabled = !event.value;
    });
    this.gizmo.addEventListener("mouseDown", () => {
      const object = this.selectedObject;
      if (!object) return;
      this.start = {
        position: object.position.clone(),
        rotation: new Vector3(object.rotation.x, object.rotation.y, object.rotation.z),
        scale: object.scale.clone(),
      };
    });
    this.gizmo.addEventListener("mouseUp", () => this.commitTransform());

    const dom = deps.renderer.domElement;
    dom.addEventListener("pointerdown", this.onPointerDown);
    dom.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("pagehide", this.flushDraft);

    // The outliner and inspector must reflect the world, not just this panel's own actions.
    // Before this, every editor control called refresh() itself, so the UI was correct after a
    // HUMAN edit and stale after everything else: an agent spawn, api.load, a stored scene, or
    // levels.play() left the scene tree showing whatever it last rendered. It was visibly wrong
    // -- the viewport showing a played level while the tree still listed the demo world at rev 0
    // -- because the runtime owns the scene graph and this panel does not.
    //
    // Coalesced onto one animation frame: a transaction or a spawn burst emits many events, and
    // rebuilding the DOM per event would rebuild it dozens of times for one logical change.
    this.unsubscribeEvents = deps.world.subscribeEvents((event) => {
      if (event.type === "trigger.enter" || event.type === "trigger.exit") return;
      if (event.type === "asset.collider-ready" || event.type === "world.loaded") this.diagnostics.invalidate();
      if (event.type === "world.loaded") {
        if (event.data.reason === "replace") this.diagnostics.dispose();
        this.documentGeneration += 1;
        this.scene3dDialog?.close(); this.scene3dPick = null;
        // External world replacements must drop the old save target immediately,
        // including when a pending database receipt beats the next animation frame.
        if ((event.data.reason === "replace" && !this.replacingDocument) || this.namedScene?.definition?.id !== deps.api.state()?.world.id) {
          this.namedScene = null;
          this.toolbarNotice = "";
        }
      }
      // Playing after visiting the editor must not autosave the materialised race as an
      // authoring draft. Hidden chrome still mirrors the world, but only a visible editor
      // owns draft persistence.
      if (this.enabled) this.syncDocumentStatus();
      // The DOM refresh below is rAF-coalesced, but the gizmo cannot wait a frame: a world
      // replacement destroys its attached object, and TransformControls warns (and a
      // rollback throws) on the very next render. Re-sync it synchronously.
      if (event.type === "world.loaded") this.syncGizmo();
      if (this.refreshQueued) return;
      this.refreshQueued = true;
      requestAnimationFrame(() => {
        this.refreshQueued = false;
        // "auto" so a rebuild never swallows an edit a focused field is still committing.
        this.refresh();
      });
    });
    // A paint/fill stroke has to end even if the pointer leaves the grid.
    window.addEventListener("pointerup", this.onLevelPointerUp);

    const ui = this.buildUi();
    this.mediaDialog = this.buildMediaDialog();
    this.mobileNav = ui.mobileNav;
    this.mobilePanels = { scene: ui.panel, inspector: ui.rightRail, library: ui.drawer };
    this.roots = [ui.toolbar, ui.panel, ui.rightRail, ui.drawer, ui.workbench, this.mediaDialog, ui.mobileNav];
    this.outliner = ui.outliner;
    this.readout = ui.readout;
    this.treeCount = ui.treeCount;
    this.inspector = ui.inspector;
    this.libraryChips = ui.libraryChips;
    deps.container.append(ui.style, ...this.roots);
    this.simpleStudio = mountSimpleStudio(deps.container, {
      action: action => this.simpleAction(action), select: id => this.select(id),
      patch: (id, patch) => this.patchEntity(id, patch), mode: mode => this.setMode(mode),
      add: kind => this.addPrimitive(kind), canExit: true,
    });
    document.documentElement.dataset.gxEditor = "visible";
    this.applyExperience();
    this.setMobilePanel("viewport");
    this.renderLibrary();
    this.setLevelTool(this.levelTool);
    this.savedSignature = this.documentSignature();
    this.refresh();
    this.syncDocumentStatus();
    this.refreshSlotOptions();
    this.offerDraftRecovery();
  }

  /** The host skips simulation while the gizmo is being dragged. */
  isTransforming(): boolean {
    return this.gizmo.dragging;
  }

  /** True while the editor chrome owns the pointer. */
  isVisible(): boolean {
    return this.enabled;
  }

  /** Show or hide the editor chrome (the showroom starts with it hidden). Hiding also
   * disables picking/gizmo so showroom clicks (orbit, future click-to-focus) aren't hijacked. */
  setVisible(visible: boolean): void {
    if (!visible) this.flushDraft();
    this.enabled = visible;
    if (!visible) { this.diagnostics.dispose(); this.scene3dDialog?.close(); this.scene3dPick = null; }
    if (!visible) this.closeSaveDialog?.();
    this.applyExperience();
    document.documentElement.dataset.gxEditor = visible ? "visible" : "hidden";
    const display = visible ? "" : "none";
    for (const root of this.roots) root.style.display = display;
    if (visible) this.offerDraftRecovery();
    if (!visible) {
      this.gizmo.detach();
      this.selectedObject = null;
      this.selectedId = null;
      // Leaving the editor closes the workbench, so re-entering lands on the scene.
      this.setLevelsOpen(false);
      this.setMediaDialogOpen(false);
      this.stopMediaPreview();
      this.helpOverlay?.remove();
      this.helpOverlay = null;
      this.commandOverlay?.remove();
      this.commandOverlay = null;
      this.setMobilePanel("viewport");
    }
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.down = { x: event.clientX, y: event.clientY };
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const down = this.down;
    this.down = null;
    if (!this.enabled || !down || this.gizmo.dragging) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (moved > 5) return; // a drag (orbit / gizmo), not a click
    this.pick(event.clientX, event.clientY);
  };

  private pick(clientX: number, clientY: number): void {
    const { world, renderer, camera } = this.deps;
    const rect = renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, camera);
    for (const hit of this.raycaster.intersectObject(world.group, true)) {
      let visible = true;
      for (let object: Object3D | null = hit.object; object; object = object.parent) if (!object.visible) { visible = false; break; }
      if (!visible) continue;
      const entityId = world.findEntityId(hit.object);
      if (entityId) {
        // Runtime projections share the scene graph for rendering, but are not authorable.
        if (world.query({ ids: [entityId] })[0]?.runtimeOwnedTransient) continue;
        if (this.scene3dPick) {
          const { id, action } = this.scene3dPick;
          const subject = world.getEntityObject(id);
          if (!subject || entityId === id || subject.getObjectById(hit.object.id)) continue;
          const transform = scene3dTarget(action, subject.position, hit.point, 1 / 60);
          this.scene3dPick = null;
          this.toolbarNotice = transform ? "Transformation appliquée" : "Cible trop proche";
          if (transform) this.patchEntity(id, { transform }, "force");
          else this.refresh("skip");
          return;
        }
        this.select(entityId);
        if (this.selectedId !== entityId) continue;
        if (world.findInteractiveEntityId(hit.object)) this.deps.api.interact(entityId);
        return;
      }
    }
    if (!this.scene3dPick) this.select(null);
  }

  private select(id: string | null): void {
    this.scene3dPick = null;
    const accepted = this.deps.api.select(id ? [id] : []);
    this.selectedId = accepted[0] ?? null;
    this.syncGizmo();
    this.refresh();
    if (this.selectedId && window.matchMedia("(max-width: 700px)").matches) {
      this.setMobilePanel("inspector");
      if (this.experience === "simple") this.simpleStudio?.showInspector();
    }
  }

  /** An application handing a document to Studio can reveal its subject in the inspector. */
  selectEntity(id: string | null): void { this.select(id); }

  /** Application flight/inspection controls can reveal the 3D view on compact layouts. */
  showViewport(): void { this.setMobilePanel("viewport"); this.simpleStudio?.showViewport(); }

  /** Human entry points choose the simple surface; explicit complete URLs remain supported. */
  showStudio(): void {
    let preference = new URLSearchParams(window.location.search).get("studio");
    try { preference ??= window.localStorage.getItem("graphysx.studio.experience.v1"); } catch { /* UI preferences are optional. */ }
    this.setExperience(preference === "complete" || preference === "advanced" ? "complete" : "simple");
  }

  setExperience(experience: "simple" | "complete", remember = false): void {
    this.experience = experience;
    if (remember) try { window.localStorage.setItem("graphysx.studio.experience.v1", experience); } catch { /* Keep editing if preferences cannot be written. */ }
    if (experience === "simple") { this.setLevelsOpen(false); this.setMediaDialogOpen(false); this.stopMediaPreview(); }
    this.applyExperience(); this.refresh("force");
    if (this.enabled) queueMicrotask(() => this.deps.container.querySelector<HTMLElement>(experience === "simple" ? ".gx-studio-simple h1" : ".gx-ed-toolbar button")?.focus());
  }

  uiState(): { experience: string; savedName: string | null; dirty: boolean } {
    return { experience: this.experience, savedName: this.namedScene?.name ?? null, dirty: this.dirty };
  }

  private applyExperience(): void {
    if (this.enabled) document.documentElement.dataset.gxStudio = this.experience;
    else delete document.documentElement.dataset.gxStudio;
    this.simpleStudio?.setVisible(this.enabled && this.experience === "simple");
  }

  /** Re-read after flushing: a draft written by this tab must not be reopened stale. */
  async openPersonalScene(entry: SceneLibraryReference | string, isCurrent: () => boolean = () => true): Promise<string | null> {
    if (!this.flushDraft()) return "Le navigateur ne peut pas garder tes modifications actuelles. Exporte-les avant d’ouvrir une autre scène.";
    const key = this.draftKey, initial = this.deps.api.state(), signature = this.documentSignature(), enabled = this.enabled;
    let fresh: PersonalSceneEntry | null = null;
    try { fresh = await readSceneLibrary(entry); }
    catch { return "Cette sauvegarde a changé ou n’est pas accessible. Actualise Mes créations avant de l’ouvrir."; }
    const current = this.deps.api.state();
    if (this.disposed || !isCurrent() || this.draftKey !== key || this.enabled !== enabled || current?.world.id !== initial?.world.id || current?.revision !== initial?.revision || this.documentSignature() !== signature) return "L’ouverture a été interrompue : le Studio a changé. Ton travail actuel est conservé.";
    if (!fresh) return "Cette sauvegarde n’est plus disponible. Actualise Mes créations avant de l’ouvrir.";
    if (!fresh.definition) return "Cette sauvegarde est illisible. Tu peux encore exporter ses données.";
    if (!this.flushDraft()) return "Le navigateur ne peut pas garder tes modifications actuelles. Enregistre-les ou exporte-les avant d’ouvrir une autre scène.";
    const definition = fresh.definition;
    if (!this.openEditorDocument(() => this.deps.api.load(definition), fresh.kind === "draft" ? "Brouillon repris" : "Scène ouverte", fresh.kind === "draft" ? { key: fresh.key, raw: fresh.raw } : undefined)) {
      return this.toolbarNotice || "La scène n’a pas pu être ouverte.";
    }
    this.namedScene = fresh.kind === "scene" ? fresh : null;
    this.deps.api.pause(true); this.refresh("force");
    return null;
  }

  private acceptNamedSave(entry: PersonalSceneEntry, key: string, signature: string, generation: number, notice = "Enregistrée : " + entry.name): void {
    if (this.disposed || !this.enabled || this.draftKey !== key || this.documentGeneration !== generation || entry.definition?.id !== this.deps.api.state()?.world.id) return;
    this.namedScene = entry; this.rememberSlot(entry.name);
    if (this.documentSignature() === signature) this.markSaved(notice);
    else {
      this.savedSignature = signature; this.dirty = true;
      this.toolbarNotice = "Version enregistrée : " + entry.name + ". Tes nouvelles modifications restent à enregistrer.";
    }
    this.deps.onLocalSceneSaved?.(entry.name); this.refresh("force");
  }

  private simpleAction(action: StudioAction): void {
    switch (action) {
      case "undo": this.deps.api.undo(); this.select(null); break;
      case "redo": this.deps.api.redo(); this.select(null); break;
      case "play": this.deps.api.pause(!this.deps.api.state()?.paused); this.refresh("skip"); break;
      case "test": this.deps.onPlay?.(); break;
      case "step": this.deps.api.step(); this.refresh(); break;
      case "frame": this.focusSelection(); break;
      case "duplicate": this.duplicateSelected(); break;
      case "remove": this.removeSelected(); break;
      case "scene3d": this.openScene3d(); break;
      case "import": this.importSceneFile(); break;
      case "export": this.exportScene(); break;
      case "xml-positions-export": void this.xmlPositions(); break;
      case "xml-positions-import": this.importSceneFile("positions"); break;
      case "complete": this.setExperience("complete", true); break;
      case "my-scenes": this.flushDraft(); this.deps.onOpenPersonalScenes?.(); break;
      case "exit":
        if (!this.flushDraft() && !window.confirm("Le navigateur ne peut pas garder ton brouillon. Exporte ton travail avant de quitter. Quitter quand même ?")) return;
        if (this.deps.onExit) this.deps.onExit(); else window.location.assign(import.meta.env.BASE_URL);
        break;
      case "save": this.saveSimpleScene(); break;
    }
  }

  private saveSimpleScene(): void {
    this.closeSaveDialog?.();
    const expected = this.namedScene, signature = this.documentSignature(), key = this.draftKey, generation = this.documentGeneration;
    this.closeSaveDialog = mountSceneSaveDialog(this.deps.container, {
      name: expected?.name ?? this.deps.api.exportDocument()?.label ?? "Ma scène",
      onSave: name => this.disposed || key !== this.draftKey || generation !== this.documentGeneration || signature !== this.documentSignature()
        ? { ok: false, reason: "scene", error: "La scène a changé pendant l’ouverture de cette fenêtre. Ferme-la puis choisis Enregistrer à nouveau." }
        : saveLibraryScene(this.deps.api, name, expected),
      onSaved: entry => this.acceptNamedSave(entry, key, signature, generation),
    });
  }

  private syncGizmo(): void {
    const accepted = this.deps.api.state()?.selectedIds ?? [];
    if (this.selectedId && !accepted.includes(this.selectedId)) this.selectedId = null;
    const object = this.selectedId ? this.deps.world.getEntityObject(this.selectedId) : null;
    if (!this.selectedId || !object) {
      this.gizmo.detach();
      this.selectedObject = null;
      return;
    }
    if (this.selectedObject !== object) {
      this.selectedObject = object;
      this.gizmo.attach(object);
    }
  }

  private commitTransform(): void {
    const id = this.selectedId;
    const object = this.selectedObject;
    const start = this.start;
    this.start = null;
    if (!id || !object || !start) return;
    const rotation = new Vector3(object.rotation.x, object.rotation.y, object.rotation.z);
    const changed = !start.position.equals(object.position) || !start.rotation.equals(rotation) || !start.scale.equals(object.scale);
    if (!changed) return;
    this.deps.api.update(id, {
      transform: {
        position: [round(object.position.x), round(object.position.y), round(object.position.z)],
        rotationDegrees: [round(MathUtils.radToDeg(object.rotation.x)), round(MathUtils.radToDeg(object.rotation.y)), round(MathUtils.radToDeg(object.rotation.z))],
        scale: [round(object.scale.x), round(object.scale.y), round(object.scale.z)],
      },
    });
    this.refresh();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled || this.scene3dDialog?.open) return;
    const key = event.key.toLowerCase();
    if (this.scene3dPick && key === "escape") {
      this.scene3dPick = null; this.toolbarNotice = ""; this.refresh("skip"); return;
    }
    if (this.experience === "simple" && (event.ctrlKey || event.metaKey) && key === "s") {
      event.preventDefault();
      // Commit the current field before capturing the document to save.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      this.saveSimpleScene();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && key === "k") {
      event.preventDefault();
      this.toggleCommandPalette();
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
    if ((event.ctrlKey || event.metaKey) && key === "d") {
      // Before the browser bookmarks the editor.
      event.preventDefault();
      this.duplicateSelected();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      if (event.shiftKey) this.deps.api.redo();
      else this.deps.api.undo();
      this.select(null);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && key === "y") {
      event.preventDefault();
      this.deps.api.redo();
      this.select(null);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (key) {
      case "w": this.setMode("translate"); break;
      case "e": this.setMode("rotate"); break;
      case "r": this.setMode("scale"); break;
      case "f": this.focusSelection(); break;
      case "escape":
        // Most-modal first: the import dialog, then the workbench, then the selection.
        if (this.mediaDialogOpen) this.setMediaDialogOpen(false);
        else if (this.commandOverlay) this.toggleCommandPalette(false);
        else if (this.helpOverlay) { this.helpOverlay.remove(); this.helpOverlay = null; }
        else if (this.levelsOpen) this.setLevelsOpen(false);
        else this.select(null);
        break;
      case "delete":
      case "backspace":
        if (this.selectedId) this.removeSelected();
        break;
      default: return;
    }
  };

  /**
   * Frame the selection: put the orbit target on the entity and dolly the camera to a
   * distance where the whole object reads. The camera keeps its viewing direction — F is
   * "bring it to me", not "teleport me somewhere new".
   */
  private focusSelection(): void {
    const object = this.selectedObject;
    if (!object) return;
    const bounds = new Box3().setFromObject(object);
    if (bounds.isEmpty() && this.selectedId && this.deps.api.query({ ids: [this.selectedId] })[0]?.tags.includes("library:missing")) {
      bounds.expandByPoint(object.getWorldPosition(new Vector3()));
    }
    this.focusBounds(bounds);
  }

  /** Frame authored subjects, retaining the environment as an unchanged backdrop. */
  frameVisibleWorld(): void {
    const roots = (this.deps.api.state()?.entities ?? []).filter(entity => !entity.parentId && !entity.tags.includes("environment-backdrop")).flatMap(entity => {
      const object = this.deps.world.getEntityObject(entity.id);
      return object ? [object] : [];
    });
    this.focusBounds(visibleSceneBounds(roots));
  }

  private focusBounds(bounds: Box3): void {
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3());
    const radius = Math.max(bounds.getSize(new Vector3()).length() / 2, 0.5);
    const { camera, orbit } = this.deps;
    const direction = camera.position.clone().sub(orbit.target).normalize();
    if (this.experience === "simple") {
      this.simpleStudio.showViewport();
      const canvas = this.deps.renderer.domElement.getBoundingClientRect(), region = this.simpleStudio.frameRegion();
      const width = Math.max(1, Math.min(canvas.right, region.right) - Math.max(canvas.left, region.left));
      const height = Math.max(1, Math.min(canvas.bottom, region.bottom) - Math.max(canvas.top, region.top));
      const tanY = Math.tan(MathUtils.degToRad(camera.fov) / 2);
      const distance = radius * 1.15 / Math.sin(Math.atan(Math.min(tanY * height / canvas.height, tanY * camera.aspect * width / canvas.width)));
      orbit.target.copy(center); camera.position.copy(center).addScaledVector(direction, distance); orbit.update();
      camera.updateMatrixWorld();
      const x = ((region.left + region.right) / 2 - canvas.left) / canvas.width * 2 - 1;
      const y = 1 - ((region.top + region.bottom) / 2 - canvas.top) / canvas.height * 2;
      const shift = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-x * distance * tanY * camera.aspect)
        .addScaledVector(new Vector3().setFromMatrixColumn(camera.matrixWorld, 1), -y * distance * tanY);
      camera.position.add(shift); orbit.target.add(shift); orbit.update();
      return;
    }
    orbit.target.copy(center);
    camera.position.copy(center.clone().add(direction.multiplyScalar(radius * 3)));
    orbit.update();
  }

  /**
   * Duplicate through the document, not the scene graph: read the entity's authored
   * definition out of `export()` and spawn it under a fresh id, one step to the side.
   * Children stay with the original — cloning a subtree is a different feature.
   */
  private duplicateSelected(): void {
    const id = this.selectedId;
    if (!id) return;
    const definition = this.deps.api.export();
    const source = definition?.entities.find((entity) => entity.id === id);
    if (!source) return;
    this.addCounter += 1;
    const cloneId = `${id}-copy-${this.addCounter}`;
    const position = source.transform?.position ?? [0, 0, 0];
    const result = this.deps.api.spawn({
      ...structuredClone(source),
      id: cloneId,
      transform: {
        ...source.transform,
        position: [round((position[0] ?? 0) + this.snapStep.translate * 4), position[1] ?? 0, position[2] ?? 0],
      },
    });
    if (result.ok) this.select(cloneId);
    else this.refresh("force");
  }

  private setMode(mode: TransformControlsMode): void {
    this.gizmo.setMode(mode);
    this.refresh();
  }

  private addPrimitive(kind: "box" | "sphere" | "point-light" | "mesh"): void {
    this.addCounter += 1;
    const id = `edit-${kind}-${this.addCounter}`;
    const position: [number, number, number] = [round((this.addCounter % 5) - 2), 4, round((Math.floor(this.addCounter / 5) % 5) - 2)];
    let result;
    if (kind === "mesh") {
      result = this.deps.api.spawn({ id, type: "mesh", label: "Authored triangle", mesh: { positions: [-1, 0, 0, 1, 0, 0, 0, 1.5, 0], indices: [0, 1, 2], uvs: [0, 0, 1, 0, 0.5, 1] }, transform: { position }, material: { color: "#8ad9ff" } });
    } else if (kind === "box") {
      result = this.deps.api.spawn({ id, type: "box", label: "Cube", geometry: { width: 1.2, height: 1.2, depth: 1.2 }, transform: { position }, material: { color: "#8ad9ff", roughness: 0.6 }, physics: { mode: "dynamic", mass: 1, material: "default" } });
    } else if (kind === "sphere") {
      result = this.deps.api.spawn({ id, type: "sphere", label: "Boule", geometry: { radius: 0.7 }, transform: { position }, material: { color: "#ffce7a", roughness: 0.4 }, physics: { mode: "dynamic", mass: 1, material: "ball", restitution: 0.6 } });
    } else {
      result = this.deps.api.spawn({ id, type: "point-light", label: "Lumière", intensity: 12, distance: 30, transform: { position: [position[0], 6, position[2]] }, material: { color: "#fff2cf" } });
    }
    if (result.ok) this.select(id);
    else this.refresh();
  }

  private removeSelected(): void {
    if (!this.selectedId) return;
    this.deps.api.remove(this.selectedId);
    this.select(null);
  }

  private loadStarter(id: string): void {
    if (!id) return;
    this.openEditorDocument(() => this.deps.api.loadStarter(id as Parameters<GraphysXAgentWorldApi["loadStarter"]>[0]), "starter opened");
  }

  private documentSignature(): string {
    return JSON.stringify(this.deps.api.exportDocument() ?? null);
  }

  private cancelDraftWrite(): void {
    if (this.draftTimer !== null) window.clearTimeout(this.draftTimer);
    this.draftTimer = null;
    this.pendingDraftWrite = null;
  }

  private syncDocumentStatus(scheduleDraft = true): void {
    if (this.replacingDocument) return;
    const signature = this.documentSignature();
    const wasDirty = this.dirty;
    this.dirty = signature !== this.savedSignature;
    if (!scheduleDraft || (!this.dirty && !wasDirty)) return;
    this.cancelDraftWrite();
    const definition = this.dirty ? JSON.parse(signature) as AgentWorldDefinition | null : null;
    const draft: EditorDraft | null = definition ? { savedAt: new Date().toISOString(), definition } : null;
    // Bind the write to this workspace and document, even if the host changes worlds.
    const key = this.draftKey;
    this.pendingDraftWrite = () => {
      if (this.draftTimer !== null) window.clearTimeout(this.draftTimer);
      this.draftTimer = null;
      try {
        if (draft) window.localStorage.setItem(key, JSON.stringify(draft));
        else window.localStorage.removeItem(key);
      } catch {
        this.toolbarNotice = "draft storage unavailable";
        this.refresh("skip");
        return false;
      }
      this.pendingDraftWrite = null;
      if (draft && this.toolbarNoticeTimer === null) this.toolbarNotice = "draft autosaved";
      this.refresh("skip");
      return true;
    };
    this.draftTimer = window.setTimeout(this.flushDraft, 650);
  }

  private markSaved(notice: string): void {
    this.savedSignature = this.documentSignature();
    this.dirty = false;
    this.toolbarNotice = notice;
    this.cancelDraftWrite();
    try {
      window.localStorage.removeItem(this.draftKey);
      const recovered = this.recoveredDraft;
      if (recovered && window.localStorage.getItem(recovered.key) === recovered.raw) {
        window.localStorage.removeItem(recovered.key);
      }
    } catch { /* Storage is optional. */ }
    this.recoveredDraft = null;
    this.offerDraftRecovery();
    this.refresh("skip");
  }

  private offerDraftRecovery(): void {
    const previous = this.recoverySelect.value;
    const signatures = new Set([this.documentSignature()]);
    const candidates: { key: string; draft: EditorDraft }[] = [];
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (!key || key === this.draftKey || (key !== LEGACY_EDITOR_DRAFT_KEY && !key.startsWith(EDITOR_DRAFT_PREFIX))) continue;
        const draft = readEditorDraft(window.localStorage.getItem(key));
        if (draft) candidates.push({ key, draft });
      }
    } catch { /* Storage is optional. */ }
    candidates.sort((left, right) => Date.parse(right.draft.savedAt) - Date.parse(left.draft.savedAt));
    const choices: HTMLOptionElement[] = [];
    for (const { key, draft } of candidates) {
      const signature = JSON.stringify(draft.definition);
      if (signatures.has(signature)) continue;
      signatures.add(signature);
      choices.push(new Option([draft.definition.label || draft.definition.id, new Date(draft.savedAt).toLocaleString()].join(" · "), key));
    }
    this.recoverySelect.replaceChildren(...choices);
    if (choices.some((choice) => choice.value === previous)) this.recoverySelect.value = previous;
    this.recoverySelect.hidden = choices.length < 2;
    this.recoveryButton.hidden = choices.length === 0;
  }

  private recoverDraft(): void {
    const key = this.recoverySelect.value;
    try {
      const raw = window.localStorage.getItem(key);
      const draft = readEditorDraft(raw);
      if (!raw || !draft) throw new Error("This draft is no longer available.");
      this.openEditorDocument(() => this.deps.api.load(draft.definition), "draft recovered", { key, raw });
    } catch (error) {
      this.toolbarNotice = error instanceof Error ? error.message : "Draft recovery failed";
      this.offerDraftRecovery();
      this.refresh("skip");
    }
  }

  private openEditorDocument(
    load: () => AgentWorldResult<unknown>,
    notice: string,
    draft?: "import" | { key: string; raw: string },
  ): boolean {
    if (!this.flushDraft() && !window.confirm("The browser could not keep your draft. Open another scene and discard these unsaved changes?")) return false;
    this.replacingDocument = true;
    try {
      const result = load();
      if (!result.ok) throw new Error(result.error ?? "Scene could not be opened");
    } catch (error) {
      this.toolbarNotice = error instanceof Error ? error.message : "Scene could not be opened";
      this.refresh("skip");
      return false;
    } finally {
      this.replacingDocument = false;
    }
    this.cancelDraftWrite();
    this.draftKey = newEditorDraftKey();
    this.namedScene = null;
    this.recoveredDraft = typeof draft === "object" ? draft : null;
    this.savedSignature = draft ? null : this.documentSignature();
    this.dirty = false;
    this.toolbarNotice = notice;
    if (draft) this.syncDocumentStatus();
    this.deps.onEnvironmentChanged?.();
    this.select(null);
    this.offerDraftRecovery();
    return true;
  }

  private localSlotNames(): string[] {
    const names = new Set<string>();
    try {
      const indexed = JSON.parse(window.localStorage.getItem(EDITOR_SLOT_INDEX_KEY) ?? "[]") as unknown;
      if (Array.isArray(indexed)) indexed.forEach((name) => { if (typeof name === "string" && name.trim()) names.add(name); });
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index) ?? "";
        const prefix = LOCAL_SCENE_PREFIX;
        if (key.startsWith(prefix)) names.add(key.slice(prefix.length));
      }
    } catch { /* storage is optional */ }
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  private rememberSlot(name: string): void {
    const names = new Set(this.localSlotNames());
    names.add(name);
    try { window.localStorage.setItem(EDITOR_SLOT_INDEX_KEY, JSON.stringify([...names])); } catch { /* storage is optional */ }
    this.refreshSlotOptions();
  }

  private refreshSlotOptions(): void {
    if (!this.slotSelect) return;
    const generation = ++this.slotRefresh;
    this.slotSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Open slot…";
    this.slotSelect.append(placeholder);
    for (const name of this.localSlotNames()) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      this.slotSelect.append(option);
    }
    void listSceneLibrary().then(catalog => {
      if (this.disposed || generation !== this.slotRefresh) return;
      const selected = this.slotSelect.value;
      const names = new Set([...this.slotSelect.options].map(option => option.value));
      for (const entry of catalog.entries) {
        if (entry.kind === "scene" && !entry.previousVersion && !names.has(entry.name)) this.slotSelect.append(new Option(entry.name, entry.name));
      }
      this.slotSelect.value = selected;
    });
  }

  /**
   * @param inspector how to treat the inspector panel:
   * `auto` rebuild unless a field is focused; `force` rebuild regardless (an API call was
   * rejected, so the panel must snap back to what the world actually holds); `skip` leave
   * it alone — the panel already shows what the user just typed, and tearing it down here
   * would destroy the button the user is mid-click on when a field commits on blur.
   */
  private refresh(inspector: "auto" | "skip" | "force" = "auto"): void {
    // Re-sync the gizmo against the live graph before anything else. Every world
    // replacement (api.load, levels.play, an agent's create, a rejected-transaction
    // rollback) destroys the object the gizmo is attached to; refresh() rebuilt the DOM
    // but left that stale attachment, so TransformControls warned every frame ("must be
    // a part of the scene graph") and a rollback in that state threw uncaught. syncGizmo
    // detaches when the entity is gone and re-attaches when the same id was rebuilt as a
    // new object — so a selection now survives a reload instead of wedging it.
    this.syncGizmo();
    const state = this.deps.api.state();
    const entities = (state?.entities ?? []).filter((entity) => !entity.runtimeOwnedTransient);
    const paused = state?.paused === true;
    this.pauseButton.textContent = paused ? "Play" : "Pause";
    this.pauseButton.classList.toggle("gx-ed-on", paused);
    this.pauseButton.setAttribute("aria-pressed", String(paused));
    this.syncDocumentStatus(false);
    if (this.namedScene?.definition?.id !== state?.world.id) this.namedScene = null;
    if (this.experience === "simple") this.simpleStudio?.update({ world: state, selectedId: this.selectedId, savedName: this.namedScene?.name ?? null, dirty: this.dirty, notice: this.toolbarNotice, mode: this.gizmo.getMode(), canTest: Boolean(this.deps.onPlay && (this.deps.api.rules.get()?.hunt || this.deps.api.rules.get()?.presentation || state?.entities.some(entity => entity.tags.includes("decale-pilot") || entity.tags.includes("duo-card") || entity.tags.includes("rebond-puck") || entity.tags.includes("sillage-plane")))) }, inspector);
    this.readout.textContent = this.selectedId
      ? `${this.selectedId} · ${this.gizmo.getMode()} · rev ${state?.revision ?? 0}`
      : `${entities.length} entities · rev ${state?.revision ?? 0} · click to select`;
    // The at-a-glance line: what the world is, not what is selected (the readout has that).
    this.toolbarStatus.textContent = state
      ? `${this.dirty ? "● unsaved" : "✓ saved"} · ${entities.length} entities · rev ${state.revision}${state.paused ? " · paused" : ""}${this.toolbarNotice ? ` · ${this.toolbarNotice}` : ""}`
      : "no world";

    // Read the world's sky back into the dropdown. Skipped while it has focus, so re-syncing
    // never yanks the list out from under someone mid-selection.
    if (this.skySelect && document.activeElement !== this.skySelect) {
      this.syncSkyOptions(state?.environment);
    }
    if (this.overlaySelect && document.activeElement !== this.overlaySelect) {
      this.overlaySelect.value = state?.environment?.overlay ?? "";
    }
    const envelopeFocused = document.activeElement === this.envelopeToggle
      || this.envelopeInputs.includes(document.activeElement as HTMLInputElement);
    const postFocused = document.activeElement === this.postToggle
      || this.postInputs.includes(document.activeElement as HTMLInputElement);
    const lightingFocused = document.activeElement === this.lightingSource
      || document.activeElement === this.lightingPreset
      || this.lightingInputs.includes(document.activeElement as HTMLInputElement);
    if (this.lightingSource && !lightingFocused) {
      const lighting = state?.environment?.lighting ?? null;
      const skySelected = !!state?.environment?.sky;
      const values = lighting
        ? [lighting.intensity, lighting.yawDegrees, lighting.backgroundIntensity, lighting.backgroundBlur]
        : IBL_PRESETS.natural;
      this.lightingSource.value = lighting?.source === "hdri"
        ? `hdri:${lighting.hdri}`
        : lighting?.source ?? "auto";
      this.lightingInputs.forEach((input, index) => {
        input.value = String(values[index]);
        input.disabled = !lighting || (!skySelected && index >= 2);
      });
      if (this.lightingPreset) {
        this.lightingPreset.disabled = !lighting;
        this.lightingPreset.value = lighting ? matchIblPreset(values) : "natural";
      }
      if (this.lightingState) {
        const stateLabel = !lighting
          ? (skySelected ? "Auto · Sky" : "Auto · Studio")
          : lighting.source === "sky" && !skySelected
            ? "Sky · Fallback"
            : lighting.source === "sky" ? "Sky"
              : lighting.source === "hdri"
                ? `HDRI · ${resolveAgentWorldHdri(lighting.hdri)?.label ?? lighting.hdri}`
                : "Studio";
        this.lightingState.textContent = stateLabel;
        this.lightingState.classList.toggle("gx-ed-post-state--on", !!lighting);
      }
      this.lightingControls?.querySelectorAll(".gx-ed-ibl-grid").forEach((grid) => {
        if (grid.classList.contains("gx-ed-ibl-grid--tuning")) {
          grid.classList.toggle("gx-ed-post-grid--disabled", !lighting);
        }
      });
      const lightingHint = this.lightingControls?.querySelector<HTMLElement>(".gx-ed-hint");
      if (lightingHint) lightingHint.textContent = skySelected
        ? "Scene sky, neutral Studio, and HDRI change reflections without removing the backdrop."
        : "Backdrop and Blur become available when a sky texture is selected.";
      const hdri = lighting?.source === "hdri" ? resolveAgentWorldHdri(lighting.hdri) : null;
      const lightingDetail = this.lightingControls?.querySelector<HTMLElement>(".gx-ed-ibl-detail");
      const lightingDescription = lightingDetail?.querySelector<HTMLElement>("span");
      const lightingCredit = lightingDetail?.querySelector<HTMLAnchorElement>("a");
      if (lightingDetail) lightingDetail.hidden = !hdri;
      if (lightingDescription) lightingDescription.textContent = hdri?.description ?? "";
      if (lightingCredit && hdri) {
        lightingCredit.href = hdri.sourceUrl;
        lightingCredit.textContent = `CC0 · ${hdri.author}`;
      }
    }
    if (this.postToggle && !postFocused) {
      const post = state?.environment?.post ?? null;
      this.postToggle.checked = !!post;
      const postValues = post ? [post.bloom.strength, post.bloom.threshold, post.bloom.radius] : [null, null, null];
      this.postInputs.forEach((input, index) => {
        input.value = postValues[index] === null ? "" : String(postValues[index]);
        input.disabled = !post;
      });
      if (this.postPreset) {
        this.postPreset.disabled = !post;
        this.postPreset.value = post ? matchBloomPreset(postValues as number[]) : "custom";
      }
      if (this.postState) {
        this.postState.textContent = post ? "On" : "Off";
        this.postState.classList.toggle("gx-ed-post-state--on", !!post);
      }
      this.postControls?.querySelector(".gx-ed-post-grid")?.classList.toggle("gx-ed-post-grid--disabled", !post);
    }
    if (this.envelopeToggle && !envelopeFocused) {
      const envelope = state?.environment?.envelope ?? null;
      this.envelopeToggle.checked = !!envelope;
      const values = envelope ? [envelope.fogNear, envelope.fogFar, envelope.cameraFar] : [null, null, null];
      this.envelopeInputs.forEach((input, index) => {
        input.value = values[index] === null ? "" : String(values[index]);
        input.disabled = !envelope;
      });
    }

    const selected = entities.find((entity) => entity.id === this.selectedId) ?? null;
    // Rebuilding while an inspector *field* has focus would swallow the edit that is still
    // in flight. Buttons are fine to blow away — they have already done their work.
    const focus = document.activeElement;
    const editing = focus instanceof HTMLElement
      && this.inspector.contains(focus)
      && (focus.tagName === "INPUT" || focus.tagName === "SELECT" || focus.tagName === "TEXTAREA");
    if (this.experience === "complete" && (inspector === "force" || (inspector === "auto" && !editing))) this.renderInspector(selected);

    const needle = this.treeFilter.trim().toLowerCase();
    const visible = needle
      ? entities.filter((entity) => `${entity.id} ${entity.label} ${entity.type}`.toLowerCase().includes(needle))
      : entities;
    this.treeCount.textContent = needle ? `${visible.length}/${entities.length}` : String(entities.length);

    if (!visible.length) {
      const empty = document.createElement("div");
      empty.className = "gx-ed-empty";
      empty.textContent = entities.length ? "No entity matches that filter." : "The scene is empty.";
      this.outliner.replaceChildren(empty);
      return;
    }
    this.outliner.replaceChildren(
      ...visible.map((entity) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "gx-ed-row" + (entity.id === this.selectedId ? " gx-ed-row--active" : "");
        row.title = `${entity.id} — ${entity.type}`;
        const glyph = document.createElement("span");
        glyph.className = "gx-ed-glyph";
        glyph.textContent = TYPE_GLYPHS[entity.type] ?? "◇";
        const name = document.createElement("span");
        name.className = "gx-ed-row-id";
        name.textContent = entity.id;
        const type = document.createElement("span");
        type.className = "gx-ed-row-type";
        type.textContent = entity.type;
        // A span, not a nested button (invalid HTML inside the row button). Toggling
        // visibility is an ordinary `update`, so agents see the change like any other.
        const eye = document.createElement("span");
        eye.className = "gx-ed-eye" + (entity.visible ? "" : " gx-ed-eye--off");
        eye.textContent = entity.visible ? "●" : "○";
        eye.title = entity.visible ? "Hide (visible: false)" : "Show (visible: true)";
        eye.addEventListener("click", (clickEvent) => {
          clickEvent.stopPropagation();
          this.deps.api.update(entity.id, { visible: !entity.visible });
        });
        row.append(glyph, name, type, eye);
        row.addEventListener("click", () => this.select(entity.id));
        return row;
      }),
    );
    // A selection made by clicking the scene (or by spawning) has to be findable in a
    // 60-row tree, so bring the active row into view.
    this.outliner.querySelector(".gx-ed-row--active")?.scrollIntoView({ block: "nearest" });
  }

  // ---------------------------------------------------------------- inspector

  /**
   * Per-selection editing: transform, material, physics, behaviours, and (for emitters)
   * the particle preset. Every control is an ordinary `api.update` / `api.attachBehavior`
   * / `api.detachBehavior` call, so a human edit and an agent edit land in the same
   * revision history.
   */
  private renderInspector(entity: AgentWorldEntityState | null): void {
    if (!entity) {
      const empty = document.createElement("div");
      empty.className = "gx-ed-blank";
      const glyph = document.createElement("div");
      glyph.className = "gx-ed-blank-glyph";
      glyph.textContent = "◇";
      const text = document.createElement("div");
      text.textContent = "Nothing selected";
      const hint = document.createElement("div");
      hint.className = "gx-ed-hint";
      hint.textContent = "Click an object in the scene, pick a row from the scene tree, or add one from the library below.";
      empty.append(glyph, text, hint);
      const rules = this.gameRulesSection();
      this.inspector.replaceChildren(empty, ...(rules ? [rules] : []));
      return;
    }

    const header = document.createElement("div");
    header.className = "gx-ed-ident";
    const name = document.createElement("div");
    name.className = "gx-ed-ident-id";
    name.textContent = entity.id;
    name.title = entity.id;
    const badge = document.createElement("span");
    badge.className = "gx-ed-badge";
    badge.textContent = `${TYPE_GLYPHS[entity.type] ?? "◇"} ${entity.type}`;
    header.append(name, badge);

    const sections: HTMLElement[] = [header, this.transformSection(entity), this.materialSection(entity), this.physicsSection(entity), this.behaviourSection(entity)];
    if (entity.type === "emitter") sections.push(this.emitterSection(entity));
    if (entity.type === "sound") sections.push(this.soundSection(entity));
    if (entity.type === "formula-field") sections.push(this.formulaSection(entity));
    const rules = this.gameRulesSection();
    if (rules) sections.push(rules);
    this.inspector.replaceChildren(...sections);
  }

  private gameRulesSection(): HTMLElement | null {
    const rules = this.deps.api.rules.get();
    if (!rules?.presentation) return null;
    const completion = this.selectInput(["goals", "collectibles", "manual"], rules.completion ?? "goals");
    completion.setAttribute("aria-label", "Fin de partie");
    const target = this.numberInput(rules.collectibles?.targetCount, 1, 1);
    target.setAttribute("aria-label", "Anneaux à collecter");
    const laps = this.numberInput(rules.laps, 1, 1); laps.setAttribute("aria-label", "Tours à terminer");
    const controls = [this.field("Fin de partie", completion)];
    if (rules.collectibles) controls.push(this.field("Anneaux cible", target));
    if (rules.finish) controls.push(this.field("Tours cible", laps));
    const lapTrace = lastLapTraceOption(rules);
    const traceCheckbox = lapTrace === undefined ? null : document.createElement("input");
    if (traceCheckbox) {
      traceCheckbox.type = "checkbox";
      traceCheckbox.setAttribute("aria-label", "Trace du dernier tour");
      traceCheckbox.checked = lapTrace === true;
      controls.push(this.field("Trace du dernier tour", traceCheckbox));
    }
    const camera = rules.presentation.camera;
    const mode = this.selectInput(camera?.orbit ? ["arena-orbit", "fixed", "follow", "free"] : ["fixed", "follow", "free"], camera?.mode ?? "free");
    mode.setAttribute("aria-label", "Mode caméra du jeu");
    const position = this.vectorRow("Caméra · position", camera?.position ?? [0, 10, 20], .1, () => {});
    const look = this.vectorRow("Caméra · cible", camera?.target ?? [0, 0, 0], .1, () => {});
    // Changing a FOV must not quantize a serialized Unity camera's untouched pose.
    camera?.position.forEach((n, i) => { position.inputs[i].value = String(n); });
    camera?.target?.forEach((n, i) => { look.inputs[i].value = String(n); });
    const fov = this.numberInput(camera?.fov ?? 60, 1, 10); fov.max = "120"; fov.setAttribute("aria-label", "Champ de vision du jeu");
    controls.push(this.field("Mode caméra", mode), position.row);
    if (camera?.target || !rules.subjectId) controls.push(look.row);
    controls.push(this.field("Champ de vision", fov));
    const note = document.createElement("p"); note.className = "gx-ed-hint";
    note.textContent = "manual : la session reste ouverte. collectibles : la cible d’anneaux termine la partie. goals : les objectifs et les tours du document. Ces modifications seront sauvegardées avec ta scène.";
    controls.push(note, this.chip("Appliquer règles et caméra", () => {
      const current = this.deps.api.rules.get(); if (!current?.presentation) return;
      const next: AgentWorldRulesDefinition = {
        ...current,
        completion: completion.value as AgentWorldRulesDefinition["completion"],
        presentation: {
          ...current.presentation,
          ...(traceCheckbox ? { lastLapTrace: traceCheckbox.checked } : {}),
          camera: {
            ...camera,
            mode: mode.value as NonNullable<typeof camera>["mode"],
            position: readVector(position),
            fov: Number(fov.value),
            ...((camera?.target || !rules.subjectId) ? { target: readVector(look) } : {}),
          },
        },
      };
      if (next.collectibles && target.value !== "") next.collectibles = { ...next.collectibles, targetCount: Number(target.value) };
      if (next.finish && laps.value !== "") next.laps = Number(laps.value); else delete next.laps;
      const result = this.deps.api.rules.set(next);
      this.toolbarNotice = result.ok ? "Règles et caméra enregistrées dans le document." : result.error ?? "Modification refusée";
      this.refresh("force");
    }));
    const section = this.section("Jeu · règles et caméra", controls); section.dataset.gxGameRules = ""; return section;
  }

  private formulaSection(entity: AgentWorldEntityState): HTMLElement {
    const formula = entity.formula!;
    const kind = this.selectInput(formula.kind === "expression" ? ["parabola", "slope", "expression"] : ["parabola", "slope"], formula.kind);
    kind.setAttribute("aria-label", "Formule dans le Studio");
    kind.onchange = () => this.patchEntity(entity.id, { formula: { kind: kind.value as typeof formula.kind, ...(kind.value === "expression" ? { expression: formula.expression ?? "a*x^2+b*x+c" } : {}) } }, "force");
    const controls = [this.field("Équation", kind)];
    if (formula.kind === "expression") {
      const expression = document.createElement("input"); expression.value = formula.expression ?? ""; expression.setAttribute("aria-label", "Expression de la formule");
      expression.onchange = () => this.patchEntity(entity.id, { formula: { expression: expression.value } });
      controls.push(this.field("Expression", expression));
    }
    for (const key of ["a", "b", "c", "m", "xOffset"] as const) {
      const input = this.numberInput(formula[key], .01, formula.layout === "native-grid" ? -10 : -5);
      input.max = formula.layout === "native-grid" ? "10" : "5";
      input.setAttribute("aria-label", "Studio formule " + key);
      input.onchange = () => this.patchEntity(entity.id, { formula: { [key]: Number(input.value) } });
      controls.push(this.field(key === "xOffset" ? "X (sans effet natif)" : key.toUpperCase(), input));
    }
    const hint = document.createElement("p"); hint.className = "gx-ed-hint"; hint.textContent = formula.layout === "native-grid" ? "Grille d’origine : hauteurs brutes, x entier, z × 1,5. X est enregistré sans déplacer l’équation." : "Champ adapté au plateau : hauteur et espacement limités.";
    return this.section("Formule", [...controls, hint]);
  }

  /**
   * One `api.update` call site for the inspector, so a rejected patch always re-reads truth.
   * @param onSuccess whether an accepted patch should also rebuild the panel — inspector
   * fields say no (they already show the new value), outside controls say yes.
   */
  private patchEntity(id: string, patch: AgentWorldEntityPatch, onSuccess: "skip" | "force" = "skip"): void {
    if (patch.formula) {
      // The public formula block replaces its config; a single inspector coefficient
      // edit must retain the stored layout, counts and all untouched coefficients.
      const current = this.deps.api.exportDocument()?.entities.find(e => e.id === id)?.formula;
      patch = { ...patch, formula: { ...current, ...patch.formula } };
    }
    const result = this.deps.api.update(id, patch);
    if (!result.ok) this.toolbarNotice = result.error ?? "Modification refusée";
    this.refresh(result.ok ? onSuccess : "force");
  }

  private transformSection(entity: AgentWorldEntityState): HTMLElement {
    const commit = (): void => {
      this.patchEntity(entity.id, {
        transform: {
          position: readVector(position),
          rotationDegrees: readVector(rotation),
          scale: readVector(scale),
        },
      });
      this.syncGizmo();
    };
    const position = this.vectorRow("Position", entity.position, 0.1, commit);
    const rotation = this.vectorRow("Rotation", entity.rotationDegrees, 5, commit);
    const scale = this.vectorRow("Scale", entity.scale, 0.1, commit);
    return this.section("Transform", [position.row, rotation.row, scale.row]);
  }

  private materialSection(entity: AgentWorldEntityState): HTMLElement {
    if (entity.type === "model") {
      return this.modelMaterialSection(entity);
    }
    const patch = (values: Partial<AgentWorldMaterial>): void => this.patchEntity(entity.id, { material: values });
    const colour = this.colourInput(entity.material.color, (value) => patch({ color: value }));
    const emissive = this.colourInput(entity.material.emissive, (value) => patch({ emissive: value }));
    const roughness = this.sliderInput(entity.material.roughness, 0, 1, 0.01, (value) => patch({ roughness: value }));
    const metalness = this.sliderInput(entity.material.metalness, 0, 1, 0.01, (value) => patch({ metalness: value }));
    const opacity = this.sliderInput(entity.material.opacity, 0, 1, 0.01, (value) => patch({ opacity: value }));

    const texture = document.createElement("div");
    texture.className = "gx-ed-inline";
    const current = document.createElement("span");
    current.className = "gx-ed-value";
    current.textContent = entity.material.texture?.id ?? "none";
    texture.append(current, this.chip("Clear texture", () => patch({ texture: null })));
    const side = this.selectInput(["front", "back", "double"], entity.material.side ?? (entity.type === "mesh" ? "double" : "front"));
    side.addEventListener("change", () => patch({ side: side.value as NonNullable<AgentWorldMaterial["side"]> }));

    return this.section("Material", [
      this.field("Colour", colour),
      this.field("Emissive", emissive),
      this.field("Roughness", roughness),
      this.field("Metalness", metalness),
      this.field("Opacity", opacity),
      this.field("Texture", texture),
      this.field("Faces", side),
    ]);
  }

  private modelMaterialSection(entity: AgentWorldEntityState): HTMLElement {
    const slots = entity.materialSlots ?? [];
    const assetStatus = entity.asset?.status ?? "loading";
    if (assetStatus !== "ready") {
      const note = document.createElement("div");
      note.className = "gx-ed-hint";
      note.dataset.gxModelMaterials = assetStatus;
      note.textContent = assetStatus === "error"
        ? `Material slots unavailable · ${entity.asset?.error ?? "model load failed"}`
        : "Discovering source material slots…";
      return this.section("Materials", [note]);
    }

    const issues = entity.asset?.materialOverrideIssues ?? [];
    const overridden = slots.filter((slot) => slot.overridden).length;
    const head = document.createElement("div");
    head.className = "gx-ed-material-head";
    const status = document.createElement("span");
    status.className = "gx-ed-hint";
    status.textContent = `${slots.length} slot${slots.length === 1 ? "" : "s"} · ${overridden ? `${overridden} overridden` : "source"}`;
    const resetAll = this.chip("Reset all", () => {
      this.patchEntity(entity.id, { modelMaterialOverrides: null }, "force");
    }, `Reset all material slots on ${entity.label} to source`);
    resetAll.disabled = overridden === 0 && issues.length === 0;
    resetAll.dataset.gxMaterialResetAll = "";
    head.append(status, resetAll);

    const notes: HTMLElement[] = [];
    if (entity.asset?.lodWarning) {
      const note = document.createElement("div");
      note.className = "gx-ed-hint";
      note.textContent = entity.asset.lodWarning;
      notes.push(note);
    }
    for (const issue of issues) {
      const note = document.createElement("div");
      note.className = "gx-ed-hint";
      note.textContent = issue.message;
      note.append(this.chip("Remove override", () => {
        this.patchEntity(entity.id, { modelMaterialOverrides: { [issue.slotId]: null } }, "force");
      }, `Remove ignored override for ${issue.slotId}`));
      notes.push(note);
    }
    const cards = slots.map((slot, index) => this.modelMaterialSlotCard(entity, slot, index));
    return this.section("Materials", [head, ...notes, ...cards]);
  }

  private modelMaterialSlotCard(
    entity: AgentWorldEntityState,
    slot: AgentWorldModelMaterialSlot,
    index: number,
  ): HTMLElement {
    const card = document.createElement("details");
    card.className = "gx-ed-material-slot";
    card.dataset.gxMaterialSlot = slot.id;
    card.open = this.expandedMaterialSlots.has(slot.id) || slot.overridden || index === 0;
    card.addEventListener("toggle", () => {
      if (card.open) this.expandedMaterialSlots.add(slot.id);
      else this.expandedMaterialSlots.delete(slot.id);
    });

    const summary = document.createElement("summary");
    const name = document.createElement("span");
    name.className = "gx-ed-material-name";
    name.textContent = slot.label;
    const badge = document.createElement("span");
    badge.className = `gx-ed-material-status${slot.overridden ? " gx-ed-material-status--on" : ""}`;
    badge.textContent = slot.overridden ? "Overridden" : "Source";
    summary.append(name, badge);

    const body = document.createElement("div");
    body.className = "gx-ed-material-slot-body";
    const meta = document.createElement("div");
    meta.className = "gx-ed-material-meta";
    meta.textContent = `${slot.materialType} · ${slot.hasSourceMap ? "source map" : "no source map"} · mesh ${slot.meshIndex} / material ${slot.materialIndex}`;
    meta.title = `${slot.materialName}\n${slot.id}`;
    const identity = document.createElement("code");
    identity.className = "gx-ed-material-id";
    identity.textContent = slot.id;
    identity.title = "Stable material slot identity";
    body.append(meta, identity);

    if (slot.relatedSlotIds.length > 0) {
      const relation = document.createElement("div");
      relation.className = "gx-ed-hint";
      relation.textContent = `Repeated source across ${slot.relatedSlotIds.length + 1} assignments · this edit stays local.`;
      body.append(relation);
    }

    const patch = (values: AgentWorldModelMaterialOverride, rebuild: "skip" | "force" = "skip"): void => {
      this.patchEntity(entity.id, { modelMaterialOverrides: { [slot.id]: values } }, rebuild);
    };
    const color = this.colourInput(slot.color, (value) => patch({ color: value }));
    color.setAttribute("aria-label", `${slot.label} base color`);
    body.append(this.field("Colour", color));
    if (slot.roughness !== undefined) body.append(this.modelMaterialSlider(slot, "Roughness", slot.roughness, (value) => patch({ roughness: value })));
    if (slot.metalness !== undefined) body.append(this.modelMaterialSlider(slot, "Metalness", slot.metalness, (value) => patch({ metalness: value })));
    if (slot.clearcoat !== undefined) body.append(this.modelMaterialSlider(slot, "Clearcoat", slot.clearcoat, (value) => patch({ clearcoat: value })));
    if (slot.clearcoatRoughness !== undefined) {
      body.append(this.modelMaterialSlider(slot, "Coat rough.", slot.clearcoatRoughness, (value) => patch({ clearcoatRoughness: value })));
    }
    body.append(this.modelMaterialSlider(slot, "Opacity", slot.opacity, (value) => patch({ opacity: value })));
    if (slot.emissive !== undefined) {
      const emissive = this.colourInput(slot.emissive, (value) => patch({ emissive: value }));
      emissive.setAttribute("aria-label", `${slot.label} emissive color`);
      body.append(this.field("Emissive", emissive));
    }
    if (slot.emissiveIntensity !== undefined) {
      body.append(this.modelMaterialSlider(slot, "Emission", slot.emissiveIntensity, (value) => patch({ emissiveIntensity: value }), 0, 4));
    }

    const presets = modelMaterialPresetsFor(entity.asset?.id ?? null, slot.role);
    if (presets.length > 0) {
      const presetRow = document.createElement("div");
      presetRow.className = "gx-ed-material-presets";
      for (const preset of presets) {
        const button = this.chip(preset.label, () => patch(preset.values, "force"), preset.description);
        button.setAttribute("aria-label", `Apply ${preset.label} preset to ${slot.label}`);
        button.dataset.gxMaterialPreset = preset.id;
        presetRow.append(button);
      }
      body.append(presetRow);
    }

    const actions = document.createElement("div");
    actions.className = "gx-ed-material-actions";
    const reset = this.chip("Reset slot", () => {
      this.patchEntity(entity.id, { modelMaterialOverrides: { [slot.id]: null } }, "force");
    }, `Restore ${slot.label} to its recovered source appearance`);
    reset.disabled = !slot.overridden;
    reset.dataset.gxMaterialReset = slot.id;
    actions.append(reset);
    body.append(actions);
    card.append(summary, body);
    return card;
  }

  private modelMaterialSlider(
    slot: AgentWorldModelMaterialSlot,
    label: string,
    value: number,
    onChange: (value: number) => void,
    minimum = 0,
    maximum = 1,
  ): HTMLElement {
    const control = this.sliderInput(value, minimum, maximum, 0.01, onChange);
    control.querySelector("input")?.setAttribute("aria-label", `${slot.label} ${label.toLowerCase()}`);
    return this.field(label, control);
  }

  private physicsSection(entity: AgentWorldEntityState): HTMLElement {
    // The runtime rejects rigid bodies on these types (and on any child entity), so the
    // inspector must not offer a control whose only outcome is a thrown update.
    if (PHYSICS_FORBIDDEN_TYPES.has(entity.type) || entity.parentId) {
      const hint = document.createElement("div");
      hint.className = "gx-ed-hint";
      hint.textContent = entity.parentId
        ? "Child entities move with their parent — physics bodies live at the world root."
        : `${/^[aeiou]/.test(entity.type) ? "An" : "A"} ${entity.type} entity does not take a rigid body.`;
      return this.section("Physics", [hint]);
    }

    const extras = this.physicsExtras.get(entity.id) ?? {};
    const requestedCollider = entity.physics?.collider.requested ?? "auto";
    const mode = this.selectInput(["static", "dynamic", "kinematic"], entity.physics?.mode ?? "static");
    const collider = ["model", "mesh"].includes(entity.type)
      ? this.selectInput(entity.type === "mesh" ? ["convex-hull", "trimesh"] : ["auto", "convex-hull", "trimesh"], entity.type === "mesh" && requestedCollider === "auto" ? "convex-hull" : requestedCollider)
      : null;
    const mass = this.numberInput(entity.physics?.mass ?? 1, 0.1, 0);
    const restitution = this.numberInput(extras.restitution, 0.05, 0);
    const friction = this.numberInput(extras.friction, 0.05, 0);

    const commit = (): void => {
      if (collider?.value === "trimesh" && mode.value !== "static") mode.value = "static";
      const next: { friction?: number; restitution?: number } = {};
      if (restitution.value !== "") next.restitution = Number(restitution.value);
      if (friction.value !== "") next.friction = Number(friction.value);
      this.physicsExtras.set(entity.id, next);
      this.patchEntity(entity.id, {
        physics: {
          mode: mode.value as AgentWorldPhysicsMode,
          mass: mass.value === "" ? 1 : Number(mass.value),
          ...(collider ? { collider: collider.value as AgentWorldColliderKind } : {}),
          ...next,
        },
      });
    };
    for (const input of [mode, mass, restitution, friction, ...(collider ? [collider] : [])]) input.addEventListener("change", commit);

    const fields = [
      this.field("Mode", mode),
      this.field("Mass", mass),
      this.field("Restitution", restitution),
      this.field("Friction", friction),
    ];
    if (collider) {
      fields.splice(1, 0, this.field("Collider", collider));
      const stats = document.createElement("div");
      stats.className = "gx-ed-hint";
      stats.textContent = entity.physics
        ? `${entity.physics.collider.effective} · ${entity.physics.collider.vertexCount} vertices · ${entity.physics.collider.triangleCount} triangles`
        : "Exact colliders are built after the model asset is ready.";
      fields.push(stats);
    }
    return this.section("Physics", fields);
  }

  private behaviourSection(entity: AgentWorldEntityState): HTMLElement {
    const rows: HTMLElement[] = [];
    for (const behavior of entity.behaviors) {
      const row = document.createElement("div");
      row.className = "gx-ed-attached";
      const label = document.createElement("span");
      label.textContent = behavior.type;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "gx-ed-x";
      remove.textContent = "×";
      remove.title = `Detach ${behavior.type}`;
      remove.addEventListener("click", () => {
        this.deps.api.detachBehavior(entity.id, behavior.id);
        this.refresh("force");
      });
      row.append(label, remove);
      rows.push(row);
    }
    if (!rows.length) {
      const none = document.createElement("div");
      none.className = "gx-ed-hint";
      none.textContent = "No behaviours attached.";
      rows.push(none);
    }

    const add = document.createElement("div");
    add.className = "gx-ed-grid";
    const attach = (behavior: Parameters<GraphysXAgentWorldApi["attachBehavior"]>[1]) => () => {
      this.deps.api.attachBehavior(entity.id, behavior);
      this.refresh("force");
    };
    add.append(
      this.chip("+ Spin", attach({ type: "spin", axis: "y", speedDegrees: 45 })),
      this.chip("+ Bob", attach({ type: "bob", axis: "y", amplitude: 0.6, frequencyHz: 0.4 })),
      this.chip("+ Pulse", attach({ type: "pulse", minimumScale: 0.85, maximumScale: 1.25, frequencyHz: 0.5 })),
    );
    rows.push(add);
    return this.section("Behaviours", rows);
  }

  private emitterSection(entity: AgentWorldEntityState): HTMLElement {
    const presets = this.deps.api.emitters();
    const resolved = entity.emitter;
    const preset = document.createElement("select");
    for (const descriptor of presets) {
      const option = document.createElement("option");
      option.value = descriptor.id;
      option.textContent = descriptor.label;
      option.title = descriptor.description;
      preset.append(option);
    }
    if (resolved) preset.value = resolved.preset;

    const rate = this.numberInput(resolved?.rate, 5, 0);
    const speed = this.numberInput(resolved?.speed, 5, 0);
    const lifetime = this.numberInput(resolved?.lifetimeSeconds, 0.05, 0.05);
    speed.setAttribute("aria-label", "Emitter speed");
    lifetime.setAttribute("aria-label", "Emitter lifetime (s)");
    const sizeScale = this.numberInput(resolved?.sizeScale, 0.1, 0);
    const commit = (): void => {
      this.patchEntity(entity.id, {
        emitter: {
          preset: preset.value,
          ...(rate.value === "" ? {} : { rate: Number(rate.value) }),
          ...(speed.value === "" ? {} : { speed: Number(speed.value) }),
          ...(lifetime.value === "" ? {} : { lifetimeSeconds: Number(lifetime.value) }),
          ...(sizeScale.value === "" ? {} : { sizeScale: Number(sizeScale.value) }),
        } as never,
      });
    };
    for (const input of [preset, rate, speed, lifetime, sizeScale]) input.addEventListener("change", commit);

    const fields = [this.field("Preset", preset)];
    if (resolved) fields.push(this.field("Rate", rate), this.field("Speed", speed), this.field("Lifetime (s)", lifetime), this.field("Size", sizeScale));
    if (resolved?.animation) {
      const hint = document.createElement("p"); hint.className = "gx-ed-hint";
      hint.textContent = "Emitter keys keep animating. Rate, Speed and Lifetime scale their source tracks; existing particles keep their birth settings.";
      fields.push(hint);
    }
    return this.section("Emitter", fields);
  }

  private soundSection(entity: AgentWorldEntityState): HTMLElement {
    const resolved = entity.sound;
    const sources = this.deps.api.sounds();
    const source = document.createElement("select");
    for (const descriptor of sources) {
      const option = document.createElement("option");
      option.value = descriptor.id;
      option.textContent = descriptor.label;
      option.title = descriptor.description;
      source.append(option);
    }
    // A document can name a source the registry does not know yet (an import on another
    // machine); show it rather than silently snapping to the first option.
    if (resolved && !sources.some((descriptor) => descriptor.id === resolved.source)) {
      const option = document.createElement("option");
      option.value = resolved.source;
      option.textContent = resolved.source;
      source.append(option);
    }
    if (resolved) source.value = resolved.source;

    const volume = this.sliderInput(resolved?.volume ?? 0.8, 0, 1, 0.01, (value) => {
      this.patchEntity(entity.id, { sound: { volume: value } as never });
    });
    const loop = document.createElement("input");
    loop.type = "checkbox";
    loop.checked = resolved?.loop ?? true;
    const autoplay = document.createElement("input");
    autoplay.type = "checkbox";
    autoplay.title = "Play whenever the scene is open (starts after the first click — browser policy)";
    autoplay.checked = resolved?.autoplay ?? true;
    const positional = document.createElement("input");
    positional.type = "checkbox";
    positional.title = "Attenuate and pan with distance from the camera";
    positional.checked = resolved?.positional ?? true;
    const refDistance = this.numberInput(resolved?.refDistance ?? 8, 1, 1);
    refDistance.title = "Distance where positional volume starts to fall off (world units)";

    const commit = (): void => {
      this.patchEntity(entity.id, {
        sound: {
          source: source.value,
          loop: loop.checked,
          autoplay: autoplay.checked,
          positional: positional.checked,
          ...(refDistance.value === "" ? {} : { refDistance: Number(refDistance.value) }),
        } as never,
      });
    };
    for (const input of [source, loop, autoplay, positional, refDistance]) input.addEventListener("change", commit);

    return this.section("Sound", [
      this.field("Source", source),
      this.field("Volume", volume),
      this.field("Loop", loop),
      this.field("Autoplay", autoplay),
      this.field("Positional", positional),
      this.field("Falloff", refDistance),
    ]);
  }

  // ------------------------------------------------------------------ widgets

  private section(label: string, children: HTMLElement[]): HTMLElement {
    const details = document.createElement("details");
    details.className = "gx-ed-section";
    details.open = true;
    const summary = document.createElement("summary");
    summary.className = "gx-ed-title";
    summary.textContent = label;
    const body = document.createElement("div");
    body.className = "gx-ed-body";
    body.append(...children);
    details.append(summary, body);
    return details;
  }

  private field(label: string, control: HTMLElement): HTMLElement {
    const row = document.createElement("div");
    row.className = "gx-ed-field";
    const name = document.createElement("span");
    name.className = "gx-ed-label";
    name.textContent = label;
    row.append(name, control);
    return row;
  }

  private vectorRow(
    label: string,
    values: readonly [number, number, number],
    step: number,
    commit: () => void,
  ): { row: HTMLElement; inputs: HTMLInputElement[] } {
    const inputs = values.map((value) => {
      const input = this.numberInput(round(value), step);
      input.addEventListener("change", commit);
      return input;
    });
    const group = document.createElement("div");
    group.className = "gx-ed-vec";
    const axes = ["x", "y", "z"];
    inputs.forEach((input, index) => {
      const cell = document.createElement("label");
      cell.className = "gx-ed-axis";
      const tag = document.createElement("span");
      tag.textContent = axes[index] ?? "";
      cell.append(tag, input);
      group.append(cell);
    });
    return { row: this.field(label, group), inputs };
  }

  private numberInput(value: number | undefined, step: number, min?: number): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "number";
    input.step = String(step);
    if (min !== undefined) input.min = String(min);
    input.value = value === undefined ? "" : String(round(value));
    input.placeholder = "—";
    return input;
  }

  private colourInput(value: string, onChange: (value: string) => void): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "color";
    input.value = /^#[0-9a-f]{6}$/i.test(value) ? value : "#8ad9ff";
    input.addEventListener("input", () => onChange(input.value));
    return input;
  }

  private sliderInput(value: number, min: number, max: number, step: number, onChange: (value: number) => void): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "gx-ed-slider";
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const readout = document.createElement("span");
    readout.className = "gx-ed-value";
    readout.textContent = round(value).toFixed(2);
    input.addEventListener("input", () => { readout.textContent = Number(input.value).toFixed(2); });
    input.addEventListener("change", () => onChange(Number(input.value)));
    wrap.append(input, readout);
    return wrap;
  }

  private selectInput(options: readonly string[], value: string): HTMLSelectElement {
    const select = document.createElement("select");
    for (const option of options) {
      const element = document.createElement("option");
      element.value = option;
      element.textContent = option;
      select.append(element);
    }
    select.value = value;
    return select;
  }

  // ------------------------------------------------------------------- shell

  private buildUi(): {
    style: HTMLStyleElement;
    toolbar: HTMLElement;
    panel: HTMLElement;
    rightRail: HTMLElement;
    drawer: HTMLElement;
    workbench: HTMLElement;
    mobileNav: HTMLElement;
    outliner: HTMLElement;
    readout: HTMLElement;
    treeCount: HTMLElement;
    inspector: HTMLElement;
    libraryChips: HTMLElement;
  } {
    const style = document.createElement("style");
    style.textContent = EDITOR_CSS;
    const toolbar = this.buildToolbar();
    const tree = this.buildSceneTree();
    const right = this.buildInspectorRail();
    const drawer = this.buildLibraryDrawer();
    tree.panel.id = "gx-ed-scene-panel";
    right.panel.id = "gx-ed-inspector-panel";
    drawer.panel.id = "gx-ed-library-panel";
    const mobileNav = this.buildMobileNav();
    this.levelUi = this.buildLevelsWorkbench();
    return {
      style,
      toolbar,
      panel: tree.panel,
      rightRail: right.panel,
      drawer: drawer.panel,
      workbench: this.levelUi.panel,
      mobileNav,
      outliner: tree.outliner,
      readout: right.readout,
      treeCount: tree.count,
      inspector: right.inspector,
      libraryChips: drawer.chips,
    };
  }

  private buildToolbar(): HTMLElement {
    const toolbar = document.createElement("div");
    toolbar.className = "gx-ed-toolbar";
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", "Scene editor tools");

    if (this.deps.onExit) {
      const exit = this.toolButton("← Accueil", () => this.deps.onExit?.(), "Retour à l’accueil — la scène en cours est conservée");
      exit.classList.add("gx-ed-exit");
      toolbar.append(this.group([exit]));
    }
    toolbar.append(this.group([
      this.toolButton("Mode simple", () => this.setExperience("simple", true)),
      ...(this.deps.onOpenPersonalScenes ? [this.toolButton("Mes créations", () => { this.flushDraft(); this.deps.onOpenPersonalScenes?.(); })] : []),
    ]));

    const modeButtons: Record<TransformControlsMode, HTMLButtonElement> = {
      translate: this.toolButton("Move", () => this.setMode("translate"), "Translate gizmo (W)"),
      rotate: this.toolButton("Rotate", () => this.setMode("rotate"), "Rotate gizmo (E)"),
      scale: this.toolButton("Scale", () => this.setMode("scale"), "Scale gizmo (R)"),
    };
    const syncModeButtons = (): void => {
      (Object.keys(modeButtons) as TransformControlsMode[]).forEach((mode) => {
        const active = this.gizmo.getMode() === mode;
        modeButtons[mode].classList.toggle("gx-ed-on", active);
        modeButtons[mode].setAttribute("aria-pressed", String(active));
      });
    };
    this.gizmo.addEventListener("change", syncModeButtons);
    toolbar.append(this.group([modeButtons.translate, modeButtons.rotate, modeButtons.scale]));

    // Gizmo settings, surfaced instead of hardcoded: snapping was always-on at fixed
    // increments and the reference frame was world-only, with no way to see either.
    const snapToggle = this.toolButton("Snap", () => {
      this.snapEnabled = !this.snapEnabled;
      this.applySnap();
      snapToggle.classList.toggle("gx-ed-on", this.snapEnabled);
      snapToggle.setAttribute("aria-pressed", String(this.snapEnabled));
    }, "Toggle gizmo snapping");
    snapToggle.classList.toggle("gx-ed-on", this.snapEnabled);
    snapToggle.setAttribute("aria-pressed", String(this.snapEnabled));
    const snapSelect = document.createElement("select");
    for (const step of SNAP_STEPS) {
      const option = document.createElement("option");
      option.value = step.id;
      option.textContent = step.label;
      option.title = `move ${step.translate} · rotate ${step.rotateDegrees}° · scale ${step.scale}`;
      snapSelect.append(option);
    }
    snapSelect.value = this.snapStep.id;
    snapSelect.title = "Snap increment (rotation and scale steps follow it)";
    snapSelect.addEventListener("change", () => {
      this.snapStep = SNAP_STEPS.find((step) => step.id === snapSelect.value) ?? SNAP_STEPS[1];
      this.applySnap();
    });
    const spaceToggle = this.toolButton("World", () => {
      this.gizmoSpace = this.gizmoSpace === "world" ? "local" : "world";
      this.gizmo.setSpace(this.gizmoSpace);
      spaceToggle.textContent = this.gizmoSpace === "world" ? "World" : "Local";
    }, "Gizmo reference frame: world axes, or the entity's own");
    toolbar.append(this.group([snapToggle, snapSelect, spaceToggle]));

    toolbar.append(this.group([
      this.toolButton("+ Box", () => this.addPrimitive("box")),
      this.toolButton("+ Sphere", () => this.addPrimitive("sphere")),
      this.toolButton("+ Light", () => this.addPrimitive("point-light")),
      this.toolButton("Duplicate", () => this.duplicateSelected(), "Duplicate selection (Ctrl+D)"),
      this.toolButton("Delete", () => this.removeSelected(), "Delete selection (Del)"),
    ]));

    this.pauseButton = this.toolButton("Pause", () => {
      this.deps.api.pause(!this.deps.api.state()?.paused);
      this.refresh("skip");
    });
    toolbar.append(this.group([
      this.pauseButton,
      this.toolButton("Step", () => { this.deps.api.step(); this.refresh(); }),
      this.toolButton("Undo", () => { this.deps.api.undo(); this.select(null); }),
      this.toolButton("Redo", () => { this.deps.api.redo(); this.select(null); }),
    ]));

    const legacyExport = this.toolButton("Legacy XML", () => this.exportLegacyXml(), "Warning-first flat Scene3D v1.2 compatibility subset");
    legacyExport.dataset.gxExport = "legacy-xml";
    const importButton = this.toolButton("Import", () => this.importSceneFile(), "Import a GraphysX JSON or SceneNET XML scene file");
    importButton.dataset.gxImport = "scene";
    toolbar.append(this.group([
      this.toolButton("Save", () => this.saveScene()),
      this.toolButton("Load", () => this.loadScene()),
      importButton,
      this.toolButton("Scene3D", () => this.openScene3d(), "Combine SceneNET XML scenes and use the recovered editor commands"),
      this.toolButton("Export", () => this.exportScene()),
      this.toolButton("Copy", () => void this.copySceneJson(), "Copy the persistable scene JSON to the clipboard"),
      legacyExport,
    ]));

    this.slotSelect = document.createElement("select");
    this.slotSelect.title = "Open a named local scene slot";
    this.slotSelect.setAttribute("aria-label", "Open a named local scene slot");
    this.slotSelect.addEventListener("change", () => {
      if (this.slotSelect.value) void this.loadScene(this.slotSelect.value);
      this.slotSelect.value = "";
    });
    toolbar.append(this.group([this.slotSelect]));

    this.levelsButton = this.toolButton("Levels", () => this.setLevelsOpen(!this.levelsOpen), "Open the BallZ level workbench");
    this.levelsButton.setAttribute("aria-pressed", "false");
    this.levelsButton.setAttribute("aria-expanded", "false");
    this.levelsButton.setAttribute("aria-controls", "gx-ed-levels-workbench");
    toolbar.append(this.group([this.levelsButton]));

    const starter = document.createElement("select");
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Load starter…";
    starter.append(placeholder);
    this.deps.api.starters().forEach((descriptor) => {
      const option = document.createElement("option");
      option.value = descriptor.id;
      option.textContent = descriptor.label ?? descriptor.id;
      starter.append(option);
    });
    starter.addEventListener("change", () => {
      this.loadStarter(starter.value);
      starter.value = "";
    });
    toolbar.append(this.group([starter]));

    // The live readout and help sit at the far right, out of the action groups' way.
    const status = document.createElement("span");
    status.className = "gx-ed-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    this.toolbarStatus = status;
    this.recoverySelect = document.createElement("select");
    this.recoverySelect.setAttribute("aria-label", "Draft to recover");
    this.recoverySelect.hidden = true;
    this.recoveryButton = this.toolButton("Recover draft", () => this.recoverDraft(), "Restore an autosaved editor draft");
    this.recoveryButton.classList.add("gx-ed-recover");
    this.recoveryButton.hidden = true;
    const commands = this.toolButton("Commands", () => this.toggleCommandPalette(), "Command palette (Ctrl+K)");
    const help = this.toolButton("?", () => this.toggleHelp(), "Keyboard shortcuts");
    help.classList.add("gx-ed-help");
    const tail = this.group([this.recoverySelect, this.recoveryButton, status, commands, help]);
    tail.classList.add("gx-ed-group--tail");
    toolbar.append(tail);

    syncModeButtons();
    return toolbar;
  }

  /** Small screens get one deliberate surface at a time instead of three overlapping rails. */
  private buildMobileNav(): HTMLElement {
    const nav = document.createElement("nav");
    nav.className = "gx-ed-mobile-nav";
    nav.setAttribute("aria-label", "Mobile editor panels");
    const entries = [
      ["viewport", "View", "3D viewport", ""] as const,
      ["scene", "Scene", "Scene tree", "gx-ed-scene-panel"] as const,
      ["inspector", "Inspect", "Inspector", "gx-ed-inspector-panel"] as const,
      ["library", "Library", "Asset library", "gx-ed-library-panel"] as const,
    ];
    for (const [panel, label, title, controls] of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.title = title;
      button.setAttribute("aria-pressed", "false");
      if (controls) button.setAttribute("aria-controls", controls);
      button.addEventListener("click", () => this.setMobilePanel(panel));
      this.mobileButtons.set(panel, button);
      nav.append(button);
    }
    return nav;
  }

  private setMobilePanel(panel: "viewport" | "scene" | "inspector" | "library"): void {
    this.mobileNav?.setAttribute("data-panel", panel);
    this.mobilePanels?.scene.classList.toggle("gx-ed-mobile-visible", panel === "scene");
    this.mobilePanels?.inspector.classList.toggle("gx-ed-mobile-visible", panel === "inspector");
    this.mobilePanels?.library.classList.toggle("gx-ed-mobile-visible", panel === "library");
    for (const [name, button] of this.mobileButtons) {
      button.setAttribute("aria-pressed", String(name === panel));
    }
  }

  private applySnap(): void {
    if (this.snapEnabled) {
      this.gizmo.setTranslationSnap(this.snapStep.translate);
      this.gizmo.setRotationSnap(MathUtils.degToRad(this.snapStep.rotateDegrees));
      this.gizmo.setScaleSnap(this.snapStep.scale);
    } else {
      this.gizmo.setTranslationSnap(null);
      this.gizmo.setRotationSnap(null);
      this.gizmo.setScaleSnap(null);
    }
  }

  private toggleCommandPalette(open = this.commandOverlay === null): void {
    if (!open) {
      this.commandOverlay?.remove();
      this.commandOverlay = null;
      return;
    }
    this.commandOverlay?.remove();
    const overlay = document.createElement("div");
    overlay.className = "gx-ed-command-shade";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Editor command palette");
    const card = document.createElement("div");
    card.className = "gx-ed-command-card";
    const input = document.createElement("input");
    input.type = "search";
    input.className = "gx-ed-command-input";
    input.placeholder = "Type a command…";
    input.setAttribute("aria-label", "Filter editor commands");
    const results = document.createElement("div");
    results.className = "gx-ed-command-results";
    const actions: ReadonlyArray<{ label: string; hint: string; run: () => void }> = [
      { label: "Undo", hint: "Ctrl+Z", run: () => { this.deps.api.undo(); this.select(null); } },
      { label: "Redo", hint: "Ctrl+Shift+Z", run: () => { this.deps.api.redo(); this.select(null); } },
      { label: "Save scene", hint: "named local slot", run: () => this.saveScene() },
      { label: "Load scene", hint: "named local slot", run: () => this.loadScene() },
      { label: "Import scene file", hint: "JSON or SceneNET XML", run: () => this.importSceneFile() },
      { label: "Export scene JSON", hint: "download", run: () => this.exportScene() },
      { label: "Copy scene JSON", hint: "clipboard", run: () => void this.copySceneJson() },
      { label: "Export legacy XML", hint: "SceneNET compatibility", run: () => this.exportLegacyXml() },
      ...(supportsXmlPositions(this.deps.api.state()?.world.id) ? [
        { label: "Relire les positions XML", hint: "MyWorld · TestWorld · ObjectLibrary", run: () => this.importSceneFile("positions") },
      ] : []),
      { label: "Add box", hint: "primitive", run: () => this.addPrimitive("box") },
      { label: "Add sphere", hint: "primitive", run: () => this.addPrimitive("sphere") },
      { label: "Add mesh triangle", hint: "indexed geometry", run: () => this.addPrimitive("mesh") },
      { label: "Add point light", hint: "lighting", run: () => this.addPrimitive("point-light") },
      { label: "Duplicate selection", hint: "Ctrl+D", run: () => this.duplicateSelected() },
      { label: "Frame selection", hint: "F", run: () => this.focusSelection() },
      { label: "Open level workbench", hint: "BallZ authoring", run: () => this.setLevelsOpen(true) },
      { label: "Show keyboard shortcuts", hint: "help", run: () => this.toggleHelp() },
    ];
    const render = (): void => {
      const query = input.value.trim().toLowerCase();
      const matches = actions.filter(({ label, hint }) => `${label} ${hint}`.toLowerCase().includes(query));
      results.replaceChildren(...matches.map((action, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "gx-ed-command";
        button.dataset.gxCommand = action.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        const label = document.createElement("span");
        label.textContent = action.label;
        const hint = document.createElement("small");
        hint.textContent = action.hint;
        button.append(label, hint);
        const run = (): void => {
          this.toggleCommandPalette(false);
          action.run();
        };
        button.addEventListener("click", run);
        if (index === 0) button.dataset.gxFirst = "true";
        return button;
      }));
    };
    input.addEventListener("input", render);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.toggleCommandPalette(false);
      } else if (event.key === "Enter") {
        event.preventDefault();
        (results.querySelector<HTMLButtonElement>("button") ?? null)?.click();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        results.querySelector<HTMLButtonElement>("button")?.focus();
      }
    });
    overlay.addEventListener("pointerdown", (event) => {
      if (event.target === overlay) this.toggleCommandPalette(false);
    });
    card.append(input, results);
    overlay.append(card);
    this.deps.container.append(overlay);
    this.commandOverlay = overlay;
    render();
    input.focus();
  }

  /** The shortcut card, rendered from the same table the key handler implements. */
  private toggleHelp(): void {
    if (this.helpOverlay) {
      this.helpOverlay.remove();
      this.helpOverlay = null;
      return;
    }
    const card = document.createElement("div");
    card.className = "gx-ed-panel gx-ed-helpcard";
    const head = document.createElement("div");
    head.className = "gx-ed-head";
    const title = document.createElement("span");
    title.className = "gx-ed-title";
    title.textContent = "Shortcuts";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "gx-ed-collapse";
    close.textContent = "✕";
    close.addEventListener("click", () => this.toggleHelp());
    head.append(title, close);
    const rows = SHORTCUTS.map(([keys, what]) => {
      const row = document.createElement("div");
      row.className = "gx-ed-helprow";
      const key = document.createElement("kbd");
      key.textContent = keys;
      const description = document.createElement("span");
      description.textContent = what;
      row.append(key, description);
      return row;
    });
    const hint = document.createElement("div");
    hint.className = "gx-ed-hint";
    hint.textContent = "Click an object to select it. Every control is an API call — agents editing this scene land in the same history.";
    card.append(head, ...rows, hint);
    this.deps.container.append(card);
    this.helpOverlay = card;
  }

  private buildSceneTree(): { panel: HTMLElement; outliner: HTMLElement; count: HTMLElement } {
    const panel = document.createElement("div");
    panel.className = "gx-ed-panel gx-ed-panel--left";

    const head = document.createElement("div");
    head.className = "gx-ed-head";
    const title = document.createElement("span");
    title.className = "gx-ed-title";
    title.textContent = "Scene";
    const count = document.createElement("span");
    count.className = "gx-ed-count";
    head.append(title, count);

    const filter = document.createElement("input");
    filter.type = "search";
    filter.className = "gx-ed-filter";
    filter.placeholder = "Filter entities…";
    filter.addEventListener("input", () => {
      this.treeFilter = filter.value;
      this.refresh();
    });

    const outliner = document.createElement("div");
    outliner.className = "gx-ed-list";
    panel.append(head, filter, outliner);
    return { panel, outliner, count };
  }

  private buildInspectorRail(): { panel: HTMLElement; inspector: HTMLElement; readout: HTMLElement } {
    const panel = document.createElement("div");
    panel.className = "gx-ed-panel gx-ed-panel--right";

    const head = document.createElement("div");
    head.className = "gx-ed-head";
    const title = document.createElement("span");
    title.className = "gx-ed-title";
    title.textContent = "Inspector";
    head.append(title);

    const readout = document.createElement("div");
    readout.className = "gx-ed-readout";

    const inspector = document.createElement("div");
    inspector.className = "gx-ed-inspector";

    panel.append(head, readout, inspector, this.buildEnvironment());
    return { panel, inspector, readout };
  }

  private buildLibraryDrawer(): { panel: HTMLElement; chips: HTMLElement } {
    const panel = document.createElement("div");
    panel.className = "gx-ed-panel gx-ed-panel--drawer";

    const head = document.createElement("div");
    head.className = "gx-ed-head gx-ed-head--drawer";
    const title = document.createElement("span");
    title.className = "gx-ed-title";
    title.textContent = "Library";

    const tabs = document.createElement("div");
    tabs.className = "gx-ed-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Asset library categories");
    for (const tab of LIBRARY_TABS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gx-ed-tab";
      button.textContent = tab.label;
      button.id = `gx-ed-library-tab-${tab.id}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "gx-ed-library-content");
      button.setAttribute("aria-selected", "false");
      button.addEventListener("click", () => {
        this.libraryTab = tab.id;
        this.renderLibrary();
      });
      this.libraryTabButtons.set(tab.id, button);
      tabs.append(button);
    }

    const filter = document.createElement("input");
    filter.type = "search";
    filter.className = "gx-ed-filter gx-ed-filter--inline";
    filter.placeholder = "Search library…";
    filter.addEventListener("input", () => {
      this.libraryFilter = filter.value;
      this.renderLibrary();
    });

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "gx-ed-collapse";
    toggle.textContent = "▾";
    toggle.title = "Collapse library";
    toggle.setAttribute("aria-label", "Collapse library");
    toggle.setAttribute("aria-controls", "gx-ed-library-content");
    toggle.setAttribute("aria-expanded", "true");
    toggle.addEventListener("click", () => {
      const collapsed = panel.classList.toggle("gx-ed-panel--collapsed");
      toggle.textContent = collapsed ? "▴" : "▾";
      toggle.title = collapsed ? "Expand library" : "Collapse library";
      toggle.setAttribute("aria-label", toggle.title);
      toggle.setAttribute("aria-expanded", String(!collapsed));
    });

    head.append(title, tabs, filter, toggle);

    const chips = document.createElement("div");
    chips.className = "gx-ed-grid gx-ed-grid--drawer";
    chips.id = "gx-ed-library-content";
    chips.setAttribute("role", "tabpanel");
    panel.append(head, chips);
    return { panel, chips };
  }

  /**
   * Repopulate the sky list from the live registry.
   *
   * The vocabulary is no longer fixed at construction: importing a cube set through the
   * media library registers a new sky mid-session, and this panel is built exactly once,
   * so without this the set would be selectable by an agent and invisible to the human at
   * the same desk. Guarded by an id signature because `refresh()` runs constantly — a
   * select rebuilt every frame cannot be clicked.
   */
  private syncSkyOptions(environment?: AgentWorldEnvironmentDefinition): void {
    if (!this.skySelect) return;
    const skies = this.deps.api.skies();
    const cycle = environment?.dayNight;
    const signature = [cycle?.cycleSeconds, ...skies.map((sky) => sky.id)].join("|");
    if (this.lightingControls) this.lightingControls.hidden = !!cycle;
    const selected = cycle ? cycleSkyOption : environment?.sky ?? "";
    if (signature === this.skyOptionSignature) {
      if (this.skySelect.value !== selected) this.skySelect.value = selected;
      return;
    }
    this.skyOptionSignature = signature;

    this.skySelect.replaceChildren();
    if (cycle) {
      const option = document.createElement("option");
      option.value = cycleSkyOption;
      option.textContent = `Day / night · ${cycle.cycleSeconds} s`;
      option.disabled = true;
      this.skySelect.append(option);
    }
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "No sky (flat colour)";
    this.skySelect.append(none);
    for (const sky of skies) {
      const option = document.createElement("option");
      option.value = sky.id;
      option.textContent = sky.label;
      option.title = sky.description;
      this.skySelect.append(option);
    }
    this.skySelect.value = selected;
  }

  /** Scene-scoped environment: the recovered skybox sets, selectable per scene. */
  private buildEnvironment(): HTMLElement {
    const select = document.createElement("select");
    select.addEventListener("change", () => {
      if (select.value !== cycleSkyOption) this.setSky(select.value || null);
    });
    select.addEventListener("blur", () => this.syncSkyOptions(this.deps.world.getEnvironment()));
    // Held so `refresh()` can re-sync it. This panel is built exactly once, at construction,
    // which made the control write-only: it pushed a sky into the world and then never read one
    // back, so it went stale the moment anything *else* set the sky — a starter, a stored scene,
    // an agent's `api.create`, or `levels.play()`. The dropdown would read "No sky" over a
    // viewport plainly rendering one.
    this.skySelect = select;
    // Assigned first: the option list comes from the live registry, not a snapshot.
    this.syncSkyOptions(this.deps.world.getEnvironment());

    // The 2D overlay, alongside the sky: both are scene-declared layers the host renders.
    const overlay = document.createElement("select");
    const overlayNone = document.createElement("option");
    overlayNone.value = "";
    overlayNone.textContent = "No overlay";
    overlay.append(overlayNone);
    for (const descriptor of this.deps.world.listOverlays()) {
      const option = document.createElement("option");
      option.value = descriptor.id;
      option.textContent = descriptor.label;
      option.title = descriptor.description;
      overlay.append(option);
    }
    overlay.value = this.deps.world.getEnvironment().overlay ?? "";
    overlay.addEventListener("change", () => this.setOverlay(overlay.value || null));
    this.overlaySelect = overlay;

    // The viewing envelope, third of the scene-declared layers the host renders. Unchecked
    // means "host default" (fog 34–130, camera far 260) — a real state, not zeros, so it is
    // a checkbox plus three distances rather than inputs pretending the defaults are scene
    // data. Without this row the envelope would repeat the prefabs inversion: reachable by
    // an agent, invisible to a human.
    const envelopeToggle = document.createElement("input");
    envelopeToggle.type = "checkbox";
    envelopeToggle.title = "Scene-specific fog distances and camera far plane";
    const makeDistance = (title: string) => {
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.step = "1";
      input.title = title;
      input.placeholder = "—";
      input.disabled = true;
      input.style.width = "4.5em";
      return input;
    };
    const fogNear = makeDistance("Fog start (world units)");
    const fogFar = makeDistance("Fog end (world units)");
    const cameraFar = makeDistance("Camera far plane (world units)");
    const applyEnvelope = () => {
      if (!envelopeToggle.checked) {
        this.setEnvelope(null);
        return;
      }
      const next = { fogNear: Number(fogNear.value), fogFar: Number(fogFar.value), cameraFar: Number(cameraFar.value) };
      // A trio mid-edit can be incoherent (far <= near, empty field). Hold until it
      // validates rather than pushing a document the runtime would reject.
      if (![next.fogNear, next.fogFar, next.cameraFar].every((value) => Number.isFinite(value) && value >= 0)) return;
      if (fogNear.value === "" || fogFar.value === "" || cameraFar.value === "") return;
      if (next.fogFar <= next.fogNear || next.cameraFar <= next.fogNear) return;
      this.setEnvelope(next);
    };
    envelopeToggle.addEventListener("change", () => {
      for (const input of [fogNear, fogFar, cameraFar]) input.disabled = !envelopeToggle.checked;
      if (envelopeToggle.checked && fogNear.value === "") {
        // Seed custom with the host defaults, so it starts from what the visitor is seeing.
        fogNear.value = "34";
        fogFar.value = "130";
        cameraFar.value = "260";
      }
      applyEnvelope();
    });
    for (const input of [fogNear, fogFar, cameraFar]) input.addEventListener("change", applyEnvelope);
    this.envelopeToggle = envelopeToggle;
    this.envelopeInputs = [fogNear, fogFar, cameraFar];
    const currentEnvelope = this.deps.world.getEnvironment().envelope;
    if (currentEnvelope) {
      envelopeToggle.checked = true;
      const values = [currentEnvelope.fogNear, currentEnvelope.fogFar, currentEnvelope.cameraFar];
      this.envelopeInputs.forEach((input, index) => {
        input.value = String(values[index]);
        input.disabled = false;
      });
    }
    const envelopeWrap = document.createElement("div");
    envelopeWrap.style.display = "flex";
    envelopeWrap.style.alignItems = "center";
    envelopeWrap.style.gap = "4px";
    envelopeWrap.append(envelopeToggle, fogNear, fogFar, cameraFar);

    // Image-based lighting is independent from the visible sky: an author can keep a
    // dramatic backdrop while using the neutral studio probe on the PBR materials. `Auto`
    // remains a first-class null state so older scenes retain their exact host-selected look.
    const lightingSource = document.createElement("select");
    lightingSource.dataset.gxIbl = "source";
    lightingSource.setAttribute("aria-label", "Image lighting source");
    for (const [value, label] of [["auto", "Automatic"], ["sky", "Scene sky"], ["studio", "Neutral studio"]]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      lightingSource.append(option);
    }
    for (const hdri of GRAPHYSX_AGENT_WORLD_HDRIS) {
      const option = document.createElement("option");
      option.value = `hdri:${hdri.id}`;
      // The card and live status already say HDRI; keeping option labels to the human look
      // name lets "Sunlit Courtyard" and "Diffuse Overcast" fit the 296px inspector.
      option.textContent = hdri.label;
      option.title = hdri.description;
      lightingSource.append(option);
    }

    const lightingPreset = document.createElement("select");
    lightingPreset.dataset.gxIbl = "preset";
    lightingPreset.setAttribute("aria-label", "Image lighting preset");
    for (const [value, label] of [["custom", "Custom"], ["natural", "Natural"], ["soft", "Soft"], ["hero", "Hero"]]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      lightingPreset.append(option);
    }

    const makeIblInput = (label: string, field: string, minimum: number, maximum: number, step: number) => {
      const control = document.createElement("label");
      control.className = "gx-ed-post-control";
      const caption = document.createElement("span");
      caption.textContent = label;
      const input = document.createElement("input");
      input.type = "number";
      input.min = String(minimum);
      input.max = String(maximum);
      input.step = String(step);
      input.dataset.gxIbl = field;
      input.setAttribute("aria-label", `Image lighting ${label}`);
      control.append(caption, input);
      return { control, input };
    };
    const light = makeIblInput("Light", "intensity", 0, 3, 0.05);
    const yaw = makeIblInput("Yaw °", "yaw", -180, 180, 1);
    const backdrop = makeIblInput("Backdrop", "background-intensity", 0, 3, 0.05);
    const blur = makeIblInput("Blur", "background-blur", 0, 1, 0.05);
    const lightingInputs = [light.input, yaw.input, backdrop.input, blur.input];

    const lightingState = document.createElement("span");
    lightingState.className = "gx-ed-post-state";
    lightingState.dataset.gxIbl = "state";
    lightingState.setAttribute("role", "status");
    lightingState.setAttribute("aria-live", "polite");

    const labelledSelect = (captionText: string, control: HTMLSelectElement) => {
      const label = document.createElement("label");
      label.className = "gx-ed-post-control";
      const caption = document.createElement("span");
      caption.textContent = captionText;
      label.append(caption, control);
      return label;
    };
    const lightingHead = document.createElement("div");
    lightingHead.className = "gx-ed-ibl-head";
    const lightingTitle = document.createElement("span");
    lightingTitle.textContent = "Image lighting";
    lightingHead.append(lightingTitle, lightingState);
    const lightingSelectors = document.createElement("div");
    lightingSelectors.className = "gx-ed-ibl-grid gx-ed-ibl-grid--selectors";
    lightingSelectors.append(labelledSelect("Source", lightingSource), labelledSelect("Preset", lightingPreset));
    const lightingTuning = document.createElement("div");
    lightingTuning.className = "gx-ed-ibl-grid gx-ed-ibl-grid--tuning";
    lightingTuning.append(light.control, yaw.control, backdrop.control, blur.control);

    const readLightingValues = (): AgentWorldLighting => {
      const controls = {
        intensity: Number(light.input.value),
        yawDegrees: Number(yaw.input.value),
        backgroundIntensity: Number(backdrop.input.value),
        backgroundBlur: Number(blur.input.value),
      };
      if (lightingSource.value.startsWith("hdri:")) {
        const hdri = resolveAgentWorldHdri(lightingSource.value.slice("hdri:".length));
        if (hdri) return { ...controls, source: "hdri", hdri: hdri.id };
      }
      return { ...controls, source: lightingSource.value === "sky" ? "sky" : "studio" };
    };
    const validLighting = (value: AgentWorldLighting) => Number.isFinite(value.intensity)
      && value.intensity >= 0 && value.intensity <= 3
      && Number.isFinite(value.yawDegrees) && value.yawDegrees >= -180 && value.yawDegrees <= 180
      && Number.isFinite(value.backgroundIntensity) && value.backgroundIntensity >= 0 && value.backgroundIntensity <= 3
      && Number.isFinite(value.backgroundBlur) && value.backgroundBlur >= 0 && value.backgroundBlur <= 1
      && lightingInputs.every((input) => input.value !== "");
    const restoreLightingValues = () => {
      const current = this.deps.world.getEnvironment().lighting;
      const values = current
        ? [current.intensity, current.yawDegrees, current.backgroundIntensity, current.backgroundBlur]
        : IBL_PRESETS.natural;
      lightingInputs.forEach((input, index) => { input.value = String(values[index]); });
      lightingPreset.value = current ? matchIblPreset(values) : "natural";
    };
    const syncLightingUi = () => {
      const authored = lightingSource.value !== "auto";
      const skySelected = !!this.deps.world.getEnvironment().sky;
      lightingPreset.disabled = !authored;
      lightingInputs.forEach((input, index) => { input.disabled = !authored || (!skySelected && index >= 2); });
      lightingTuning.classList.toggle("gx-ed-post-grid--disabled", !authored);
      lightingState.textContent = !authored
        ? (skySelected ? "Auto · Sky" : "Auto · Studio")
        : lightingSource.value === "sky" && !skySelected
          ? "Sky · Fallback"
          : lightingSource.value === "sky" ? "Sky"
            : lightingSource.value.startsWith("hdri:")
              ? `HDRI · ${resolveAgentWorldHdri(lightingSource.value.slice("hdri:".length))?.label ?? "Unknown"}`
              : "Studio";
      lightingState.classList.toggle("gx-ed-post-state--on", authored);
      lightingHint.textContent = skySelected
        ? "Scene sky, neutral Studio, and HDRI change reflections without removing the backdrop."
        : "Backdrop and Blur become available when a sky texture is selected.";
      const hdri = lightingSource.value.startsWith("hdri:")
        ? resolveAgentWorldHdri(lightingSource.value.slice("hdri:".length))
        : null;
      lightingDetail.hidden = !hdri;
      lightingDescription.textContent = hdri?.description ?? "";
      if (hdri) {
        lightingCredit.href = hdri.sourceUrl;
        lightingCredit.textContent = `CC0 · ${hdri.author}`;
      }
    };
    const applyLighting = () => {
      if (lightingSource.value === "auto") {
        this.setLighting(null);
        syncLightingUi();
        return;
      }
      const next = readLightingValues();
      if (!validLighting(next)) {
        restoreLightingValues();
        return;
      }
      this.setLighting(next);
    };
    lightingSource.addEventListener("change", () => {
      if (lightingSource.value === "auto") {
        lightingInputs.forEach((input, index) => { input.value = String(IBL_PRESETS.natural[index]); });
        lightingPreset.value = "natural";
      }
      if (lightingSource.value !== "auto" && lightingInputs.some((input) => input.value === "")) {
        lightingInputs.forEach((input, index) => { input.value = String(IBL_PRESETS.natural[index]); });
      }
      syncLightingUi();
      applyLighting();
    });
    lightingPreset.addEventListener("change", () => {
      const preset = IBL_PRESETS[lightingPreset.value];
      if (!preset) return;
      lightingInputs.forEach((input, index) => { input.value = String(preset[index]); });
      applyLighting();
    });
    for (const input of lightingInputs) {
      input.addEventListener("input", () => { lightingPreset.value = "custom"; });
      input.addEventListener("change", applyLighting);
    }

    this.lightingSource = lightingSource;
    this.lightingPreset = lightingPreset;
    this.lightingInputs = lightingInputs;
    this.lightingState = lightingState;
    const currentLighting = this.deps.world.getEnvironment().lighting;
    lightingSource.value = currentLighting?.source === "hdri"
      ? `hdri:${currentLighting.hdri}`
      : currentLighting?.source ?? "auto";
    const initialLighting = currentLighting
      ? [currentLighting.intensity, currentLighting.yawDegrees, currentLighting.backgroundIntensity, currentLighting.backgroundBlur]
      : IBL_PRESETS.natural;
    lightingInputs.forEach((input, index) => { input.value = String(initialLighting[index]); });
    lightingPreset.value = currentLighting ? matchIblPreset(initialLighting) : "natural";
    const lightingWrap = document.createElement("div");
    lightingWrap.className = "gx-ed-post gx-ed-ibl";
    const lightingHint = document.createElement("div");
    lightingHint.className = "gx-ed-hint";
    const lightingDetail = document.createElement("div");
    lightingDetail.className = "gx-ed-ibl-detail";
    lightingDetail.dataset.gxIbl = "detail";
    const lightingDescription = document.createElement("span");
    const lightingCredit = document.createElement("a");
    lightingCredit.target = "_blank";
    lightingCredit.rel = "noreferrer";
    lightingDetail.append(lightingDescription, lightingCredit);
    lightingWrap.append(lightingHead, lightingSelectors, lightingTuning, lightingDetail, lightingHint);
    // If an agent changes the look while a human is focused inside the card, `refresh()`
    // deliberately protects the in-flight control. Re-read once focus leaves the card so that
    // stale fields can never overwrite the agent's newer full lighting object.
    lightingWrap.addEventListener("focusout", () => {
      requestAnimationFrame(() => {
        if (!lightingWrap.contains(document.activeElement)) this.refresh();
      });
    });
    this.lightingControls = lightingWrap;
    lightingWrap.hidden = !!this.deps.world.getEnvironment().dayNight;
    syncLightingUi();

    // Post/bloom is scene vocabulary, not a hidden route flag. The original control was a
    // bare checkbox followed by three title-only number boxes; it technically exposed the
    // data but made the values impossible to identify at a glance. Keep the compact rail,
    // add visible labels, and seed presets from tunings already proven in shipped scenes.
    const postToggle = document.createElement("input");
    postToggle.type = "checkbox";
    postToggle.setAttribute("aria-label", "Enable scene bloom");
    postToggle.dataset.gxBloom = "toggle";

    const postState = document.createElement("span");
    postState.className = "gx-ed-post-state";
    postState.dataset.gxBloom = "state";

    const toggleLabel = document.createElement("label");
    toggleLabel.className = "gx-ed-post-toggle";
    const toggleCopy = document.createElement("span");
    toggleCopy.textContent = "Scene glow";
    toggleLabel.append(postToggle, toggleCopy, postState);

    const postPreset = document.createElement("select");
    postPreset.setAttribute("aria-label", "Bloom preset");
    postPreset.dataset.gxBloom = "preset";
    for (const [value, label] of [["custom", "Custom"], ["subtle", "Subtle"], ["cinematic", "Cinematic"], ["neon", "Neon"]]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      postPreset.append(option);
    }

    const makeRatio = (label: string, field: string, max: number) => {
      const control = document.createElement("label");
      control.className = "gx-ed-post-control";
      const caption = document.createElement("span");
      caption.textContent = label;
      const input = makeDistance(`${label} (${max === 3 ? "0–3" : "0–1"})`);
      input.step = "0.05";
      input.max = String(max);
      input.dataset.gxBloom = field;
      control.append(caption, input);
      return { control, input };
    };
    const strength = makeRatio("Power", "strength", 3);
    const threshold = makeRatio("Knee", "threshold", 1);
    const radius = makeRatio("Spread", "radius", 1);
    const bloomStrength = strength.input;
    const bloomThreshold = threshold.input;
    const bloomRadius = radius.input;
    const postTuning = document.createElement("div");
    postTuning.className = "gx-ed-post-grid";
    postTuning.append(strength.control, threshold.control, radius.control);

    const syncPostUi = () => {
      const enabled = postToggle.checked;
      postState.textContent = enabled ? "On" : "Off";
      postState.classList.toggle("gx-ed-post-state--on", enabled);
      postPreset.disabled = !enabled;
      postTuning.classList.toggle("gx-ed-post-grid--disabled", !enabled);
      for (const input of [bloomStrength, bloomThreshold, bloomRadius]) input.disabled = !enabled;
      postPreset.value = enabled
        ? matchBloomPreset([Number(bloomStrength.value), Number(bloomThreshold.value), Number(bloomRadius.value)])
        : "custom";
    };
    const applyPost = () => {
      if (!postToggle.checked) {
        this.setPost(null);
        syncPostUi();
        return;
      }
      const next = { strength: Number(bloomStrength.value), threshold: Number(bloomThreshold.value), radius: Number(bloomRadius.value) };
      if (bloomStrength.value === "" || bloomThreshold.value === "" || bloomRadius.value === "") return;
      if (![next.strength, next.threshold, next.radius].every(Number.isFinite)) return;
      if (!(next.strength >= 0 && next.strength <= 3 && next.threshold >= 0 && next.threshold <= 1 && next.radius >= 0 && next.radius <= 1)) return;
      this.setPost({ bloom: next });
    };
    postToggle.addEventListener("change", () => {
      if (postToggle.checked && bloomStrength.value === "") {
        // Great Slide's cinematic tuning is a restrained default for authored scenes.
        [bloomStrength.value, bloomThreshold.value, bloomRadius.value] = BLOOM_PRESETS.cinematic.map(String);
      }
      syncPostUi();
      applyPost();
    });
    postPreset.addEventListener("change", () => {
      const preset = BLOOM_PRESETS[postPreset.value];
      if (!preset) return;
      postToggle.checked = true;
      [bloomStrength.value, bloomThreshold.value, bloomRadius.value] = preset.map(String);
      syncPostUi();
      applyPost();
    });
    for (const input of [bloomStrength, bloomThreshold, bloomRadius]) {
      input.addEventListener("input", () => { postPreset.value = "custom"; });
      input.addEventListener("change", () => { applyPost(); syncPostUi(); });
    }
    this.postToggle = postToggle;
    this.postInputs = [bloomStrength, bloomThreshold, bloomRadius];
    this.postPreset = postPreset;
    this.postState = postState;
    const currentPost = this.deps.world.getEnvironment().post;
    if (currentPost) {
      postToggle.checked = true;
      const values = [currentPost.bloom.strength, currentPost.bloom.threshold, currentPost.bloom.radius];
      this.postInputs.forEach((input, index) => {
        input.value = String(values[index]);
        input.disabled = false;
      });
    }
    const postWrap = document.createElement("div");
    postWrap.className = "gx-ed-post";
    const postTop = document.createElement("div");
    postTop.className = "gx-ed-post-head";
    postTop.append(toggleLabel, postPreset);
    const postHint = document.createElement("div");
    postHint.className = "gx-ed-hint";
    postHint.textContent = "Glow around bright and emissive surfaces.";
    postWrap.append(postTop, postTuning, postHint);
    this.postControls = postWrap;
    syncPostUi();

    return this.section("Environment", [
      this.field("Sky", select),
      this.field("Lighting", lightingWrap),
      this.field("2D overlay", overlay),
      this.field("Envelope", envelopeWrap),
      this.field("Bloom", postWrap),
    ]);
  }

  private setSky(skyId: string | null): void {
    this.patchEnvironment({ sky: skyId, dayNight: null });
  }

  private setOverlay(overlayId: string | null): void {
    this.patchEnvironment({ overlay: overlayId as never });
  }

  private setEnvelope(envelope: AgentWorldEnvelope | null): void {
    this.patchEnvironment({ envelope: envelope as never });
  }

  private setPost(post: AgentWorldPost | null): void {
    this.patchEnvironment({ post: post as never });
  }

  private setLighting(lighting: AgentWorldLighting | null): void {
    this.patchEnvironment({ lighting });
  }

  /**
   * Environment edits used to export and reload the entire document. That reset simulation,
   * rebuilt every entity, and cleared selection for a change that the runtime already supports
   * atomically. A single set-environment transaction keeps physics and the editing context live,
   * adds the change to Undo, and emits the same host environment event agents use.
   */
  private patchEnvironment(patch: Partial<AgentWorldEnvironmentDefinition>): void {
    const definition = this.deps.api.export();
    if (!definition) return;
    this.deps.api.transaction([{
      op: "set-environment",
      environment: { ...definition.environment, ...patch },
    }]);
    // A successful set-environment synchronously emits environment.changed. PlatformHost owns
    // that subscription and applies the sky/overlay/post once; calling its legacy callback here
    // would do the same work twice and, for skies, allocate a second PMREM render texture.
    this.refresh("force");
  }

  private async saveScene(): Promise<void> {
    if (this.experience === "simple") { this.saveSimpleScene(); return; }
    if (this.savingScene) return;
    const name = window.prompt("Save scene as", "editor-scene");
    if (!name) return;
    const key = this.draftKey, signature = this.documentSignature(), generation = this.documentGeneration;
    this.savingScene = true;
    this.toolbarNotice = "saving…"; this.refresh("skip");
    const beforeUnload = (event: BeforeUnloadEvent): void => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    const result = await saveLibraryScene(this.deps.api, name, this.namedScene).finally(() => {
      this.savingScene = false; window.removeEventListener("beforeunload", beforeUnload);
    });
    if (this.disposed || key !== this.draftKey || generation !== this.documentGeneration) return;
    if (result.ok) {
      this.acceptNamedSave(result.entry, key, signature, generation, "saved to " + name.trim());
    } else {
      this.toolbarNotice = "Save failed: " + result.error;
      this.refresh("skip");
    }
  }

  private async loadScene(slotName?: string): Promise<void> {
    const name = (slotName ?? window.prompt("Load saved scene", "editor-scene"))?.trim();
    if (!name) return;
    const key = this.draftKey;
    try {
      const error = await this.openPersonalScene(LOCAL_SCENE_PREFIX + name);
      if (this.disposed || (error && key !== this.draftKey)) return;
      if (error) this.toolbarNotice = error;
      else { this.toolbarNotice = "loaded " + name; this.rememberSlot(name); }
      this.refresh("force");
    } catch { this.toolbarNotice = "Le stockage de ce navigateur est indisponible."; this.refresh("skip"); }
  }

  updateDiagnostics(): void { this.diagnostics.update(); }

  private openScene3d(): void {
    const { api, container, renderer, camera, orbit, world } = this.deps;
    const selected = this.selectedId && api.query({ ids: [this.selectedId] })[0];
    this.scene3dPick = null;
    this.scene3dDialog = openScene3dTools({
      container, seconds: world.getElapsedSeconds(), triangles: renderer.info.render.triangles,
      diagnostics: this.diagnostics.visible, toggle: key => { this.diagnostics.toggle(key); this.showViewport(); },
      atelier: world.getClock().worldId === SCENE3D_EDITOR,
      selected: selected && !selected.parentId ? selected.label || selected.id : null,
      view: key => {
        const view = editorViews[key];
        this.showViewport();
        orbit.target.fromArray(view.target);
        camera.position.fromArray(view.eye);
        if (camera.aspect < 1 && (key === "planets" || key === "surface")) camera.position.sub(orbit.target).multiplyScalar(1.4 / camera.aspect).add(orbit.target);
        orbit.update();
      },
      target: action => {
        if (!selected) return;
        api.pause(true); this.showViewport();
        this.scene3dPick = { id: selected.id, action };
        this.toolbarNotice = "Touche une autre surface · Échap pour annuler";
        this.refresh("skip");
      },
      cube: () => {
        const result = api.spawn(scene3dCube());
        if (result.ok && result.value) this.select(result.value.id);
        else { this.toolbarNotice = result.error ?? "Création impossible"; this.refresh("skip"); }
      },
      file: () => this.importSceneFile("append"),
      xml: (xml, replace) => {
        if (!replace) { this.addSceneXml(xml); return; }
        if (window.confirm("Remplacer la scène ouverte par ce XML ?")) {
          this.openEditorDocument(() => api.importLegacyXml(xml), "Scène StockRoom ouverte", "import");
        }
      },
    });
  }

  private addSceneXml(xml: string): void {
    try {
      const { ids, warnings } = appendSceneXml(this.deps.api, xml);
      this.toolbarNotice = (ids.length === 1 ? "Un objet ajouté" : ids.length + " objets ajoutés")
        + (warnings.length ? " · " + warnings.length + " avertissement(s) · " + warnings[0].slice(0, 100) : "");
      this.select(ids[0]);
    } catch (error) {
      this.toolbarNotice = error instanceof Error ? error.message : "Ajout XML impossible";
      this.refresh("skip");
    }
  }

  private importSceneFile(mode: "scene" | "append" | "positions" = "scene"): void {
    const key = this.draftKey, generation = this.documentGeneration;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = mode === "scene" ? ".json,.xml,.graphysx.json,.scenenet.xml,application/json,application/xml,text/xml" : ".xml,application/xml,text/xml";
    input.setAttribute("aria-label", "Import scene file");
    input.addEventListener("cancel", () => input.remove(), { once: true });
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      try {
        if (!file) return;
        if (mode === "positions") {
          if (key === this.draftKey && generation === this.documentGeneration && this.enabled) await this.xmlPositions(file);
          return;
        }
        const source = await file.text();
        if (!this.enabled || key !== this.draftKey || generation !== this.documentGeneration) throw new Error("The editor changed while the file was opening. Choose it again.");
        if (mode === "append") { this.addSceneXml(source); return; }
        const isXml = file.name.toLowerCase().endsWith(".xml") || source.trimStart().startsWith("<");
        this.openEditorDocument(() => isXml
          ? this.deps.api.importLegacyXml(source, { id: file.name.replace(/\.[^.]+(?:\.xml)?$/i, "") })
          : this.deps.api.load(JSON.parse(source) as AgentWorldDefinition), "imported " + file.name, "import");
      } catch (error) {
        this.toolbarNotice = error instanceof Error ? error.message : "Scene import failed";
        this.refresh("skip");
      } finally {
        input.remove();
      }
    }, { once: true });
    this.deps.container.append(input);
    input.click();
  }

  private async copySceneJson(): Promise<void> {
    const definition = this.deps.api.exportDocument();
    if (!definition) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(definition, null, 2));
      this.toolbarNotice = "scene JSON copied";
    } catch {
      this.toolbarNotice = "clipboard unavailable";
    }
    this.refresh("skip");
  }

  private exportScene(): void {
    const definition = this.deps.api.exportDocument();
    if (!definition) return;
    const blob = new Blob([JSON.stringify(definition, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${definition.id ?? "scene"}.graphysx.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private async xmlPositions(file?: File): Promise<void> {
    const { api } = this.deps;
    const generation = this.documentGeneration, revision = api.state()?.revision;
    try {
      if (file && file.size > 5_000_000) throw Error("Le fichier XML dépasse 5 Mo.");
      const definition = api.exportDocument();
      if (!definition) return;
      const doc = definition.id === DOMINUS_WORLD_ID
        ? (await import("./archive-dominus-scene")).objectLibraryDocument
        : activeXmlDocument(await this.loadXmlWorlds(), definition);
      const xml = file ? await file.text() : null;
      if (this.disposed || !this.enabled || generation !== this.documentGeneration) return;
      if (revision !== api.state()?.revision) throw Error("La scène a changé. Relance la commande XML.");
      if (xml === null) {
        const blob = new Blob([exportXmlPositions(doc, definition)], { type: "application/xml" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = doc.id + "-positions.xml";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.toolbarNotice = doc.label + " · Positions exportées. Les autres modifications restent dans la scène.";
      } else {
        const commands = importXmlPositions(doc, definition, xml);
        if (commands.length) {
          const result = api.transaction(commands);
          if (!result.ok) throw Error(result.error);
        }
        this.toolbarNotice = doc.label + " · " + (commands.length ? "Positions appliquées. Annuler restaure la disposition précédente." : "Positions déjà à jour.");
      }
    } catch (error) {
      if (this.disposed || !this.enabled || generation !== this.documentGeneration) return;
      this.toolbarNotice = error instanceof Error ? error.message : "Le transfert XML a échoué.";
    }
    this.refresh("force");
  }

  private async loadXmlWorlds(): Promise<XmlWorldsSource> {
    const response = await fetch(XML_WORLDS_SOURCE);
    if (!response.ok) throw Error("Le document XML d’origine est indisponible.");
    return response.json();
  }

  private exportLegacyXml(): void {
    if (supportsXmlPositions(this.deps.api.state()?.world.id)) { void this.xmlPositions(); return; }
    const result = this.deps.api.exportLegacyXml();
    if (!result.ok || !result.value) {
      this.toolbarStatus.textContent = result.error ?? "Legacy XML export failed";
      return;
    }
    const definition = this.deps.api.exportDocument();
    const blob = new Blob([result.value.xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${definition?.id ?? "scene"}.scenenet.xml`;
    link.click();
    URL.revokeObjectURL(url);
    const notice = `XML ${result.value.exportedEntityCount}/${result.value.sourceEntityCount} · ${result.value.warnings.length} warning${result.value.warnings.length === 1 ? "" : "s"}`;
    this.toolbarNotice = notice;
    if (this.toolbarNoticeTimer !== null) window.clearTimeout(this.toolbarNoticeTimer);
    this.toolbarNoticeTimer = window.setTimeout(() => {
      this.toolbarNoticeTimer = null;
      if (this.toolbarNotice !== notice) return;
      this.toolbarNotice = this.dirty ? "draft autosaved" : "";
      this.refresh("skip");
    }, 3_000);
    this.refresh("skip");
  }

  // ------------------------------------------------------------------ levels

  /** Shorthand for the level sub-API — the workbench never touches tiles any other way. */
  private get levels(): GraphysXAgentLevelApi {
    return this.deps.api.levels;
  }

  /**
   * The BallZ level-authoring surface: a level list, a paintable grid, a tile palette keyed
   * to the API's own ASCII legend, fill/resize/undo tools, and an ASCII import/export panel.
   *
   * It is an overlay you can close — the 3D viewport is still the main event — and it owns
   * no tile data of its own. Every edit is an `api.levels.*` call whose result is read back
   * and re-rendered, so a human stroke and an agent transaction share one revision history.
   */
  private buildLevelsWorkbench(): LevelsWorkbenchUi {
    const panel = document.createElement("div");
    panel.className = "gx-ed-workbench";
    panel.id = "gx-ed-levels-workbench";

    const head = document.createElement("div");
    head.className = "gx-ed-head";
    const title = document.createElement("span");
    title.className = "gx-ed-title";
    title.textContent = "Levels";
    const meta = document.createElement("span");
    meta.className = "gx-lv-meta";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "gx-ed-collapse";
    close.textContent = "✕ Close";
    close.title = "Close the level workbench and return to the scene";
    close.addEventListener("click", () => this.setLevelsOpen(false));
    // Play is the workbench's primary action, so it sits in the head rather than among the
    // ASCII utilities. Until this existed, `levels.play()` was reachable from the agent API and
    // the tool bridge but from no human control at all — the exact inverse of the parity gap
    // fixed in `PlatformHost` (an agent could author a sky the viewport ignored; a human could
    // author a level only an agent could run). Both directions have to work or neither claim does.
    const play = document.createElement("button");
    play.type = "button";
    // Deliberately NOT `gx-ed-collapse`: the levels smoke closes the panel via
    // `.gx-ed-workbench .gx-ed-collapse`, and sharing the class would silently make that click
    // land on Play instead — a passing test asserting the wrong thing.
    play.className = "gx-lv-play";
    play.textContent = "▶ Play";
    play.title = "Materialise this level into the scene as ordinary entities";
    play.addEventListener("click", () => this.playLevel());
    head.append(title, meta, play, close);

    // ---- left column: the level library ----
    const side = document.createElement("div");
    side.className = "gx-lv-side";
    const list = document.createElement("div");
    list.className = "gx-lv-list";

    const newId = this.textInput("level-id");
    const newWidth = this.numberInput(12, 1, 1);
    const newHeight = this.numberInput(12, 1, 1);
    newWidth.title = "Width";
    newHeight.title = "Height";
    const newRow = document.createElement("div");
    newRow.className = "gx-lv-form";
    newRow.append(newWidth, this.times(), newHeight, this.chip("+ New", () => this.createLevel()));

    const actions = document.createElement("div");
    actions.className = "gx-ed-grid";
    actions.append(
      this.chip("Duplicate", () => this.duplicateLevel(), "Copy the active level under a new id"),
      this.chip("Delete", () => this.deleteLevel(), "Remove the active level"),
    );
    side.append(this.subhead("Library"), list, this.subhead("New level"), newId, newRow, actions);

    // ---- centre column: tools, palette, grid ----
    const main = document.createElement("div");
    main.className = "gx-lv-main";

    const toolButtons = new Map<LevelTool, HTMLButtonElement>();
    const tools = document.createElement("div");
    tools.className = "gx-lv-tools";
    for (const [tool, label, hint] of [
      ["paint", "Paint", "Click or drag to paint single cells"],
      ["fill", "Rect fill", "Drag a rectangle, release to fill it"],
    ] as ReadonlyArray<[LevelTool, string, string]>) {
      const button = this.chip(label, () => this.setLevelTool(tool), hint);
      toolButtons.set(tool, button);
      tools.append(button);
    }
    const resizeWidth = this.numberInput(12, 1, 1);
    const resizeHeight = this.numberInput(12, 1, 1);
    resizeWidth.title = "New width";
    resizeHeight.title = "New height";
    tools.append(
      this.chip("Undo", () => this.undoLevel(), "Undo the last level edit"),
      this.spacer(),
      this.tinyLabel("Resize"),
      resizeWidth,
      this.times(),
      resizeHeight,
      this.chip("Apply", () => this.resizeLevel(), "Resize the level, keeping the top-left content"),
    );

    const palette = document.createElement("div");
    palette.className = "gx-lv-palette";

    const canvas = document.createElement("div");
    canvas.className = "gx-lv-canvas";
    canvas.addEventListener("pointerdown", this.onLevelPointerDown);
    canvas.addEventListener("pointerover", this.onLevelPointerOver);
    main.append(tools, palette, canvas);

    // ---- right column: race vocabulary + ASCII ----
    const asciiColumn = document.createElement("div");
    asciiColumn.className = "gx-lv-ascii";
    const racePanel = document.createElement("div");
    racePanel.className = "gx-lv-race";
    const raceLaps = this.numberInput(1, 1, 1);
    raceLaps.max = "9";
    raceLaps.setAttribute("aria-label", "Race laps");
    const raceRequireRings = document.createElement("input");
    raceRequireRings.type = "checkbox";
    raceRequireRings.setAttribute("aria-label", "Require all rings");
    const raceRequireHalfway = document.createElement("input");
    raceRequireHalfway.type = "checkbox";
    raceRequireHalfway.setAttribute("aria-label", "Require halfway checkpoint");
    const raceRow = document.createElement("div");
    raceRow.className = "gx-lv-race-row";
    raceRow.append(this.tinyLabel("Laps"), raceLaps, this.chip("Apply rules", () => this.configureLevelRace(), "Save the authored win conditions"));
    const raceChecks = document.createElement("div");
    raceChecks.className = "gx-lv-race-checks";
    const labelledCheck = (input: HTMLInputElement, text: string): HTMLLabelElement => {
      const label = document.createElement("label");
      label.append(input, document.createTextNode(text));
      return label;
    };
    raceChecks.append(
      labelledCheck(raceRequireRings, "Require all rings"),
      labelledCheck(raceRequireHalfway, "Require halfway"),
    );
    racePanel.append(raceRow, raceChecks);
    const ascii = document.createElement("textarea");
    ascii.className = "gx-lv-text";
    ascii.spellcheck = false;
    ascii.setAttribute("aria-label", "Level ASCII");
    // Once a human has typed in here it is their draft, and no edit elsewhere may overwrite it.
    ascii.addEventListener("input", () => { this.levelAsciiDirty = true; });
    const importId = this.textInput("import as id…");
    const asciiActions = document.createElement("div");
    asciiActions.className = "gx-ed-grid";
    asciiActions.append(
      this.chip("Export", () => this.exportLevelAscii(), "Re-read the active level as ASCII"),
      this.chip("Import", () => this.importLevelAscii(), "Create a level from the ASCII above"),
    );
    asciiColumn.append(this.subhead("Race rules"), racePanel, this.subhead("ASCII"), ascii, importId, asciiActions);

    const body = document.createElement("div");
    body.className = "gx-lv-body";
    body.append(side, main, asciiColumn);

    const status = document.createElement("div");
    status.className = "gx-lv-status";

    panel.append(head, body, status);
    return {
      panel, meta, list, canvas, palette, status, ascii, importId,
      newId, newWidth, newHeight, resizeWidth, resizeHeight,
      raceLaps, raceRequireRings, raceRequireHalfway, toolButtons,
    };
  }

  private setLevelsOpen(open: boolean): void {
    this.levelsOpen = open;
    this.levelUi.panel.classList.toggle("gx-ed-workbench--open", open);
    this.levelsButton.classList.toggle("gx-ed-on", open);
    this.levelsButton.setAttribute("aria-pressed", String(open));
    this.levelsButton.setAttribute("aria-expanded", String(open));
    if (!open) return;
    // Palette glyphs come from the API legend, which needs a level to read, so build it here.
    this.renderLevelPalette();
    this.renderLevels();
    if (!this.levelUi.ascii.value) this.exportLevelAscii();
  }

  private setLevelTool(tool: LevelTool): void {
    this.levelTool = tool;
    for (const [id, button] of this.levelUi.toolButtons) button.classList.toggle("gx-ed-chip--on", id === tool);
  }

  /** One swatch per tile id: its colour, its ASCII glyph, its name, and its semantics. */
  private renderLevelPalette(): void {
    const legend = this.levelGlyphs();
    this.levelUi.palette.replaceChildren(...this.levels.tiles.map((tile) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gx-lv-swatch" + (tile === this.levelTile ? " gx-lv-swatch--on" : "");
      button.title = `${tile} (${legend[tile]}) — ${this.levels.tileSemantics[tile]}`;
      const glyph = document.createElement("span");
      glyph.className = "gx-lv-swatch-glyph";
      const colours = LEVEL_TILE_COLORS[tile];
      glyph.style.background = colours.fill;
      glyph.style.color = colours.ink;
      glyph.textContent = legend[tile];
      const name = document.createElement("span");
      name.textContent = tile;
      button.append(glyph, name);
      button.addEventListener("click", () => {
        this.levelTile = tile;
        this.renderLevelPalette();
      });
      return button;
    }));
  }

  /** The authoritative tile→symbol map, straight from `exportAscii`. */
  private levelGlyphs(): Readonly<Record<MapEditorTile, string>> {
    if (this.levelLegend) return this.levelLegend;
    const id = this.levelId || this.levels.active()?.id || this.levels.list()[0]?.id;
    const exported = id ? this.levels.exportAscii(id) : null;
    if (exported?.ok && exported.value) this.levelLegend = exported.value.legend;
    return this.levelLegend ?? (Object.fromEntries(this.levels.tiles.map((tile) => [tile, tile[0]!.toUpperCase()])) as Record<MapEditorTile, string>);
  }

  /** Re-read the library and repaint the list, header and grid. Never assumes; always reads. */
  private renderLevels(): void {
    const summaries = this.levels.list();
    if (!summaries.some((summary) => summary.id === this.levelId)) {
      this.levelId = this.levels.active()?.id ?? summaries[0]?.id ?? "";
    }
    this.levelUi.list.replaceChildren(...summaries.map((summary) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "gx-lv-row" + (summary.id === this.levelId ? " gx-lv-row--active" : "");
      row.title = `${summary.id} — ${summary.width}×${summary.height}, revision ${summary.revision}`;
      // Rows key on id, not label: ids are what the API takes and what an agent reports,
      // and a duplicate/import legitimately shares its source's label.
      const name = document.createElement("span");
      name.className = "gx-lv-row-id";
      name.textContent = summary.id;
      const dims = document.createElement("span");
      dims.className = "gx-lv-row-dim";
      dims.textContent = `${summary.width}×${summary.height}`;
      row.append(name, dims);
      row.addEventListener("click", () => this.selectLevel(summary.id));
      return row;
    }));

    const level = this.levelId ? this.levels.get(this.levelId) : null;
    this.updateLevelMeta(level);
    if (level) {
      this.levelUi.resizeWidth.value = String(level.width);
      this.levelUi.resizeHeight.value = String(level.height);
      this.levelUi.raceLaps.value = String(level.race.laps);
      this.levelUi.raceRequireRings.checked = level.race.requireRings;
      this.levelUi.raceRequireHalfway.checked = level.race.requireHalfway;
      this.levelUi.importId.placeholder = `${level.id}-import`;
    }
    this.renderLevelGrid(level);
  }

  private updateLevelMeta(level: AgentLevelState | null = this.levels.get(this.levelId)): void {
    this.levelUi.meta.textContent = level
      ? `${level.id} · ${level.label} · ${level.width}×${level.height} · ${level.race.laps} lap${level.race.laps === 1 ? "" : "s"} · rev ${level.revision}`
      : "No level selected";
  }

  /**
   * The grid itself. Cells are sized to fit the viewport so a 64×64 level is still legible,
   * and the canvas scrolls when it cannot shrink further. Row/column gutters carry indices
   * so a coordinate reported by an agent can be found by eye.
   */
  private renderLevelGrid(level: AgentLevelState | null): void {
    this.levelCells = [];
    this.levelMarked = [];
    if (!level) {
      const empty = document.createElement("div");
      empty.className = "gx-ed-empty";
      empty.textContent = "No level in the library.";
      this.levelUi.canvas.replaceChildren(empty);
      return;
    }

    const glyphs = this.levelGlyphs();
    const canvas = this.levelUi.canvas;
    // Budget: the index gutter, the canvas padding + border, and the 1px gap per track.
    const gutter = 20;
    const chrome = gutter + 14;
    const available = { width: canvas.clientWidth || 560, height: canvas.clientHeight || 360 };
    const cell = Math.max(9, Math.min(44,
      Math.floor((available.width - chrome - level.width) / level.width),
      Math.floor((available.height - chrome - level.height) / level.height),
    ));
    const grid = document.createElement("div");
    grid.className = "gx-lv-grid";
    grid.style.setProperty("--gx-cell", `${cell}px`);
    grid.style.setProperty("--gx-gutter", `${gutter}px`);
    grid.style.gridTemplateColumns = `var(--gx-gutter) repeat(${level.width}, var(--gx-cell))`;
    grid.style.gridTemplateRows = `var(--gx-gutter) repeat(${level.height}, var(--gx-cell))`;
    // Indices crowd out the cells below ~15px, so thin them to every fifth column/row.
    const labelled = (index: number): boolean => cell >= 15 || index % 5 === 0;

    const corner = document.createElement("div");
    corner.className = "gx-lv-axis gx-lv-axis--corner";
    corner.textContent = "y\\x";
    grid.append(corner);
    for (let x = 0; x < level.width; x += 1) {
      const head = document.createElement("div");
      head.className = "gx-lv-axis";
      head.textContent = labelled(x) ? String(x) : "";
      grid.append(head);
    }
    for (let y = 0; y < level.height; y += 1) {
      const rowHead = document.createElement("div");
      rowHead.className = "gx-lv-axis";
      rowHead.textContent = labelled(y) ? String(y) : "";
      grid.append(rowHead);
      for (let x = 0; x < level.width; x += 1) {
        const tile = level.tiles[y * level.width + x]!;
        const element = document.createElement("div");
        element.className = "gx-lv-cell";
        element.dataset.x = String(x);
        element.dataset.y = String(y);
        this.paintCellView(element, tile, glyphs);
        element.title = `${x},${y} — ${tile}`;
        this.levelCells[y * level.width + x] = element;
        grid.append(element);
      }
    }
    canvas.replaceChildren(grid);
  }

  private paintCellView(element: HTMLElement, tile: MapEditorTile, glyphs: Readonly<Record<MapEditorTile, string>>): void {
    const colours = LEVEL_TILE_COLORS[tile];
    element.style.background = colours.fill;
    element.style.color = colours.ink;
    element.textContent = glyphs[tile];
  }

  private readonly onLevelPointerDown = (event: PointerEvent): void => {
    const cell = this.levelCellAt(event);
    if (!cell) return;
    event.preventDefault();
    this.levelCursor = cell;
    if (this.levelTool === "paint") {
      this.levelPainting = true;
      this.paintLevelCell(cell.x, cell.y);
      return;
    }
    this.levelAnchor = cell;
    this.markLevelRect(cell, cell);
  };

  private readonly onLevelPointerOver = (event: PointerEvent): void => {
    if (!(event.buttons & 1)) return;
    const cell = this.levelCellAt(event);
    if (!cell) return;
    this.levelCursor = cell;
    if (this.levelPainting) this.paintLevelCell(cell.x, cell.y);
    else if (this.levelAnchor) this.markLevelRect(this.levelAnchor, cell);
  };

  private readonly onLevelPointerUp = (): void => {
    this.levelPainting = false;
    const anchor = this.levelAnchor;
    const cursor = this.levelCursor;
    this.levelAnchor = null;
    this.clearLevelMarks();
    if (anchor && cursor) this.fillLevelRect(anchor, cursor);
  };

  private levelCellAt(event: PointerEvent): { x: number; y: number } | null {
    const target = event.target as HTMLElement | null;
    const cell = target?.closest<HTMLElement>(".gx-lv-cell");
    if (!cell) return null;
    return { x: Number(cell.dataset.x), y: Number(cell.dataset.y) };
  }

  /**
   * One cell, one `levels.patch`. Painting a singleton gate moves it, which changes a second
   * cell, so that case re-reads the whole grid; an ordinary tile only repaints its own cell
   * so dragging across a 64-wide level does not rebuild four thousand nodes per step.
   */
  private paintLevelCell(x: number, y: number): void {
    const level = this.levels.get(this.levelId);
    if (!level || level.tiles[y * level.width + x] === this.levelTile) return;
    const result = this.levels.patch(this.levelId, [{ x, y, tile: this.levelTile }]);
    if (!result.ok) {
      this.levelMessage(result.error ?? "Could not paint that cell", true);
      return;
    }
    if (LEVEL_SINGLETONS.has(this.levelTile)) {
      this.renderLevels();
    } else {
      const element = this.levelCells[y * level.width + x];
      if (element) {
        this.paintCellView(element, this.levelTile, this.levelGlyphs());
        element.title = `${x},${y} — ${this.levelTile}`;
      }
      this.updateLevelMeta();
    }
    this.syncLevelAscii();
    this.levelMessage(`Painted ${this.levelTile} at ${x},${y} · rev ${result.revision}`);
  }

  private fillLevelRect(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const rect = {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x) + 1,
      height: Math.abs(a.y - b.y) + 1,
    };
    const result = this.levels.fill(this.levelId, rect, this.levelTile);
    if (!result.ok) {
      this.levelMessage(result.error ?? "Fill failed", true);
      return;
    }
    this.renderLevels();
    this.syncLevelAscii();
    this.levelMessage(`Filled ${rect.width}×${rect.height} at ${rect.x},${rect.y} with ${this.levelTile} · rev ${result.revision}`);
  }

  private markLevelRect(a: { x: number; y: number }, b: { x: number; y: number }): void {
    this.clearLevelMarks();
    const level = this.levels.get(this.levelId);
    if (!level) return;
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y += 1) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x += 1) {
        const element = this.levelCells[y * level.width + x];
        if (!element) continue;
        element.classList.add("gx-lv-cell--marked");
        this.levelMarked.push(element);
      }
    }
  }

  private clearLevelMarks(): void {
    for (const element of this.levelMarked) element.classList.remove("gx-lv-cell--marked");
    this.levelMarked = [];
  }

  private selectLevel(id: string): void {
    // `open()` is a validated read on this host, so it is the honest way to confirm the id
    // exists before the workbench points itself at it.
    const result = this.levels.open(id);
    if (!result.ok) {
      this.levelMessage(result.error ?? `Unknown level: ${id}`, true);
      return;
    }
    this.levelId = id;
    this.renderLevels();
    this.exportLevelAscii();
  }

  private createLevel(): void {
    const id = this.levelUi.newId.value.trim() || this.uniqueLevelId("level");
    const result = this.levels.create({
      id,
      width: Number(this.levelUi.newWidth.value) || 0,
      height: Number(this.levelUi.newHeight.value) || 0,
    });
    if (!result.ok || !result.value) {
      this.levelMessage(result.error ?? "Could not create that level", true);
      return;
    }
    this.levelUi.newId.value = "";
    this.levelId = result.value.id;
    this.renderLevels();
    this.exportLevelAscii();
    this.levelMessage(`Created ${result.value.id} (${result.value.width}×${result.value.height})`);
  }

  /** Duplicate is export → import: the same round trip the ASCII panel offers, one click. */
  private duplicateLevel(): void {
    const source = this.levels.get(this.levelId);
    const exported = this.levels.exportAscii(this.levelId);
    if (!source || !exported.ok || !exported.value) {
      this.levelMessage(exported.error ?? "Nothing to duplicate", true);
      return;
    }
    const result = this.levels.importAscii({
      id: this.uniqueLevelId(`${source.id}-copy`),
      label: `${source.label} copy`,
      cellSize: source.cellSize,
      race: exported.value.race,
      rows: exported.value.rows,
    });
    if (!result.ok || !result.value) {
      this.levelMessage(result.error ?? "Duplicate failed", true);
      return;
    }
    this.levelId = result.value.id;
    this.renderLevels();
    this.exportLevelAscii();
    this.levelMessage(`Duplicated as ${result.value.id}`);
  }

  private deleteLevel(): void {
    const result = this.levels.remove(this.levelId);
    if (!result.ok) {
      this.levelMessage(result.error ?? "Could not delete that level", true);
      return;
    }
    this.levelId = "";
    this.renderLevels();
    this.exportLevelAscii();
    this.levelMessage(`Removed ${result.value}`);
  }

  private resizeLevel(): void {
    const width = Number(this.levelUi.resizeWidth.value) || 0;
    const height = Number(this.levelUi.resizeHeight.value) || 0;
    const result = this.levels.resize(this.levelId, width, height, "floor");
    if (!result.ok) {
      this.levelMessage(result.error ?? "Resize failed", true);
      this.renderLevels();
      return;
    }
    this.renderLevels();
    this.syncLevelAscii();
    this.levelMessage(`Resized to ${width}×${height} · rev ${result.revision}`);
  }

  private configureLevelRace(): void {
    const result = this.levels.configureRace(this.levelId, {
      laps: Number(this.levelUi.raceLaps.value),
      requireRings: this.levelUi.raceRequireRings.checked,
      requireHalfway: this.levelUi.raceRequireHalfway.checked,
    });
    if (!result.ok || !result.value) {
      this.levelMessage(result.error ?? "Could not save race rules", true);
      this.renderLevels();
      return;
    }
    this.renderLevels();
    this.syncLevelAscii();
    const { race } = result.value;
    this.levelMessage(`Race: ${race.laps} lap${race.laps === 1 ? "" : "s"} · rings ${race.requireRings ? "required" : "optional"} · halfway ${race.requireHalfway ? "required" : "optional"} · rev ${result.revision}`);
  }

  private undoLevel(): void {
    const result = this.levels.undo(this.levelId);
    if (!result.ok) {
      this.levelMessage(result.error ?? "Nothing to undo", true);
      return;
    }
    this.renderLevels();
    this.syncLevelAscii();
    this.levelMessage(`Undid the last edit · rev ${result.revision}`);
  }

  private exportLevelAscii(announce = true): void {
    const result = this.levels.exportAscii(this.levelId);
    if (!result.ok || !result.value) {
      this.levelUi.ascii.value = "";
      if (announce) this.levelMessage(result.error ?? "Nothing to export", true);
      return;
    }
    this.levelLegend = result.value.legend;
    this.levelUi.ascii.value = result.value.rows.join("\n");
    this.levelAsciiDirty = false;
    if (announce) this.levelMessage(`Exported ${result.value.id} — ${result.value.width}×${result.value.height}`);
  }

  /**
   * Keep the ASCII view honest after a grid edit. An untouched panel simply re-exports, so
   * it never shows a level that no longer exists; a hand-edited draft is left alone and the
   * Export button remains the way to discard it.
   */
  private syncLevelAscii(): void {
    if (this.levelAsciiDirty) return;
    this.exportLevelAscii(false);
  }

  /**
   * Import creates a *new* level (the library keys on id), so the round trip is
   * export → import → identical grid under a fresh id. Label and cellSize ride along from
   * the source level, which is why an export/import cycle loses nothing but the id.
   */
  private importLevelAscii(): void {
    const rows = this.levelUi.ascii.value.split(/\r?\n/).map((row) => row.trimEnd());
    while (rows.length && rows[rows.length - 1] === "") rows.pop();
    const source = this.levels.get(this.levelId);
    const id = this.levelUi.importId.value.trim() || this.uniqueLevelId(`${this.levelId || "level"}-import`);
    const result = this.levels.importAscii({
      id,
      label: source?.label,
      cellSize: source?.cellSize,
      race: source?.race,
      rows,
    });
    if (!result.ok || !result.value) {
      this.levelMessage(result.error ?? "Import failed", true);
      return;
    }
    this.levelUi.importId.value = "";
    this.levelId = result.value.id;
    this.renderLevels();
    this.levelMessage(`Imported ${result.value.id} — ${result.value.width}×${result.value.height} · rev ${result.revision}`);
  }

  private uniqueLevelId(base: string): string {
    const taken = new Set(this.levels.list().map((summary) => summary.id));
    if (!taken.has(base)) return base;
    for (let index = 2; index < 999; index += 1) {
      const candidate = `${base}-${index}`;
      if (!taken.has(candidate)) return candidate;
    }
    return `${base}-${Date.now()}`;
  }

  /** Failures surface here, in the workbench, rather than only in the console. */
  /**
   * Materialise the active level into the scene. Deliberately the same `api.levels.play(id)` an
   * agent calls — this button adds no privileged path, it just makes the existing one reachable.
   *
   * The workbench closes on success because the result IS the scene: a played level is ordinary
   * entities in the scene tree, not a separate play mode, so leaving a full-width panel over the
   * viewport would hide the only evidence that it worked.
   */
  private playLevel(): void {
    const result = this.levels.play(this.levelId);
    if (!result.ok) {
      this.levelMessage(result.error ?? "Could not play that level", true);
      return;
    }
    // The world was replaced, so the environment changed with it — same notification
    // `loadStarter` sends, which is what re-reads background/sky/fog on the host.
    this.deps.onEnvironmentChanged?.();
    this.select(null);
    // `force`, not `auto`: play replaces the entire world, including its environment, and the
    // Environment panel reads the sky only when it is rebuilt. An `auto` refresh may decline to
    // rebuild and leave the dropdown reading "No sky" over a viewport that is plainly showing
    // one — the inspector disagreeing with the world is the same class of bug as an agent's sky
    // never reaching the viewport, just pointing the other way.
    this.refresh("force");
    this.setLevelsOpen(false);
    // The play layer (arrow keys + HUD) is NOT mounted here. PlatformHost mounts it whenever a
    // world containing a player ball loads, so an agent calling levels.play() gets exactly the
    // same playable result as this button — the parity rule, applied to gameplay too.
  }

  private levelMessage(message: string, isError = false): void {
    this.levelUi.status.textContent = message;
    this.levelUi.status.classList.toggle("gx-lv-status--error", isError);
  }

  private textInput(placeholder: string): HTMLInputElement {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = placeholder;
    return input;
  }

  private subhead(text: string): HTMLElement {
    const element = document.createElement("span");
    element.className = "gx-ed-title";
    element.textContent = text;
    return element;
  }

  private tinyLabel(text: string): HTMLElement {
    const element = document.createElement("span");
    element.className = "gx-lv-tiny";
    element.textContent = text;
    return element;
  }

  private times(): HTMLElement {
    const element = document.createElement("span");
    element.className = "gx-lv-tiny";
    element.textContent = "×";
    return element;
  }

  private spacer(): HTMLElement {
    const element = document.createElement("span");
    element.className = "gx-lv-spacer";
    return element;
  }

  // ----------------------------------------------------------------- library

  /**
   * The curated vocabulary the API already exposes — prefabs, mesh assets, emitter presets
   * and textures — one tab at a time. Every chip is an ordinary API call, so a human
   * picking from the library produces the same revision an agent would.
   */
  private renderLibrary(): void {
    for (const [id, button] of this.libraryTabButtons) {
      const selected = id === this.libraryTab;
      button.classList.toggle("gx-ed-tab--on", selected);
      button.setAttribute("aria-selected", String(selected));
      if (selected) this.libraryChips.setAttribute("aria-labelledby", button.id);
    }
    const needle = this.libraryFilter.trim().toLowerCase();
    const chips = this.libraryChipsFor(this.libraryTab).filter((chip) => !needle || chip.textContent!.toLowerCase().includes(needle));
    if (!chips.length) {
      const empty = document.createElement("div");
      empty.className = "gx-ed-hint";
      empty.textContent = "Nothing in this tab matches that search.";
      this.libraryChips.replaceChildren(empty);
      return;
    }
    this.libraryChips.replaceChildren(...chips);
  }

  private libraryChipsFor(tab: LibraryTab): HTMLElement[] {
    if (tab === "prefabs") {
      return this.deps.api.prefabs().map((prefab) =>
        this.chip(prefab.label ?? prefab.id, () => {
          this.addCounter += 1;
          const result = this.deps.api.spawnPrefab(prefab.id as Parameters<GraphysXAgentWorldApi["spawnPrefab"]>[0], {
            idPrefix: `edit-${prefab.id}-${this.addCounter}`,
            position: [round(((this.addCounter % 4) - 1.5) * 4), 0, round((Math.floor(this.addCounter / 4) % 4 - 1.5) * 4)],
          });
          if (result.ok) this.refresh();
        }),
      );
    }
    if (tab === "models") {
      return this.deps.api.assets().map((asset) =>
        this.chip(asset.label ?? asset.id, () => {
          this.addCounter += 1;
          const id = `edit-model-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "model",
            asset: { id: asset.id } as never,
            transform: { position: [round(((this.addCounter % 4) - 1.5) * 3), 0, round((Math.floor(this.addCounter / 4) % 4 - 1.5) * 3)] },
          });
          if (result.ok) this.select(id);
        }),
      );
    }
    if (tab === "effects") {
      // Particle emitters are a first-class v2 entity type, so a human picks a preset here the
      // same way an agent calls api.spawn({ type: "emitter", emitter: { preset } }).
      const emitters = this.deps.api.emitters().map((emitter) =>
        this.chip(emitter.label, () => {
          this.addCounter += 1;
          const id = `edit-emitter-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "emitter",
            label: emitter.label,
            transform: { position: [0, 0, 0] },
            emitter: { preset: emitter.id },
            tags: ["effect", emitter.category],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${emitter.description}\n\nArchive: ${emitter.provenance.presetRecord} (emitter ${emitter.provenance.emitterIndex}) — ${emitter.provenance.textureFile}`),
      );
      // Sounds share the tab: an effect you hear. Same call an agent makes —
      // api.spawn({ type: "sound", sound: { source } }).
      const sounds = this.deps.api.sounds().map((sound) =>
        this.chip(`♪ ${sound.label}`, () => {
          this.addCounter += 1;
          const id = `edit-sound-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "sound",
            label: sound.label,
            transform: { position: [0, 2, 0] },
            sound: { source: sound.id },
            tags: ["effect", "sound"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${sound.description}\n\nSource: ${sound.source}\nSpawns a placed, looping sound source. Audio starts after the first click (browser policy).`),
      );
      return [...emitters, ...sounds];
    }
    if (tab === "terrain") {
      // Landform vocabulary: one chip per curated heightmap, plus water. Terrain spawns with
      // its static heightfield collider already attached, so a scene built here is one you
      // can stand on immediately rather than one that needs a floor added under it.
      const heightmaps = this.deps.api.heightmaps().map((heightmap) =>
        this.chip(heightmap.label, () => {
          this.addCounter += 1;
          const id = `edit-terrain-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "terrain",
            label: `${heightmap.label} Terrain`,
            terrain: { heightmap: heightmap.id, size: 120, segments: 96, heightScale: 7 },
            material: { color: "#6c7d55", roughness: 0.95, metalness: 0.02 },
            castShadow: false,
            tags: ["terrain"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, heightmap.provenance
          ? `${heightmap.description}\n\nArchive: ${heightmap.provenance.sourcePath} (${heightmap.provenance.nativeSize.join("×")} @ ${heightmap.provenance.bitsPerPixel}bpp)\nsha256 ${heightmap.provenance.sourceSha256.slice(0, 16)}…\nResampled to ${heightmap.samples}² — ${heightmap.provenance.note}`
          : `${heightmap.description}\n\nGenerated, not archive data.`),
      );
      const water = this.chip("Water (reflective)", () => {
        this.addCounter += 1;
        const id = `edit-water-${this.addCounter}`;
        const result = this.deps.api.spawn({
          id,
          type: "water",
          label: "Water",
          transform: { position: [0, 0.2, 0] },
          water: { size: 60, reflection: true, reflectionResolution: 256 },
          tags: ["water"],
        });
        if (result.ok) this.select(id);
        else this.refresh();
      }, "A reflecting water surface.\n\nCosts one extra scene pass per frame while visible. Turn `water.reflection` off in the inspector to fall back to a single lit plane with the same ripple normals.");
      return [...heightmaps, water];
    }
    if (tab === "life") {
      // Simulation vocabulary rather than props: a flock is a population that steers itself,
      // so the chip places one entity and the scene gains N members that behave. Same call an
      // agent makes — api.spawn({ type: "flock", flock: { preset } }).
      const flocks = this.deps.api.flocks().map((flock) =>
        this.chip(flock.label, () => {
          this.addCounter += 1;
          const id = `edit-flock-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "flock",
            label: flock.label,
            transform: { position: [0, flock.defaults.bounds === "box" ? 8 : 0, 0] },
            flock: { preset: flock.id },
            tags: ["life", "flock"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${flock.description}\n\n${flock.defaults.count} members, one instanced draw call.\nSource: ${flock.provenance.sourceRepo}/${flock.provenance.sourcePath}\n${flock.provenance.note}`),
      );
      // Crowds sit beside flocks because they are the same idea on the ground: a population
      // that steers itself, placed as one entity. Spawned at y=0 rather than in the air —
      // members walk a plot, they do not fly a volume.
      const crowds = this.deps.api.crowds().map((crowd) =>
        this.chip(crowd.label, () => {
          this.addCounter += 1;
          const id = `edit-crowd-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "crowd",
            label: crowd.label,
            transform: { position: [0, 0, 0] },
            crowd: { preset: crowd.id },
            tags: ["life", "crowd"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${crowd.description}\n\n${crowd.defaults.count} members (${crowd.defaults.pursuers} pursuing), two instanced draw calls.\nSource: ${crowd.provenance.sourceRepo}/${crowd.provenance.sourcePath}\n${crowd.provenance.note}`),
      );
      // Force fields live in the same tab because they are the other half of the same lesson:
      // a flock is a population that steers itself, a field is the thing that steers the rest.
      // The chip places one field entity; the scene's existing bodies, flocks and emitters
      // start responding to it. Same call an agent makes —
      // api.spawn({ type: "force-field", forceField: { preset } }).
      const fields = this.deps.api.forceFields().map((field) =>
        this.chip(field.label, () => {
          this.addCounter += 1;
          const id = `edit-force-field-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "force-field",
            label: field.label,
            transform: { position: [0, field.defaults.kind === "attractor" || field.defaults.kind === "vortex" ? 4 : 3, 0] },
            forceField: { preset: field.id },
            tags: ["life", "force-field"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${field.description}\n\nActs on other entities, not itself.\nSource: ${field.provenance.sourceRepo}/${field.provenance.sourcePath}\n${field.provenance.note}`),
      );
      // The recovered Math Game, as vocabulary rather than a legacy screen: one chip per
      // formula preset, spawning a `formula-field` entity whose A/B/C/M/X live in the document.
      const formulas = this.deps.api.formulas().map((formula) =>
        this.chip(formula.label, () => {
          this.addCounter += 1;
          const id = `edit-formula-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "formula-field",
            label: formula.label,
            transform: { position: [0, 0, 0] },
            formula: { preset: formula.id },
            tags: ["life", "formula"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${formula.description}

Archive: ${formula.provenance.sourcePath}
${formula.provenance.note}`),
      );
      // The recovered Living Forest, one chip per genome preset. Advancing `dna.generation`
      // in the inspector IS the evolution mechanism — same call an agent makes,
      // api.update(id, { dna: { generation: n + 1 } }).
      const dnaPresets = this.deps.api.dna().map((preset) =>
        this.chip(preset.label, () => {
          this.addCounter += 1;
          const id = `edit-dna-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "dna-tree",
            label: preset.label,
            transform: { position: [0, 0, 0] },
            dna: { preset: preset.id },
            tags: ["life", "dna"],
          });
          if (result.ok) this.select(id);
          else this.refresh();
        }, `${preset.description}

Archive: ${preset.provenance.sourcePath}
${preset.provenance.note}`),
      );
      return [...flocks, ...crowds, ...fields, ...formulas, ...dnaPresets];
    }
    if (tab === "media") return this.mediaLibraryCards();
    // Textures render as swatches, not text: a texture's name says almost nothing about
    // what it looks like, and the image IS the affordance.
    return this.deps.api.textures().map((texture) =>
      this.thumbCard({
        label: texture.label ?? texture.id,
        imageUrl: texture.url,
        title: `${texture.description}\n\nSource: ${texture.source}\nClick to apply to the current selection.`,
        onClick: () => {
          if (!this.selectedId) return;
          this.patchEntity(this.selectedId, {
            material: { texture: { id: texture.id as never, repeat: texture.defaultRepeat } },
          }, "force");
        },
      }),
    );
  }

  // ------------------------------------------------------------------- media

  /**
   * The Media tab: everything imported through the asset store, plus the way in. The
   * store is the same server that holds shared scenes, so "offline" here is the same
   * honest state the scene browser gates on — built-ins still work, imports need it.
   */
  private mediaLibraryCards(): HTMLElement[] {
    const media = this.deps.api.media;
    const status = media.status();
    const cards: HTMLElement[] = [];

    const bar = document.createElement("div");
    bar.className = "gx-md-bar";
    const note = document.createElement("span");
    note.className = "gx-ed-hint";
    note.textContent = status.online
      ? `${status.count} imported · datalake: ${status.datalake ?? "not configured"}`
      : "Asset store offline — run `npm run serve:scenes` to import media.";
    bar.append(
      this.chip("⤓ Import from Datalake…", () => this.setMediaDialogOpen(true), "Browse the datalake folders and import textures, models and sounds"),
      this.chip("↻ Refresh", () => {
        void media.refresh().then(() => this.renderLibrary());
      }, "Re-read the asset store manifest"),
      note,
    );
    cards.push(bar);

    for (const record of media.list()) {
      // Bakes produced during model conversion are plumbing the model references by URL,
      // not things a person places — showing six "airplane map" cards per import is noise.
      if (record.category === "model-texture") continue;
      cards.push(this.mediaCard(record));
    }
    if (!media.list().length && status.online) {
      const empty = document.createElement("div");
      empty.className = "gx-ed-hint";
      empty.textContent = "Nothing imported yet. Import from the datalake, or drop files onto the import dialog.";
      cards.push(empty);
    }
    return cards;
  }

  private mediaCard(record: AgentWorldMediaDescriptor): HTMLElement {
    const glyphs: Record<string, string> = { texture: "▦", model: "⬡", sound: "♪", file: "▤" };
    const applyTitle = {
      texture: "Click to apply to the current selection.",
      model: "Click to spawn as a model entity.",
      sound: "Click to place in the scene as a sound entity; ▶ previews.",
      file: "Stored file (referenced by other assets).",
    }[record.kind] ?? "";
    const card = this.thumbCard({
      label: record.label,
      imageUrl: record.kind === "texture" ? record.url : undefined,
      glyph: glyphs[record.kind] ?? "▤",
      title: `${record.label} — ${record.kind}\n${record.source}\n${formatBytes(record.bytes)}\n\n${applyTitle}`,
      onClick: () => {
        if (record.kind === "texture") {
          if (!this.selectedId) return;
          this.patchEntity(this.selectedId, {
            material: { texture: { id: record.id as never } },
          }, "force");
          return;
        }
        if (record.kind === "model" && record.format === "graphysx-mesh-json") {
          this.addCounter += 1;
          const id = `edit-model-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "model",
            label: record.label,
            asset: { id: record.id } as never,
            transform: { position: [round(((this.addCounter % 4) - 1.5) * 3), 0, round((Math.floor(this.addCounter / 4) % 4 - 1.5) * 3)] },
            tags: ["imported"],
          });
          if (result.ok) this.select(id);
          return;
        }
        if (record.kind === "sound") {
          // Placing, not previewing: the card's primary action makes scene content, the
          // same convention as textures (apply) and models (spawn). ▶ below previews.
          this.addCounter += 1;
          const id = `edit-sound-${this.addCounter}`;
          const result = this.deps.api.spawn({
            id,
            type: "sound",
            label: record.label,
            transform: { position: [0, 2, 0] },
            sound: { source: record.id },
            tags: ["effect", "sound", "imported"],
          });
          if (result.ok) this.select(id);
        }
      },
    });
    if (record.kind === "sound") {
      const preview = document.createElement("span");
      preview.className = "gx-ed-x gx-md-terrain";
      preview.textContent = "▶";
      preview.title = `Preview ${record.label}`;
      preview.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        this.toggleMediaPreview(record.url);
      });
      card.append(preview);
    }
    // Removal stays on the card rather than in a mode: one ×, with the API doing the work.
    const remove = document.createElement("span");
    remove.className = "gx-ed-x gx-md-x";
    remove.textContent = "×";
    remove.title = `Remove ${record.id} from the library`;
    remove.addEventListener("click", (clickEvent) => {
      clickEvent.stopPropagation();
      void this.deps.api.media.remove(record.id).then(() => this.renderLibrary());
    });
    card.append(remove);
    if (record.kind === "texture") {
      // Any imported image doubles as a landform: decode to a heights grid and spawn a
      // terrain entity with the array INLINE — same `terrain.heights` an agent would send,
      // so the landform travels with the document instead of referencing the store.
      const terrain = document.createElement("span");
      terrain.className = "gx-ed-x gx-md-terrain";
      terrain.textContent = "⛰";
      terrain.title = `Spawn terrain using ${record.label} as a heightmap`;
      terrain.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        void this.spawnTerrainFromMedia(record);
      });
      card.append(terrain);
    }
    return card;
  }

  private async spawnTerrainFromMedia(record: AgentWorldMediaDescriptor): Promise<void> {
    const decoded = await this.deps.api.media.terrainHeights(record.id);
    if (!decoded.ok || !decoded.value) return;
    this.addCounter += 1;
    const id = `edit-terrain-${this.addCounter}`;
    const result = this.deps.api.spawn({
      id,
      type: "terrain",
      label: `${record.label} Terrain`,
      terrain: { heights: decoded.value.heights, size: 120, segments: 96, heightScale: 7 },
      material: { color: "#6c7d55", roughness: 0.95, metalness: 0.02 },
      castShadow: false,
      tags: ["terrain", "imported"],
    });
    if (result.ok) this.select(id);
    else this.refresh("force");
  }

  private toggleMediaPreview(url: string): void {
    if (this.mediaAudio && !this.mediaAudio.paused && this.mediaAudio.src === url) {
      this.stopMediaPreview();
      return;
    }
    this.stopMediaPreview();
    this.mediaAudio = new Audio(url);
    void this.mediaAudio.play().catch(() => undefined);
  }

  private stopMediaPreview(): void {
    this.mediaAudio?.pause();
    this.mediaAudio = null;
  }

  /** A library card with a visual: image thumb when there is one, a glyph otherwise. */
  private thumbCard(options: {
    label: string;
    imageUrl?: string;
    glyph?: string;
    title?: string;
    onClick: () => void;
  }): HTMLElement {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "gx-ed-thumb";
    if (options.title) card.title = options.title;
    if (options.imageUrl) {
      const image = document.createElement("img");
      image.src = options.imageUrl;
      image.loading = "lazy";
      image.alt = "";
      card.append(image);
    } else {
      const glyph = document.createElement("span");
      glyph.className = "gx-ed-thumb-glyph";
      glyph.textContent = options.glyph ?? "▤";
      card.append(glyph);
    }
    const label = document.createElement("span");
    label.className = "gx-ed-thumb-label";
    label.textContent = options.label;
    card.append(label);
    card.addEventListener("click", options.onClick);
    return card;
  }

  // ----------------------------------------------------- media import dialog

  /**
   * The datalake browser: folders on the left, a selectable file grid on the right,
   * import at the bottom. Selection is multi — the point of a 700-file Stockroom is
   * importing a dozen textures in one pass, not twelve dialog round trips. Dropping
   * local files anywhere on the dialog uploads them, covering media that is not in
   * the datalake at all.
   */
  private buildMediaDialog(): HTMLElement {
    const panel = document.createElement("div");
    panel.className = "gx-ed-workbench gx-md-dialog";

    const head = document.createElement("div");
    head.className = "gx-ed-head";
    const title = document.createElement("span");
    title.className = "gx-ed-title";
    title.textContent = "Import media";
    const crumb = document.createElement("span");
    crumb.className = "gx-lv-meta";
    this.mediaCrumb = crumb;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "gx-ed-collapse";
    close.textContent = "✕ Close";
    close.addEventListener("click", () => this.setMediaDialogOpen(false));
    head.append(title, crumb, close);

    const folders = document.createElement("div");
    folders.className = "gx-md-folders";
    this.mediaFolders = folders;

    const files = document.createElement("div");
    files.className = "gx-md-files";
    this.mediaFiles = files;

    const body = document.createElement("div");
    body.className = "gx-lv-body";
    const side = document.createElement("div");
    side.className = "gx-lv-side";
    side.append(this.subhead("Folders"), folders);
    const main = document.createElement("div");
    main.className = "gx-lv-main";
    main.append(this.subhead("Files"), files);
    body.append(side, main);

    const importButton = document.createElement("button");
    importButton.type = "button";
    importButton.className = "gx-lv-play";
    importButton.textContent = "⤓ Import selected";
    importButton.addEventListener("click", () => void this.runMediaImport());
    this.mediaImportButton = importButton;

    const status = document.createElement("div");
    status.className = "gx-lv-status";
    this.mediaStatus = status;

    // Bulk selection: a 141-file Stockroom folder should be one click, not 141.
    const selectAll = document.createElement("button");
    selectAll.type = "button";
    selectAll.className = "gx-ed-chip";
    selectAll.textContent = "Select all";
    selectAll.title = "Toggle every importable file in this folder";
    selectAll.addEventListener("click", () => {
      const usable = (this.mediaListing?.files ?? []).filter((file) => file.usable);
      const allSelected = usable.length > 0 && usable.every((file) => this.mediaSelection.has(file.path));
      this.mediaSelection.clear();
      if (!allSelected) for (const file of usable) this.mediaSelection.add(file.path);
      this.renderMediaDialog();
    });

    const foot = document.createElement("div");
    foot.className = "gx-md-foot";
    const hint = document.createElement("span");
    hint.className = "gx-ed-hint";
    hint.textContent = "Click files to select. Textures and sounds copy as-is; OBJ/GLTF/GLB/FBX/STL/3DS and DDS convert in the browser. You can also drop files here to upload them.";
    foot.append(hint, selectAll, importButton);

    panel.append(head, body, foot, status);

    // Drag-drop upload: local files that never lived in the datalake.
    panel.addEventListener("dragover", (dragEvent) => {
      dragEvent.preventDefault();
    });
    panel.addEventListener("drop", (dropEvent) => {
      dropEvent.preventDefault();
      const files = [...(dropEvent.dataTransfer?.files ?? [])];
      if (files.length) void this.uploadDroppedFiles(files);
    });
    return panel;
  }

  private setMediaDialogOpen(open: boolean): void {
    this.mediaDialogOpen = open;
    this.mediaDialog.classList.toggle("gx-ed-workbench--open", open);
    if (!open) return;
    this.mediaSelection.clear();
    void this.loadMediaListing(this.mediaPath);
  }

  private async loadMediaListing(path: string): Promise<void> {
    this.mediaStatusLine("Reading the datalake…");
    const result = await this.deps.api.media.browse(path);
    if (!result.ok || !result.value) {
      this.mediaStatusLine(result.error ?? "The datalake did not answer.", true);
      this.mediaFolders.replaceChildren();
      this.mediaFiles.replaceChildren();
      return;
    }
    this.mediaPath = result.value.path;
    this.mediaListing = result.value;
    this.renderMediaDialog();
    this.mediaStatusLine(`${result.value.files.length} files · ${result.value.folders.length} folders`);
  }

  private renderMediaDialog(): void {
    const listing = this.mediaListing;
    if (!listing) return;
    this.mediaCrumb.textContent = `${listing.root}/${listing.path}`.replace(/\/+$/, "");

    const rows: HTMLElement[] = [];
    if (listing.path) {
      const parent = listing.path.includes("/") ? listing.path.slice(0, listing.path.lastIndexOf("/")) : "";
      rows.push(this.mediaFolderRow("⬆ up", parent));
    }
    for (const folder of listing.folders) rows.push(this.mediaFolderRow(`▸ ${folder.name}`, folder.path));
    this.mediaFolders.replaceChildren(...rows);

    this.mediaFiles.replaceChildren(...listing.files.map((file) => this.mediaFileCard(file)));
    this.syncMediaImportButton();
  }

  private mediaFolderRow(label: string, path: string): HTMLElement {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "gx-lv-row";
    const name = document.createElement("span");
    name.className = "gx-lv-row-id";
    name.textContent = label;
    row.append(name);
    row.addEventListener("click", () => void this.loadMediaListing(path));
    return row;
  }

  private mediaFileCard(file: AgentMediaFileEntry): HTMLElement {
    const isImage = file.kind === "texture";
    const storeUrl = this.deps.api.media.status().storeUrl;
    const card = this.thumbCard({
      label: file.name,
      imageUrl: isImage && storeUrl ? `${storeUrl}/datalake/file?path=${encodeURIComponent(file.path)}` : undefined,
      glyph: file.kind === "model" ? "⬡" : file.kind === "sound" ? "♪" : "▤",
      title: `${file.path}\n${formatBytes(file.bytes)} · ${file.kind}${file.convertible ? " (converts in-browser)" : ""}${file.usable ? "" : `\nNot directly usable — ${file.extension} needs offline conversion.`}`,
      onClick: () => {
        if (!file.usable) return;
        if (this.mediaSelection.has(file.path)) this.mediaSelection.delete(file.path);
        else this.mediaSelection.add(file.path);
        card.classList.toggle("gx-ed-thumb--on", this.mediaSelection.has(file.path));
        this.syncMediaImportButton();
      },
    });
    if (!file.usable) card.classList.add("gx-ed-thumb--disabled");
    if (this.mediaSelection.has(file.path)) card.classList.add("gx-ed-thumb--on");
    return card;
  }

  private syncMediaImportButton(): void {
    const count = this.mediaSelection.size;
    this.mediaImportButton.textContent = count ? `⤓ Import ${count} file${count === 1 ? "" : "s"}` : "⤓ Import selected";
    this.mediaImportButton.disabled = count === 0 || this.mediaBusy;
  }

  /** Sequential on purpose: model conversion is heavy, and progress should read truthfully. */
  private async runMediaImport(): Promise<void> {
    if (this.mediaBusy || !this.mediaSelection.size) return;
    this.mediaBusy = true;
    this.syncMediaImportButton();
    const paths = [...this.mediaSelection];
    const failures: string[] = [];
    for (let index = 0; index < paths.length; index += 1) {
      const path = paths[index]!;
      this.mediaStatusLine(`Importing ${index + 1}/${paths.length}: ${path}…`);
      const result = await this.deps.api.media.import(path);
      if (!result.ok) failures.push(`${path}: ${result.error ?? "failed"}`);
      else this.mediaSelection.delete(path);
    }
    this.mediaBusy = false;
    this.renderMediaDialog();
    this.renderLibrary();
    this.mediaStatusLine(
      failures.length
        ? `Imported ${paths.length - failures.length}/${paths.length} — ${failures.join(" · ")}`
        : `Imported ${paths.length} file${paths.length === 1 ? "" : "s"} — they are in the Media tab (textures also in Textures, models in Models).`,
      failures.length > 0,
    );
  }

  private async uploadDroppedFiles(files: File[]): Promise<void> {
    const media = this.deps.api.media;
    const failures: string[] = [];
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index]!;
      this.mediaStatusLine(`Uploading ${index + 1}/${files.length}: ${file.name}…`);
      const result = await media.register({
        fileName: file.name,
        kind: /\.(png|jpe?g|gif|bmp|webp|dds)$/i.test(file.name) ? "texture"
          : /\.(wav|mp3|ogg|mid|flac)$/i.test(file.name) ? "sound"
          : /\.json$/i.test(file.name) ? "model" : "file",
        source: `Upload/${file.name}`,
        data: file,
      });
      if (!result.ok) failures.push(`${file.name}: ${result.error ?? "failed"}`);
    }
    this.renderLibrary();
    this.mediaStatusLine(
      failures.length ? `Uploaded ${files.length - failures.length}/${files.length} — ${failures.join(" · ")}` : `Uploaded ${files.length} file${files.length === 1 ? "" : "s"}.`,
      failures.length > 0,
    );
  }

  private mediaStatusLine(message: string, isError = false): void {
    this.mediaStatus.textContent = message;
    this.mediaStatus.classList.toggle("gx-lv-status--error", isError);
  }

  private chip(label: string, onClick: () => void, title?: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gx-ed-chip";
    button.textContent = label;
    if (title) button.title = title;
    button.addEventListener("click", onClick);
    return button;
  }

  private toolButton(label: string, onClick: () => void, title?: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    if (title) button.title = title;
    button.addEventListener("click", onClick);
    return button;
  }

  private group(children: HTMLElement[]): HTMLElement {
    const group = document.createElement("div");
    group.className = "gx-ed-group";
    group.append(...children);
    return group;
  }

  dispose(): void {
    this.disposed = true;
    this.flushDraft();
    this.closeSaveDialog?.();
    this.diagnostics.dispose();
    this.scene3dDialog?.close();
    this.simpleStudio.dispose();
    const dom = this.deps.renderer.domElement;
    dom.removeEventListener("pointerdown", this.onPointerDown);
    dom.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("pagehide", this.flushDraft);
    window.removeEventListener("pointerup", this.onLevelPointerUp);
    this.unsubscribeEvents();
    if (this.draftTimer !== null) window.clearTimeout(this.draftTimer);
    if (this.toolbarNoticeTimer !== null) window.clearTimeout(this.toolbarNoticeTimer);
    this.stopMediaPreview();
    this.helpOverlay?.remove();
    this.helpOverlay = null;
    this.commandOverlay?.remove();
    this.commandOverlay = null;
    this.gizmo.detach();
    this.gizmo.dispose();
    for (const root of this.roots) root.remove();
    delete document.documentElement.dataset.gxEditor;
    delete document.documentElement.dataset.gxStudio;
  }
}

/** "476.3 KB" out of 476279 — for media tooltips and the import dialog. */
function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "?";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const readVector = (row: { inputs: HTMLInputElement[] }): [number, number, number] => {
  const [x, y, z] = row.inputs.map((input) => round(Number(input.value) || 0));
  return [x ?? 0, y ?? 0, z ?? 0];
};

/**
 * One visual system for the whole editor: every colour, radius and gap comes from a custom
 * property, so the rails, drawer and toolbar cannot drift apart.
 */
const EDITOR_CSS = `
.gx-ed-toolbar,.gx-ed-panel,.gx-ed-workbench,.gx-ed-mobile-nav{
  --gx-panel:rgba(8,20,28,.88);
  --gx-raise:rgba(16,38,49,.9);
  --gx-border:#1b3b49;
  --gx-border-soft:#153040;
  /* Accent comes from the product theme (platform-theme.ts): --gx-accent, --gx-accent-deep,
     --gx-accent-fill and the alpha washes cascade from :root. The editor used to pin its own
     cyan pair here, which is exactly the palette fork the one-theme layer exists to end. */
  --gx-text:#dbeff5;
  --gx-muted:#7fb0c0;
  --gx-field:#0b222c;
  --gx-radius:8px;
  --gx-radius-sm:6px;
  --gx-s1:4px; --gx-s2:6px; --gx-s3:8px; --gx-s4:12px; --gx-s5:16px;
  position:fixed;z-index:20;box-sizing:border-box;
  font:12px/1.45 var(--gx-font);color:var(--gx-text);
  background:var(--gx-panel);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
  border:1px solid var(--gx-border);border-radius:var(--gx-radius);
  box-shadow:0 10px 34px rgba(0,10,16,.42);
}
.gx-ed-toolbar *,.gx-ed-panel *,.gx-ed-workbench *,.gx-ed-mobile-nav *{box-sizing:border-box}

/* ---- top bar ---- */
.gx-ed-toolbar{top:var(--gx-s4);left:var(--gx-s4);right:var(--gx-s4);display:flex;flex-wrap:nowrap;align-items:center;gap:var(--gx-s3);padding:var(--gx-s2) var(--gx-s3);overflow-x:auto;overflow-y:hidden;user-select:none}
.gx-ed-toolbar{scrollbar-width:thin;scrollbar-color:var(--gx-accent-deep) transparent}
.gx-ed-toolbar::-webkit-scrollbar{height:4px}.gx-ed-toolbar::-webkit-scrollbar-thumb{border-radius:99px;background:var(--gx-accent-deep)}
.gx-ed-group{display:flex;align-items:center;gap:var(--gx-s1)}
.gx-ed-group+.gx-ed-group{padding-left:var(--gx-s3);border-left:1px solid var(--gx-border-soft)}
.gx-ed-toolbar button,.gx-ed-toolbar select{background:var(--gx-field);color:var(--gx-text);border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:5px 10px;cursor:pointer;font:inherit;line-height:1.2}
.gx-ed-toolbar button:hover,.gx-ed-toolbar select:hover{background:var(--gx-raise);border-color:var(--gx-accent-deep)}
.gx-ed-toolbar button.gx-ed-on{background:var(--gx-accent-fill);border-color:var(--gx-accent);color:#fff}
.gx-ed-exit{background:var(--gx-raise);border-color:var(--gx-accent-deep)}

/* ---- compact-screen surface switcher ---- */
.gx-ed-mobile-nav{display:none}
.gx-ed-mobile-nav button{flex:1;min-width:0;padding:9px 5px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--gx-muted);cursor:pointer;font:600 10px/1 var(--gx-font);letter-spacing:.035em}
.gx-ed-mobile-nav button:hover{color:var(--gx-text);background:var(--gx-raise)}
.gx-ed-mobile-nav button:focus-visible{outline:none;border-color:var(--gx-accent);box-shadow:0 0 0 2px var(--gx-accent-ring)}
.gx-ed-mobile-nav button[aria-pressed="true"]{color:#fff;background:var(--gx-accent-fill);border-color:var(--gx-accent)}

/* ---- rails ---- */
.gx-ed-panel{display:flex;flex-direction:column;gap:var(--gx-s3);padding:var(--gx-s3)}
.gx-ed-panel--left{top:60px;left:var(--gx-s4);bottom:var(--gx-s4);width:236px}
.gx-ed-panel--right{top:60px;right:var(--gx-s4);bottom:var(--gx-s4);width:296px;overflow-y:auto}
.gx-ed-panel--drawer{left:264px;right:324px;bottom:var(--gx-s4);max-height:224px;gap:var(--gx-s2)}
.gx-ed-panel--drawer.gx-ed-panel--collapsed{max-height:none}
.gx-ed-panel--collapsed .gx-ed-grid--drawer{display:none}

.gx-ed-head{display:flex;align-items:center;gap:var(--gx-s3);flex:none}
.gx-ed-head--drawer{flex-wrap:nowrap}
.gx-ed-title{font:600 10px/1.4 var(--gx-font);letter-spacing:.14em;text-transform:uppercase;color:var(--gx-muted);flex:none}
.gx-ed-count{margin-left:auto;font:600 10px/1 var(--gx-font);color:var(--gx-accent);background:var(--gx-accent-soft);border:1px solid var(--gx-border);border-radius:99px;padding:3px 8px}
.gx-ed-readout{font-size:11px;color:var(--gx-muted);word-break:break-all;flex:none}

/* ---- inputs (one look, everywhere) ---- */
.gx-ed-panel input,.gx-ed-panel select,.gx-ed-workbench input,.gx-ed-workbench textarea{background:var(--gx-field);color:var(--gx-text);border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:4px 6px;font:11px/1.3 var(--gx-font);min-width:0}
.gx-ed-panel input:hover,.gx-ed-panel select:hover,.gx-ed-workbench input:hover,.gx-ed-workbench textarea:hover{border-color:var(--gx-accent-deep)}
.gx-ed-panel input:focus,.gx-ed-panel select:focus,.gx-ed-panel button:focus-visible,
.gx-ed-workbench input:focus,.gx-ed-workbench textarea:focus,.gx-ed-workbench button:focus-visible{outline:none;border-color:var(--gx-accent);box-shadow:0 0 0 2px var(--gx-accent-ring)}
.gx-ed-panel input[type=color]{padding:1px;width:44px;height:22px;cursor:pointer;flex:none}
/* Spinners steal a third of a narrow numeric field and clip the value. */
.gx-ed-panel input[type=number],.gx-ed-workbench input[type=number]{-moz-appearance:textfield;text-align:right}
.gx-ed-panel input[type=number]::-webkit-outer-spin-button,
.gx-ed-panel input[type=number]::-webkit-inner-spin-button,
.gx-ed-workbench input[type=number]::-webkit-outer-spin-button,
.gx-ed-workbench input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.gx-ed-panel input[type=range]{accent-color:var(--gx-accent);padding:0;border:none;background:none;width:100%;cursor:pointer}
.gx-ed-filter{width:100%;flex:none;padding:5px 8px}
.gx-ed-filter--inline{width:auto;flex:1 1 120px;min-width:90px}

/* ---- scene tree ---- */
.gx-ed-list{overflow-y:auto;display:flex;flex-direction:column;gap:2px;flex:1 1 auto;min-height:0;padding-right:2px}
.gx-ed-row{display:flex;align-items:center;gap:var(--gx-s2);text-align:left;width:100%;background:transparent;color:#c6e2ea;border:1px solid transparent;border-radius:var(--gx-radius-sm);padding:4px 6px;cursor:pointer;font:11px/1.3 var(--gx-font)}
.gx-ed-row:hover{background:var(--gx-raise);border-color:var(--gx-border)}
.gx-ed-row--active{background:var(--gx-accent-fill);border-color:var(--gx-accent);color:#fff;font-weight:600}
.gx-ed-glyph{flex:none;width:13px;text-align:center;color:var(--gx-accent);font-size:11px}
.gx-ed-row--active .gx-ed-glyph{color:#fff}
.gx-ed-row-id{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-ed-row-type{flex:none;font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--gx-muted);opacity:.9}
.gx-ed-row--active .gx-ed-row-type{color:#cdeef7}

/* ---- inspector ---- */
.gx-ed-inspector{display:flex;flex-direction:column;gap:5px}
.gx-ed-ident{display:flex;align-items:center;gap:var(--gx-s2);justify-content:space-between;background:var(--gx-raise);border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:5px var(--gx-s3)}
.gx-ed-ident-id{font:600 12px/1.3 var(--gx-font);color:#eaf9ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-ed-badge{flex:none;font:600 9.5px/1 var(--gx-font);letter-spacing:.07em;text-transform:uppercase;color:var(--gx-accent);border:1px solid var(--gx-border);background:var(--gx-accent-soft);border-radius:99px;padding:4px 7px}
.gx-ed-section{border:1px solid var(--gx-border-soft);border-radius:var(--gx-radius-sm);background:rgba(4,14,20,.4)}
.gx-ed-section>summary{list-style:none;cursor:pointer;padding:5px var(--gx-s3);display:flex;align-items:center;gap:var(--gx-s2)}
.gx-ed-section>summary::-webkit-details-marker{display:none}
.gx-ed-section>summary::after{content:"▾";margin-left:auto;font-size:9px;color:var(--gx-muted)}
.gx-ed-section:not([open])>summary::after{content:"▸"}
.gx-ed-section>summary:hover{color:var(--gx-accent)}
.gx-ed-body{display:flex;flex-direction:column;gap:5px;padding:0 var(--gx-s3) var(--gx-s3)}
.gx-ed-field{display:flex;align-items:center;gap:var(--gx-s2)}
.gx-ed-label{flex:0 0 58px;font-size:10.5px;color:var(--gx-muted)}
.gx-ed-field>:not(.gx-ed-label){flex:1 1 auto;min-width:0}
.gx-ed-post{display:flex;flex-direction:column;gap:6px;padding:6px;background:linear-gradient(135deg,rgba(35,225,183,.07),rgba(58,146,220,.04));border:1px solid var(--gx-border-soft);border-radius:var(--gx-radius-sm)}
.gx-ed-post-head{display:flex;align-items:center;gap:6px}
.gx-ed-post-head>select{margin-left:auto;width:92px;padding:3px 5px}
.gx-ed-post-toggle{display:flex;align-items:center;gap:5px;cursor:pointer;font-size:10.5px;color:#c6e2ea;white-space:nowrap}
.gx-ed-post-toggle>input{margin:0;accent-color:var(--gx-accent)}
.gx-ed-post-state{font:600 9px/1 var(--gx-font);letter-spacing:.06em;text-transform:uppercase;color:var(--gx-muted);background:var(--gx-field);border:1px solid var(--gx-border);border-radius:99px;padding:3px 5px}
.gx-ed-post-state--on{color:var(--gx-accent);background:var(--gx-accent-soft);border-color:var(--gx-accent-deep)}
.gx-ed-post-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;transition:opacity .15s ease}
.gx-ed-post-grid--disabled{opacity:.42}
.gx-ed-post-control{display:flex;flex-direction:column;gap:2px;min-width:0}
.gx-ed-post-control>span{font:600 8.5px/1.2 var(--gx-font);letter-spacing:.06em;text-transform:uppercase;color:var(--gx-muted)}
.gx-ed-post-control>input{width:100%;padding:3px 4px}
.gx-ed-post>.gx-ed-hint{line-height:1.3}
.gx-ed-ibl-head{display:flex;align-items:center;gap:6px;font-size:10.5px;color:#c6e2ea}
.gx-ed-ibl-head>.gx-ed-post-state{margin-left:auto;text-transform:capitalize}
.gx-ed-ibl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;transition:opacity .15s ease}
.gx-ed-ibl-grid select{width:100%;padding:3px 4px}
.gx-ed-ibl-detail{display:flex;flex-direction:column;gap:3px;padding:5px 6px;border-left:2px solid rgba(35,225,183,.45);background:rgba(3,12,18,.28);font-size:9.5px;line-height:1.35;color:#8eb5c0;overflow-wrap:anywhere}
.gx-ed-ibl-detail[hidden]{display:none}
.gx-ed-ibl[hidden],.gx-ed-field:has(>.gx-ed-ibl[hidden]){display:none}
.gx-ed-ibl-detail>a{color:#68d8c3;text-decoration:none}
.gx-ed-ibl-detail>a:hover,.gx-ed-ibl-detail>a:focus{text-decoration:underline}
.gx-ed-vec{display:grid;grid-template-columns:repeat(3,1fr);gap:3px}
.gx-ed-axis{display:flex;align-items:center;gap:2px;min-width:0}
.gx-ed-axis>span{flex:none;font:600 9px/1 var(--gx-font);text-transform:uppercase;color:var(--gx-muted)}
.gx-ed-axis>input{width:100%;padding:4px 4px}
.gx-ed-slider{display:flex;align-items:center;gap:var(--gx-s2)}
.gx-ed-value{flex:none;font:11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gx-muted);min-width:34px;text-align:right}
.gx-ed-inline{display:flex;align-items:center;gap:var(--gx-s2);justify-content:flex-end}
.gx-ed-material-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
.gx-ed-material-head>.gx-ed-hint{min-width:0}
.gx-ed-material-slot{border:1px solid var(--gx-border-soft);border-radius:6px;background:rgba(10,28,36,.55);min-width:0;max-width:100%;overflow:hidden}
.gx-ed-material-slot>summary{list-style:none;display:flex;align-items:center;gap:6px;cursor:pointer;padding:6px}
.gx-ed-material-slot>summary::-webkit-details-marker{display:none}
.gx-ed-material-slot>summary::before{content:"▸";flex:none;color:var(--gx-muted);font-size:9px}
.gx-ed-material-slot[open]>summary::before{content:"▾"}
.gx-ed-material-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 10.5px/1.25 var(--gx-font);color:#d7eef5}
.gx-ed-material-status{flex:none;font:600 8px/1 var(--gx-font);letter-spacing:.05em;text-transform:uppercase;color:var(--gx-muted);border:1px solid var(--gx-border);border-radius:99px;padding:3px 5px}
.gx-ed-material-status--on{color:var(--gx-accent);border-color:var(--gx-accent-deep);background:var(--gx-accent-soft)}
.gx-ed-material-slot-body{display:flex;flex-direction:column;gap:5px;padding:0 6px 7px;min-width:0}
.gx-ed-material-meta{font:9.5px/1.35 var(--gx-font);color:#7196a1;overflow-wrap:anywhere}
.gx-ed-material-id{display:block;max-width:100%;font:8.5px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;color:#557986;white-space:normal;overflow-wrap:anywhere}
.gx-ed-material-presets{display:flex;flex-wrap:wrap;gap:4px;min-width:0}
.gx-ed-material-presets>.gx-ed-chip{flex:1 1 92px;min-width:0;white-space:normal}
.gx-ed-material-actions{display:flex;justify-content:flex-end;min-width:0}
.gx-ed-chip:disabled{opacity:.4;cursor:not-allowed}
.gx-ed-attached{display:flex;align-items:center;gap:var(--gx-s2);background:var(--gx-field);border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:3px 4px 3px 8px;font-size:11px}
.gx-ed-attached>span{flex:1 1 auto}
.gx-ed-x{flex:none;background:transparent;border:1px solid transparent;border-radius:4px;color:var(--gx-muted);cursor:pointer;font:14px/1 var(--gx-font);padding:1px 6px}
.gx-ed-x:hover{background:#5c2230;border-color:#8d3346;color:#ffd9e0}
.gx-ed-blank{display:flex;flex-direction:column;align-items:center;gap:var(--gx-s2);text-align:center;padding:var(--gx-s5) var(--gx-s3);color:var(--gx-muted);border:1px dashed var(--gx-border);border-radius:var(--gx-radius-sm)}
.gx-ed-blank-glyph{font-size:22px;color:var(--gx-accent);opacity:.55}
.gx-ed-hint{font-size:10.5px;line-height:1.5;color:#5f8b98}
.gx-ed-empty{font-size:11px;color:#5f8b98;font-style:italic;padding:var(--gx-s2)}

/* ---- library drawer ---- */
.gx-ed-tabs{display:flex;gap:2px;background:rgba(4,14,20,.5);border:1px solid var(--gx-border-soft);border-radius:var(--gx-radius-sm);padding:2px}
.gx-ed-tab{background:transparent;border:none;border-radius:5px;color:var(--gx-muted);cursor:pointer;font:600 10.5px/1 var(--gx-font);letter-spacing:.03em;padding:5px 11px}
.gx-ed-tab:hover{color:var(--gx-text);background:var(--gx-raise)}
.gx-ed-tab--on{background:var(--gx-accent-fill);color:#fff}
.gx-ed-collapse{margin-left:auto;flex:none;background:var(--gx-field);border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);color:var(--gx-muted);cursor:pointer;font:10px/1 var(--gx-font);padding:6px 9px}
/* Play is the workbench's primary action, so it reads as one. It carries the auto margin and the
   close button then sits directly beside it, rather than the two splitting the free space. */
.gx-lv-play{margin-left:auto;flex:none;border-radius:var(--gx-radius-sm);cursor:pointer;font:10px/1 var(--gx-font);padding:6px 11px;color:#0c1f1a;background:linear-gradient(180deg,#5fe0b4,#2fae86);border:1px solid #6ff0c4;font-weight:700}
.gx-lv-play:hover{background:linear-gradient(180deg,#72e9c1,#38bd93)}
.gx-lv-play + .gx-ed-collapse{margin-left:6px}
.gx-ed-collapse:hover{color:var(--gx-text);border-color:var(--gx-accent-deep)}
.gx-ed-grid{display:flex;flex-wrap:wrap;gap:var(--gx-s1)}
.gx-ed-grid--drawer{overflow-y:auto;align-content:flex-start;flex:1 1 auto;min-height:0;padding-right:2px}
.gx-ed-chip{background:var(--gx-field);color:#c6e2ea;border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:5px 9px;cursor:pointer;font:10.5px/1.2 var(--gx-font)}
.gx-ed-chip:hover{background:var(--gx-raise);border-color:var(--gx-accent);color:#fff}
.gx-ed-chip:focus-visible{outline:none;border-color:var(--gx-accent);box-shadow:0 0 0 2px var(--gx-accent-ring)}
.gx-ed-chip--on{background:var(--gx-accent-fill);border-color:var(--gx-accent);color:#fff}

/* ---- levels workbench ---- */
/* An overlay, not a fourth rail: it fills the working area under the toolbar and closes
   with one click, so the 3D viewport is never permanently squeezed. */
.gx-ed-workbench{display:none;flex-direction:column;gap:var(--gx-s3);padding:var(--gx-s3);top:60px;left:var(--gx-s4);right:var(--gx-s4);bottom:var(--gx-s4);z-index:24}
.gx-ed-workbench--open{display:flex}
.gx-lv-meta{font:11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gx-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-lv-body{display:flex;gap:var(--gx-s3);flex:1 1 auto;min-height:0}
.gx-lv-side{flex:0 0 190px;display:flex;flex-direction:column;gap:var(--gx-s2);min-height:0}
.gx-lv-main{flex:1 1 auto;display:flex;flex-direction:column;gap:var(--gx-s2);min-width:0;min-height:0}
.gx-lv-ascii{flex:0 0 232px;display:flex;flex-direction:column;gap:var(--gx-s2);min-height:0}

.gx-lv-list{flex:1 1 auto;min-height:60px;overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding-right:2px}
.gx-lv-row{display:flex;align-items:center;gap:var(--gx-s2);text-align:left;width:100%;background:transparent;color:#c6e2ea;border:1px solid transparent;border-radius:var(--gx-radius-sm);padding:4px 6px;cursor:pointer;font:11px/1.3 var(--gx-font)}
.gx-lv-row:hover{background:var(--gx-raise);border-color:var(--gx-border)}
.gx-lv-row--active{background:var(--gx-accent-fill);border-color:var(--gx-accent);color:#fff;font-weight:600}
.gx-lv-row-id{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-lv-row-dim{flex:none;font:9.5px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gx-muted)}
.gx-lv-row--active .gx-lv-row-dim{color:#cdeef7}
.gx-lv-form{display:flex;align-items:center;gap:var(--gx-s1)}
.gx-lv-form input{flex:1 1 auto;width:100%;min-width:0}
.gx-lv-form .gx-ed-chip{flex:none;white-space:nowrap}
.gx-lv-tiny{flex:none;font-size:10px;color:var(--gx-muted)}
.gx-lv-spacer{flex:1 1 auto}
.gx-lv-race{display:flex;flex-direction:column;gap:var(--gx-s2);padding:8px;background:rgba(4,14,20,.42);border:1px solid var(--gx-border-soft);border-radius:var(--gx-radius-sm)}
.gx-lv-race-row{display:flex;align-items:center;gap:var(--gx-s2)}
.gx-lv-race-row input[type=number]{width:48px}
.gx-lv-race-row .gx-ed-chip{margin-left:auto;white-space:nowrap}
.gx-lv-race-checks{display:flex;flex-direction:column;gap:5px;color:#c6e2ea;font:10.5px/1.2 var(--gx-font)}
.gx-lv-race-checks label{display:flex;align-items:center;gap:6px;cursor:pointer}
.gx-lv-race-checks input{accent-color:var(--gx-accent)}

.gx-lv-tools{display:flex;align-items:center;flex-wrap:wrap;gap:var(--gx-s1);flex:none}
.gx-lv-tools input[type=number]{width:52px}
.gx-lv-palette{display:flex;flex-wrap:wrap;gap:var(--gx-s1);flex:none}
.gx-lv-swatch{display:flex;align-items:center;gap:var(--gx-s2);background:var(--gx-field);color:#c6e2ea;border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:3px 8px 3px 3px;cursor:pointer;font:10.5px/1.2 var(--gx-font)}
.gx-lv-swatch:hover{background:var(--gx-raise);border-color:var(--gx-accent)}
.gx-lv-swatch--on{background:var(--gx-accent-fill);border-color:var(--gx-accent);color:#fff}
.gx-lv-swatch-glyph{flex:none;width:18px;height:18px;display:flex;align-items:center;justify-content:center;border-radius:4px;font:700 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace}

/* A flex canvas with an auto-margin grid centres small levels without clipping the
   top-left of a big one the way justify-content:center would. */
.gx-lv-canvas{flex:1 1 auto;min-height:0;overflow:auto;display:flex;background:rgba(4,14,20,.45);border:1px solid var(--gx-border-soft);border-radius:var(--gx-radius-sm);padding:var(--gx-s2)}
.gx-lv-grid{display:grid;gap:1px;width:max-content;height:max-content;margin:auto;user-select:none;touch-action:none}
.gx-lv-axis{display:flex;align-items:center;justify-content:center;overflow:hidden;font:9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gx-muted)}
.gx-lv-axis--corner{font-size:8px;opacity:.75}
.gx-lv-cell{width:var(--gx-cell);height:var(--gx-cell);display:flex;align-items:center;justify-content:center;border-radius:2px;cursor:crosshair;font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden}
.gx-lv-cell:hover{box-shadow:inset 0 0 0 1px var(--gx-accent)}
.gx-lv-cell--marked{box-shadow:inset 0 0 0 2px var(--gx-accent)}

.gx-lv-text{flex:1 1 auto;min-height:0;resize:none;white-space:pre;overflow:auto;font:12px/1.25 ui-monospace,SFMono-Regular,Menlo,monospace !important;letter-spacing:.09em}
.gx-lv-status{flex:none;font:11px/1.4 var(--gx-font);color:var(--gx-muted);border-top:1px solid var(--gx-border-soft);padding-top:var(--gx-s2);min-height:16px;word-break:break-word}
.gx-lv-status--error{color:#ff9fb0}

/* ---- toolbar tail: live status + help ---- */
.gx-ed-group--tail{position:sticky;right:0;z-index:2;margin-left:auto;border-left:none !important;padding:3px 0 3px 9px !important;background:rgba(8,20,28,.96);box-shadow:-12px 0 20px rgba(8,20,28,.92)}
.gx-ed-status{font:11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gx-muted);white-space:nowrap}
.gx-ed-recover{border-color:#d79b35 !important;color:#ffd789 !important;animation:gx-ed-recover-pulse 1.8s ease-in-out infinite}
@keyframes gx-ed-recover-pulse{50%{box-shadow:0 0 0 3px rgba(215,155,53,.16)}}
.gx-ed-help{min-width:28px;font-weight:700}
.gx-ed-helpcard{top:60px;right:calc(296px + 2 * var(--gx-s4));width:280px;z-index:26}
.gx-ed-helprow{display:flex;align-items:center;gap:var(--gx-s3);font-size:11px}
.gx-ed-helprow kbd{flex:0 0 108px;background:var(--gx-field);border:1px solid var(--gx-border);border-radius:4px;padding:3px 6px;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--gx-accent);text-align:center}

/* ---- Ctrl+K command palette ---- */
.gx-ed-command-shade{position:fixed;inset:0;z-index:40;display:flex;justify-content:center;align-items:flex-start;padding-top:min(18vh,150px);background:rgba(0,9,14,.58);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px)}
.gx-ed-command-card{width:min(560px,calc(100vw - 32px));padding:10px;border:1px solid #285062;border-radius:12px;background:rgba(8,23,31,.97);box-shadow:0 24px 80px rgba(0,0,0,.6);font:12px/1.4 var(--gx-font);color:#dbeff5}
.gx-ed-command-input{width:100%;padding:11px 13px;border:1px solid #285062;border-radius:8px;background:#071a23;color:#eefbff;font:14px/1.2 var(--gx-font);outline:none}
.gx-ed-command-input:focus{border-color:var(--gx-accent);box-shadow:0 0 0 3px var(--gx-accent-ring)}
.gx-ed-command-results{display:flex;flex-direction:column;gap:3px;max-height:340px;overflow:auto;margin-top:8px}
.gx-ed-command{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;padding:9px 11px;border:1px solid transparent;border-radius:7px;background:transparent;color:#dbeff5;text-align:left;cursor:pointer;font:inherit}
.gx-ed-command:hover,.gx-ed-command:focus-visible{outline:none;background:#12313e;border-color:#2c6174}
.gx-ed-command small{color:#75a4b3;font-size:10px}

/* ---- scene tree visibility toggle ---- */
.gx-ed-eye{flex:none;width:16px;text-align:center;color:var(--gx-accent);opacity:.65;cursor:pointer;border-radius:4px}
.gx-ed-eye:hover{opacity:1;background:var(--gx-accent-soft)}
.gx-ed-eye--off{color:var(--gx-muted);opacity:.5}

/* ---- library thumbnails (textures + media) ---- */
.gx-ed-thumb{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;width:86px;background:var(--gx-field);border:1px solid var(--gx-border);border-radius:var(--gx-radius-sm);padding:4px;cursor:pointer;color:#c6e2ea}
.gx-ed-thumb:hover{background:var(--gx-raise);border-color:var(--gx-accent);color:#fff}
.gx-ed-thumb--on{border-color:var(--gx-accent);box-shadow:0 0 0 2px var(--gx-accent-ring)}
.gx-ed-thumb--disabled{opacity:.4;cursor:not-allowed}
.gx-ed-thumb img{width:76px;height:52px;object-fit:cover;border-radius:4px;background:#04121a;pointer-events:none}
.gx-ed-thumb-glyph{width:76px;height:52px;display:flex;align-items:center;justify-content:center;font-size:24px;color:var(--gx-accent);background:rgba(4,18,26,.8);border-radius:4px}
.gx-ed-thumb-label{max-width:78px;font:10px/1.25 var(--gx-font);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gx-md-x{position:absolute;top:2px;right:2px;z-index:1}
.gx-md-terrain{position:absolute;top:2px;left:2px;z-index:1;font-size:11px}
.gx-md-terrain:hover{background:var(--gx-accent-fill);border-color:var(--gx-accent);color:#fff}
.gx-md-bar{display:flex;align-items:center;gap:var(--gx-s2);flex-wrap:wrap;width:100%;flex:none}

/* ---- media import dialog ---- */
.gx-md-dialog{z-index:26}
.gx-md-folders{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding-right:2px}
.gx-md-files{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-wrap:wrap;gap:var(--gx-s2);align-content:flex-start;padding:var(--gx-s2);background:rgba(4,14,20,.45);border:1px solid var(--gx-border-soft);border-radius:var(--gx-radius-sm)}
.gx-md-foot{display:flex;align-items:center;gap:var(--gx-s3);flex:none}
.gx-md-foot .gx-ed-hint{flex:1 1 auto}
.gx-md-foot .gx-lv-play:disabled{opacity:.45;cursor:not-allowed}

@media (max-width:700px){
  .gx-ed-toolbar{scrollbar-width:none;gap:6px;padding:6px;overscroll-behavior-x:contain}
  .gx-ed-toolbar::-webkit-scrollbar{display:none}
  .gx-ed-group--tail{position:static;padding-left:0 !important;background:transparent;box-shadow:none}
  .gx-ed-toolbar button,.gx-ed-toolbar select{min-height:34px;padding:6px 10px}
  .gx-ed-panel--left,.gx-ed-panel--right,.gx-ed-panel--drawer{display:none;left:12px;right:12px;width:auto}
  .gx-ed-panel--left,.gx-ed-panel--right{top:64px;bottom:68px}
  .gx-ed-panel--drawer{top:auto;bottom:68px;max-height:min(48vh,360px)}
  .gx-ed-panel.gx-ed-mobile-visible{display:flex}
  .gx-ed-mobile-nav{left:12px;right:12px;bottom:12px;z-index:27;display:flex;align-items:center;gap:3px;padding:4px}
  .gx-ed-workbench{top:64px;bottom:68px}
  .gx-ed-helpcard{left:12px;right:12px;top:64px;bottom:68px;width:auto;overflow-y:auto}
  .gx-lv-body{flex-direction:column;overflow-y:auto;overscroll-behavior:contain}
  .gx-lv-side{flex:0 0 250px}
  .gx-lv-main{flex:0 0 420px}
  .gx-lv-ascii{flex:0 0 250px}
  .gx-md-dialog .gx-lv-body{flex-direction:column}
  .gx-md-dialog .gx-lv-side{flex-basis:180px}
  .gx-md-dialog .gx-lv-main{flex-basis:360px}
  .gx-md-foot{align-items:flex-start;flex-wrap:wrap}
  .gx-md-foot .gx-ed-hint{flex-basis:100%}
}

@media (min-width:701px) and (max-width:1080px){
  .gx-ed-panel--left{width:200px}
  .gx-ed-panel--right{width:250px}
  .gx-ed-panel--drawer{left:224px;right:274px}
  .gx-ed-status{display:none}
}
`;
