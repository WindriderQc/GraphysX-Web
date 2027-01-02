import { resolveAgentAppearance, type AgentAppearance } from "../server/agent-appearance.mjs";
import { LOCAL_SCENE_PREFIX } from "./local-scenes";
import { BALLZ18_BOUNCE_THRESHOLD, BALLZ18_CONTACT, BALLZ18_GROUND, BALLZ18_STEP } from "./ballz18-contacts";
import { BALLZ18_CHARACTER_ID, BALLZ18_CHARACTER_TAG, BALLZ18_CHARACTER_MODEL_TAG, BALLZ18_NAV_TARGET, createBallz18Navigator, stepBallz18Navigator, type Ballz18Navigator } from "./ballz18-character";
import { stepModelAnimation, disposeModelAnimations } from "./agent-world-model-animation";
import { SCENE3D_LANDING_TAG, SCENE3D_ROTATION_TAG } from "./scene3d-contacts";
import { ARDUINO_CAN_ROTATION_REDUCTION, ARDUINO_CAN_ROTATION_TAG, ARDUINO_CAN_SUPPORT_TAG, orderArduinoCanEntities } from "./arduino-can-contacts";
import type { NativeEmitterAnimationState } from "./native-emitter-animation";
import { huntSteering, huntContacts, huntShotHit, HUNT_HUMAN, HUNT_ZOMBIE, HUNT_DEFEATED, type HuntActor, type HuntVector } from "./agent-world-hunt";
import type { RenderDiagnosticSnapshot } from "./render-diagnostics";
import { AgentWorldVoxelFace, findVoxelFace, resolveAgentWorldFace } from "./agent-world-face";
import { createAgentRobot, findAgentRobot } from "./agent-world-robot";
import { assertInlineMesh, assertInlinePixels, assertMeshSceneBudget, assertMeshTextureCoordinates } from "../server/inline-mesh.mjs";
import { validateInlineMeshDefinition } from "../server/scene-commands.mjs";
import { materializeMeshCommands, type MeshEdits, type PixelEdit } from "../server/mesh-authoring.mjs";
import type { MeshConstruction } from "../server/mesh-construction.mjs";
import { sampleKeyframeTrack, stepFlight, validateMotionBehavior, validatedFlightInput, type KeyframeTrackBehavior, type FlightBehavior, type FlightInput, type FlightPose } from "./agent-world-motion";
import { createSplineChordClock } from "./agent-world-spline-clock";
import {
  AgentWorldFormulaField,
  GRAPHYSX_AGENT_WORLD_FORMULAS,
  findFormulaField,
  resolveAgentWorldFormula,
  type AgentWorldFormula,
  type AgentWorldFormulaDescriptor,
  type ResolvedAgentWorldFormula,
} from "./agent-world-formula";
import {
  AgentWorldDnaSystem,
  GRAPHYSX_AGENT_WORLD_DNA,
  findDnaSystem,
  resolveAgentWorldDna,
  type AgentWorldDna,
  type AgentWorldDnaDescriptor,
  type AgentWorldDnaReadout,
  type ResolvedAgentWorldDna,
} from "./agent-world-dna";
import { GRAPHYSX_AGENT_WORLD_OVERLAYS, isOverlayId, type AgentWorldOverlayDescriptor, type AgentWorldOverlayId } from "./agent-world-overlay";
import { GRAPHYSX_AGENT_WORLD_SURFACES, createSurfaceSketch, isSurfaceSketchId, type AgentWorldSurfaceDescriptor, type AgentWorldSurfaceSketchId, type SurfaceSketch } from "./agent-world-surface";
import {
  GRAPHYSX_AGENT_WORLD_HDRIS,
  resolveAgentWorldHdri,
  type AgentWorldHdriDescriptor,
  type AgentWorldHdriId,
} from "./agent-world-hdris";
import {
  GRAPHYSX_AGENT_RULES_CAPABILITIES,
  advanceRun,
  armRun,
  lastLapTraceOption,
  rankSubjectRuns,
  validateRules,
  type AgentWorldRaceSubject,
  type AgentWorldRulesDefinition,
  type AgentWorldRulesSnapshot,
  type AgentWorldRunStatus,
  type AgentWorldSubjectRun,
} from "./agent-world-rules";
import { LastLapTrace } from "./last-lap-trace";
import { ArduinoGameEffects } from "./arduino-game-effects";
import { arduinoProfile } from "./arduino-profiles";
import { isScene3dSuzanne } from "./scene3d-gameplay-extras";
// Re-exported so a consumer that already imports the runtime's vocabulary does not have to
// know the rules layer lives in its own module — `AgentWorldDefinition` and the rules block
// that hangs off it should arrive from the same place.
export {
  GRAPHYSX_AGENT_RULES_SCHEMA,
  GRAPHYSX_AGENT_RUN_SCHEMA,
  describeRun,
  formatClock,
  type AgentWorldCheckpointRule,
  type AgentWorldRaceSubject,
  type AgentWorldRulesDefinition,
  type AgentWorldRunPhase,
  type AgentWorldRunStatus,
  type AgentWorldSubjectRun,
} from "./agent-world-rules";

import {
  assertAuthoredSceneCommandNamespaces,
  assertAuthoredWorldEntityNamespaces,
} from "../server/host-entity-id-policy.mjs";
import { assertBillboardCycle, assertWorldDefinition, WORLD_ENTITY_TYPES } from "../server/scene-document.mjs";
import { ArchiveBillboardCycle, type ArchiveBillboardCycleId } from "./archive-billboard-cycle";
import { PathRescue } from "./path-rescue";
import { isHeadless } from "./headless";
import { validateVehicleDefinition } from "../server/vehicle-definition.mjs";
import { validateWanderDefinition, type WanderDefinition } from "../server/steering-wander.mjs";
import { WanderSteering } from "./agent-world-wander";
import { BALLZ2015_LIFT, BALLZ2015_LIFT_JOINT, BALLZ2015_LIFT_TEST_DRIVER, Ballz2015SliderDrive } from "./ballz2015-slider";
import type { PhysicsVehicleDefinition, PhysicsVehicleReadout } from "./physics/physics-engine";

import {
  AmbientLight,
  BackSide,
  FrontSide,
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  CatmullRomCurve3,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Euler,
  GridHelper,
  Group,
  IcosahedronGeometry,
  Line,
  LineBasicMaterial,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  SRGBColorSpace,
  SphereGeometry,
  Texture,
  TextureLoader,
  TorusGeometry,
  Vector3
} from "three";
import type { WebGLRenderer } from "three";
import { resolveModelPresentation } from "../server/model-presentation.mjs";
import { DDSLoader } from "three/examples/jsm/loaders/DDSLoader.js";
import { RapierPhysicsEngine, validateRapierBody } from "./physics/rapier-physics-engine";
import type {
  PhysicsAabb,
  PhysicsBodyDefinition,
  PhysicsBodyHandle,
  PhysicsEngine,
  PhysicsJointDefinition,
  PhysicsJointHandle,
  PhysicsMaterialDefinition,
  PhysicsShapeDefinition,
  PhysicsVector3,
} from "./physics/physics-engine";
import {
  GRAPHYSX_AGENT_WORLD_ASSETS,
  loadAgentWorldCollisionMesh,
  loadAgentWorldModel,
  resolveAgentWorldModelAsset,
  type AgentWorldAssetDescriptor,
  type AgentWorldModelCollisionMesh,
  type AgentWorldModelAsset,
  type ResolvedAgentWorldModelAsset
} from "./agent-world-assets";
import {
  applyAgentWorldModelMaterialOverrides,
  inspectAgentWorldModelMaterialSlots,
  patchAgentWorldModelMaterialOverrides,
  resolveAgentWorldModelMaterialOverrides,
  sourceAgentWorldModelMaterials,
  validateAgentWorldModelMaterialOverridePatch,
  type AgentWorldModelMaterialOverrideIssue,
  type AgentWorldModelMaterialOverridePatch,
  type AgentWorldModelMaterialOverrides,
  type AgentWorldModelMaterialSlot,
} from "./agent-world-model-materials";
export type {
  AgentWorldModelMaterialOverride,
  AgentWorldModelMaterialOverridePatch,
  AgentWorldModelMaterialOverrides,
  AgentWorldModelMaterialPreset,
  AgentWorldModelMaterialRole,
  AgentWorldModelMaterialSlot,
} from "./agent-world-model-materials";
import {
  GRAPHYSX_AGENT_WORLD_PREFABS,
  instantiateAgentWorldPrefab,
  type AgentWorldPrefabDescriptor,
  type AgentWorldPrefabId,
  type AgentWorldPrefabInstance,
  type AgentWorldPrefabOptions
} from "./agent-world-prefabs";
import {
  GRAPHYSX_AGENT_WORLD_STARTERS,
  instantiateAgentWorldStarter,
  type AgentWorldStarterDescriptor,
  type AgentWorldStarterId,
  type AgentWorldStarterOptions
} from "./agent-world-starters";
import {
  GRAPHYSX_AGENT_LEVEL_CAPABILITIES,
  GRAPHYSX_AGENT_LEVEL_SCHEMA,
  type GraphysXAgentLevelApi
} from "./agent-level-library";
import {
  GRAPHYSX_AGENT_WORLD_TEXTURES,
  findAgentWorldTexture,
  type AgentWorldTextureDescriptor,
  type AgentWorldTextureId
} from "./agent-world-textures";
import {
  applyArchiveMeshlightShader,
  setArchiveMeshlightSpecularMap,
  type ArchiveMeshlightSettings,
} from "./archive-meshlight-material";
import { applyRoom2ShadowCaster, ROOM2_SHADOW_FAR, ROOM2_SHADOW_KERNEL, ROOM2_SHADOW_LIGHT_TAG, ROOM2_SHADOW_MAP_SIZE, ROOM2_SHADOW_NEAR } from "./archive-room2-shadow";
import {
  applyArchivePplShader,
  type ArchivePplSettings,
} from "./archive-ppl-material";
import { applyEnergyShader, updateEnergyShader, type EnergyShaderSettings } from "./energy-material";
import { applyPlaygroundShader, updatePlaygroundShader, type PlaygroundShaderSettings } from "./playground-material";
import { findModulateTargetError, modulateTargetError, validateEnergyShader, validatePlaygroundShader, validateModulateBehavior } from "../server/visual-effects.mjs";
import {
  allAgentWorldSkies,
  resolveAgentWorldSky,
  type AgentWorldSkyDescriptor,
  type AgentWorldSkyId
} from "./agent-world-skies";
import {
  AgentWorldParticleSystem,
  GRAPHYSX_AGENT_WORLD_EMITTERS,
  resolveAgentWorldEmitter,
  type AgentWorldEmitter,
  type AgentWorldEmitterDescriptor,
  type ResolvedAgentWorldEmitter
} from "./agent-world-particles";
import {
  GRAPHYSX_AGENT_WORLD_HEIGHTMAPS,
  createTerrainGeometry,
  createTerrainHeightfield,
  resolveAgentWorldTerrain,
  sampleTerrainHeights,
  type AgentWorldHeightmapDescriptor,
  type AgentWorldTerrain,
  type ResolvedAgentWorldTerrain
} from "./agent-world-terrain";
import {
  AgentWorldFlockSystem,
  GRAPHYSX_AGENT_WORLD_FLOCKS,
  findFlockSystem,
  resolveAgentWorldFlock,
  type AgentWorldFlock,
  type AgentWorldFlockDescriptor,
  type ResolvedAgentWorldFlock
} from "./agent-world-flock";
import {
  AgentWorldCrowdSystem,
  GRAPHYSX_AGENT_WORLD_CROWDS,
  findCrowdSystem,
  resolveAgentWorldCrowd,
  type AgentWorldCrowd,
  type AgentWorldCrowdDescriptor,
  type ResolvedAgentWorldCrowd
} from "./agent-world-crowd";
import {
  AgentWorldForceFieldVisual,
  GRAPHYSX_AGENT_WORLD_FORCE_FIELDS,
  findForceFieldVisual,
  resolveAgentWorldForceField,
  sampleForceFieldAcceleration,
  type AgentWorldForceField,
  type AgentWorldForceFieldDescriptor,
  type ResolvedAgentWorldForceField
} from "./agent-world-force-field";
import {
  AgentWorldWaterSurface,
  findWaterSurface,
  resolveAgentWorldWater,
  type AgentWorldWater,
  type ResolvedAgentWorldWater
} from "./agent-world-water";
import {
  resolveAgentWorldSound,
  type AgentWorldSound,
  type AgentWorldSoundDescriptor,
  type ResolvedAgentWorldSound
} from "./agent-world-sounds";
// Type-only on purpose: the media library imports runtime types back, and a value
// import here would make that a real cycle instead of an erased one.
import type { GraphysXAgentMediaApi } from "./agent-world-media";
import type { AgentWorldLegacyXmlExportConversion, AgentWorldLegacyXmlOptions } from "./agent-world-legacy-xml";

export const GRAPHYSX_AGENT_WORLD_SCHEMA = "graphysx.agent-world/v2" as const;
export const GRAPHYSX_AGENT_WORLD_STATE_SCHEMA = "graphysx.agent-world-state/v2" as const;

export type AgentWorldVector2 = [number, number];
export type AgentWorldVector3 = [number, number, number];
export type AgentWorldEntityType =
  | "group"
  | "agent"
  | "box"
  | "sphere"
  | "icosahedron"
  | "cylinder"
  | "cone"
  | "torus"
  | "plane"
  | "spline"
  | "model"
  | "mesh"
  | "emitter"
  | "terrain"
  | "water"
  | "flock"
  | "crowd"
  | "force-field"
  | "formula-field"
  | "dna-tree"
  | "sound"
  | "ambient-light"
  | "directional-light"
  | "point-light";

export type AgentWorldTransform = {
  position: AgentWorldVector3;
  rotationDegrees: AgentWorldVector3;
  scale: AgentWorldVector3;
};

export type AgentWorldTexture = {
  id: AgentWorldTextureId;
  /** id: "inline" uses a portable authored RGBA image, with no URL or asset store. */
  pixels?: AgentWorldInlinePixels;
  repeat?: AgentWorldVector2;
  offset?: AgentWorldVector2;
  rotationDegrees?: number;
};

export type AgentWorldInlinePixels = { width: number; height: number; rgba: number[] };
export type AgentWorldInlineMesh = {
  positions: number[];
  indices: number[];
  normals?: number[];
  uvs?: number[];
  groups?: Array<{ start: number; count: number; materialIndex: number }>;
  materials?: Partial<AgentWorldMaterial>[];
};

export type AgentWorldAgentProfile = {
  role?: string;
  status?: string;
  perceptionRadius?: number;
  capabilities?: string[];
  /**
   * Where the entity's position sits on the agent's body, a body `geometry.height` tall:
   * `feet` (the default) or `center`, for a host that moves its agents as centred capsules.
   * The avatar is drawn so its feet stay on the base of that body either way.
   */
  origin?: AgentWorldAgentOrigin;
};

export type AgentWorldAgentOrigin = "feet" | "center";

/** A resolved profile. `origin` is kept only when it is `center`, so documents stay as they were. */
export type ResolvedAgentWorldAgentProfile = Required<Omit<AgentWorldAgentProfile, "origin">> & { origin?: "center" };

export type AgentWorldMaterial = {
  side?: "front" | "back" | "double";
  color: string;
  emissive: string;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  opacity: number;
  wireframe: boolean;
  texture: AgentWorldTexture | null;
  /** Optional tangent-space normal map, using the same scoped texture vocabulary. */
  normalTexture: AgentWorldTexture | null;
  /** Strength applied uniformly to the normal map's X/Y channels. */
  normalScale: number;
  /** Optional shader extension; null keeps the platform PBR material. */
  shader: ArchiveMeshlightSettings | ArchivePplSettings | EnergyShaderSettings | PlaygroundShaderSettings | null;
};

export type AgentWorldSplinePath = {
  points: AgentWorldVector3[];
  closed?: boolean;
  tension?: number;
};

/**
 * `trigger` is a region that notices rather than resists: it takes part in collision
 * detection but not collision response, so bodies pass through while the world records
 * `trigger.enter` and `trigger.exit` events naming the trigger and what crossed it.
 *
 * This is the primitive the archive's race worlds are missing. Their geometry ports as
 * ordinary entities; what has no expression in v2 is "the ball reached the checkpoint".
 * A trigger is deliberately only the *observation* — it fires an event and, if the entity
 * carries interactions, runs them. Deciding what a crossing means (a lap, a pickup, a win)
 * belongs to a rules layer above this, not to the shape itself.
 */
export type AgentWorldPhysicsMode = "static" | "dynamic" | "kinematic" | "trigger";
export type AgentWorldPhysicsMaterial = "default" | "wall" | "finish" | "ground" | "ball" | "human";
/**
 * `auto` preserves the primitive collider inferred from the entity type. Exact mesh modes
 * are intentionally model-only: they use the already-authored asset geometry, so scene JSON
 * names the collision policy without duplicating thousands of vertex values.
 */
export type AgentWorldColliderKind = "auto" | "convex-hull" | "trimesh";
export type AgentWorldPhysics = {
  mode: AgentWorldPhysicsMode;
  mass?: number;
  /** Optional moments about the local axes of a dynamic body. Null restores geometry-derived inertia. */
  principalInertia?: AgentWorldVector3 | null;
  /** Corner radius of a fixed box collider in local geometry units. Zero uses sharp edges. */
  boxEdgeRadius?: number;
  material?: AgentWorldPhysicsMaterial;
  friction?: number;
  restitution?: number;
  linearVelocity?: AgentWorldVector3;
  angularVelocity?: AgentWorldVector3;
  linearDamping?: number;
  angularDamping?: number;
  /** Multiplier on scene gravity for this body. Defaults to 1. */
  gravityScale?: number;
  /** Model entities only. Trimeshes are static; moving models use a convex hull. */
  collider?: AgentWorldColliderKind;
};

/**
 * The smallest joint vocabulary proven useful by the archive Physics Lab. Anchors and axes
 * live in each body's local frame, matching Rapier and the surviving Newton callsites.
 */
export type AgentWorldJointDefinition = {
  id: string;
  type: "fixed" | "revolute" | "rope" | "prismatic";
  bodyA: string;
  bodyB: string;
  anchorA?: AgentWorldVector3;
  anchorB?: AgentWorldVector3;
  /** Revolute and prismatic joints only. The runtime normalizes the axis. */
  axis?: AgentWorldVector3;
  /** Fixed joints only; local frame orientation for body A/B. */
  frameRotationDegreesA?: AgentWorldVector3;
  frameRotationDegreesB?: AgentWorldVector3;
  /** Rope joints only; maximum anchor separation. */
  length?: number;
};

export type AgentWorldJointPatch = Partial<Omit<AgentWorldJointDefinition, "id">>;

export type AgentWorldJointState = AgentWorldJointDefinition & {
  anchorA: AgentWorldVector3;
  anchorB: AgentWorldVector3;
  /** False only while an exact model collider is still loading its body. */
  active: boolean;
};

export type AgentWorldSpinBehavior = {
  id?: string;
  type: "spin";
  axis?: "x" | "y" | "z";
  speedDegrees?: number;
};

export type AgentWorldBobBehavior = {
  id?: string;
  type: "bob";
  axis?: "x" | "y" | "z";
  amplitude?: number;
  frequencyHz?: number;
  phaseDegrees?: number;
};

export type AgentWorldOrbitBehavior = {
  id?: string;
  type: "orbit";
  center?: AgentWorldVector3;
  radius?: number;
  speedDegrees?: number;
  phaseDegrees?: number;
  axis?: "x" | "y" | "z";
};

export type AgentWorldPulseBehavior = {
  id?: string;
  type: "pulse";
  minimumScale?: number;
  maximumScale?: number;
  frequencyHz?: number;
  phaseDegrees?: number;
};

export type AgentWorldLookAtBehavior = {
  id?: string;
  type: "look-at";
  targetId: string;
};

/** Multiply authored brightness without editing the document or accumulating frame drift. */
export type AgentWorldModulateBehavior = {
  id?: string;
  type: "modulate";
  property: "intensity" | "emissiveIntensity";
  minimumFactor?: number;
  maximumFactor?: number;
  frequencyHz?: number;
  phaseDegrees?: number;
  startSeconds?: number;
};

export type AgentWorldFollowSplineBehavior = {
  id?: string;
  type: "follow-spline";
  splineId: string;
  /** Travel speed in world units per second. */
  speed?: number;
  /** Initial normalized position from 0 to 1. */
  phase?: number;
  loop?: boolean;
  orientToPath?: boolean;
  /** Estimate speed and heading from a forward chord in control-point intervals. */
  lookAheadNodes?: number;
};

export type AgentWorldBehavior =
  | KeyframeTrackBehavior
  | FlightBehavior
  | AgentWorldSpinBehavior
  | AgentWorldBobBehavior
  | AgentWorldOrbitBehavior
  | AgentWorldPulseBehavior
  | AgentWorldModulateBehavior
  | AgentWorldLookAtBehavior
  | AgentWorldFollowSplineBehavior;

export type AgentWorldToggleVisibilityInteraction = {
  id?: string;
  label?: string;
  type: "toggle-visibility";
  targetIds: string[];
};

export type AgentWorldApplyImpulseInteraction = {
  id?: string;
  label?: string;
  type: "apply-impulse";
  targetIds: string[];
  impulse: AgentWorldVector3;
  relativePoint?: AgentWorldVector3;
};

/**
 * Fire a sound from scene data. The third interaction type, and the one that lets a BallZ
 * ring chime because the document says so rather than because play-layer code says so.
 *
 * `targetIds` is OPTIONAL here and on no other type: the overwhelmingly common case is a
 * pickup or gate sounding at its own position, and forcing it to name itself as its own
 * target would be ceremony. Empty means "at the entity carrying the interaction"; naming
 * targets plays one one-shot at each of them.
 *
 * The runtime does not play anything — it records the request and emits `interaction.sound`.
 * Audio needs the camera's `AudioListener` and a gesture-resumed `AudioContext`, neither of
 * which the runtime may know about, so `agent-world-audio.ts` is what actually makes air
 * move. Same entity-for-identity / host-pass-for-effect split `sound` entities already use.
 */
export type AgentWorldPlaySoundInteraction = {
  id?: string;
  label?: string;
  type: "play-sound";
  /** Where to play. Omit or leave empty to sound at the entity carrying the interaction. */
  targetIds?: string[];
  /** A sound id (curated or imported, see `sounds()`) or a direct URL. */
  sound: string;
  /** 0..1, default 0.8. */
  volume?: number;
  /** Attenuate and pan with distance from the camera. Default true. */
  positional?: boolean;
  /** Distance at which positional volume starts to fall off, world units. Default 8. */
  refDistance?: number;
};

export type AgentWorldInteraction =
  | AgentWorldToggleVisibilityInteraction
  | AgentWorldApplyImpulseInteraction
  | AgentWorldPlaySoundInteraction;

/**
 * First-class heading-based steering for a dynamic entity — the BallZ two-body player model
 * (a fire-arrow aim indicator plus a caged physics ball), expressed as scene vocabulary.
 *
 * The entity carrying `steering` is the physics subject. `headingDegrees` is where its
 * fire-arrow points (0 = -Z "north", 90 = +X "east", clockwise seen from above); `thrust`
 * and `turn` are live inputs in -1..1 the runtime integrates every simulation step: heading
 * advances by `turn * turnRateDegrees * dt`, and a force of `thrust * force` newtons is
 * applied along the heading. The speed limit is enforced PER DIRECTION, not as a global
 * gate — a push is suppressed only when the ball is already fast along that push's own
 * direction, so the brake (negative thrust) and a turned heading keep full authority at
 * top speed. A global cap silently kills braking and turning; that lesson is recorded in
 * `ballz-play.ts` and honoured here at the vocabulary level.
 *
 * `arrowId` names an ordinary (non-physics) entity the runtime keeps anchored at the
 * subject's centre plus `arrowLift` every step and yawed to the heading.
 * The arrow is cosmetic/logical, never a physics body: it is the "where will I go"
 * pointer, and making the runtime place it is what keeps a keyboard player, a mouse
 * player, and an agent driving `api.steer` perfectly in sync with what the screen shows.
 *
 * Inputs (`thrust`, `turn`) are session state and deliberately do not serialise — a saved
 * scene must not reload with a phantom key held down. The heading and the tuning do.
 */
export type AgentWorldSteering = {
  /** Force preserves the existing push controller; torque rolls through physical contact. */
  driveMode?: "force" | "torque";
  /** rad/s, applied only to torque drive. Default 25. */
  angularSpeedCap?: number;
  /** Autonomous pursuit of an ordinary spline's control points, in their authored order. */
  waypoints?: { pathId: string; markerId?: string; index?: number; reachRadius?: number; cooldownSeconds?: number; cruiseSpeed?: number } | null;
  /** Autonomous horizontal force with a seeded direction and yaw changes on the 60 Hz simulation clock. */
  wander?: WanderDefinition | null;
  /** Raycast chassis/wheel rig. Uses the same shared physics substeps and steer inputs. */
  vehicle?: PhysicsVehicleDefinition | null;
  /** Aim heading in degrees. 0 points -Z, 90 points +X; normalised into [0, 360). */
  headingDegrees?: number;
  /** Continuous forward input, -1..1. Negative is the brake / reverse thrust. Transient. */
  thrust?: number;
  /** Continuous rotate input, -1..1. Positive turns clockwise (east-ward). Transient. */
  turn?: number;
  /** Newtons applied along the heading at |thrust| = 1. Default 30. */
  force?: number;
  /** m/s along a push's own direction past which that push stops adding. Default 7. */
  speedCap?: number;
  /** Heading change in degrees/second at |turn| = 1. Default 220. */
  turnRateDegrees?: number;
  /** Impulse magnitude at kick = 1 (see AgentWorldSteerInput.kick). Default 6. */
  kickImpulse?: number;
  /** Vertical impulse magnitude at jump = 1 (see AgentWorldSteerInput.jump). Default 8. */
  jumpImpulse?: number;
  /** Optional entity the runtime anchors to the subject and yaws to the heading. */
  arrowId?: string;
  /**
   * Vertical offset of the anchored arrow above the subject's centre. The original BallZ
   * aim indicator is the FireArrow-textured controller ball INSIDE the shell — lift 0, the
   * default — while a ground-decal style arrow would ride at a negative lift.
   */
  arrowLift?: number;
};

/** One `api.steer` call: absolute aim, live inputs, and/or a one-shot kick. */
export type AgentWorldSteerInput = {
  /** Continuous rear/marked-wheel brake, 0..1. Vehicle rigs only. Transient. */
  brake?: number;
  /** Set the aim to an absolute heading (mouse pointing). */
  headingDegrees?: number;
  /** Set the continuous forward input, -1..1 (keyboard ↑/↓ edges). */
  thrust?: number;
  /** Set the continuous rotate input, -1..1 (keyboard ←/→ edges). */
  turn?: number;
  /**
   * Fire a one-shot impulse of `kick * kickImpulse` along the heading — the golf-style
   * launch. 0..1, consumed immediately.
   */
  kick?: number;
  /**
   * Fire a one-shot VERTICAL impulse of `jump * jumpImpulse` — the original BallZ hop
   * (Space). 0..1, consumed immediately. Straight up, never along the heading: jumping is
   * how you clear a hazard while still aiming at the ring behind it.
   */
  jump?: number;
};

export type AgentWorldSteerReceipt = {
  brake?: number;
  entityId: string;
  headingDegrees: number;
  thrust: number;
  turn: number;
  /** The kick magnitude actually applied this call, 0 when none was requested. */
  kicked: number;
  /** The jump magnitude actually applied this call, 0 when none was requested. */
  jumped: number;
  linearVelocity: AgentWorldVector3;
};

/**
 * A live generative Canvas2D texture drawn onto this mesh's surface (Generative Surfaces / Wave
 * 15). Off unless declared. Valid on the primitive mesh types (box/plane/cylinder/cone/torus/
 * sphere/icosahedron); the runtime draws the sketch in its one shared per-frame pass.
 */
export type AgentWorldSurface = {
  sketch: AgentWorldSurfaceSketchId;
  /** Square canvas edge in px, clamped 64..1024 (default 256). A budget lever. */
  resolution?: number;
  /** Target redraws per second, clamped 1..60 (default 30). A slow sign can idle low. */
  fps?: number;
  /** Also drive the emissive map so the surface glows. Default true. */
  emissive?: boolean;
  /** Multiply tint over the sketch, #rrggbb. Default #ffffff. */
  tint?: string;
};

type ResolvedAgentWorldSurface = Required<AgentWorldSurface>;

type ResolvedAgentWorldSteering = {
  driveMode: "force" | "torque";
  angularSpeedCap: number;
  waypoints: (Required<Omit<NonNullable<AgentWorldSteering["waypoints"]>, "markerId" | "cruiseSpeed">> & {markerId?:string;cruiseSpeed?:number}) | null;
  wander: WanderDefinition | null;
  vehicle: PhysicsVehicleDefinition | null;
  brake: number;
  headingDegrees: number;
  thrust: number;
  turn: number;
  force: number;
  speedCap: number;
  turnRateDegrees: number;
  kickImpulse: number;
  jumpImpulse: number;
  arrowId: string | null;
  arrowLift: number;
};

export type AgentWorldEntityDefinition = {
  id?: string;
  label?: string;
  type: AgentWorldEntityType;
  parentId?: string;
  /** A camera-facing texture cycle, carried by a regular scene group. */
  billboardCycle?: ArchiveBillboardCycleId;
  transform?: Partial<AgentWorldTransform>;
  material?: Partial<AgentWorldMaterial>;
  /**
   * Sparse, declarative overrides for source-owned model material slots. Keys come from
   * `state().entities[].materialSlots`; Three.js objects and texture references never do.
   */
  modelMaterialOverrides?: AgentWorldModelMaterialOverrides;
  geometry?: {
    width?: number;
    height?: number;
    depth?: number;
    radius?: number;
    tube?: number;
    radialSegments?: number;
  };
  path?: AgentWorldSplinePath;
  /** Indexed triangles in local metres; replaced atomically by update.mesh. */
  mesh?: AgentWorldInlineMesh;
  asset?: AgentWorldModelAsset;
  /** Persistent visual identity; live conversation state is deliberately separate. */
  appearance?: AgentAppearance | null;
  /** Particle emitter configuration. Only valid on `emitter` entities. */
  emitter?: AgentWorldEmitter;
  /**
   * Placed sound source. Only valid on `sound` entities. The runtime keeps the config and
   * a selectable marker; playback is a host pass (agent-world-audio.ts), because audio
   * needs the camera's listener and a user gesture — same entity-for-identity split as
   * force fields.
   */
  sound?: AgentWorldSound;
  /** Heightmap-backed terrain configuration. Only valid on `terrain` entities. */
  terrain?: AgentWorldTerrain;
  /** Reflective water configuration. Only valid on `water` entities. */
  water?: AgentWorldWater;
  /** Boid flocking configuration. Only valid on `flock` entities. */
  flock?: AgentWorldFlock;
  /** Ground crowd configuration. Only valid on `crowd` entities. */
  crowd?: AgentWorldCrowd;
  /** Recovered Math Game molecule field. Only valid on `formula-field` entities. */
  formula?: AgentWorldFormula;
  /** Live generative Canvas2D surface texture. Valid on primitive mesh entities. */
  surface?: AgentWorldSurface | null;
  /** Heading-based steering (the two-body player model). Dynamic-physics entities only. */
  steering?: AgentWorldSteering | null;
  /** Recovered Living Forest genome. Only valid on `dna-tree` entities. */
  dna?: AgentWorldDna;
  /**
   * Force field configuration. Only valid on `force-field` entities. Unlike every other
   * field here, this one describes what the entity does to *other* entities — see the module
   * header of `agent-world-force-field.ts` for why that is still an entity type.
   */
  forceField?: AgentWorldForceField;
  agent?: AgentWorldAgentProfile;
  physics?: AgentWorldPhysics;
  intensity?: number;
  distance?: number;
  /** Point-light distance exponent. Defaults to 2 (inverse square). */
  decay?: number;
  /**
   * Point lights only: whether to draw the small emissive sphere at the light's origin.
   * Defaults to true — the marker is how an author finds an invisible thing to select —
   * but a composed scene lighting a showpiece wants the light, not the lightbulb.
   */
  marker?: boolean;
  visible?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /**
   * Session-only: this entity exists while the scene is being lived in, and is dropped by
   * `exportDocument()`. A ball you threw is ephemeral; a ball you placed in the editor is
   * not. Defaults to false, so authored content persists unless it says otherwise.
   */
  ephemeral?: boolean;
  tags?: string[];
  behaviors?: AgentWorldBehavior[];
  interactions?: AgentWorldInteraction[];
};

export type AgentWorldEntityPatch = {
  meshBuild?: MeshConstruction;
  meshEdits?: MeshEdits;
  pixelEdits?: PixelEdit[];
  mesh?: AgentWorldInlineMesh;
  /** Replace a spline's control points without changing its ID or followers. */
  path?: AgentWorldSplinePath;
  label?: string;
  parentId?: string | null;
  transform?: Partial<AgentWorldTransform>;
  material?: Partial<AgentWorldMaterial>;
  /** Per-slot null resets one slot; outer null resets every model material override. */
  modelMaterialOverrides?: AgentWorldModelMaterialOverridePatch | null;
  /** Add, retune, or (null) remove a live generative surface. */
  surface?: AgentWorldSurface | null;
  /** Add, retune, or (null) remove heading-based steering. Merged over the current block. */
  steering?: AgentWorldSteering | null;
  visible?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Promote a thrown object into the document, or demote an authored one to session-only. */
  ephemeral?: boolean;
  tags?: string[];
  intensity?: number;
  distance?: number;
  decay?: number;
  /** Point lights only: show or hide the origin marker sphere. */
  marker?: boolean;
  physics?: Partial<AgentWorldPhysics> | null;
  agent?: AgentWorldAgentProfile;
  /** Replace appearance, or restore the default avatar with null. */
  appearance?: AgentAppearance | null;
  /** Patch the emitter of an `emitter` entity. Merged over the current configuration. */
  emitter?: AgentWorldEmitter;
  /** Patch the sound of a `sound` entity. Merged over the current configuration. */
  sound?: AgentWorldSound;
  /** Patch the terrain of a `terrain` entity. Merged over the current configuration. */
  terrain?: AgentWorldTerrain;
  /** Patch the water of a `water` entity. Merged over the current configuration. */
  water?: AgentWorldWater;
  /** Patch the flock of a `flock` entity. Merged over the current configuration. */
  flock?: AgentWorldFlock;
  /** Patch the crowd of a `crowd` entity. Merged over the current configuration. */
  crowd?: AgentWorldCrowd;
  /** Patch the formula of a `formula-field` entity. Replaces the configuration. */
  formula?: AgentWorldFormula;
  /** Patch the dna of a `dna-tree` entity. Merged over the current configuration. */
  dna?: AgentWorldDna;
  /** Patch the field of a `force-field` entity. Merged over the current configuration. */
  forceField?: AgentWorldForceField;
  interactions?: AgentWorldInteraction[];
};

/**
 * The scene's viewing envelope: fog distances and the camera far plane, in world units.
 * Fog always takes the scene's background (or sky-horizon) colour; the envelope decides
 * only where it starts and ends.
 */
export type AgentWorldEnvelope = {
  fogNear: number;
  fogFar: number;
  /** Keep a margin beyond `fogFar` so geometry is fully fogged before it is clipped. */
  cameraFar: number;
};

/**
 * The scene's post-processing request. Bloom is the whole vocabulary for now: it is the
 * pass the archive aesthetic actually needs — emissive rings, gates and beacons that
 * glow instead of merely being bright (§14.5's "no shader pass" gap).
 */
export type AgentWorldPost = {
  bloom: {
    /** How strongly bright surfaces spill light, 0–3. The showpiece range is 0.4–1.0. */
    strength: number;
    /** Luminance below which nothing blooms, 0–1. Keep high so only emissives glow. */
    threshold: number;
    /** Spread of the glow, 0–1. */
    radius: number;
  };
};

/**
 * Scene-authored image-based lighting. `null` deliberately preserves the legacy host
 * behaviour: a selected sky lights the scene, otherwise the neutral studio does.
 */
type AgentWorldLightingControls = {
  /** Strength of the reflected image lighting, 0–3. */
  intensity: number;
  /** Rotation shared by the lighting and visible sky so reflections stay aligned. */
  yawDegrees: number;
  /** Strength of the visible sky/background, 0–3. */
  backgroundIntensity: number;
  /** Defocus applied to a texture background, 0–1. */
  backgroundBlur: number;
};

export type AgentWorldLighting = AgentWorldLightingControls & (
  | { /** The selected sky or the host's neutral procedural studio. */ source: "sky" | "studio"; hdri?: never }
  | { /** A curated HDR image lights reflections; the selected sky remains the backdrop. */ source: "hdri"; hdri: AgentWorldHdriId }
);

export type AgentWorldDayNightLook = {
  /** Backdrop for this half of the cycle; null keeps the endpoint's flat background. */
  sky: AgentWorldSkyId | null;
  /** Sky/HDRI/studio image lighting and its authored intensity/yaw/blur controls. */
  lighting: AgentWorldLighting;
  /** Fog and flat-background colour for this endpoint. */
  background: string;
};

/**
 * Scene-native descendant of GraphysX_1/Sky.cpp + AtmelCubx/Atmosphere.cpp.
 * The host preserves their orbit/day/logistic curves while the two endpoint looks bind the
 * platform's shipped sky and HDRI vocabulary. `phaseOffset` is a fraction of one full cycle;
 * zero starts at midnight, matching the archived `-PI/2` phase.
 */
export type AgentWorldDayNight = {
  cycleSeconds: number;
  phaseOffset: number;
  day: AgentWorldDayNightLook;
  night: AgentWorldDayNightLook;
};

export type AgentWorldEnvironment = {
  background: string;
  /**
   * Per-scene skybox selection, or null for the flat background colour. Scoped to the
   * scene by design — there is deliberately no global sky (see PRODUCT_SPEC section 11).
   */
  sky: AgentWorldSkyId | null;
  /**
   * Per-scene viewing envelope, or null for the host defaults (fog 34–130, camera far
   * 260 — tuned to the ~36-unit showroom). Scene data like `sky`, because a pinned host
   * value breaks real content: the recovered archive worlds span 56 to 1135 units, and
   * the largest cannot be rendered at all inside the default far plane.
   */
  envelope: AgentWorldEnvelope | null;
  /**
   * Per-scene post-processing, or null for the bare renderer. Same contract as `overlay`:
   * a pass must earn its frame budget (§4), so null means no composer even exists and
   * costs nothing — only a scene that asks pays for what it asked for.
   */
  post: AgentWorldPost | null;
  /** Authored IBL look, or null for the backward-compatible automatic host look. */
  lighting: AgentWorldLighting | null;
  /** Optional archived sun/atmosphere cycle over two scene-authored sky/HDRI looks. */
  dayNight: AgentWorldDayNight | null;
  /**
   * Per-scene generative 2D overlay, or null for none. Like `sky`, it is scene data the host
   * renders rather than a global setting — and off by default, because a 2D layer must earn its
   * frame budget (§4). The host draws it in the one shared loop; there is never a second rAF.
   */
  overlay: AgentWorldOverlayId | null;
  ground: {
    visible: boolean;
    size: number;
    color: string;
    grid: boolean;
    gridColor: string;
  };
  physics: {
    gravity: AgentWorldVector3;
  };
};

export type AgentWorldDefinition = {
  schema: typeof GRAPHYSX_AGENT_WORLD_SCHEMA;
  id: string;
  label: string;
  environment?: Partial<AgentWorldEnvironment> & {
    ground?: Partial<AgentWorldEnvironment["ground"]>;
    physics?: Partial<AgentWorldEnvironment["physics"]>;
  };
  entities: AgentWorldEntityDefinition[];
  /** Scene-authored constraints between root-level physics entities. */
  joints?: AgentWorldJointDefinition[];
  /**
   * What a crossing *means*: spawn, ordered checkpoints, laps, clock, finish condition.
   *
   * In the document rather than beside it, so a course's win condition travels through
   * export/save/store/SSE on exactly the same path as its geometry — see the decision record
   * at the head of `agent-world-rules.ts`. Optional and absent by default: a scene with no
   * rules block serialises byte-identically to one authored before this existed.
   */
  rules?: AgentWorldRulesDefinition;
};

export type AgentWorldCommand =
  | { op: "spawn"; entity: AgentWorldEntityDefinition; meshBuild?: MeshConstruction }
  | { op: "spawn-prefab"; prefabId: AgentWorldPrefabId; options?: AgentWorldPrefabOptions }
  | { op: "update"; id: string; patch: AgentWorldEntityPatch }
  | { op: "remove"; id: string }
  | { op: "add-joint"; joint: AgentWorldJointDefinition }
  | { op: "update-joint"; id: string; patch: AgentWorldJointPatch }
  | { op: "remove-joint"; id: string }
  | { op: "attach-behavior"; id: string; behavior: AgentWorldBehavior }
  | { op: "detach-behavior"; id: string; behaviorId: string }
  | { op: "interact"; id: string; interactionId?: string }
  | { op: "steer"; id: string; input: AgentWorldSteerInput }
  | { op: "set-environment"; environment: AgentWorldDefinition["environment"] }
  | { op: "select"; ids: string[] };

export type AgentWorldQuery = {
  ids?: string[];
  type?: AgentWorldEntityType;
  tag?: string;
  labelIncludes?: string;
  within?: { center: AgentWorldVector3; radius: number };
};

export type AgentWorldEntityState = {
  mesh?: { vertexCount: number; triangleCount: number; materialCount: number };
  id: string;
  label: string;
  type: AgentWorldEntityType;
  billboardCycle?: ArchiveBillboardCycleId;
  parentId: string | null;
  position: AgentWorldVector3;
  rotationDegrees: AgentWorldVector3;
  scale: AgentWorldVector3;
  material: AgentWorldMaterial;
  /** Null on non-models; an empty array while a model asset is still loading. */
  materialSlots: AgentWorldModelMaterialSlot[] | null;
  geometry: Required<NonNullable<AgentWorldEntityDefinition["geometry"]>>;
  intensity: number;
  distance: number;
  decay?: number;
  marker: boolean;
  visible: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  /** True when this entity is session-only and will not survive a save or a reload. */
  ephemeral: boolean;
  /** True only for a host-owned transient projection, which authoring tools must ignore. */
  runtimeOwnedTransient: boolean;
  /**
   * For a `trigger`, the ids currently inside it. Absent on everything else. Lets an agent
   * poll "is anything on the finish pad" without replaying the event log.
   */
  occupants?: string[];
  tags: string[];
  behaviors: Array<{ id: string; type: AgentWorldBehavior["type"] }>;
  interactions: Array<{ id: string; label: string; type: AgentWorldInteraction["type"]; targetIds: string[]; impulse?: AgentWorldVector3; relativePoint?: AgentWorldVector3; sound?: string; volume?: number; positional?: boolean; refDistance?: number }>;
  /** Live steering pose and tuning when the entity carries a `steering` block. */
  steering?: {
    driveMode?: "force" | "torque";
    angularSpeedCap?: number;
    waypoints?: NonNullable<AgentWorldSteering["waypoints"]>;
    wander?: WanderDefinition;
    vehicle?: PhysicsVehicleReadout;
    brake?: number;
    headingDegrees: number;
    thrust: number;
    turn: number;
    force: number;
    speedCap: number;
    turnRateDegrees: number;
    kickImpulse: number;
    jumpImpulse: number;
    arrowId: string | null;
    arrowLift: number;
  };
  physics: {
    mode: AgentWorldPhysicsMode;
    mass: number;
    material: AgentWorldPhysicsMaterial;
    boxEdgeRadius?: number;
    linearVelocity: AgentWorldVector3;
    angularVelocity: AgentWorldVector3;
    sleeping: boolean;
    collider: {
      requested: AgentWorldColliderKind | "heightfield";
      effective: AgentWorldColliderKind | "heightfield" | "pending" | "error";
      shapeCount: number;
      vertexCount: number;
      triangleCount: number;
      error?: string;
    };
  } | null;
  path: { pointCount: number; closed: boolean } | null;
  asset: ({
    status: "loading" | "ready" | "error";
    error?: string;
    lodWarning?: string;
    materialOverrideIssues?: AgentWorldModelMaterialOverrideIssue[];
  } & ResolvedAgentWorldModelAsset) | null;
  appearance: Required<AgentAppearance> | null;
  agent: ResolvedAgentWorldAgentProfile | null;
  emitter: (ResolvedAgentWorldEmitter & { liveParticles: number; emittedParticles?: number; completed?: boolean; animation?: NativeEmitterAnimationState }) | null;
  sound: ResolvedAgentWorldSound | null;
  /** Terrain configuration plus the derived collider facts an agent needs to place things. */
  terrain: (ResolvedAgentWorldTerrain & { minimumHeight: number; maximumHeight: number; colliderVertices: number }) | null;
  water: ResolvedAgentWorldWater | null;
  /** Live generative surface configuration, so an agent/editor sees a painted mesh in state(). */
  surface: ResolvedAgentWorldSurface | null;
  /**
   * Flock configuration plus live readings. `leadPosition` and `averageSpeed` are what make
   * the simulation *observable*: a flock that has stalled is visible in `state()` rather than
   * only on screen, so an agent (or a smoke test) can tell "present" from "alive".
   */
  flock: (ResolvedAgentWorldFlock & { memberCount: number; leadPosition: AgentWorldVector3; averageSpeed: number }) | null;
  /**
   * Crowd configuration plus live readings, for the reason the flock reports them: a crowd
   * that has stopped walking must be distinguishable from one that is walking. `pursuerCount`
   * is reported separately from the configured `pursuers` on purpose — rules convert roles at
   * runtime, so the live count is the truth and the config is only where it started.
   */
  crowd: (ResolvedAgentWorldCrowd & { memberCount: number; pursuerCount: number; leadPosition: AgentWorldVector3; averageSpeed: number }) | null;
  /**
   * Formula field configuration plus the derived surface, so an agent can read the curve it
   * produced without re-implementing the archive maths.
   */
  formula: (ResolvedAgentWorldFormula & { moleculeCount: number; minHeight: number | null; maxHeight: number | null }) | null;
  /**
   * DNA configuration plus the live readout — expressed genome, per-tree hues, growth and
   * season phase — so an agent can read what evolution produced without replaying it.
   */
  dna: (ResolvedAgentWorldDna & AgentWorldDnaReadout) | null;
  /**
   * Force field configuration plus live readings, for the same reason the flock reports
   * `averageSpeed`: a field that is present, enabled, and silently affecting nothing — wrong
   * radius, wrong tag filter, every target static — is indistinguishable from a working one
   * unless the runtime says how many things it actually pushed on the last step.
   */
  forceField: (ResolvedAgentWorldForceField & {
    /** Bodies + flocks + emitters the last step's force pass actually applied a non-zero acceleration to. */
    affectedCount: number;
    /** Largest |a| applied on the last step, world units per second squared. */
    peakAcceleration: number;
    /** Line segments the visualiser is drawing. 0 when `visualize` is off. */
    visualVectors: number;
  }) | null;
};

export type AgentWorldInteractionReceipt = {
  sourceId: string;
  interactionId: string;
  label: string;
  type: AgentWorldInteraction["type"];
  targets: Array<{ id: string; visible: boolean; linearVelocity?: AgentWorldVector3 }>;
  /** `play-sound` only: the source that was requested (a sound id or URL). */
  sound?: string;
};

export type AgentWorldEvent = {
  revision: number;
  timeSeconds: number;
  type: string;
  message: string;
  actorId?: string;
};

export type AgentWorldActor = {
  id: string;
  label?: string;
  kind?: "agent" | "human" | "system";
};

export type AgentWorldChangeSet = {
  id?: string;
  actor: AgentWorldActor;
  intent: string;
  expectedRevision?: number;
  commands: AgentWorldCommand[];
};

export type AgentWorldCommitSummary = {
  id: string;
  worldId: string;
  actor: Required<AgentWorldActor>;
  intent: string;
  revision: number;
  commandCount: number;
  timeSeconds: number;
};

/**
 * One thing that happened, addressed by a monotonic sequence number.
 *
 * Distinct from the `recentEvents` telemetry ring, which is a human-readable tail for the
 * editor and is deliberately tiny. This is the machine-facing stream: typed payloads,
 * gap-detectable, and the substrate both the rules layer and a remote relay read from.
 * Without it a consumer polling `state()` can only diff whole worlds and can never know
 * whether it missed something.
 */
export type AgentWorldStreamEvent = {
  sequence: number;
  type: AgentWorldStreamEventType;
  /** Simulation time, so replay and physics agree even when wall-clock does not. */
  atSeconds: number;
  /** Entities this event concerns, so a consumer can filter without parsing a message. */
  entityIds: string[];
  data: Record<string, unknown>;
};

export type AgentWorldStreamEventType =
  | "hunt.defeated"
  | "hunt.infected"
  | "rules.lap"
  | "trigger.enter"
  | "trigger.exit"
  | "crowd.converted"
  | "entity.spawned"
  | "entity.updated"
  | "entity.removed"
  | "joint.added"
  | "joint.updated"
  | "joint.removed"
  | "asset.collider-ready"
  | "asset.collider-error"
  | "asset.ready"
  | "asset.error"
  | "world.loaded"
  | "environment.changed"
  | "commit.applied"
  /** A `play-sound` interaction fired; the host's audio layer turns it into a one-shot. */
  | "interaction.sound";

export type AgentWorldEventPage = {
  events: AgentWorldStreamEvent[];
  /** Highest sequence issued so far; pass it back as `since` to continue. */
  sequence: number;
  /**
   * True when the requested `since` had already fallen out of the buffer, so events were
   * missed. A consumer that sees this must resynchronise from `state()` rather than
   * assuming it has a complete picture — silently returning a partial list is how a rules
   * layer loses a lap and nobody finds out for a week.
   */
  dropped: boolean;
};

export type AgentWorldCommitReceipt = {
  commit: AgentWorldCommitSummary;
  outputs: unknown[];
};

export type AgentWorldState = {
  /** Host measurements only; absent from portable scene documents. */
  diagnostics?: RenderDiagnosticSnapshot | null;
  schema: typeof GRAPHYSX_AGENT_WORLD_STATE_SCHEMA;
  apiVersion: "2.0";
  world: { id: string; label: string };
  revision: number;
  elapsedSeconds: number;
  /** Total generative-surface redraws so far — climbs with the frame loop while surfaces run. */
  surfaceRedraws: number;
  paused: boolean;
  entityCount: number;
  jointCount: number;
  selectedIds: string[];
  environment: AgentWorldEnvironment;
  bounds: { minimum: AgentWorldVector3; maximum: AgentWorldVector3 } | null;
  entities: AgentWorldEntityState[];
  joints: AgentWorldJointState[];
  recentEvents: AgentWorldEvent[];
  recentCommits: AgentWorldCommitSummary[];
  savedWorlds: string[];
  capabilities: readonly string[];
};

export type AgentWorldResult<T = unknown> = {
  ok: boolean;
  revision: number;
  value?: T;
  error?: string;
};

export type AgentWorldObservation = AgentWorldState & { matches?: AgentWorldEntityState[] };

/** Stable host-facing contract implemented by window.__GRAPHYSX__. */
export type GraphysXAgentWorldApi = {
  readonly schema: "graphysx.agent-api/v2";
  readonly worldSchema: typeof GRAPHYSX_AGENT_WORLD_SCHEMA;
  readonly levelSchema: typeof GRAPHYSX_AGENT_LEVEL_SCHEMA;
  readonly version: "2.0";
  readonly capabilities: readonly string[];
  readonly levels: GraphysXAgentLevelApi;
  /**
   * The media library: runtime imports from the local asset store (datalake browse,
   * import, upload). Store-backed and async, unlike the curated lists below — offline
   * it reports `status().online === false` and the library holds built-ins only.
   */
  readonly media: GraphysXAgentMediaApi;
  /** Curated catalog plus any media-library imports registered this session. */
  assets(): readonly AgentWorldAssetDescriptor[];
  textures(): readonly AgentWorldTextureDescriptor[];
  /** The curated per-scene skybox sets recovered from the archive. */
  skies(): readonly AgentWorldSkyDescriptor[];
  /** Curated, vendored reflection environments with license provenance. */
  hdris(): readonly AgentWorldHdriDescriptor[];
  /** The generative surface sketches an entity can carry via `entity.surface.sketch`. */
  surfaces(): readonly AgentWorldSurfaceDescriptor[];
  /** The curated particle-emitter presets decoded from the TV3D archive library. */
  emitters(): readonly AgentWorldEmitterDescriptor[];
  /** The archive sound samples plus any media-library imports, for `sound` entities. */
  sounds(): readonly AgentWorldSoundDescriptor[];
  /** The curated heightmaps, with provenance, for spawning `terrain` entities. */
  heightmaps(): readonly AgentWorldHeightmapDescriptor[];
  /** The curated boid-flock presets recovered from the Nature-of-Code sketches. */
  flocks(): readonly AgentWorldFlockDescriptor[];
  /** The curated crowd presets adapted from the race scene's NPC population. */
  crowds(): readonly AgentWorldCrowdDescriptor[];
  /** The curated force-field presets recovered from the same Nature-of-Code sketches. */
  forceFields(): readonly AgentWorldForceFieldDescriptor[];
  /** The recovered Math Game formula presets (Scene3D/Formulas.cpp). */
  formulas(): readonly AgentWorldFormulaDescriptor[];
  /** The recovered Living Forest genome presets (nature-lab.ts). */
  dna(): readonly AgentWorldDnaDescriptor[];
  importLegacyXml(xml: string, options?: AgentWorldLegacyXmlOptions): AgentWorldResult<{
    state: AgentWorldState;
    sourceEntityCount: number;
    convertedEntityCount: number;
    warnings: string[];
  }>;
  /** Export the active authored document, or a supplied v2 definition, through the explicit Scene3D v1.2 subset. */
  exportLegacyXml(definition?: AgentWorldDefinition): AgentWorldResult<AgentWorldLegacyXmlExportConversion>;
  open(): boolean;
  demo(): AgentWorldResult<AgentWorldState>;
  state(): AgentWorldState | null;
  create(definition: AgentWorldDefinition): AgentWorldResult<AgentWorldState>;
  clear(id?: string, label?: string): AgentWorldResult<AgentWorldState>;
  spawn(entity: AgentWorldEntityDefinition): AgentWorldResult<AgentWorldEntityState>;
  update(id: string, patch: AgentWorldEntityPatch): AgentWorldResult<AgentWorldEntityState>;
  remove(id: string): AgentWorldResult<string[]>;
  addJoint(joint: AgentWorldJointDefinition): AgentWorldResult<AgentWorldJointState>;
  updateJoint(id: string, patch: AgentWorldJointPatch): AgentWorldResult<AgentWorldJointState>;
  removeJoint(id: string): AgentWorldResult<string>;
  attachBehavior(id: string, behavior: AgentWorldBehavior): AgentWorldResult<{ entityId: string; behaviorId: string }>;
  detachBehavior(id: string, behaviorId: string): AgentWorldResult<string>;
  interact(id: string, interactionId?: string): AgentWorldResult<AgentWorldInteractionReceipt>;
  steer(id: string, input: AgentWorldSteerInput): AgentWorldResult<AgentWorldSteerReceipt>;
  /** Non-documentary continuous controls; no impulses or configuration edits. */
  steerLive(id: string, input: Pick<AgentWorldSteerInput, "headingDegrees" | "thrust" | "turn" | "brake">): AgentWorldResult<AgentWorldSteerReceipt>;
  /** Transient local-axis FlightX controls. No authored revisions or phantom saved keys. */
  pilotLive(id: string, input: FlightInput): AgentWorldResult<{ subjectId: string; input: Required<Omit<FlightInput, "reset">> }>;
  /** Transient 0.75..1 steering slowdown, without authored edits or body rebuilds. */
  setSlowdownLive(id: string, speedFactor: number): AgentWorldResult<{ subjectId: string; speedFactor: number }>;
  prefabs(): readonly AgentWorldPrefabDescriptor[];
  spawnPrefab(prefabId: AgentWorldPrefabId, options?: AgentWorldPrefabOptions): AgentWorldResult<AgentWorldPrefabInstance>;
  starters(): readonly AgentWorldStarterDescriptor[];
  loadStarter(starterId: AgentWorldStarterId, options?: AgentWorldStarterOptions): AgentWorldResult<AgentWorldState>;
  transaction(commands: AgentWorldCommand[]): AgentWorldResult<unknown[]>;
  commit(changeSet: AgentWorldChangeSet): AgentWorldResult<AgentWorldCommitReceipt>;
  history(sinceRevision?: number): AgentWorldCommitSummary[];
  /**
   * The typed event stream since a sequence number. The substrate for a rules layer and for
   * a relay sending deltas instead of whole documents.
   */
  events(since?: number): AgentWorldEventPage;
  /**
   * The rules layer. `get`/`set` are scene data and round-trip; `status`/`reset` are the live
   * run and do not. A scene with no rules block answers `null` rather than an empty run — the
   * difference between "this course has no win condition" and "you have not won yet" matters
   * to anything rendering it.
   */
  rules: {
    get(): AgentWorldRulesDefinition | null;
    set(rules: AgentWorldRulesDefinition | null): AgentWorldResult<AgentWorldRunStatus | null>;
    status(): AgentWorldRunStatus | null;
    /** Ranked per-racer runs, or null when the rules declare no `subjects`. */
    standings(): AgentWorldSubjectRun[] | null;
    reset(): AgentWorldResult<AgentWorldRunStatus | null>;
  };
  undo(): AgentWorldResult<AgentWorldState>;
  redo(): AgentWorldResult<AgentWorldState>;
  select(ids: string[]): string[];
  query(query?: AgentWorldQuery): AgentWorldEntityState[];
  observe(query?: AgentWorldQuery): AgentWorldObservation | null;
  pause(paused: boolean): AgentWorldResult<boolean>;
  step(seconds?: number): AgentWorldResult<number>;
  /** Full runtime snapshot, ephemeral entities included. */
  export(): AgentWorldDefinition | null;
  /** The persistable document: authored content only, session spawns dropped. */
  exportDocument(): AgentWorldDefinition | null;
  save(name: string): AgentWorldResult<string>;
  load(nameOrDefinition: string | AgentWorldDefinition): AgentWorldResult<AgentWorldState>;
};

type ResolvedEntity = {
  id: string;
  label: string;
  type: AgentWorldEntityType;
  parentId: string | null;
  billboardCycle?: ArchiveBillboardCycleId;
  transform: AgentWorldTransform;
  material: AgentWorldMaterial;
  modelMaterialOverrides: AgentWorldModelMaterialOverrides;
  geometry: Required<NonNullable<AgentWorldEntityDefinition["geometry"]>>;
  path: Required<AgentWorldSplinePath> | null;
  mesh: AgentWorldInlineMesh | null;
  asset: ResolvedAgentWorldModelAsset | null;
  appearance: Required<AgentAppearance> | null;
  agent: ResolvedAgentWorldAgentProfile | null;
  emitter: ResolvedAgentWorldEmitter | null;
  sound: ResolvedAgentWorldSound | null;
  terrain: ResolvedAgentWorldTerrain | null;
  water: ResolvedAgentWorldWater | null;
  flock: ResolvedAgentWorldFlock | null;
  crowd: ResolvedAgentWorldCrowd | null;
  forceField: ResolvedAgentWorldForceField | null;
  formula: ResolvedAgentWorldFormula | null;
  dna: ResolvedAgentWorldDna | null;
  surface: ResolvedAgentWorldSurface | null;
  steering: ResolvedAgentWorldSteering | null;
  physics: ResolvedAgentWorldPhysics | null;
  intensity: number;
  distance: number;
  decay: number;
  marker: boolean;
  visible: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
  ephemeral: boolean;
  tags: string[];
  behaviors: Array<AgentWorldBehavior & { id: string }>;
  interactions: Array<AgentWorldInteraction & { id: string; label: string }>;
};

const VALIDATED_BODY = Object.freeze({}) as PhysicsBodyHandle;

// Test the sphere against the actual oriented trigger, including height and corners.
// TargetLooper moves the box to the next point before the next physics tick.
function ballTouchesBox(ball: RuntimeEntity, box: RuntimeEntity, center: Vector3): boolean {
  const delta = ball.object.position.clone().sub(center).applyQuaternion(box.object.quaternion.clone().invert());
  const { width, height, depth } = box.definition.geometry;
  const scale = box.object.scale;
  const dx = Math.max(0, Math.abs(delta.x) - width * Math.abs(scale.x) / 2);
  const dy = Math.max(0, Math.abs(delta.y) - height * Math.abs(scale.y) / 2);
  const dz = Math.max(0, Math.abs(delta.z) - depth * Math.abs(scale.z) / 2);
  const radius = ball.definition.geometry.radius * Math.max(...ball.definition.transform.scale.map(Math.abs));
  return dx * dx + dy * dy + dz * dz <= radius * radius;
}

/** Unity Level01's upright capsule can also advance the Enemy1 target. */
function ballz18CharacterTouchesMarker(character: RuntimeEntity, marker: RuntimeEntity, center: Vector3): boolean {
  const scale = character.object.scale, geometry = character.definition.geometry;
  const radius = geometry.radius * Math.max(Math.abs(scale.x), Math.abs(scale.z));
  const halfHeight = Math.max(0, geometry.height * Math.abs(scale.y) / 2 - radius);
  const inverse = marker.object.quaternion.clone().invert();
  const local = character.object.position.clone().sub(center).applyQuaternion(inverse);
  const axis = new Vector3(0, halfHeight, 0).applyQuaternion(character.object.quaternion).applyQuaternion(inverse);
  const half = new Vector3(marker.definition.geometry.width, marker.definition.geometry.height, marker.definition.geometry.depth)
    .multiply(marker.object.scale).multiplyScalar(.5);
  half.set(Math.abs(half.x), Math.abs(half.y), Math.abs(half.z));
  // Distance between the capsule's axis segment and the oriented trigger.
  const squaredDistance = (t: number) => {
    const p = local.clone().addScaledVector(axis, t);
    return Math.max(0, Math.abs(p.x) - half.x) ** 2
      + Math.max(0, Math.abs(p.y) - half.y) ** 2
      + Math.max(0, Math.abs(p.z) - half.z) ** 2;
  };
  let lo = -1, hi = 1;
  for (let i = 0; i < 16; i++) {
    const left = (lo * 2 + hi) / 3, right = (lo + hi * 2) / 3;
    if (squaredDistance(left) <= squaredDistance(right)) hi = right;
    else lo = left;
  }
  return Math.min(squaredDistance(-1), squaredDistance(1), squaredDistance((lo + hi) / 2)) <= radius ** 2;
}

type RuntimeEntity = {
  waypointReadyAt?: number;
  wander?: WanderSteering;
  visualMaterials: Array<{ material: MeshStandardMaterial; emissiveIntensity: number }>;
  energyMaterials: MeshStandardMaterial[];
  playgroundMaterials: MeshStandardMaterial[];
  visualLights: Array<{ light: AmbientLight | DirectionalLight | PointLight; intensity: number }>;
  emissionModulated: boolean;
  lightModulated: boolean;
  flightPose?: FlightPose;
  ballz18Navigator?: Ballz18Navigator;
  /** Game effect, deliberately absent from authored/exported definitions. */
  slowdownFactor: number;
  definition: ResolvedEntity;
  object: Object3D;
  body: PhysicsBodyHandle | null;
  assetState: AgentWorldEntityState["asset"];
  collisionMesh: AgentWorldModelCollisionMesh | null;
  colliderStats: { effective: AgentWorldColliderKind | "heightfield" | "pending"; shapeCount: number; vertexCount: number; triangleCount: number } | null;
  colliderError: string | null;
  colliderLoading: boolean;
  colliderLoadVersion: number;
};

type ResolvedAgentWorldJoint = Required<AgentWorldJointDefinition>;

type RuntimeJoint = {
  definition: ResolvedAgentWorldJoint;
  handle: PhysicsJointHandle | null;
};

/**
 * The cached per-consumer `externalAcceleration` closure for the force-field pass, plus the
 * mutable state it reads. The closure is created once per entity and reused every step —
 * only `tags`, `channel` and the two matrices are refreshed — so installing a hook never
 * allocates after the first frame an entity is steered.
 */
type ForceFieldHookState = {
  tags: string[];
  channel: "affectsFlocks" | "affectsParticles";
  toWorld: Matrix4;
  toLocal: Matrix4;
  hook: (localPosition: Vector3, localVelocity: Vector3, out: Vector3) => void;
};

type ResolvedAgentWorldPhysics = {
  mode: AgentWorldPhysicsMode;
  mass: number;
  principalInertia?: AgentWorldVector3;
  boxEdgeRadius?: number;
  material: AgentWorldPhysicsMaterial;
  friction: number;
  restitution: number;
  linearVelocity: AgentWorldVector3;
  angularVelocity: AgentWorldVector3;
  linearDamping?: number;
  angularDamping?: number;
  gravityScale?: number;
  collider: AgentWorldColliderKind;
};

const DEFAULT_TRANSFORM: AgentWorldTransform = {
  position: [0, 0, 0],
  rotationDegrees: [0, 0, 0],
  scale: [1, 1, 1]
};

const DEFAULT_MATERIAL: AgentWorldMaterial = {
  color: "#7de6c3",
  emissive: "#071f23",
  emissiveIntensity: 0.3,
  roughness: 0.55,
  metalness: 0.08,
  opacity: 1,
  wireframe: false,
  texture: null,
  normalTexture: null,
  normalScale: 1,
  shader: null
};

const DEFAULT_GEOMETRY = {
  width: 1,
  height: 1,
  depth: 1,
  radius: 0.5,
  tube: 0.12,
  radialSegments: 24
};

const DEFAULT_ENVIRONMENT: AgentWorldEnvironment = {
  background: "#07141d",
  sky: null,
  envelope: null,
  post: null,
  lighting: null,
  dayNight: null,
  overlay: null,
  ground: {
    visible: true,
    size: 36,
    color: "#102b2c",
    grid: true,
    gridColor: "#4aa998"
  },
  physics: { gravity: [0, -9.81, 0] }
};

export const GRAPHYSX_AGENT_CAPABILITIES = [
  "world.create",
  "world.clear",
  "entity.spawn",
  "entity.update",
  "entity.remove",
  "entity.model",
  "entity.mesh",
  "entity.mesh-construction",
  "entity.mesh-range-edit",
  "entity.pixel-edit",
  "material.texture.inline",
  "entity.agent-avatar",
  "asset.list",
  "material.texture",
  "material.shader.archive-meshlight",
  "material.shader.archive-ppl",
  "material.shader.archive-playground",
  "model.material-slots",
  "texture.list",
  "environment.sky",
  "environment.lighting",
  "environment.hdri",
  "environment.day-night",
  "sky.list",
  "hdri.list",
  "entity.emitter",
  "emitter.list",
  "entity.sound",
  "sound.list",
  "entity.terrain",
  "heightmap.list",
  "terrain.collider",
  "entity.water",
  "water.reflection",
  "entity.flock",
  "flock.list",
  "simulation.flocking",
  "entity.crowd",
  "crowd.list",
  "simulation.crowd",
  "entity.force-field",
  "force-field.list",
  "simulation.force-fields",
  "physics.rigid-body",
  "physics.joint.fixed",
  "physics.joint.revolute",
  "physics.joint.rope",
  "physics.joint.prismatic",
  "physics.collider.convex-hull",
  "physics.collider.trimesh",
  "spline.path",
  "behavior.follow-spline",
  "behavior.keyframes",
  "behavior.flight",
  "behavior.attach",
  "behavior.detach",
  "interaction.trigger",
  "interaction.impulse",
  "interaction.sound",
  "control.steer",
  "control.pilot-live",
  "prefab.list",
  "prefab.spawn",
  "starter.list",
  "starter.load",
  "scene.query",
  "scene.observe",
  "scene.select",
  "transaction.atomic",
  "transaction.undo",
  "transaction.redo",
  "collaboration.commit",
  "collaboration.history",
  "time.pause",
  "time.step",
  "snapshot.export",
  "legacy.xml.export",
  "snapshot.save",
  "snapshot.load",
  "events.stream",
  ...GRAPHYSX_AGENT_RULES_CAPABILITIES,
  ...GRAPHYSX_AGENT_LEVEL_CAPABILITIES
] as const;

export const GRAPHYSX_AGENT_DEMO_WORLD: AgentWorldDefinition = {
  schema: GRAPHYSX_AGENT_WORLD_SCHEMA,
  id: "graphysx-agent-constellation",
  label: "Agent Constellation",
  environment: {
    background: "#040c18",
    ground: { visible: true, size: 38, color: "#0e2730", grid: true, gridColor: "#3aa9ba" }
  },
  entities: [
    { id: "ambient", type: "ambient-light", intensity: 0.7, material: { color: "#8abdd2" } },
    { id: "sun", type: "directional-light", intensity: 2.8, transform: { position: [-9, 14, 11] }, material: { color: "#fff3d5" }, castShadow: true },
    { id: "core-light", type: "point-light", intensity: 7, distance: 24, transform: { position: [0, 3.4, 0] }, material: { color: "#ff7a59", emissive: "#ff4b30" } },
    { id: "core", label: "Pulsing Core", type: "icosahedron", transform: { position: [0, 3.4, 0], scale: [1.4, 1.4, 1.4] }, material: { color: "#ff8066", emissive: "#7a190d", emissiveIntensity: 1.4, metalness: 0.35 }, tags: ["focus", "energy"], behaviors: [{ type: "spin", axis: "y", speedDegrees: 28 }, { type: "pulse", minimumScale: 0.9, maximumScale: 1.12, frequencyHz: 0.35 }], interactions: [{ id: "toggle-halo", label: "Toggle core halo", type: "toggle-visibility", targetIds: ["halo"] }] },
    { id: "halo", label: "Core Halo", type: "torus", transform: { position: [0, 3.4, 0], rotationDegrees: [90, 0, 0], scale: [2.6, 2.6, 2.6] }, geometry: { radius: 0.5, tube: 0.035, radialSegments: 64 }, material: { color: "#7af4ff", emissive: "#16758a", emissiveIntensity: 1.5, metalness: 0.7 }, tags: ["energy"], behaviors: [{ type: "spin", axis: "z", speedDegrees: 18 }] },
    ...Array.from({ length: 7 }, (_, index): AgentWorldEntityDefinition => ({
      id: `orbiter-${index + 1}`,
      label: `Agent Orbiter ${index + 1}`,
      type: index % 2 === 0 ? "sphere" : "icosahedron",
      geometry: { radius: 0.32 + (index % 3) * 0.07 },
      transform: { position: [0, 2.2 + (index % 3) * 1.15, 0] },
      material: {
        color: index % 2 === 0 ? "#72e9ff" : "#8df5bb",
        emissive: index % 2 === 0 ? "#0b6178" : "#176b3d",
        emissiveIntensity: 0.9,
        metalness: 0.25
      },
      tags: ["orbiter", index % 2 === 0 ? "sensor" : "builder"],
      behaviors: [{ type: "orbit", center: [0, 2.2 + (index % 3) * 1.15, 0], radius: 5 + (index % 3) * 1.65, speedDegrees: 13 + index * 2.8, phaseDegrees: index * (360 / 7) }, { type: "spin", axis: "y", speedDegrees: 35 }]
    })),
    ...[-7.5, -3.75, 3.75, 7.5].map((x, index): AgentWorldEntityDefinition => ({
      id: `signal-${index + 1}`,
      label: `Signal Tower ${index + 1}`,
      type: "cylinder",
      geometry: { radius: 0.42, height: 3 + index * 0.55, radialSegments: 12 },
      transform: { position: [x, 1.5 + index * 0.275, -6.5], scale: [1, 1, 1] },
      material: { color: "#294b62", emissive: "#1a7896", emissiveIntensity: 0.7, metalness: 0.48 },
      tags: ["tower", "infrastructure"],
      behaviors: [{ type: "bob", axis: "y", amplitude: 0.18, frequencyHz: 0.22, phaseDegrees: index * 60 }]
    }))
  ]
};

/** `hostBody()` id of the environment ground plane (present while the ground is visible). */
export const AGENT_WORLD_HOST_GROUND_ID = "@ground";

/** Where an authoritative host (the world service) says an entity is. */
export type AgentWorldHostPose = {
  id: string;
  position: AgentWorldVector3;
  /** x, y, z, w */
  quaternion: readonly [number, number, number, number];
};

export class AgentWorldRuntime {
  readonly group = new Group();
  private readonly worldRoot = new Group();
  private readonly environmentRoot = new Group();
  private readonly physicsWorld: PhysicsEngine;
  private entities = new Map<string, RuntimeEntity>();
  /**
   * Host-owned, non-authoring entity sets such as live-session presence avatars.
   *
   * These are ordinary runtime entities (and therefore render/update in the one shared
   * loop), but reconciling them must not advance the authored revision or enter undo/redo
   * snapshots. `ephemeral` alone is intentionally not enough for that distinction: a ball
   * thrown during a visit is ephemeral too, and ordinary undo must preserve that live state.
   */
  private transientEntityScopes = new Map<string, Set<string>>();
  private joints = new Map<string, RuntimeJoint>();
  private readonly ballz2015SliderDrive = new Ballz2015SliderDrive();
  private readonly savedWorlds = new Map<string, AgentWorldDefinition>();
  private readonly splineChordClocks = new WeakMap<AgentWorldFollowSplineBehavior, {
    path: Required<AgentWorldSplinePath>;
    lookAhead: number;
    clock: ReturnType<typeof createSplineChordClock>;
  }>();
  private readonly history: AgentWorldDefinition[] = [];
  private readonly redoHistory: AgentWorldDefinition[] = [];
  private readonly events: AgentWorldEvent[] = [];
  private readonly commits: AgentWorldCommitSummary[] = [];
  /** Trigger id → ids currently inside it, so each crossing fires once rather than per frame. */
  private readonly triggerOccupants = new Map<string, Set<string>>();
  /**
   * The machine-facing event stream. 512 is chosen to comfortably outlast a slow consumer
   * polling a few times a second; overflow is reported through `dropped` rather than hidden.
   */
  private readonly stream: AgentWorldStreamEvent[] = [];
  private readonly streamListeners = new Set<(event: AgentWorldStreamEvent) => void>();
  private streamSequence = 0;
  /** Working graph for validation. Existing entity definitions are copied on first write. */
  private validatingCommands: Set<RuntimeEntity> | null = null;
  private pendingCommandEvents: Omit<AgentWorldStreamEvent, "sequence">[] | null = null;
  /**
   * The rules layer's own state. `rules` is scene data (it round-trips); `run` is *session*
   * state and deliberately does not — a saved course carries its win condition, never a
   * half-finished attempt at it. Same distinction the store already draws between authoring
   * a scene and living in one.
   */
  private rules: AgentWorldRulesDefinition | null = null;
  private run: AgentWorldRunStatus | null = null;
  private lastLapTrace: LastLapTrace | null = null;
  private arduinoEffects: ArduinoGameEffects | null = null;
  private pathRescue: PathRescue | null = null;
  private showLapTrace = false;
  /**
   * Multiplayer: one run per race subject (`rules.subjects`), advanced from the same event
   * pages as `run`. `run` is always the PRIMARY subject's entry in here when this is
   * non-null, so every single-subject consumer stays correct without knowing races exist.
   */
  private subjectRuns: Map<string, { subject: AgentWorldRaceSubject; run: AgentWorldRunStatus }> | null = null;
  private rulesCursor = 0;
  private finishContactActive = false;
  private pickupOrigin: Vector3 | undefined;
  private huntTurn = -1;
  private huntShots = new Map<string, { born: number; previous: HuntVector }>();
  private definition: AgentWorldDefinition = deepClone(GRAPHYSX_AGENT_DEMO_WORLD);
  private environment: AgentWorldEnvironment = deepClone(DEFAULT_ENVIRONMENT);
  private selectedIds: string[] = [];
  private revision = 0;
  private elapsedSeconds = 0;
  private unityRemainder = 0;
  private paused = false;
  private entitySequence = 0;
  private behaviorSequence = 0;
  private interactionSequence = 0;
  private prefabSequence = 0;
  private commitSequence = 0;
  private groundBody: PhysicsBodyHandle | null = null;
  /**
   * What each force field touched on the last completed step, keyed by field id. Written by
   * {@link applyForceFields} and read only by `state()`, so a field that is present but inert
   * is distinguishable from one that is working — the flock's `averageSpeed` lesson applied to
   * a system whose whole job is invisible.
   */
  private readonly forceFieldReadings = new Map<string, { affected: Set<string>; peak: number }>();
  /**
   * Scratch for the per-step force pass. Owned here so the steady-state loop reuses these
   * instead of allocating: together with {@link forceFieldActive}, {@link forceFieldInverses}
   * and {@link forceFieldHooks} it makes the pass allocation-free once the scene has settled —
   * new objects appear only when a field or steered consumer first shows up, never per step.
   */
  private readonly forceFieldScratch = {
    localPoint: new Vector3(),
    localVelocity: new Vector3(),
    localAcceleration: new Vector3(),
    worldA: new Vector3(),
    worldB: new Vector3(),
    worldPoint: new Vector3(),
    worldVelocity: new Vector3(),
    worldAcceleration: new Vector3(),
    hookWorldPoint: new Vector3(),
    hookWorldVelocity: new Vector3(),
    hookWorldAcceleration: new Vector3(),
    force: new Vector3(),
  };
  /** Caller-owned read buffers keep the adapter boundary allocation-free in the frame loop. */
  private readonly physicsScratch = {
    transform: { position: new Vector3(), rotation: new Quaternion() },
    linearVelocity: new Vector3(),
    angularVelocity: new Vector3(),
    triggerAabb: { min: new Vector3(), max: new Vector3() } satisfies PhysicsAabb,
    moverAabb: { min: new Vector3(), max: new Vector3() } satisfies PhysicsAabb,
  };
  /** The enabled fields this step, rebuilt in place each pass rather than spread+filtered. */
  private readonly forceFieldActive: RuntimeEntity[] = [];
  /** Scratch for the steering pass — direction/impulse math without per-frame allocation. */
  private readonly steeringScratch = new Vector3();
  private readonly vehicleYaw = new Quaternion();
  private readonly vehicleSpin = new Quaternion();
  private readonly vehicleUpAxis = new Vector3(0, 1, 0);
  private readonly vehicleAxle = new Vector3(1, 0, 0);
  /** Field id → cached world→local matrix, refreshed (not reallocated) every step. */
  private readonly forceFieldInverses = new Map<string, Matrix4>();
  /** Consumer entity id → its cached hook closure; pruned when the entity disappears. */
  private readonly forceFieldHooks = new Map<string, ForceFieldHookState>();
  /** Total generative-surface redraws — a smoke asserts this climbs with frameCount (one loop). */
  private surfaceRedraws = 0;

  hostDiagnostics: (() => RenderDiagnosticSnapshot) | null = null;

  constructor(
    definition: AgentWorldDefinition = GRAPHYSX_AGENT_DEMO_WORLD,
    physicsWorld: PhysicsEngine = new RapierPhysicsEngine({
      gravity: vectorFromTuple(DEFAULT_ENVIRONMENT.physics.gravity),
      allowSleep: true,
    }),
    private readonly modelRenderer?: WebGLRenderer,
  ) {
    this.physicsWorld = physicsWorld;
    this.group.name = "GraphysXAgentWorldV2";
    this.worldRoot.name = "AgentEntities";
    this.environmentRoot.name = "AgentEnvironment";
    this.group.add(this.environmentRoot, this.worldRoot);
    this.loadDefinition(definition, "initial");
    this.recordEvent("world.created", `Created ${this.definition.label}`);
  }

  getEnvironment(): AgentWorldEnvironment {
    return deepClone(this.environment);
  }

  /** Editor overlay only, never part of the serialized physics state. */
  physicsDebugLines(): Float32Array | undefined { return this.physicsWorld.debugLines?.(); }

  /** Simulation clock without allocating the full public state snapshot (host atmosphere). */
  getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  /**
   * Host seam: the physics body behind an entity, or null when it has none. A server running
   * game rules on top of the scene uses it with the engine it constructed this runtime with.
   */
  hostBody(id: string): PhysicsBodyHandle | null {
    if (id === AGENT_WORLD_HOST_GROUND_ID) return this.groundBody;
    return this.entities.get(id)?.body ?? null;
  }

  /**
   * Host seam: set the simulation clock when restoring a saved world, so time-driven behaviors
   * (orbit, bob, pulse, splines) resume in phase. Not an editing command: no event, no undo.
   */
  hostRestoreClock(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Restored clock must be a finite non-negative number");
    this.elapsedSeconds = seconds;
  }

  /**
   * Viewer seam: place entities where an authoritative host says they are. No revision, undo
   * entry or event is recorded: the pose is presentation, the host owns the truth. Use while
   * paused; a local step would move dynamic bodies again. Unknown ids are skipped. Returns how
   * many entities moved.
   */
  applyHostPoses(poses: readonly AgentWorldHostPose[]): number {
    let applied = 0;
    for (const pose of poses) {
      const runtime = this.entities.get(pose.id);
      if (!runtime) continue;
      const [x, y, z] = pose.position;
      const [qx, qy, qz, qw] = pose.quaternion;
      if (![x, y, z, qx, qy, qz, qw].every(Number.isFinite)) continue;
      runtime.object.position.set(x, y, z);
      runtime.object.quaternion.set(qx, qy, qz, qw).normalize();
      if (runtime.body) {
        this.physicsWorld.writeTransform(runtime.body, { position: runtime.object.position, rotation: runtime.object.quaternion }, false);
      }
      applied += 1;
    }
    return applied;
  }

  /** The generative 2D overlays a scene can select. Off (null) is always also valid. */
  listOverlays(): readonly AgentWorldOverlayDescriptor[] {
    return GRAPHYSX_AGENT_WORLD_OVERLAYS;
  }

  /** The generative surface sketches an entity can carry via `entity.surface.sketch`. */
  listSurfaces(): readonly AgentWorldSurfaceDescriptor[] {
    return GRAPHYSX_AGENT_WORLD_SURFACES;
  }

  listSkies(): readonly AgentWorldSkyDescriptor[] {
    return deepClone(allAgentWorldSkies());
  }

  listHdris(): readonly AgentWorldHdriDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_HDRIS) as AgentWorldHdriDescriptor[];
  }

  /** The archive particle-emitter presets, as scene vocabulary. */
  listEmitters(): readonly AgentWorldEmitterDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_EMITTERS) as AgentWorldEmitterDescriptor[];
  }

  /** The curated heightmaps recovered from the archive, as terrain vocabulary. */
  listHeightmaps(): readonly AgentWorldHeightmapDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_HEIGHTMAPS) as AgentWorldHeightmapDescriptor[];
  }

  /** The boid-flock presets graduated from the Nature-of-Code sketches, as scene vocabulary. */
  /** The recovered Math Game formula presets. */
  listFormulas(): readonly AgentWorldFormulaDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_FORMULAS) as AgentWorldFormulaDescriptor[];
  }

  /** The recovered Living Forest genome presets. */
  listDna(): readonly AgentWorldDnaDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_DNA) as AgentWorldDnaDescriptor[];
  }

  listFlocks(): readonly AgentWorldFlockDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_FLOCKS) as AgentWorldFlockDescriptor[];
  }

  /** The crowd presets adapted from the race scene's NPC population. */
  listCrowds(): readonly AgentWorldCrowdDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_CROWDS) as AgentWorldCrowdDescriptor[];
  }

  /** The force-field presets graduated from the Nature-of-Code sketches, as scene vocabulary. */
  listForceFields(): readonly AgentWorldForceFieldDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_FORCE_FIELDS) as AgentWorldForceFieldDescriptor[];
  }

  listAssets(): readonly AgentWorldAssetDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_ASSETS);
  }

  listTextures(): readonly AgentWorldTextureDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_TEXTURES);
  }

  create(definition: AgentWorldDefinition): AgentWorldResult<AgentWorldState> {
    try {
      validateWorldDefinition(definition);
      for (const entity of definition.entities) assertModulateTargets(entity);
    } catch (error) {
      this.recordEvent("world.rejected", error instanceof Error ? error.message : String(error));
      return this.failure(error);
    }
    return this.replaceDefinition(definition);
  }

  private replaceDefinition(definition: AgentWorldDefinition): AgentWorldResult<AgentWorldState> {
    const before = this.exportHistoryDefinition();
    const beforeSelection = [...this.selectedIds];
    const beforeElapsedSeconds = this.elapsedSeconds;
    try {
      this.loadDefinition(definition);
      this.history.push(before);
      if (this.history.length > 40) this.history.shift();
      this.redoHistory.length = 0;
      this.revision += 1;
      this.recordEvent("world.created", `Created ${this.definition.label}`);
      return this.success(this.getState());
    } catch (error) {
      // Loading is intentionally strict and may discover a bad parent reference
      // after it has started rebuilding. Restore the prior world so create/load
      // remain atomic from an agent's point of view.
      this.loadDefinition(before, "rollback");
      this.selectedIds = beforeSelection;
      this.elapsedSeconds = beforeElapsedSeconds;
      this.updateSimulation(0);
      this.recordEvent("world.rejected", error instanceof Error ? error.message : String(error));
      return this.failure(error);
    }
  }

  clear(id = "untitled-agent-world", label = "Untitled Agent World"): AgentWorldResult<AgentWorldState> {
    return this.create({ schema: GRAPHYSX_AGENT_WORLD_SCHEMA, id, label, environment: this.environment, entities: [] });
  }

  spawn(entity: AgentWorldEntityDefinition): AgentWorldResult<AgentWorldEntityState> {
    const result = this.transaction([{ op: "spawn", entity }]);
    return result.ok
      ? this.success(this.getEntityState(String(result.value?.[0])))
      : this.failure(result.error ?? "Spawn failed");
  }

  /**
   * Replaces one host-owned set of ephemeral entities without creating authored history.
   *
   * Live membership and presence are transport state, not scene edits. They still use the
   * exact same entity resolver, scene graph, materials, behaviors, disposal, and frame loop
   * as authored entities; this method changes only their revision/history semantics. A
   * stable scope lets the owner reconcile a complete set after reconnect or `world.loaded`.
   */
  reconcileTransientEntities(
    scope: string,
    definitions: AgentWorldEntityDefinition[],
  ): AgentWorldResult<AgentWorldEntityState[]> {
    const safeScope = scope.trim();
    if (!safeScope || safeScope.length > 80) return this.failure("A transient entity scope must be 1 to 80 characters");
    if (!Array.isArray(definitions)) return this.failure("Transient entities must be an array");

    const previousIds = new Set(this.transientEntityScopes.get(safeScope) ?? []);
    const previousDefinitions = [...previousIds]
      .map((id) => this.entities.get(id)?.definition)
      .filter((definition): definition is ResolvedEntity => Boolean(definition))
      .map((definition) => serializeEntity(definition));
    const desiredIds = new Set<string>();

    try {
      for (const definition of definitions) {
        const id = definition?.id?.trim();
        if (!id) throw new Error("Transient entities require stable ids");
        validateStableId(id, "transient entity id");
        if (desiredIds.has(id)) throw new Error(`Duplicate transient entity id: ${id}`);
        if (definition.ephemeral !== true) throw new Error(`Transient entity must set ephemeral: true (${id})`);
        const existing = this.entities.get(id);
        if (existing && !previousIds.has(id)) throw new Error(`Transient entity id collides with the active world: ${id}`);
        desiredIds.add(id);
      }
      this.assertNoAuthoredReferencesToTransientIds(desiredIds);

      this.clearTransientScopeInternal(safeScope);
      const spawned = this.spawnTransientDefinitions(definitions);
      this.transientEntityScopes.set(safeScope, new Set(spawned));
      return this.success(spawned.map((id) => this.getEntityState(id)));
    } catch (error) {
      this.clearTransientScopeInternal(safeScope);
      // Reconciliation is atomic for its own scope. The surrounding authored world is never
      // reloaded, so an invalid presence payload cannot disturb collaborators' scene state.
      try {
        const restored = this.spawnTransientDefinitions(previousDefinitions);
        if (restored.length > 0) this.transientEntityScopes.set(safeScope, new Set(restored));
      } catch {
        // The authored world may have been replaced between reconciliations. In that case the
        // previous transient parent no longer exists; leaving the scope empty is the only safe
        // answer, and the owner will reconcile again from the latest membership snapshot.
      }
      return this.failure(error);
    }
  }

  /** Updates one entity owned by a transient scope without recreating its GPU resources. */
  updateTransientEntity(
    scope: string,
    id: string,
    patch: AgentWorldEntityPatch,
  ): AgentWorldResult<AgentWorldEntityState> {
    const safeScope = scope.trim();
    const scopedIds = this.transientEntityScopes.get(safeScope);
    if (!safeScope || !scopedIds?.has(id) || !this.entities.has(id)) {
      return this.failure(`Transient entity is not owned by scope ${safeScope || "(empty)"}: ${id}`);
    }
    if (patch.ephemeral === false) return this.failure(`Transient entity must remain ephemeral: ${id}`);
    if (patch.parentId) {
      const owner = this.transientScopeFor(patch.parentId);
      if (owner && owner !== safeScope) {
        return this.failure(`Transient entity cannot move beneath another scope: ${patch.parentId}`);
      }
    }
    try {
      this.updateInternal(id, { ...deepClone(patch), ephemeral: true });
      return this.success(this.getEntityState(id));
    } catch (error) {
      return this.failure(error);
    }
  }

  /** Clears one host-owned transient set without touching revision, history, or commits. */
  clearTransientEntities(scope: string): AgentWorldResult<string[]> {
    const safeScope = scope.trim();
    if (!safeScope) return this.failure("A transient entity scope is required");
    const removed = [...(this.transientEntityScopes.get(safeScope) ?? [])]
      .filter((id) => this.entities.has(id));
    this.clearTransientScopeInternal(safeScope);
    return this.success(removed);
  }

  updateEntity(id: string, patch: AgentWorldEntityPatch): AgentWorldResult<AgentWorldEntityState> {
    const result = this.transaction([{ op: "update", id, patch }]);
    return result.ok ? this.success(this.getEntityState(id)) : this.failure(result.error ?? "Update failed");
  }

  remove(id: string): AgentWorldResult<string[]> {
    const removed = this.descendantIds(id);
    const result = this.transaction([{ op: "remove", id }]);
    return result.ok ? this.success(removed) : this.failure(result.error ?? "Remove failed");
  }

  addJoint(joint: AgentWorldJointDefinition): AgentWorldResult<AgentWorldJointState> {
    const result = this.transaction([{ op: "add-joint", joint }]);
    return result.ok ? this.success(this.getJointState(joint.id)) : this.failure(result.error ?? "Add joint failed");
  }

  updateJoint(id: string, patch: AgentWorldJointPatch): AgentWorldResult<AgentWorldJointState> {
    const result = this.transaction([{ op: "update-joint", id, patch }]);
    return result.ok ? this.success(this.getJointState(id)) : this.failure(result.error ?? "Update joint failed");
  }

  removeJoint(id: string): AgentWorldResult<string> {
    const result = this.transaction([{ op: "remove-joint", id }]);
    return result.ok ? this.success(id) : this.failure(result.error ?? "Remove joint failed");
  }

  attachBehavior(id: string, behavior: AgentWorldBehavior): AgentWorldResult<{ entityId: string; behaviorId: string }> {
    const result = this.transaction([{ op: "attach-behavior", id, behavior }]);
    return result.ok
      ? this.success({ entityId: id, behaviorId: String(result.value?.[0]) })
      : this.failure(result.error ?? "Behavior attach failed");
  }

  detachBehavior(id: string, behaviorId: string): AgentWorldResult<string> {
    const result = this.transaction([{ op: "detach-behavior", id, behaviorId }]);
    return result.ok ? this.success(behaviorId) : this.failure(result.error ?? "Behavior detach failed");
  }

  interact(id: string, interactionId?: string): AgentWorldResult<AgentWorldInteractionReceipt> {
    const result = this.transaction([{ op: "interact", id, interactionId }]);
    if (!result.ok) return this.failure(result.error ?? `Interaction failed: ${id}`);
    const receipt = result.value?.[0] as AgentWorldInteractionReceipt | undefined;
    if (!receipt) return this.failure(`Interaction failed: ${id}`);
    this.recordEvent("interaction.triggered", `${receipt.label} on ${id}`);
    return this.success(receipt);
  }

  steer(id: string, input: AgentWorldSteerInput): AgentWorldResult<AgentWorldSteerReceipt> {
    const result = this.transaction([{ op: "steer", id, input }]);
    if (!result.ok) return this.failure(result.error ?? `Steer failed: ${id}`);
    const receipt = result.value?.[0] as AgentWorldSteerReceipt | undefined;
    if (!receipt) return this.failure(`Steer failed: ${id}`);
    return this.success(receipt);
  }

  /** Continuous host input, not an authored edit. Uses the same steering and
   * physics integration as steer(), without cloning the world or changing history.
   * Discrete impulses and configuration changes remain on the transactional API. */
  steerLive(id: string, input: Pick<AgentWorldSteerInput, "headingDegrees" | "thrust" | "turn" | "brake">): AgentWorldResult<AgentWorldSteerReceipt> {
    try {
      if (typeof id !== "string" || !id.trim()) throw new Error("steerLive.id must be a nonempty string");
      if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("steerLive.input must be an object");
      const validated: Pick<AgentWorldSteerInput, "headingDegrees" | "thrust" | "turn" | "brake"> = {};
      // Validate the ENTIRE input before steerInternal can mutate even one field.
      for (const [key, value] of Object.entries(input)) {
        if (key !== "headingDegrees" && key !== "thrust" && key !== "turn" && key !== "brake") throw new Error(`Unsupported live steering field: ${key}`);
        if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`steerLive.${key} must be a finite number`);
        validated[key] = value;
      }
      assertAuthoredSceneCommandNamespaces({ op: "steer", id, input: validated });
      this.assertNotScopedTransient(id, "steer");
      return this.success(this.steerInternal(id, validated));
    } catch (error) {
      return this.failure(error);
    }
  }

  pilotLive(id: string, input: FlightInput): AgentWorldResult<{ subjectId: string; input: Required<Omit<FlightInput, "reset">> }> {
    try {
      const validated = validatedFlightInput(input);
      assertAuthoredSceneCommandNamespaces({ op: "update", id, patch: {} });
      this.assertNotScopedTransient(id, "pilot");
      const runtime = this.requireEntity(id);
      if (!runtime.definition.behaviors.some((behavior) => behavior.type === "flight")) throw new Error("Flight control requires a flight behavior");
      const pose = this.ensureFlightPose(runtime);
      for (const field of ["roll", "pitch", "thrust", "airbrake"] as const) {
        const value = validated[field];
        if (value !== undefined) Object.assign(pose.input, { [field]: value });
      }
      if (validated.reset) {
        pose.rotation.setFromEuler(new Euler(...runtime.definition.transform.rotationDegrees.map((value) => value * Math.PI / 180) as AgentWorldVector3));
        runtime.object.quaternion.copy(pose.rotation);
      }
      return this.success({ subjectId: id, input: { ...pose.input } });
    } catch (error) { return this.failure(error); }
  }

  private ensureFlightPose(runtime: RuntimeEntity): FlightPose {
    return runtime.flightPose ??= {
      position: new Vector3(...runtime.definition.transform.position),
      rotation: new Quaternion().setFromEuler(new Euler(...runtime.definition.transform.rotationDegrees.map((value) => value * Math.PI / 180) as AgentWorldVector3)),
      input: { roll: 0, pitch: 0, thrust: 0, airbrake: false },
    };
  }

  /** Bounded transient game effect. It cannot aim, teleport, stun or add momentum.
   * The physics step owns damping, so pause and fixed stepping remain authoritative. */
  setSlowdownLive(id: string, speedFactor: number): AgentWorldResult<{ subjectId: string; speedFactor: number }> {
    try {
      if (typeof id !== "string" || !id.trim()) throw new Error("setSlowdownLive.id must be nonempty");
      if (typeof speedFactor !== "number" || !Number.isFinite(speedFactor) || speedFactor < 0.75 || speedFactor > 1) throw new Error("Slowdown factor must be 0.75..1");
      assertAuthoredSceneCommandNamespaces({ op: "steer", id, input: {} });
      this.assertNotScopedTransient(id, "setSlowdownLive");
      const runtime = this.requireEntity(id);
      if (!runtime.body || runtime.definition.physics?.mode !== "dynamic" || !runtime.definition.steering) throw new Error("Slowdown target must be dynamic with steering");
      runtime.slowdownFactor = speedFactor;
      return this.success({ subjectId: id, speedFactor });
    } catch (error) { return this.failure(error); }
  }

  /**
   * The steering subject's live aim heading, with
   * no state clone. Null when the entity does not exist or carries no steering block.
   */
  steeringHeadingOf(id: string): number | null {
    const runtime = this.entities.get(id);
    return runtime?.wander?.headingDegrees ?? runtime?.definition.steering?.headingDegrees ?? null;
  }

  /** Read the body's actual motion without cloning scene state in the camera's frame loop. */
  readLinearVelocityOf(id: string, target: Vector3): Vector3 {
    const body = this.entities.get(id)?.body;
    target.set(0, 0, 0);
    if (body) this.physicsWorld.readLinearVelocity(body, target);
    return target;
  }

  listPrefabs(): readonly AgentWorldPrefabDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_PREFABS);
  }

  spawnPrefab(prefabId: AgentWorldPrefabId, options: AgentWorldPrefabOptions = {}): AgentWorldResult<AgentWorldPrefabInstance> {
    const result = this.transaction([{ op: "spawn-prefab", prefabId, options }]);
    if (!result.ok) return this.failure(result.error ?? `Could not spawn prefab: ${prefabId}`);
    const instance = result.value?.[0] as AgentWorldPrefabInstance | undefined;
    if (!instance) return this.failure(`Could not spawn prefab: ${prefabId}`);
    this.recordEvent("prefab.spawned", `${prefabId} as ${instance.rootId}`);
    return this.success(instance);
  }

  listStarters(): readonly AgentWorldStarterDescriptor[] {
    return deepClone(GRAPHYSX_AGENT_WORLD_STARTERS);
  }

  loadStarter(starterId: AgentWorldStarterId, options: AgentWorldStarterOptions = {}): AgentWorldResult<AgentWorldState> {
    try {
      const result = this.create(instantiateAgentWorldStarter(starterId, options));
      if (result.ok) this.recordEvent("starter.loaded", starterId);
      return result;
    } catch (error) {
      this.recordEvent("starter.rejected", error instanceof Error ? error.message : String(error));
      return this.failure(error);
    }
  }

  transaction(commands: AgentWorldCommand[]): AgentWorldResult<unknown[]> {
    if (!Array.isArray(commands) || commands.length === 0) {
      return this.failure("A transaction requires at least one command");
    }
    if (this.pendingCommandEvents) return this.failure("A world transaction is already being applied");
    try {
      commands = materializeMeshCommands(commands, [...this.entities.values()].map(entry => entry.definition));
      // Reject host-transient targets before taking a rollback snapshot. Besides being
      // safer, this avoids reloading the whole authored world for a command that was never
      // allowed to touch it in the first place.
      for (const command of commands) {
        assertAuthoredSceneCommandNamespaces(command);
        this.assertCommandTransientBoundary(command);
        const mesh = command.op === "spawn" ? command.entity?.mesh : command.op === "update" ? command.patch?.mesh : undefined;
        if (mesh !== undefined) {
          validateInlineMeshDefinition(mesh);
          for (const material of mesh.materials ?? []) resolveMaterial(material);
        }
        if (command.op === "spawn" && command.entity?.mesh) assertMeshTextureCoordinates(command.entity.mesh, command.entity.material);
        if (command.op === "update") {
          const current = this.entities.get(command.id)?.definition;
          const nextMesh = command.patch?.mesh ?? current?.mesh;
          if (nextMesh) assertMeshTextureCoordinates(nextMesh, { ...current?.material, ...command.patch.material });
        }
        // A malformed visual identity must not tear down a live conversation face just to
        // reject its patch. Check its data before taking/reloading a rollback snapshot.
        // Entity-type validation still runs during application, so remove/spawn/update
        // batches may legitimately reuse an id with a different type.
        if (command.op === "update" && command.patch?.appearance !== undefined) resolveAgentAppearance(command.patch.appearance);
        if (command.op === "spawn" && command.entity?.appearance !== undefined) resolveAgentAppearance(command.entity.appearance, command.entity.type);
      }
      this.validateCommands(commands);
    } catch (error) {
      this.recordEvent("transaction.rejected", error instanceof Error ? error.message : String(error));
      return this.failure(error);
    }
    const before = this.exportHistoryDefinition();
    const beforeSelection = [...this.selectedIds];
    const beforeElapsedSeconds = this.elapsedSeconds;
    const outputs: unknown[] = [];
    const events: NonNullable<AgentWorldRuntime["pendingCommandEvents"]> = [];
    this.pendingCommandEvents = events;
    try {
      for (const command of commands) outputs.push(this.applyCommand(command));
    } catch (error) {
      // Validation already refused bad inputs without touching the live world. This is
      // a defensive rollback for an unexpected failure while installing a prepared edit.
      this.loadDefinition(before, "rollback");
      this.selectedIds = beforeSelection;
      this.elapsedSeconds = beforeElapsedSeconds;
      this.recordEvent("transaction.rejected", error instanceof Error ? error.message : String(error));
      return this.failure(error);
    } finally {
      this.pendingCommandEvents = null;
    }
    this.history.push(before);
    if (this.history.length > 40) this.history.shift();
    this.redoHistory.length = 0;
    this.revision += 1;
    this.recordEvent("transaction.committed", String(commands.length) + (commands.length === 1 ? " command" : " commands"));
    const receipt = this.success(outputs);
    for (const event of events) this.publishEvent(event);
    return receipt;
  }

  private validateCommands(commands: AgentWorldCommand[]): void {
    // Run the same resolvers in command order against a disposable graph. Visual and
    // physics effects wait until this pass succeeds, even when a later command uses an
    // id created, removed, or retuned earlier in the batch.
    const { entities, joints, transientEntityScopes, environment, selectedIds } = this;
    const { entitySequence, behaviorSequence, interactionSequence, prefabSequence } = this;
    this.entities = new Map(entities);
    this.joints = new Map([...joints].map(([id, joint]) => [id, { ...joint }]));
    this.transientEntityScopes = new Map([...transientEntityScopes].map(([scope, ids]) => [scope, new Set(ids)]));
    this.validatingCommands = new Set();
    try {
      for (const command of commands) this.applyCommand(command);
      if (this.rules?.hunt) {
        validateRules(this.rules, new Set(this.entities.keys()));
        for (const id of [this.rules.subjectId!, ...this.rules.hunt.actors.map(actor => actor.id)]) {
          if (this.entities.get(id)?.definition.ephemeral) throw new Error(`Hunt actors must be authored entities: ${id}`);
        }
      }
    } finally {
      this.validatingCommands = null;
      this.entities = entities;
      this.joints = joints;
      this.transientEntityScopes = transientEntityScopes;
      this.environment = environment;
      this.selectedIds = selectedIds;
      this.entitySequence = entitySequence;
      this.behaviorSequence = behaviorSequence;
      this.interactionSequence = interactionSequence;
      this.prefabSequence = prefabSequence;
    }
  }

  commit(changeSet: AgentWorldChangeSet): AgentWorldResult<AgentWorldCommitReceipt> {
    try {
      const actor = resolveActor(changeSet?.actor);
      const intent = changeSet?.intent?.trim();
      if (!intent) throw new Error("A collaborative change set requires an intent");
      if (intent.length > 240) throw new Error("Change-set intent must be 240 characters or fewer");
      const requestedId = changeSet.id?.trim();
      const id = requestedId || `commit-${String(++this.commitSequence).padStart(4, "0")}`;
      validateStableId(id, "commit id");
      if (this.commits.some((commit) => commit.id === id)) throw new Error(`Commit id already exists: ${id}`);
      if (changeSet.expectedRevision !== undefined) {
        if (!Number.isInteger(changeSet.expectedRevision) || changeSet.expectedRevision < 0) throw new Error("expectedRevision must be a non-negative integer");
        if (changeSet.expectedRevision !== this.revision) {
          const message = `Revision conflict: expected ${changeSet.expectedRevision}, current ${this.revision}`;
          this.recordEvent("collaboration.conflict", message, actor.id);
          return this.failure(message);
        }
      }
      const result = this.transaction(changeSet.commands);
      if (!result.ok) {
        this.recordEvent("collaboration.rejected", `${actor.id}: ${result.error ?? "change rejected"}`, actor.id);
        return this.failure(result.error ?? "Collaborative change rejected");
      }
      const summary: AgentWorldCommitSummary = {
        id,
        worldId: this.definition.id,
        actor,
        intent,
        revision: this.revision,
        commandCount: changeSet.commands.length,
        timeSeconds: Number(this.elapsedSeconds.toFixed(3))
      };
      this.commits.push(summary);
      if (this.commits.length > 80) this.commits.shift();
      this.emit("commit.applied", [], { commitId: id, actor: actor.id, intent, revision: this.revision });
      this.recordEvent("collaboration.committed", `${actor.label}: ${intent}`, actor.id);
      return this.success({ commit: deepClone(summary), outputs: result.value ?? [] });
    } catch (error) {
      return this.failure(error);
    }
  }

  getCommitHistory(sinceRevision = 0): AgentWorldCommitSummary[] {
    const minimumRevision = Number.isFinite(sinceRevision) ? Math.max(0, Math.floor(sinceRevision)) : 0;
    return this.commits.filter((commit) => commit.revision > minimumRevision).map((commit) => deepClone(commit));
  }

  /** An authoritative snapshot or delta starts a new local editing base. */
  resetUndoHistory(): void {
    this.history.length = 0;
    this.redoHistory.length = 0;
  }

  undo(): AgentWorldResult<AgentWorldState> {
    const previous = this.history.pop();
    if (!previous) return this.failure("There is no transaction to undo");
    this.redoHistory.push(this.exportHistoryDefinition());
    if (this.redoHistory.length > 40) this.redoHistory.shift();
    this.loadDefinition(previous, "undo");
    this.revision += 1;
    this.recordEvent("transaction.undone", "Restored the previous world definition");
    return this.success(this.getState());
  }

  redo(): AgentWorldResult<AgentWorldState> {
    const next = this.redoHistory.pop();
    if (!next) return this.failure("There is no transaction to redo");
    this.history.push(this.exportHistoryDefinition());
    if (this.history.length > 40) this.history.shift();
    this.loadDefinition(next, "redo");
    this.revision += 1;
    this.recordEvent("transaction.redone", "Reapplied the next world definition");
    return this.success(this.getState());
  }

  select(ids: string[]): string[] {
    this.selectedIds = uniqueStrings(Array.isArray(ids) ? ids : [])
      .filter((id) => this.entities.has(id) && !this.isScopedTransientEntity(id));
    return [...this.selectedIds];
  }

  /** Cheap ephemeral selection read for host UI; does not build a whole scene state. */
  getSelectedIds(): string[] { return [...this.selectedIds]; }

  /** Read-only tags for host systems that already know the entity ID. */
  getEntityTags(id: string): readonly string[] | undefined {
    return this.entities.get(id)?.definition.tags;
  }

  /** Host audio needs source settings and live visibility, without a world snapshot. */
  *getSoundSources(): IterableIterator<{ id: string; sound: Readonly<ResolvedAgentWorldSound>; visible: boolean }> {
    for (const { definition, object } of this.entities.values()) {
      if (definition.sound) yield { id: definition.id, sound: definition.sound, visible: object.visible };
    }
  }

  /** Frame UI needs the clock, not a clone of every mesh/material/inline terrain sample. */
  getClock(): { worldId: string; paused: boolean; elapsedSeconds: number; revision: number } {
    return { worldId: this.definition.id, paused: this.paused, elapsedSeconds: this.elapsedSeconds, revision: this.revision };
  }

  setPaused(paused: boolean): AgentWorldResult<boolean> {
    this.paused = paused;
    this.recordEvent(paused ? "time.paused" : "time.resumed", paused ? "Simulation paused" : "Simulation resumed");
    return this.success(this.paused);
  }

  step(seconds = 1 / 60): AgentWorldResult<number> {
    const duration = clamp(seconds, 1 / 60, 30);
    this.advanceSimulation(duration, true);
    this.recordEvent("time.stepped", `Advanced ${duration.toFixed(3)} seconds`);
    return this.success(this.elapsedSeconds);
  }

  private advanceSimulation(duration: number, manual: boolean): void {
    // Run steering, physics and trigger sampling together, once per Unity FixedUpdate.
    const subject = this.rules?.subjectId;
    if (subject && this.entities.get(subject)?.definition.tags.includes(BALLZ18_CONTACT)) {
      this.unityRemainder += duration;
      const ticks = Math.floor((this.unityRemainder + 1e-10) / BALLZ18_STEP);
      this.unityRemainder = Math.max(0, this.unityRemainder - ticks * BALLZ18_STEP);
      for (let i = 0; i < ticks; i++) this.updateSimulation(BALLZ18_STEP, false, BALLZ18_STEP);
      return;
    }
    this.unityRemainder = 0;
    const steps = manual ? Math.max(1, Math.ceil(duration * 60)) : 1;
    for (let index = 0; index < steps; index += 1) this.updateSimulation(duration / steps);
  }

  update(deltaSeconds: number): void {
    if (!this.paused) this.advanceSimulation(clamp(deltaSeconds, 0, 1 / 20), false);
  }

  query(query: AgentWorldQuery = {}): AgentWorldEntityState[] {
    const center = query.within ? new Vector3(...query.within.center) : null;
    const radius = query.within ? Math.max(0, query.within.radius) : 0;
    const idSet = query.ids ? new Set(query.ids) : null;
    return [...this.entities.values()]
      .filter(({ definition, object }) => {
        if (idSet && !idSet.has(definition.id)) return false;
        if (query.type && definition.type !== query.type) return false;
        if (query.tag && !definition.tags.includes(query.tag)) return false;
        if (query.labelIncludes && !definition.label.toLowerCase().includes(query.labelIncludes.toLowerCase())) return false;
        if (center && object.getWorldPosition(new Vector3()).distanceTo(center) > radius) return false;
        return true;
      })
      .map(({ definition }) => this.getEntityState(definition.id));
  }

  observe(query?: AgentWorldQuery): AgentWorldObservation {
    const state = this.getState();
    return query ? { ...state, matches: this.query(query) } : state;
  }

  /**
   * Full-fidelity authored/runtime export, including ordinary ephemeral play state such as
   * thrown balls. Host-owned transient scopes are deliberately absent: they belong to a live
   * transport owner and cannot be reloaded without that ownership becoming orphaned.
   */
  exportDefinition(): AgentWorldDefinition {
    const dropped = this.scopedTransientEntityIds();
    return {
      schema: GRAPHYSX_AGENT_WORLD_SCHEMA,
      id: this.definition.id,
      label: this.definition.label,
      environment: deepClone(this.environment),
      entities: [...this.entities.values()]
        .filter(({ definition }) => !dropped.has(definition.id))
        .map(({ definition }) => serializeEntity(definition)),
      ...(this.joints.size > 0 ? {
        joints: [...this.joints.values()]
          .filter(({ definition }) => !dropped.has(definition.bodyA) && !dropped.has(definition.bodyB))
          .map(({ definition }) => serializeJoint(definition)),
      } : {}),
      ...(this.rules ? { rules: deepClone(this.rules) } : {})
    };
  }

  /**
   * Undo/redo and transaction rollback snapshot authored plus ordinary live state, but not
   * host-owned presence visuals. Otherwise leaving a session and then pressing Undo could
   * resurrect an avatar captured by an earlier remote operation.
   */
  private exportHistoryDefinition(): AgentWorldDefinition {
    return this.exportDefinition();
  }

  private transientScopeFor(id: string): string | null {
    for (const [scope, ids] of this.transientEntityScopes) if (ids.has(id)) return scope;
    return null;
  }

  private isScopedTransientEntity(id: string): boolean {
    return this.transientScopeFor(id) !== null;
  }

  private scopedTransientEntityIds(): Set<string> {
    const dropped = new Set<string>();
    for (const ids of this.transientEntityScopes.values()) {
      for (const id of ids) {
        dropped.add(id);
        if (this.entities.has(id)) for (const descendant of this.descendantIds(id)) dropped.add(descendant);
      }
    }
    return dropped;
  }

  /**
   * The persistable document: what the scene *is*, minus what merely happened in it.
   *
   * Living in a scene and authoring one are different acts. Balls dropped on the showroom
   * floor, objects an inhabitant spawned mid-session — those are session state, and saving
   * them would mean a scene silently accumulates every visit's debris. Editor changes are
   * authoring and persist; everything marked `ephemeral` is dropped here.
   */
  exportDocument(): AgentWorldDefinition {
    // Children of an ephemeral entity cannot outlive their parent, so they go too.
    const dropped = new Set<string>();
    for (const { definition } of this.entities.values()) {
      if (definition.ephemeral) dropped.add(definition.id);
    }
    for (const id of [...dropped]) for (const descendant of this.descendantIds(id)) dropped.add(descendant);
    return {
      schema: GRAPHYSX_AGENT_WORLD_SCHEMA,
      id: this.definition.id,
      label: this.definition.label,
      environment: deepClone(this.environment),
      entities: [...this.entities.values()]
        .filter(({ definition }) => !dropped.has(definition.id))
        .map(({ definition }) => serializeEntity(definition)),
      ...(this.joints.size > 0 ? {
        joints: [...this.joints.values()]
          .filter(({ definition }) => !dropped.has(definition.bodyA) && !dropped.has(definition.bodyB))
          .map(({ definition }) => serializeJoint(definition))
      } : {}),
      // The rules go with the document, not with the run. What persists is "this course is
      // three laps and needs every ring"; what does not is "you are on lap two".
      ...(this.rules ? { rules: deepClone(this.rules) } : {})
    };
  }

  save(name: string): AgentWorldResult<string> {
    const safeName = name.trim();
    if (!safeName) return this.failure("Snapshot name cannot be empty");
    // Saving is an authoring act, so it stores the document rather than the live runtime.
    const definition = this.exportDocument();
    try {
      window.localStorage.setItem(LOCAL_SCENE_PREFIX + safeName, JSON.stringify(definition));
    } catch {
      return this.failure("Save failed: browser storage is unavailable or full. Keep this tab open and export the scene.");
    }
    this.savedWorlds.set(safeName, deepClone(definition));
    this.recordEvent("snapshot.saved", safeName);
    return this.success(safeName);
  }

  load(nameOrDefinition: string | AgentWorldDefinition): AgentWorldResult<AgentWorldState> {
    // Old snapshots can still be opened and repaired without changing their authored data.
    if (typeof nameOrDefinition !== "string") return this.replaceDefinition(nameOrDefinition);
    let definition = this.savedWorlds.get(nameOrDefinition) ?? null;
    if (!definition) {
      try {
        const raw = window.localStorage.getItem(LOCAL_SCENE_PREFIX + nameOrDefinition);
        definition = raw ? JSON.parse(raw) as AgentWorldDefinition : null;
      } catch {
        definition = null;
      }
    }
    if (!definition) return this.failure(`Unknown snapshot: ${nameOrDefinition}`);
    const result = this.replaceDefinition(definition);
    if (result.ok) this.recordEvent("snapshot.loaded", nameOrDefinition);
    return result;
  }

  getState(): AgentWorldState {
    const entityStates = [...this.entities.keys()].map((id) => this.getEntityState(id));
    const positions = entityStates.map((entity) => entity.position);
    const bounds = positions.length > 0
      ? {
          minimum: [Math.min(...positions.map((position) => position[0])), Math.min(...positions.map((position) => position[1])), Math.min(...positions.map((position) => position[2]))] as AgentWorldVector3,
          maximum: [Math.max(...positions.map((position) => position[0])), Math.max(...positions.map((position) => position[1])), Math.max(...positions.map((position) => position[2]))] as AgentWorldVector3
        }
      : null;
    return {
      schema: GRAPHYSX_AGENT_WORLD_STATE_SCHEMA,
      diagnostics: this.hostDiagnostics?.() ?? null,
      apiVersion: "2.0",
      world: { id: this.definition.id, label: this.definition.label },
      revision: this.revision,
      // Authored clips and pose copies must sample the same clock as rendering.
      // Rounding here could freeze a discrete visibility key just before its boundary.
      elapsedSeconds: this.elapsedSeconds,
      surfaceRedraws: this.surfaceRedraws,
      paused: this.paused,
      entityCount: entityStates.length,
      jointCount: this.joints.size,
      selectedIds: [...this.selectedIds],
      environment: deepClone(this.environment),
      bounds,
      entities: entityStates,
      joints: [...this.joints.keys()].map((id) => this.getJointState(id)),
      recentEvents: this.events.slice(-12).map((event) => ({ ...event })),
      recentCommits: this.commits.slice(-10).map((commit) => deepClone(commit)),
      savedWorlds: [...this.savedWorlds.keys()].sort(),
      capabilities: GRAPHYSX_AGENT_CAPABILITIES
    };
  }

  private getJointState(id: string): AgentWorldJointState {
    const runtime = this.joints.get(id);
    if (!runtime) throw new Error(`Unknown joint: ${id}`);
    return {
      ...serializeJoint(runtime.definition),
      anchorA: [...runtime.definition.anchorA],
      anchorB: [...runtime.definition.anchorB],
      active: runtime.handle !== null,
    };
  }

  findInteractiveEntityId(object: Object3D | null): string | null {
    let current = object;
    while (current && current !== this.group) {
      const id = typeof current.userData.graphysxEntityId === "string" ? current.userData.graphysxEntityId : null;
      if (id && (this.entities.get(id)?.definition.interactions.length ?? 0) > 0) return id;
      current = current.parent;
    }
    return null;
  }

  findEntityId(object: Object3D | null): string | null {
    let current = object;
    while (current && current !== this.group) {
      const id = typeof current.userData.graphysxEntityId === "string" ? current.userData.graphysxEntityId : null;
      if (id && this.entities.has(id)) return id;
      current = current.parent;
    }
    return null;
  }

  getEntityObject(id: string): Object3D | null {
    return this.entities.get(id)?.object ?? null;
  }

  dispose(): void {
    this.clearLapTrace();
    this.clearArduinoEffects();
    this.physicsWorld.dispose();
    this.groundBody = null;
    disposeObjectTree(this.worldRoot);
    disposeObjectTree(this.environmentRoot);
    this.worldRoot.clear();
    this.environmentRoot.clear();
    this.entities.clear();
    this.transientEntityScopes.clear();
    this.joints.clear();
  }

  private applyCommand(command: AgentWorldCommand): unknown {
    if (!command || typeof command !== "object" || !("op" in command)) throw new Error("Invalid world command");
    switch (command.op) {
      case "spawn":
        this.assertEntityTransientBoundary(command.entity);
        return this.spawnInternal(command.entity);
      case "spawn-prefab": return this.spawnPrefabInternal(command.prefabId, command.options);
      case "update":
        this.assertNotScopedTransient(command.id, "update");
        this.assertPatchTransientBoundary(command.patch);
        this.updateInternal(command.id, command.patch);
        return command.id;
      case "remove":
        this.assertNotScopedTransient(command.id, "remove");
        this.removeInternal(command.id);
        return command.id;
      case "add-joint":
        this.assertNotScopedTransient(command.joint.bodyA, "attach a joint to");
        this.assertNotScopedTransient(command.joint.bodyB, "attach a joint to");
        return this.addJointInternal(command.joint);
      case "update-joint":
        if (command.patch.bodyA) this.assertNotScopedTransient(command.patch.bodyA, "attach a joint to");
        if (command.patch.bodyB) this.assertNotScopedTransient(command.patch.bodyB, "attach a joint to");
        this.updateJointInternal(command.id, command.patch);
        return command.id;
      case "remove-joint": this.removeJointInternal(command.id); return command.id;
      case "attach-behavior":
        this.assertNotScopedTransient(command.id, "attach authored behavior to");
        this.assertBehaviorTransientBoundary(command.behavior);
        return this.attachBehaviorInternal(command.id, command.behavior);
      case "detach-behavior":
        this.assertNotScopedTransient(command.id, "detach authored behavior from");
        this.detachBehaviorInternal(command.id, command.behaviorId);
        return command.behaviorId;
      case "interact":
        this.assertNotScopedTransient(command.id, "interact with");
        return this.interactInternal(command.id, command.interactionId);
      case "steer":
        this.assertNotScopedTransient(command.id, "steer");
        return this.steerInternal(command.id, command.input);
      case "set-environment": this.setEnvironmentInternal(command.environment); return this.environment;
      case "select":
        this.selectedIds = command.ids.filter((id) => this.entities.has(id) && !this.isScopedTransientEntity(id));
        return [...this.selectedIds];
      default: throw new Error("Unknown world command");
    }
  }

  private assertNotScopedTransient(id: string, action: string): void {
    if (this.isScopedTransientEntity(id)) {
      throw new Error(`Authored commands cannot ${action} host-owned transient entity: ${id}`);
    }
  }

  private assertBehaviorTransientBoundary(behavior: AgentWorldBehavior): void {
    if (behavior.type === "look-at") {
      this.assertNotScopedTransient(behavior.targetId, "reference as a look-at target");
    }
    if (behavior.type === "follow-spline") {
      this.assertNotScopedTransient(behavior.splineId, "reference as a spline");
    }
  }

  private assertInteractionTransientBoundary(interaction: AgentWorldInteraction): void {
    for (const targetId of interaction.targetIds ?? []) {
      this.assertNotScopedTransient(targetId, "reference as an interaction target");
    }
  }

  private assertEntityTransientBoundary(entity: AgentWorldEntityDefinition): void {
    if (entity.parentId) this.assertNotScopedTransient(entity.parentId, "parent authored content beneath");
    if (entity.steering?.arrowId) this.assertNotScopedTransient(entity.steering.arrowId, "reference as a steering arrow");
    if (entity.steering?.waypoints?.pathId) this.assertNotScopedTransient(entity.steering.waypoints.pathId, "reference as a waypoint path");
    if (entity.steering?.waypoints?.markerId) this.assertNotScopedTransient(entity.steering.waypoints.markerId, "reference as a waypoint marker");
    for (const wheel of entity.steering?.vehicle?.wheels ?? []) this.assertNotScopedTransient(wheel.entityId, "reference as a vehicle wheel");
    for (const behavior of entity.behaviors ?? []) this.assertBehaviorTransientBoundary(behavior);
    for (const interaction of entity.interactions ?? []) this.assertInteractionTransientBoundary(interaction);
  }

  private assertPatchTransientBoundary(patch: AgentWorldEntityPatch): void {
    if (patch.parentId) this.assertNotScopedTransient(patch.parentId, "parent authored content beneath");
    if (patch.steering?.arrowId) this.assertNotScopedTransient(patch.steering.arrowId, "reference as a steering arrow");
    if (patch.steering?.waypoints?.pathId) this.assertNotScopedTransient(patch.steering.waypoints.pathId, "reference as a waypoint path");
    if (patch.steering?.waypoints?.markerId) this.assertNotScopedTransient(patch.steering.waypoints.markerId, "reference as a waypoint marker");
    for (const wheel of patch.steering?.vehicle?.wheels ?? []) this.assertNotScopedTransient(wheel.entityId, "reference as a vehicle wheel");
    for (const interaction of patch.interactions ?? []) this.assertInteractionTransientBoundary(interaction);
  }

  private assertNoAuthoredReferencesToTransientIds(transientIds: Set<string>): void {
    for (const runtime of this.entities.values()) {
      const definition = runtime.definition;
      if (this.isScopedTransientEntity(definition.id)) continue;
      if (definition.steering?.arrowId && transientIds.has(definition.steering.arrowId)) {
        throw new Error(`Authored steering cannot reference host-owned transient entity: ${definition.steering.arrowId}`);
      }
      if (definition.steering?.waypoints?.pathId && transientIds.has(definition.steering.waypoints.pathId)) throw new Error(`Authored waypoint driver cannot reference host-owned transient entity: ${definition.steering.waypoints.pathId}`);
      if (definition.steering?.waypoints?.markerId && transientIds.has(definition.steering.waypoints.markerId)) throw new Error(`Authored waypoint driver cannot reference host-owned transient entity: ${definition.steering.waypoints.markerId}`);
      for (const wheel of definition.steering?.vehicle?.wheels ?? []) if (transientIds.has(wheel.entityId)) throw new Error(`Authored vehicle cannot reference host-owned transient entity: ${wheel.entityId}`);
      for (const behavior of definition.behaviors) {
        if (behavior.type === "look-at" && transientIds.has(behavior.targetId)) {
          throw new Error(`Authored look-at cannot reference host-owned transient entity: ${behavior.targetId}`);
        }
        if (behavior.type === "follow-spline" && transientIds.has(behavior.splineId)) {
          throw new Error(`Authored behavior cannot reference host-owned transient entity: ${behavior.splineId}`);
        }
      }
      for (const interaction of definition.interactions) {
        for (const targetId of interaction.targetIds ?? []) {
          if (transientIds.has(targetId)) {
            throw new Error(`Authored interaction cannot reference host-owned transient entity: ${targetId}`);
          }
        }
      }
    }
  }

  private assertCommandTransientBoundary(command: AgentWorldCommand): void {
    if (!command || typeof command !== "object" || !("op" in command)) return;
    switch (command.op) {
      case "spawn":
        this.assertEntityTransientBoundary(command.entity);
        break;
      case "update":
        this.assertNotScopedTransient(command.id, "update");
        this.assertPatchTransientBoundary(command.patch);
        break;
      case "remove":
        this.assertNotScopedTransient(command.id, "remove");
        break;
      case "add-joint":
        this.assertNotScopedTransient(command.joint.bodyA, "attach a joint to");
        this.assertNotScopedTransient(command.joint.bodyB, "attach a joint to");
        break;
      case "update-joint":
        if (command.patch.bodyA) this.assertNotScopedTransient(command.patch.bodyA, "attach a joint to");
        if (command.patch.bodyB) this.assertNotScopedTransient(command.patch.bodyB, "attach a joint to");
        break;
      case "attach-behavior":
        this.assertNotScopedTransient(command.id, "attach behavior");
        this.assertBehaviorTransientBoundary(command.behavior);
        break;
      case "detach-behavior":
      case "interact":
      case "steer":
        this.assertNotScopedTransient(command.id, `${command.op.replaceAll("-", " ")}`);
        break;
      default:
        break;
    }
  }

  private addJointInternal(source: AgentWorldJointDefinition, allowPendingBody = false): string {
    const definition = resolveJoint(source, this.entities);
    if (this.joints.has(definition.id)) throw new Error(`Joint id already exists: ${definition.id}`);
    const runtime: RuntimeJoint = { definition, handle: null };
    this.joints.set(definition.id, runtime);
    try {
      this.refreshJointHandle(runtime, allowPendingBody);
    } catch (error) {
      this.joints.delete(definition.id);
      throw error;
    }
    this.emit("joint.added", [definition.bodyA, definition.bodyB], { jointId: definition.id, type: definition.type });
    return definition.id;
  }

  private updateJointInternal(id: string, patch: AgentWorldJointPatch): void {
    const runtime = this.joints.get(id);
    if (!runtime) throw new Error(`Unknown joint: ${id}`);
    this.releaseJointHandle(runtime);
    runtime.definition = resolveJoint({ ...serializeJoint(runtime.definition), ...deepClone(patch), id }, this.entities);
    this.refreshJointHandle(runtime);
    this.emit("joint.updated", [runtime.definition.bodyA, runtime.definition.bodyB], { jointId: id, fields: Object.keys(patch) });
  }

  private removeJointInternal(id: string): void {
    const runtime = this.joints.get(id);
    if (!runtime) throw new Error(`Unknown joint: ${id}`);
    this.releaseJointHandle(runtime);
    this.joints.delete(id);
    this.emit("joint.removed", [runtime.definition.bodyA, runtime.definition.bodyB], { jointId: id });
  }

  private releaseJointHandle(runtime: RuntimeJoint): void {
    if (!runtime.handle) return;
    if (!this.validatingCommands) this.physicsWorld.removeJoint(runtime.handle);
    runtime.handle = null;
  }

  private refreshJointHandle(runtime: RuntimeJoint, allowPendingBody = false): void {
    this.releaseJointHandle(runtime);
    const first = this.entities.get(runtime.definition.bodyA);
    const second = this.entities.get(runtime.definition.bodyB);
    if (!first?.body || !second?.body) {
      if (allowPendingBody && first?.definition.physics && second?.definition.physics) return;
      throw new Error(`Joint ${runtime.definition.id} requires active physics bodies: ${runtime.definition.bodyA}, ${runtime.definition.bodyB}`);
    }
    if (!this.validatingCommands) runtime.handle = this.physicsWorld.createJoint(first.body, second.body, physicsJointDefinition(runtime.definition));
  }

  private detachJointsForEntity(id: string): RuntimeJoint[] {
    const affected = [...this.joints.values()].filter(({ definition }) => definition.bodyA === id || definition.bodyB === id);
    for (const joint of affected) this.releaseJointHandle(joint);
    return affected;
  }

  private refreshJointHandles(joints: RuntimeJoint[]): void {
    for (const joint of joints) this.refreshJointHandle(joint, true);
  }

  private spawnInternal(source: AgentWorldEntityDefinition, options?: { deferReferences?: boolean; legacyModulation?: boolean }): string {
    const definition = this.resolveEntity(source, options?.deferReferences);
    if (!options?.legacyModulation) assertModulateTargets(definition);
    if (this.entities.has(definition.id)) throw new Error(`Entity id already exists: ${definition.id}`);
    if (definition.parentId && !this.entities.has(definition.parentId)) throw new Error(`Unknown parent entity: ${definition.parentId}`);
    const object = this.validatingCommands ? this.worldRoot : createEntityObject(definition);
    if (!this.validatingCommands) {
      object.name = definition.id;
      object.userData.graphysxEntityId = definition.id;
    }
    const runtime: RuntimeEntity = {
      visualMaterials: [],
      energyMaterials: [],
      playgroundMaterials: [],
      visualLights: [],
      emissionModulated: false,
      lightModulated: false,
      slowdownFactor: 1,
      definition,
      wander: definition.steering?.wander ? new WanderSteering(definition.steering.wander) : undefined,
      object,
      body: null,
      assetState: definition.asset ? { ...definition.asset, status: "loading" } : null,
      collisionMesh: null,
      colliderStats: null,
      colliderError: null,
      colliderLoading: false,
      colliderLoadVersion: 0,
    };
    this.entities.set(definition.id, runtime);
    if (this.validatingCommands) {
      this.validatingCommands.add(runtime);
    } else {
      const parent = definition.parentId ? this.entities.get(definition.parentId)?.object : this.worldRoot;
      parent?.add(object);
    }
    this.applyResolvedEntity(runtime);
    this.rebuildPhysicsBody(runtime);
    if (definition.asset && !this.validatingCommands) this.startModelLoad(runtime);
    // Carries the type so a relay can decide whether it needs the whole definition, and an
    // ephemeral flag so a consumer knows this one is session state and not worth persisting.
    this.emit("entity.spawned", [definition.id], { type: definition.type, ephemeral: definition.ephemeral });
    return definition.id;
  }

  private spawnPrefabInternal(prefabId: AgentWorldPrefabId, options: AgentWorldPrefabOptions = {}): AgentWorldPrefabInstance {
    const idPrefix = options.idPrefix?.trim() || this.nextPrefabPrefix(prefabId);
    const definitions = instantiateAgentWorldPrefab(prefabId, { ...options, idPrefix });
    for (const entity of definitions) this.spawnInternal(entity);
    return { prefabId, rootId: idPrefix, entityIds: definitions.map((entity) => String(entity.id)) };
  }

  private updateInternal(id: string, patch: AgentWorldEntityPatch): void {
    const runtime = this.requireEntity(id);
    const definition = runtime.definition;
    if (patch.mesh !== undefined) {
      if (definition.type !== "mesh") throw new Error("Only mesh entities accept mesh buffers");
      validateInlineMeshDefinition(patch.mesh);
      assertInlineMesh(patch.mesh);
      assertMeshSceneBudget([...this.entities.values()].map(entry => entry === runtime ? { type: "mesh", mesh: patch.mesh } : entry.definition));
      definition.mesh = deepClone(patch.mesh);
      if (!this.validatingCommands && runtime.object instanceof Mesh) {
        const replacement = createInlineMeshObject(definition);
        disposeObjectTree(runtime.object);
        runtime.object.geometry = replacement.geometry;
        runtime.object.material = replacement.material;
      }
    }
    if (patch.path !== undefined) {
      definition.path = resolveSplinePath(definition.type, patch.path);
      if (!this.validatingCommands && definition.path && runtime.object instanceof Line) {
        const geometry = new BufferGeometry().setFromPoints(createSplineCurve(definition.path).getPoints(Math.max(24, definition.path.points.length * 16)));
        runtime.object.geometry.dispose();
        runtime.object.geometry = geometry;
      }
    }
    if (patch.parentId !== undefined) {
      const nextParent = patch.parentId;
      if (nextParent === id) throw new Error("An entity cannot parent itself");
      if (nextParent && !this.entities.has(nextParent)) throw new Error(`Unknown parent entity: ${nextParent}`);
      if (nextParent && this.descendantIds(id).includes(nextParent)) throw new Error("Parenting would create a cycle");
      if (nextParent && definition.physics) throw new Error("Physics entities must remain at the world root");
      definition.parentId = nextParent;
      if (!this.validatingCommands) {
        const parent = nextParent ? this.entities.get(nextParent)?.object : this.worldRoot;
        parent?.add(runtime.object);
      }
    }
    if (patch.label !== undefined) definition.label = patch.label;
    if (patch.transform) { definition.transform = mergeTransform(definition.transform, patch.transform); runtime.flightPose = undefined; }
    if (patch.transform || patch.parentId !== undefined || patch.tags !== undefined) runtime.ballz18Navigator = undefined;
    if (patch.material) {
      if (definition.type === "model") throw new Error("Model source materials use modelMaterialOverrides, not the generic material patch");
      definition.material = resolveMaterial(patch.material, definition.material);
    }
    if (patch.modelMaterialOverrides !== undefined) {
      if (definition.type !== "model") throw new Error("Only model entities accept modelMaterialOverrides");
      const next = patchAgentWorldModelMaterialOverrides(
        definition.modelMaterialOverrides,
        patch.modelMaterialOverrides,
      );
      // A known invalid edit must fail during transaction validation, before touching the live scene.
      validateAgentWorldModelMaterialOverridePatch(runtime.object, patch.modelMaterialOverrides, next);
      definition.modelMaterialOverrides = next;
    }
    if (patch.visible !== undefined) definition.visible = patch.visible;
    if (patch.castShadow !== undefined) definition.castShadow = patch.castShadow;
    if (patch.receiveShadow !== undefined) definition.receiveShadow = patch.receiveShadow;
    if (patch.ephemeral !== undefined) definition.ephemeral = patch.ephemeral;
    const hadUnityContact = definition.tags.includes(BALLZ18_CONTACT);
    const hadUnityCharacter = definition.tags.includes(BALLZ18_CHARACTER_TAG);
    const hadRotationLimit = newtonRotationLimit(definition.tags);
    const hadLanding = definition.tags.includes(SCENE3D_LANDING_TAG);
    const hadCanSupport = definition.tags.includes(ARDUINO_CAN_SUPPORT_TAG);
    if (patch.tags) definition.tags = uniqueStrings(patch.tags);
    if (patch.intensity !== undefined) definition.intensity = clamp(patch.intensity, 0, 100);
    if (patch.distance !== undefined) definition.distance = clamp(patch.distance, 0, 1000);
    if (patch.decay !== undefined) {
      if (definition.type !== "point-light") throw new Error("Only point lights accept decay");
      definition.decay = clamp(patch.decay, 0, 4);
    }
    if (patch.marker !== undefined) definition.marker = patch.marker === true;
    if (patch.physics !== undefined) {
      if (patch.physics === null && [...this.joints.values()].some((joint) => joint.definition.bodyA === id || joint.definition.bodyB === id)) {
        throw new Error(`Remove joints connected to ${id} before removing its physics body`);
      }
      definition.physics = patch.physics === null
        ? null
        : resolvePhysics({ ...(definition.physics ?? { mode: "static" }), ...patch.physics }, definition.type, definition.parentId, definition.behaviors);
      if (!definition.physics || definition.physics.collider === "auto") {
        // Invalidate any exact-geometry fetch already in flight and release arrays that an
        // `auto` model no longer needs. A later promotion refetches geometry deliberately.
        runtime.colliderLoadVersion += 1;
        runtime.colliderLoading = false;
        runtime.colliderError = null;
        runtime.collisionMesh = null;
      }
    }
    if (patch.agent !== undefined) {
      if (definition.type !== "agent") throw new Error("Only agent entities accept an agent profile");
      definition.agent = resolveAgentProfile(patch.agent, definition.agent ?? undefined);
    }
    if (patch.appearance !== undefined) {
      definition.appearance = resolveAgentAppearance(patch.appearance, definition.type);
    }
    if (patch.emitter !== undefined) {
      if (definition.type !== "emitter") throw new Error("Only emitter entities accept an emitter configuration");
      definition.emitter = resolveAgentWorldEmitter(patch.emitter, definition.emitter ?? undefined);
    }
    if (patch.sound !== undefined) {
      if (definition.type !== "sound") throw new Error("Only sound entities accept a sound configuration");
      definition.sound = resolveAgentWorldSound(patch.sound, definition.sound ?? undefined);
    }
    if (patch.formula !== undefined) {
      if (definition.type !== "formula-field") throw new Error("Only formula-field entities accept a formula configuration");
      definition.formula = resolveAgentWorldFormula(patch.formula);
      if (!this.validatingCommands) findFormulaField(runtime.object)?.configure(definition.formula);
    }
    if (patch.dna !== undefined) {
      if (definition.type !== "dna-tree") throw new Error("Only dna-tree entities accept a dna configuration");
      // Merged over the current configuration: `{ dna: { generation: 4 } }` keeps the genome
      // it was already expressing — advancing the generation IS the evolution mechanism.
      definition.dna = resolveAgentWorldDna(patch.dna, definition.dna ?? undefined);
      if (!this.validatingCommands) findDnaSystem(runtime.object)?.configure(definition.dna);
    }
    if (patch.terrain !== undefined) {
      if (definition.type !== "terrain") throw new Error("Only terrain entities accept a terrain configuration");
      definition.terrain = resolveAgentWorldTerrain(patch.terrain, definition.terrain ?? undefined);
      if (!this.validatingCommands) rebuildTerrainMesh(runtime);
    }
    if (patch.water !== undefined) {
      if (definition.type !== "water") throw new Error("Only water entities accept a water configuration");
      definition.water = resolveAgentWorldWater(patch.water, definition.water ?? undefined);
      if (!this.validatingCommands) findWaterSurface(runtime.object)?.configure(definition.water);
    }
    if (patch.flock !== undefined) {
      if (definition.type !== "flock") throw new Error("Only flock entities accept a flock configuration");
      definition.flock = resolveAgentWorldFlock(patch.flock, definition.flock ?? undefined);
      if (!this.validatingCommands) findFlockSystem(runtime.object)?.configure(definition.flock);
    }
    if (patch.crowd !== undefined) {
      if (definition.type !== "crowd") throw new Error("Only crowd entities accept a crowd configuration");
      // Merged over the current configuration, so `{ crowd: { speed: 2 } }` keeps the plot
      // size and seed it was already walking — the same trap `formula-field` and `dna-tree`
      // hit, where a replace-form patch silently reset the whole population.
      definition.crowd = resolveAgentWorldCrowd(patch.crowd, definition.crowd ?? undefined);
      if (!this.validatingCommands) findCrowdSystem(runtime.object)?.configure(definition.crowd);
    }
    if (patch.forceField !== undefined) {
      if (definition.type !== "force-field") throw new Error("Only force-field entities accept a force field configuration");
      definition.forceField = resolveAgentWorldForceField(patch.forceField, definition.forceField ?? undefined);
      if (!this.validatingCommands) findForceFieldVisual(runtime.object)?.configure(definition.forceField);
    }
    if (patch.surface !== undefined) {
      definition.surface = resolveAgentWorldSurface(patch.surface, definition.type);
      if (!this.validatingCommands) remountEntitySurface(runtime.object, definition.surface, definition.material);
    }
    if (patch.steering !== undefined) {
      if (patch.steering?.waypoints !== undefined) runtime.waypointReadyAt = 0;
      if (patch.steering !== null && definition.physics?.mode !== "dynamic") throw new Error("Steering requires dynamic physics");
      definition.steering = patch.steering === null
        ? null
        : resolveAgentWorldSteering(patch.steering, definition.steering ?? undefined);
      if (patch.steering === null || patch.steering.wander !== undefined) {
        runtime.wander = definition.steering?.wander ? new WanderSteering(definition.steering.wander) : undefined;
      }
    }
    if (patch.interactions) definition.interactions = this.resolveInteractions(patch.interactions);
    this.applyResolvedEntity(runtime);
    // Appearance/controller edits reapply the authored transform. A live dynamic body
    // owns its current pose; keep the render/query/save view on that pose while paused.
    if (!patch.transform && runtime.body && definition.physics?.mode === "dynamic" && !this.validatingCommands) {
      this.physicsWorld.readTransform(runtime.body, {position:runtime.object.position,rotation:runtime.object.quaternion});
    }
    // A terrain patch reshapes the ground, so the collider has to be rebuilt with it —
    // otherwise the mesh moves and things keep landing on the old landform.
    if (patch.transform || patch.physics !== undefined || patch.parentId !== undefined || patch.terrain !== undefined || patch.mesh !== undefined
      || (patch.tags && definition.tags.includes(BALLZ18_CONTACT) !== hadUnityContact)
      || (patch.tags && definition.tags.includes(BALLZ18_CHARACTER_TAG) !== hadUnityCharacter)
      || (patch.tags && definition.tags.includes(SCENE3D_LANDING_TAG) !== hadLanding)
      || (patch.tags && newtonRotationLimit(definition.tags) !== hadRotationLimit)
      || (patch.tags && definition.tags.includes(ARDUINO_CAN_SUPPORT_TAG) !== hadCanSupport)) {
      this.rebuildPhysicsBody(runtime);
    } else if (patch.steering !== undefined && runtime.body && !this.validatingCommands) {
      this.physicsWorld.configureVehicle(runtime.body, definition.steering?.vehicle ?? null);
    }
    if (!this.validatingCommands && (patch.transform || patch.steering !== undefined)) this.placeVehicleWheels();
    // Visual-only models do not retain duplicate collision arrays. If the human/agent later
    // promotes one from `auto` to an exact collider, fetch just the geometry on demand.
    if (!this.validatingCommands && patch.physics !== undefined && runtime.definition.type === "model" && runtime.definition.physics?.collider !== "auto" && !runtime.collisionMesh) {
      this.startModelCollisionLoad(runtime);
    }
    // The changed field names, not the values: a relay reads them to decide what to send,
    // and shipping the values here would duplicate state that `query()` already answers.
    this.emit("entity.updated", [id], { fields: Object.keys(patch) });
  }

  private removeInternal(id: string): void {
    const runtime = this.requireEntity(id);
    const ids = this.descendantIds(id).reverse();
    const removedEntityIds = new Set([id, ...ids]);
    for (const [jointId, joint] of [...this.joints]) {
      if (removedEntityIds.has(joint.definition.bodyA) || removedEntityIds.has(joint.definition.bodyB)) {
        this.removeJointInternal(jointId);
      }
    }
    for (const descendantId of ids) {
      const descendant = this.entities.get(descendantId);
      if (!descendant) continue;
      if (!this.validatingCommands) {
        if (descendant.body) this.physicsWorld.removeBody(descendant.body);
        descendant.object.removeFromParent();
        disposeObjectTree(descendant.object);
      }
      this.entities.delete(descendantId);
    }
    if (!this.validatingCommands) {
      if (runtime.body) this.physicsWorld.removeBody(runtime.body);
      runtime.object.removeFromParent();
      disposeObjectTree(runtime.object);
    }
    this.entities.delete(id);
    this.selectedIds = this.selectedIds.filter((selectedId) => selectedId !== id && !ids.includes(selectedId));
    for (const [scope, scopedIds] of this.transientEntityScopes) {
      for (const removedId of removedEntityIds) scopedIds.delete(removedId);
      if (scopedIds.size === 0) this.transientEntityScopes.delete(scope);
    }
    // Descendants go with the parent, so the event names all of them — a consumer that only
    // heard about the root would leave orphans on screen.
    this.emit("entity.removed", [id, ...ids], { rootId: id });
  }

  private attachBehaviorInternal(id: string, behavior: AgentWorldBehavior): string {
    const runtime = this.requireEntity(id);
    validateBehavior(behavior, this.entities);
    const modulationError = modulateTargetError(behavior, runtime.definition);
    if (modulationError) throw new Error(modulationError);
    if (
      runtime.definition.physics
      && !["kinematic", "trigger"].includes(runtime.definition.physics.mode)
      && isMotionBehavior(behavior)
    ) {
      throw new Error("Transform behaviors require kinematic physics");
    }
    const behaviorId = behavior.id?.trim() || `behavior-${String(++this.behaviorSequence).padStart(3, "0")}`;
    if (runtime.definition.behaviors.some((candidate) => candidate.id === behaviorId)) throw new Error(`Behavior id already exists on ${id}: ${behaviorId}`);
    runtime.definition.behaviors.push({ ...deepClone(behavior), id: behaviorId });
    if (!this.validatingCommands) this.updateVisualEffects(runtime);
    return behaviorId;
  }

  private detachBehaviorInternal(id: string, behaviorId: string): void {
    const runtime = this.requireEntity(id);
    const index = runtime.definition.behaviors.findIndex((behavior) => behavior.id === behaviorId);
    if (index < 0) throw new Error(`Unknown behavior on ${id}: ${behaviorId}`);
    const [removed] = runtime.definition.behaviors.splice(index, 1);
    if (!this.validatingCommands) this.updateVisualEffects(runtime);
    if (removed.type === "keyframes" && removed.visibility && !runtime.definition.behaviors.some(behavior => behavior.type === "keyframes" && behavior.visibility)) runtime.object.visible = runtime.definition.visible;
    if (!runtime.definition.behaviors.some((behavior) => behavior.type === "flight")) runtime.flightPose = undefined;
  }

  private interactInternal(id: string, interactionId?: string): AgentWorldInteractionReceipt {
    const runtime = this.requireEntity(id);
    const interaction = interactionId
      ? runtime.definition.interactions.find((candidate) => candidate.id === interactionId)
      : runtime.definition.interactions[0];
    if (!interaction) {
      throw new Error(interactionId ? `Unknown interaction on ${id}: ${interactionId}` : `Entity has no interactions: ${id}`);
    }
    for (const targetId of interaction.targetIds ?? []) {
      this.assertNotScopedTransient(targetId, "target through an authored interaction");
    }
    validateInteraction(interaction, this.entities);

    // Sound is handled before the target walk below, because it is the one type that does
    // not mutate its targets — it only names where to sound. Emitting rather than playing
    // keeps the runtime deterministic and audio-free; the host layer is the effect.
    if (interaction.type === "play-sound") {
      const soundTargets = interaction.targetIds?.length ? interaction.targetIds : [id];
      for (const targetId of soundTargets) this.requireEntity(targetId);
      this.emit("interaction.sound", soundTargets, {
        sourceId: id,
        interactionId: interaction.id,
        sound: interaction.sound,
        targetIds: soundTargets,
        volume: interaction.volume ?? 0.8,
        positional: interaction.positional ?? true,
        refDistance: interaction.refDistance ?? 8,
      });
      return {
        sourceId: id,
        interactionId: interaction.id,
        label: interaction.label,
        type: interaction.type,
        // Visibility is reported unchanged: a receipt says what happened, and what
        // happened here is a sound, not a state change.
        targets: soundTargets.map((targetId) => ({
          id: targetId,
          visible: this.requireEntity(targetId).definition.visible,
        })),
        sound: interaction.sound,
      };
    }

    const targets = interaction.targetIds.map((targetId) => {
      const target = this.requireEntity(targetId);
      if (interaction.type === "toggle-visibility") {
        target.definition.visible = !target.definition.visible;
        this.applyResolvedEntity(target);
        return { id: targetId, visible: target.definition.visible };
      }
      if (!target.body || target.definition.physics?.mode !== "dynamic") throw new Error(`apply-impulse target must be dynamic: ${targetId}`);
      if (this.validatingCommands) return { id: targetId, visible: target.definition.visible };
      const impulse = vectorFromTuple(interaction.impulse);
      let worldPoint: Vector3 | undefined;
      if (interaction.relativePoint) {
        this.physicsWorld.readTransform(target.body, this.physicsScratch.transform);
        worldPoint = this.forceFieldScratch.worldA
          .copy(this.physicsScratch.transform.position)
          .add(vectorFromTuple(interaction.relativePoint));
      }
      this.physicsWorld.applyImpulse(target.body, impulse, worldPoint);
      this.physicsWorld.wakeBody(target.body);
      this.physicsWorld.readLinearVelocity(target.body, this.physicsScratch.linearVelocity);
      return { id: targetId, visible: target.definition.visible, linearVelocity: roundPhysicsVector(this.physicsScratch.linearVelocity) };
    });
    return {
      sourceId: id,
      interactionId: interaction.id,
      label: interaction.label,
      type: interaction.type,
      targets
    };
  }

  /**
   * One steer call: absolute aim and/or live inputs, plus an optional one-shot kick. The
   * continuous integration (turn → heading, thrust → force) happens in `applySteering`
   * inside the simulation step, so it inherits pause/step exactly as an emitter does —
   * this method only writes the inputs and fires the kick, which is why a keyboard player
   * costs a handful of calls per key *edge* rather than one per frame.
   */
  private steerInternal(id: string, input: AgentWorldSteerInput): AgentWorldSteerReceipt {
    const runtime = this.requireEntity(id);
    const steering = runtime.definition.steering;
    if (!steering) throw new Error(`Entity has no steering: ${id}`);
    if (steering.vehicle && input.headingDegrees !== undefined) throw new Error("Vehicle heading follows its chassis; use turn to steer");
    if (input.brake !== undefined && (!steering.vehicle || !Number.isFinite(input.brake))) throw new Error("Brake requires a vehicle and a finite value");
    if (input.headingDegrees !== undefined) {
      if (!Number.isFinite(input.headingDegrees)) throw new Error("steer.headingDegrees must be a finite number");
      steering.headingDegrees = normalizeHeadingDegrees(input.headingDegrees);
    }
    if (input.thrust !== undefined) steering.thrust = clamp(input.thrust, -1, 1);
    if (input.turn !== undefined) steering.turn = clamp(input.turn, -1, 1);
    if (input.brake !== undefined) steering.brake = clamp(input.brake, 0, 1);
    const body = runtime.definition.physics?.mode === "dynamic" ? runtime.body : null;
    const kicked = body ? clamp(input.kick ?? 0, 0, 1) : 0;
    let jumped = body ? clamp(input.jump ?? 0, 0, 1) : 0;
    const rules = this.rules;
    const source = rules?.presentation?.sourceId;
    if (jumped && body && runtime.definition.tags.includes(BALLZ18_CONTACT) && !this.validatingCommands) {
      // Ctrler.Move checks the downward radius against layer 8, not every solid.
      const radius = runtime.definition.geometry.radius * Math.abs(runtime.definition.transform.scale[1]);
      const ray = new Raycaster(runtime.object.position, new Vector3(0, -1, 0), 0, radius + 1e-5);
      const grounded = [...this.entities.values()].some(surface => {
        if (!surface.body || !surface.definition.tags.includes(BALLZ18_GROUND)) return false;
        surface.object.updateWorldMatrix(true, true);
        return ray.intersectObject(surface.object, true).length > 0;
      });
      if (!grounded) jumped = 0;
    }
    const earlyBench = source === "ballz2015-early";
    if (jumped && body && rules?.subjectId === id && !this.validatingCommands
      && (rules.hunt || (steering.driveMode === "torque" && (earlyBench || isScene3dSuzanne(source) || arduinoProfile(source))))) {
      const contacts: Parameters<PhysicsEngine["readContacts"]>[1] = [];
      this.physicsWorld.readContacts(body, contacts);
      const grounded = contacts.some(contact => (!earlyBench && contact === this.groundBody) || [...this.entities.values()].some(entity =>
        entity.body === contact && (earlyBench ? entity.definition.tags.includes("early-wood") || entity.definition.id === BALLZ2015_LIFT
          : entity.definition.physics?.material === "ground" ||
          // Earlier Level 3 saves used the Cup wall material on the raised walkways.
          (source === "arduino-level3" && entity.definition.tags.includes("platform")))));
      this.physicsWorld.readLinearVelocity(body, this.physicsScratch.linearVelocity);
      if (!grounded || this.physicsScratch.linearVelocity.y > .2) jumped = 0;
    }
    if (!this.validatingCommands && body && kicked > 0) {
      const radians = steering.headingDegrees * (Math.PI / 180);
      const magnitude = kicked * steering.kickImpulse;
      this.steeringScratch.set(Math.sin(radians) * magnitude, 0, -Math.cos(radians) * magnitude);
      this.physicsWorld.applyImpulse(body, this.steeringScratch);
      this.physicsWorld.wakeBody(body);
    }
    if (!this.validatingCommands && body && jumped > 0) {
      this.steeringScratch.set(0, jumped * steering.jumpImpulse, 0);
      this.physicsWorld.applyImpulse(body, this.steeringScratch);
      this.physicsWorld.wakeBody(body);
      if (earlyBench && runtime.definition.interactions.some(action => action.id === "jump" && action.type === "play-sound")) {
        this.interactInternal(id, "jump");
      }
    }
    // Absolute aim is an immediate write, even when simulation is paused. Reuse the
    // same visual projection as a physics tick without advancing the world clock.
    if (!this.validatingCommands && input.headingDegrees !== undefined) this.placeSteeringArrows();
    if (!this.validatingCommands && runtime.body) this.physicsWorld.readLinearVelocity(runtime.body, this.physicsScratch.linearVelocity);
    else this.physicsScratch.linearVelocity.set(0, 0, 0);
    return {
      entityId: id,
      headingDegrees: Number((runtime.wander?.headingDegrees ?? steering.headingDegrees).toFixed(2)),
      thrust: steering.thrust,
      turn: steering.turn,
      ...(steering.vehicle ? { brake: steering.brake } : {}),
      kicked,
      jumped,
      linearVelocity: roundPhysicsVector(this.physicsScratch.linearVelocity),
    };
  }

  private setEnvironmentInternal(environment: AgentWorldDefinition["environment"]): void {
    // `set-environment` is a top-level patch in the document command layer. Resolve that
    // same merged value here: resolving the supplied fragment alone reset every omitted
    // top-level field to a default and made an optimistic live runtime disagree with the
    // authoritative document until its next snapshot.
    this.environment = resolveEnvironment({ ...this.environment, ...environment });
    if (this.validatingCommands) return;
    this.buildEnvironment();
    // The runtime owns the ground mesh and gravity — `buildEnvironment` just updated both.
    // But `background`, `fog` and `sky` are applied by the *host*, off the runtime's scene
    // graph, and the host only re-reads them on `world.loaded`. Without this, an agent's
    // `api.transaction([{ op: "set-environment", ... }])` changed the stored environment and
    // the ground, while the rendered sky and background silently stayed on the old values —
    // the same write-only parity gap that `world.loaded` closed for `create`/`load`, reopened
    // by a different entry point. Emitting here lets the host re-apply for every caller.
    this.emit("environment.changed", [], { sky: this.environment.sky, overlay: this.environment.overlay, background: this.environment.background, envelope: this.environment.envelope, post: this.environment.post, lighting: this.environment.lighting, dayNight: this.environment.dayNight });
  }

  private loadDefinition(source: AgentWorldDefinition, reason: "initial" | "replace" | "undo" | "redo" | "rollback" = "replace"): void {
    validateWorldDefinition(source);
    assertAuthoredWorldEntityNamespaces(source);
    this.clearLapTrace();
    this.clearArduinoEffects();
    // A wholesale world replacement owns the graph. Host presence controllers keep their
    // membership snapshot and reconcile after `world.loaded`; stale scope ownership must not
    // claim ids in the incoming authored document.
    this.transientEntityScopes.clear();
    for (const joint of this.joints.values()) this.releaseJointHandle(joint);
    this.joints.clear();
    for (const runtime of this.entities.values()) if (runtime.body) this.physicsWorld.removeBody(runtime.body);
    if (this.groundBody) this.physicsWorld.removeBody(this.groundBody);
    this.groundBody = null;
    disposeObjectTree(this.worldRoot);
    this.worldRoot.clear();
    this.entities.clear();
    this.selectedIds = [];
    this.elapsedSeconds = 0;
    this.unityRemainder = 0;
    this.entitySequence = 0;
    this.behaviorSequence = 0;
    this.interactionSequence = 0;
    this.definition = { schema: GRAPHYSX_AGENT_WORLD_SCHEMA, id: source.id, label: source.label, environment: deepClone(source.environment ?? {}), entities: [] };
    this.environment = resolveEnvironment(source.environment);
    const ordered = orderArduinoCanEntities(source);
    // Rapier recycles removed body slots. Even with identical spawn order,
    // the previous world's free list changes which cans touch first.
    if (ordered) this.physicsWorld.resetEmptyWorld?.();
    this.buildEnvironment();
    const pending = (ordered ?? source.entities).map((entity) => deepClone(entity));
    let previousPending = pending.length + 1;
    while (pending.length > 0 && pending.length < previousPending) {
      previousPending = pending.length;
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const entity = pending[index];
        if (!entity.parentId || this.entities.has(entity.parentId)) {
          this.spawnInternal(entity, { deferReferences: true, legacyModulation: true });
          pending.splice(index, 1);
        }
      }
    }
    if (pending.length > 0) throw new Error(`Unresolved parent references: ${pending.map((entity) => entity.id ?? entity.label ?? entity.type).join(", ")}`);
    for (const joint of source.joints ?? []) this.addJointInternal(deepClone(joint), true);
    for (const runtime of this.entities.values()) {
      for (const behavior of runtime.definition.behaviors) validateBehavior(behavior, this.entities);
      for (const interaction of runtime.definition.interactions) validateInteraction(interaction, this.entities);
      const modulationError = findModulateTargetError(runtime.definition);
      if (modulationError) this.recordEvent("behavior.ignored", modulationError);
    }
    // Loading synchronizes poses but is not a trigger crossing. Incoming rules are
    // armed below; running interactions here let overlapping scenery consume saved
    // pickups before the new subject filter existed (notably Suzanne2 cold saves).
    this.updateSimulation(0, true);
    // A wholesale replacement invalidates any incremental picture a consumer was keeping,
    // whether it came from a load, a rollback or an undo. Saying so is cheaper than every
    // consumer inferring it from a storm of spawn events.
    this.emit("world.loaded", [], { worldId: this.definition.id, entityCount: this.entities.size, reason });
    // Armed *after* the emit, deliberately. `world.loaded` idles a run — that is how an
    // external consumer learns its course was replaced underneath it — so arming first would
    // have the runtime's own evaluator immediately read that event and idle the run it had
    // just started. Arming last puts the cursor past it.
    this.applyRules(source.rules ?? null);
  }

  /** Spawns a complete transient set in parent-safe order, returning every installed id. */
  private spawnTransientDefinitions(definitions: AgentWorldEntityDefinition[]): string[] {
    const pending = definitions.map((definition) => deepClone(definition));
    const spawned: string[] = [];
    try {
      let previousPending = pending.length + 1;
      while (pending.length > 0 && pending.length < previousPending) {
        previousPending = pending.length;
        for (let index = pending.length - 1; index >= 0; index -= 1) {
          const definition = pending[index];
          if (!definition.parentId || this.entities.has(definition.parentId)) {
            spawned.push(this.spawnInternal(definition, { deferReferences: true }));
            pending.splice(index, 1);
          }
        }
      }
      if (pending.length > 0) {
        throw new Error(`Unresolved transient parent references: ${pending.map((entity) => entity.id ?? entity.label ?? entity.type).join(", ")}`);
      }
      for (const id of spawned) {
        const runtime = this.entities.get(id);
        if (!runtime) continue;
        for (const behavior of runtime.definition.behaviors) validateBehavior(behavior, this.entities);
        for (const interaction of runtime.definition.interactions) validateInteraction(interaction, this.entities);
      }
      return spawned;
    } catch (error) {
      for (const id of this.rootIdsWithin(new Set(spawned))) if (this.entities.has(id)) this.removeInternal(id);
      throw error;
    }
  }

  private clearTransientScopeInternal(scope: string): void {
    const ids = new Set(this.transientEntityScopes.get(scope) ?? []);
    this.transientEntityScopes.delete(scope);
    for (const id of this.rootIdsWithin(ids)) if (this.entities.has(id)) this.removeInternal(id);
  }

  private rootIdsWithin(ids: Set<string>): string[] {
    return [...ids].filter((id) => {
      const parentId = this.entities.get(id)?.definition.parentId;
      return !parentId || !ids.has(parentId);
    });
  }

  /**
   * Install a rules block and arm a fresh run against it. Validation runs against the entity
   * ids that actually exist, which is why this is called at the end of a load rather than
   * alongside `validateWorldDefinition` — a checkpoint can only be checked once the gate it
   * names has been spawned.
   */
  private applyRules(rules: AgentWorldRulesDefinition | null): void {
    if (!rules) {
      this.finishContactActive = false;
      this.pickupOrigin = undefined;
      this.clearLapTrace();
      this.clearArduinoEffects();
      this.pathRescue = null;
      this.rules = null;
      this.run = null;
      this.subjectRuns = null;
      this.definition.rules = undefined;
      this.rulesCursor = this.streamSequence;
      this.huntTurn = -1; this.huntShots.clear();
      return;
    }
    validateRules(rules, new Set(this.entities.keys()));
    if (rules.finish?.contact) {
      const subject = this.entities.get(rules.subjectId!)!.definition;
      const finish = this.entities.get(rules.finish.triggerId)!.definition;
      if (subject.physics?.mode !== "dynamic" || finish.physics?.mode !== "static" || finish.ephemeral || subject.ephemeral) {
        throw new Error("Contact finish needs an authored dynamic subject and static solid");
      }
    }
    if (rules.collectibles?.pickupEmitterId) {
      const emitter = this.entities.get(rules.collectibles.pickupEmitterId)!.definition;
      if (!emitter.emitter || emitter.emitter.enabled || emitter.parentId || emitter.ephemeral) {
        throw new Error("Pickup effect needs a disabled root emitter");
      }
    }
    if (rules.rescue) {
      assertAuthoredWorldEntityNamespaces({ rules });
      const plane = this.entities.get(rules.rescue.planeId)!;
      const subject = this.entities.get(rules.subjectId!)!;
      this.assertNotScopedTransient(plane.definition.id, "use as a rescue airplane");
      this.assertNotScopedTransient(subject.definition.id, "use as a rescue subject");
      if (plane.definition.ephemeral || plane.definition.parentId || plane.definition.physics
        || subject.definition.ephemeral || subject.definition.physics?.mode !== "dynamic") {
        throw new Error("Rescue needs an authored visual airplane at the scene root and a dynamic subject");
      }
    }
    if (rules.hunt) {
      assertAuthoredWorldEntityNamespaces({ rules });
      for (const id of [rules.subjectId!, ...rules.hunt.actors.map(actor => actor.id)]) {
        this.assertNotScopedTransient(id, "use in hunt rules");
        if (this.entities.get(id)?.definition.ephemeral) throw new Error(`Hunt actors must be authored entities: ${id}`);
      }
    }
    this.rules = deepClone(rules);
    this.finishContactActive = false;
    this.pickupOrigin = undefined;
    this.definition.rules = deepClone(rules);
    this.pathRescue = this.rules.rescue ? new PathRescue(this.rules.rescue) : null;
    this.clearLapTrace();
    this.clearArduinoEffects();
    const profile = arduinoProfile(rules.presentation?.sourceId);
    const pickupRadius = rules.collectibles?.proximityRadius;
    if (profile && pickupRadius) {
      this.arduinoEffects = new ArduinoGameEffects(this.group, pickupRadius / .6, profile === "arduino-level2");
    }
    if (rules.subjectId && lastLapTraceOption(rules)) {
      this.lastLapTrace = new LastLapTrace(rules.subjectId, this.group, this.showLapTrace);
    }
    this.huntTurn = -1; this.huntShots.clear();
    for (const actor of this.rules.hunt?.actors ?? []) {
      const entity = this.entities.get(actor.id)!;
      if (!entity.definition.tags.some(tag => tag === HUNT_HUMAN || tag === HUNT_ZOMBIE)) entity.definition.tags.push(actor.role === "zombie" ? HUNT_ZOMBIE : HUNT_HUMAN);
      if (entity.definition.tags.includes(HUNT_DEFEATED)) {
        entity.definition.visible = false; entity.object.visible = false;
        if (entity.body) this.physicsWorld.removeBody(entity.body);
        entity.body = null;
      }
    }
    this.syncHuntVisuals();
    this.rulesCursor = this.streamSequence;
    this.armSubjectRuns();
    this.run = this.armPrimaryRun();
    this.recordEvent("rules.armed", `${this.run.checkpointCount} checkpoints · ${this.run.collectibleCount} collectibles · ${this.run.laps} lap(s)${this.subjectRuns ? ` · ${this.subjectRuns.size} racers` : ""}`);
  }

  /** Arm one run per race subject, or clear the map for a single-subject course. */
  private armSubjectRuns(): void {
    const subjects = this.rules?.subjects;
    if (!this.rules || !subjects?.length) {
      this.subjectRuns = null;
      return;
    }
    const snapshot = this.rulesSnapshot();
    this.subjectRuns = new Map(
      subjects.map((subject) => [subject.id, { subject: deepClone(subject), run: armRun(this.rules!, snapshot, this.rulesCursor) }]),
    );
  }

  /** The run `status()` answers with: the primary racer's in a race, else a fresh solo run. */
  private armPrimaryRun(): AgentWorldRunStatus {
    if (this.subjectRuns) {
      const primaryId = this.rules?.subjectId ?? [...this.subjectRuns.keys()][0];
      const entry = this.subjectRuns.get(primaryId!);
      if (entry) return entry.run;
    }
    return armRun(this.rules!, this.rulesSnapshot(), this.rulesCursor);
  }

  /**
   * The world facts the evaluator is allowed to see. Deliberately narrow: id, visibility and
   * tags are everything a resync needs, and handing it the whole entity state would invite a
   * rules layer that reads positions and quietly becomes a second physics engine.
   */
  private rulesSnapshot(): AgentWorldRulesSnapshot {
    return {
      nowSeconds: this.elapsedSeconds,
      entities: [...this.entities.values()].map(({ definition }) => ({
        id: definition.id,
        visible: definition.visible !== false,
        tags: definition.tags ?? []
      }))
    };
  }

  /**
   * Drive the run one slice, from inside the simulation so it inherits pause/step.
   *
   * It polls `readEvents(cursor)` — its own buffer, through the same public path an
   * out-of-process agent uses — rather than subscribing. That looks redundant for an
   * in-process consumer and is the point: `step(30)` runs 1800 substeps in a single call and
   * a busy course overflows the 512-entry ring inside it, so the `dropped` branch is live
   * code on the real path instead of a limb only a test can reach.
   */
  private updateRules(sampleSubject: boolean): void {
    if (!this.rules || !this.run) return;
    const page = this.readEvents(this.rulesCursor);
    this.rulesCursor = page.sequence;
    const snapshot = this.rulesSnapshot();
    if (this.subjectRuns) {
      // A race advances every racer over the SAME page — one read of the stream, N verdicts.
      const primaryId = this.rules.subjectId ?? [...this.subjectRuns.keys()][0];
      for (const entry of this.subjectRuns.values()) {
        const before = entry.run;
        entry.run = advanceRun(before, this.rules, page, snapshot, entry.subject);
        if (entry.run.phase !== before.phase && (entry.run.phase === "complete" || entry.run.phase === "expired")) {
          this.recordEvent(
            "rules.finished",
            `${entry.subject.label ?? entry.subject.id}: ${entry.run.outcome} in ${entry.run.elapsedSeconds.toFixed(2)}s${entry.run.desynced ? " (desynced)" : ""}`,
            entry.subject.id,
          );
        }
      }
      this.run = this.subjectRuns.get(primaryId!)?.run ?? this.run;
      return;
    }
    const before = this.run;
    this.run = advanceRun(before, this.rules, page, snapshot);
    const returnPoint = this.rules.finish?.resetPosition;
    if (returnPoint && this.run.lap > before.lap && !this.run.desynced) {
      this.returnToSpawn(this.rules.subjectId!, returnPoint);
      this.placeSteeringArrows();
    }
    const score = this.run.lastLap?.score;
    if (!this.run.desynced && this.run.lap > before.lap && score !== undefined && score > 0
      && this.rules.scoring?.mode === "collectible-percent-per-lap-time"
      && this.rules.scoring.timeUnit === "milliseconds" && this.rules.scoring.scale === 1e8) {
      const profile = arduinoProfile(this.rules.presentation?.sourceId);
      if (profile) this.emit("rules.lap", this.rules.subjectId ? [this.rules.subjectId] : [], { profile, score });
    }
    const trace = this.lastLapTrace;
    if (trace && before.phase === "running") {
      const subject = this.entities.get(trace.subjectId)?.object;
      if (!subject) trace.reset();
      else {
        if (sampleSubject) trace.sample(subject);
        if (this.run.lap > before.lap) trace.complete(this.run.lap);
      }
    }
    if (this.run.resyncs > before.resyncs) {
      this.recordEvent("rules.resync", `stream gap at ${before.sequence}; collectibles rebuilt from the scene, lap and gate counts kept and flagged`);
    }
    if (this.run.phase !== before.phase && (this.run.phase === "complete" || this.run.phase === "expired")) {
      this.recordEvent("rules.finished", `${this.run.outcome} in ${this.run.elapsedSeconds.toFixed(2)}s${this.run.desynced ? " (desynced)" : ""}`);
    }
  }

  /** The live rules block, or null. */
  getRules(): AgentWorldRulesDefinition | null {
    return this.rules ? deepClone(this.rules) : null;
  }

  /** Install or clear a rules block on the live scene, arming a fresh run. */
  setRules(rules: AgentWorldRulesDefinition | null): AgentWorldResult<AgentWorldRunStatus | null> {
    try {
      this.applyRules(rules);
    } catch (error) {
      return this.failure(error instanceof Error ? error.message : String(error));
    }
    this.definition.rules = this.rules ?? undefined;
    return this.success(this.runStatus());
  }

  setLapTraceVisible(visible: boolean): void {
    this.showLapTrace = visible;
    this.lastLapTrace?.setVisible(visible);
  }

  private clearLapTrace(): void {
    this.lastLapTrace?.reset();
    this.lastLapTrace = null;
  }

  private clearArduinoEffects(): void {
    this.arduinoEffects?.reset();
    this.arduinoEffects = null;
  }

  /** The current run, or null when the scene declares no rules. */
  runStatus(): AgentWorldRunStatus | null {
    if (!this.run) return null;
    const status = deepClone(this.run);
    if (this.lastLapTrace) status.lastLapTrace = this.lastLapTrace.status();
    if (this.pathRescue) status.rescue = { active: this.pathRescue.active, completed: this.pathRescue.completed };
    return status;
  }

  private returnToSpawn(entityId: string, position?: AgentWorldVector3, clearSpin = true): void {
    const subject = this.entities.get(entityId);
    if (!subject) return;
    subject.slowdownFactor = 1;
    subject.waypointReadyAt = 0;
    if (subject.definition.steering?.waypoints) subject.definition.steering.waypoints.index = 0;
    subject.object.position.set(...(position ?? subject.definition.transform.position));
    this.synchronizeStoppedBody(subject, clearSpin);
  }

  /** Recover a driven chassis in place without changing the authored departure or reloading the scene. */
  resetVehiclePose(id: string, position: AgentWorldVector3): boolean {
    const runtime = this.entities.get(id);
    const steering = runtime?.definition.steering;
    if (!runtime?.body || runtime.definition.physics?.mode !== "dynamic" || !steering?.vehicle ||
        !position.every(Number.isFinite)) return false;
    this.physicsWorld.configureVehicle(runtime.body, steering.vehicle);
    steering.thrust = steering.turn = steering.brake = 0;
    runtime.object.position.set(...position);
    runtime.object.quaternion.identity();
    this.synchronizeStoppedBody(runtime);
    this.placeVehicleWheels();
    return true;
  }

  /** Place a live test subject without editing its authored spawn or awarding a pickup or lap. */
  stageRunSubject(position: AgentWorldVector3): void {
    const id = this.rules?.subjectId;
    if (!id || this.run?.phase !== "running" || this.entities.get(id)?.definition.physics?.mode !== "dynamic") return;
    this.returnToSpawn(id, position);
    this.finishContactActive = false;
    this.placeSteeringArrows(false);
  }

  private synchronizeStoppedBody(runtime: RuntimeEntity, clearSpin = true): void {
    if (!runtime.body) return;
    const { transform } = this.physicsScratch;
    transform.position.copy(runtime.object.position);
    transform.rotation.copy(runtime.object.quaternion);
    this.physicsWorld.writeTransform(runtime.body, transform);
    this.physicsWorld.writeLinearVelocity(runtime.body, ZERO_PHYSICS_VECTOR);
    if (clearSpin) this.physicsWorld.writeAngularVelocity(runtime.body, ZERO_PHYSICS_VECTOR);
    this.physicsWorld.wakeBody(runtime.body);
  }

  private updatePathRescue(deltaSeconds: number): void {
    const rescue = this.pathRescue, spawn = this.rules?.spawn;
    if (!rescue || !spawn) return;
    const subject = this.entities.get(spawn.entityId);
    const plane = this.entities.get(rescue.rule.planeId)?.object;
    if (!subject?.body || !plane) return;
    const ball = subject.object.position;
    if (ball.y < rescue.rule.minimumY) {
      // The Web solver keeps integrating gravity past the board. Keep the ball where
      // the finite rescue spline can intercept it, without rolling back the run.
      ball.y = rescue.rule.minimumY;
      // Keep the bounded fall interceptable while its native spin decays.
      this.synchronizeStoppedBody(subject, false);
    }
    const caught = rescue.step(ball, deltaSeconds);
    if (rescue.active || rescue.completed > 0) {
      plane.position.copy(rescue.position);
      if (rescue.direction.lengthSq() > 0) {
        const aim = this.physicsScratch.transform.position.copy(plane.position).add(rescue.direction);
        plane.lookAt(aim);
      }
    }
    if (caught) {
      // CLPhysGeom::reset sets the matrix and clears force/linear velocity.
      // NewtonBodySetMatrix preserves the angular velocity.
      this.returnToSpawn(spawn.entityId, spawn.position, false);
      this.recordEvent("rules.rescue", `${rescue.rule.planeId} caught ${spawn.entityId}`);
    }
  }

  /**
   * Re-arm the run without reloading the scene, and put the subject back on the spawn point.
   *
   * Note what this does *not* do: it does not restore collected rings, because a ring hides
   * itself and un-hiding it is an ordinary scene edit the caller can make. Keeping the reset
   * to "clock, laps, gates, and where the subject stands" is what stops it becoming a
   * bespoke save-state system living inside the runtime.
   */
  resetRun(): AgentWorldResult<AgentWorldRunStatus | null> {
    if (!this.rules) return this.failure("This scene declares no rules");
    this.finishContactActive = false;
    this.pickupOrigin = undefined;
    const pickupEmitter = this.rules.collectibles?.pickupEmitterId;
    if (pickupEmitter) {
      const effect = this.entities.get(pickupEmitter);
      if (effect?.definition.emitter) {
        const particles = findParticleSystem(effect.object);
        particles?.configure(effect.definition.emitter);
        particles?.restart();
      }
    }
    this.arduinoEffects?.reset();
    const spawn = this.rules.spawn;
    if (spawn) this.returnToSpawn(spawn.entityId, spawn.position);
    this.pathRescue = this.rules.rescue ? new PathRescue(this.rules.rescue) : null;
    const plane = this.rules.rescue && this.entities.get(this.rules.rescue.planeId);
    if (plane) {
      const { position, rotationDegrees: [x, y, z] } = plane.definition.transform;
      const radians = Math.PI / 180;
      plane.object.position.fromArray(position);
      plane.object.rotation.set(x * radians, y * radians, z * radians);
    }
    // Every racer goes back to its mark, not just the primary — a race reset that left the
    // rivals mid-course would hand them the first lap.
    for (const subject of this.rules.subjects ?? []) {
      if (subject.id !== spawn?.entityId) this.returnToSpawn(subject.id, subject.spawn?.position);
    }
    const character = this.entities.get(BALLZ18_CHARACTER_ID);
    if (character?.definition.tags.includes(BALLZ18_CHARACTER_TAG)) {
      character.ballz18Navigator = undefined;
      this.applyResolvedEntity(character);
      if (character.body) this.physicsWorld.writeTransform(character.body, { position: character.object.position, rotation: character.object.quaternion });
    }
    for (const actor of this.rules.hunt?.actors ?? []) {
      const entity = this.entities.get(actor.id);
      if (!entity) continue;
      entity.definition.tags = entity.definition.tags.filter(tag => ![HUNT_DEFEATED, HUNT_HUMAN, HUNT_ZOMBIE].includes(tag));
      entity.definition.tags.push(actor.role === "zombie" ? HUNT_ZOMBIE : HUNT_HUMAN);
      entity.definition.visible = true; entity.object.visible = true;
      if (!entity.body) this.rebuildPhysicsBody(entity);
      this.returnToSpawn(actor.id, actor.spawn);
    }
    if (this.rules.hunt) {
      for (const entity of [...this.entities.values()]) if (this.isHuntShot(entity)) this.removeInternal(entity.definition.id);
    }
    this.huntTurn = -1; this.huntShots.clear();
    this.rulesCursor = this.streamSequence;
    this.syncHuntVisuals();
    this.armSubjectRuns();
    this.run = this.armPrimaryRun();
    this.lastLapTrace?.reset();
    // A paused reset must move the existing visual anchors with their subjects.
    this.placeSteeringArrows();
    this.placeVehicleWheels();
    this.recordEvent("rules.reset", spawn?.entityId ?? "clock only");
    return this.success(this.runStatus());
  }

  /**
   * The race standings, ranked, or null when the scene's rules declare no `subjects`.
   * Finished runs first by time, then the running by laps/gates/pickups — the same pure
   * ranking a HUD or an out-of-process spectator computes from these statuses.
   */
  raceStandings(): AgentWorldSubjectRun[] | null {
    if (!this.subjectRuns) return null;
    return rankSubjectRuns(
      [...this.subjectRuns.values()].map(({ subject, run }) => ({
        subjectId: subject.id,
        label: subject.label ?? subject.id,
        run: deepClone(run),
      })),
    );
  }

  private buildEnvironment(): void {
    if (this.groundBody) this.physicsWorld.removeBody(this.groundBody);
    this.groundBody = null;
    this.physicsWorld.setGravity(vectorFromTuple(this.environment.physics.gravity));
    disposeObjectTree(this.environmentRoot);
    this.environmentRoot.clear();
    if (!this.environment.ground.visible) return;
    const geometry = new PlaneGeometry(this.environment.ground.size, this.environment.ground.size);
    geometry.rotateX(-Math.PI / 2);
    const ground = new Mesh(
      geometry,
      new MeshStandardMaterial({ color: new Color(this.environment.ground.color), roughness: 0.92, metalness: 0.03, side: DoubleSide })
    );
    ground.name = "AgentWorldGround";
    ground.receiveShadow = true;
    this.environmentRoot.add(ground);
    this.groundBody = this.physicsWorld.createBody({
      mode: "static",
      transform: {
        position: ZERO_PHYSICS_VECTOR,
        rotation: IDENTITY_PHYSICS_QUATERNION,
      },
      shapes: [{ kind: "plane" }],
    });
    if (this.environment.ground.grid) {
      const grid = new GridHelper(this.environment.ground.size, Math.max(8, Math.round(this.environment.ground.size)), this.environment.ground.gridColor, this.environment.ground.gridColor);
      grid.name = "AgentWorldGrid";
      grid.position.y = 0.012;
      const materials = Array.isArray(grid.material) ? grid.material : [grid.material];
      materials.forEach((material) => { material.transparent = true; material.opacity = 0.3; });
      this.environmentRoot.add(grid);
    }
  }

  private updateSimulation(deltaSeconds: number, synchronizeOnly = false, fixedTimeStep = 1 / 60): void {
    this.elapsedSeconds += deltaSeconds;
    const degreesToRadians = Math.PI / 180;
    for (const runtime of this.entities.values()) {
      const { definition, object } = runtime;
      if (definition.physics?.mode === "dynamic") continue;
      if (!definition.behaviors.some((behavior) => behavior.type === "flight")) runtime.flightPose = undefined;
      const basePosition = definition.transform.position;
      const baseRotation = definition.transform.rotationDegrees;
      const baseScale = definition.transform.scale;
      object.position.set(...basePosition);
      object.rotation.set(baseRotation[0] * degreesToRadians, baseRotation[1] * degreesToRadians, baseRotation[2] * degreesToRadians);
      object.scale.set(...baseScale);
    }
    for (const runtime of this.entities.values()) {
      const { definition, object } = runtime;
      if (definition.physics?.mode === "dynamic") continue;
      const basePosition = definition.transform.position;
      const baseScale = definition.transform.scale;
      for (const behavior of definition.behaviors) {
        const phase = (("phaseDegrees" in behavior ? behavior.phaseDegrees : 0) ?? 0) * degreesToRadians;
        if (behavior.type === "spin") {
          const axis = behavior.axis ?? "y";
          object.rotation[axis] += this.elapsedSeconds * (behavior.speedDegrees ?? 30) * degreesToRadians;
        } else if (behavior.type === "bob") {
          const axis = behavior.axis ?? "y";
          object.position[axis] += Math.sin(this.elapsedSeconds * Math.PI * 2 * (behavior.frequencyHz ?? 0.5) + phase) * (behavior.amplitude ?? 0.5);
        } else if (behavior.type === "orbit") {
          const center = behavior.center ?? [0, 0, 0];
          const angle = this.elapsedSeconds * (behavior.speedDegrees ?? 20) * degreesToRadians + phase;
          const radius = behavior.radius ?? 5;
          const axis = behavior.axis ?? "y";
          if (axis === "y") object.position.set(center[0] + Math.cos(angle) * radius, basePosition[1] + center[1], center[2] + Math.sin(angle) * radius);
          if (axis === "x") object.position.set(basePosition[0] + center[0], center[1] + Math.cos(angle) * radius, center[2] + Math.sin(angle) * radius);
          if (axis === "z") object.position.set(center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius, basePosition[2] + center[2]);
        } else if (behavior.type === "pulse") {
          const minimum = behavior.minimumScale ?? 0.85;
          const maximum = behavior.maximumScale ?? 1.15;
          const mix = (Math.sin(this.elapsedSeconds * Math.PI * 2 * (behavior.frequencyHz ?? 0.5) + phase) + 1) * 0.5;
          const scale = minimum + (maximum - minimum) * mix;
          object.scale.set(baseScale[0] * scale, baseScale[1] * scale, baseScale[2] * scale);
        } else if (behavior.type === "follow-spline") {
          this.applyFollowSpline(runtime, behavior);
        } else if (behavior.type === "keyframes") {
          sampleKeyframeTrack(behavior, this.elapsedSeconds, object.position, object.quaternion, object);
        } else if (behavior.type === "flight") {
          const pose = this.ensureFlightPose(runtime);
          stepFlight(pose, behavior, deltaSeconds, definition.tags.includes("flightx-tv3d-axes"));
          object.position.copy(pose.position); object.quaternion.copy(pose.rotation);
        }
      }
      if (definition.type === "cylinder" && !definition.parentId && definition.tags.includes(BALLZ18_CHARACTER_TAG)) {
        const halfHeight = definition.geometry.height * Math.abs(object.scale.y) / 2;
        const feet = object.position.clone();
        feet.y -= halfHeight;
        const navigator = runtime.ballz18Navigator ??= createBallz18Navigator(feet, object.rotation.y);
        const target = this.entities.get(BALLZ18_NAV_TARGET)?.object.getWorldPosition(new Vector3());
        stepBallz18Navigator(navigator, target, deltaSeconds);
        object.position.copy(navigator.feet);
        object.position.y += halfHeight;
        object.rotation.set(0, navigator.yaw, 0);
      }
    }
    for (const runtime of this.entities.values()) {
      const { definition, object, body } = runtime;
      const mode = definition.physics?.mode;
      if ((mode === "kinematic" || mode === "trigger") && body) {
        const transform = { position: object.position, rotation: object.quaternion };
        // Rapier derives friction and contact velocity from a kinematic target during a step.
        // Pose sync and non-contact animation keep their immediate collider placement.
        if (mode === "kinematic" && deltaSeconds > 0 && (definition.behaviors.some(behavior => behavior.type === "keyframes" && behavior.carryContacts)
          || definition.tags.includes(BALLZ18_CHARACTER_TAG))) {
          this.physicsWorld.writeKinematicTarget(body, transform);
        } else {
          this.physicsWorld.writeTransform(body, transform);
        }
      }
    }
    // Steering and fields act before the solver: a force applied after the step would not be
    // integrated until the next one, which is a one-frame lag that shows up as jitter on a
    // fast attractor — and as mushy controls on a steered ball.
    if (deltaSeconds > 0) {
      this.updateHuntSteering();
      this.applySteering(deltaSeconds);
      this.driveBallz2015Slider();
    }
    this.applyForceFields();
    if (deltaSeconds > 0) this.physicsWorld.step(deltaSeconds, { fixedTimeStep, maxSubSteps: 4 });
    for (const runtime of this.entities.values()) {
      if (runtime.definition.physics?.mode === "dynamic" && runtime.body) {
        if (runtime.definition.steering?.driveMode === "torque") this.capSteeringAngularSpeed(runtime, runtime.definition.steering.angularSpeedCap * runtime.slowdownFactor);
        this.physicsWorld.readTransform(runtime.body, { position: runtime.object.position, rotation: runtime.object.quaternion });
      }
    }
    // Arrows anchor AFTER the read-back so the aim indicator stands on the ball's fresh
    // position — anchoring before the step would trail it by one frame at speed.
    if (deltaSeconds > 0) this.updatePathRescue(deltaSeconds);
    this.placeSteeringArrows(!synchronizeOnly);
    this.placeVehicleWheels();
    if (!synchronizeOnly) this.updateTriggers();
    if (deltaSeconds > 0) this.updateContactFinish();
    if (deltaSeconds > 0) this.updateHuntContacts();
    // Emitters, water and flocks tick inside updateSimulation, so they inherit pause/step for
    // free — `api.pause(true)` freezes the murmuration, and `api.step(dt)` advances it one
    // deterministic slice, exactly as it does a rigid body.
    const burningActors = this.arduinoEffects?.hasSmoke ? new Map<Object3D, number>() : null;
    for (const runtime of this.entities.values()) {
      const particles = findParticleSystem(runtime.object);
      if (runtime.definition.tags.includes(BALLZ18_CHARACTER_MODEL_TAG)) {
        const navigator = runtime.definition.parentId ? this.entities.get(runtime.definition.parentId)?.ballz18Navigator : undefined;
        const speed = navigator?.speed ?? 0;
        stepModelAnimation(runtime.object, speed > .05 ? "Walk" : "Idle", deltaSeconds, speed > .05 ? Math.max(.2, speed) : 1);
      }
      if (runtime.definition.billboardCycle) {
        const cycle = runtime.object.children[0] as ArchiveBillboardCycle;
        cycle.sample(this.elapsedSeconds);
        if (burningActors && runtime.definition.billboardCycle === "tv3d-fire" && runtime.object.visible) {
          const actor = runtime.definition.parentId && this.entities.get(runtime.definition.parentId);
          if (actor && actor.definition.type === "sphere" && actor.object.visible) {
            burningActors.set(actor.object, actor.definition.geometry.radius);
          }
        }
      }
      this.updateVisualEffects(runtime);
      findVoxelFace(runtime.object)?.update(deltaSeconds);
      findAgentRobot(runtime.object)?.update(deltaSeconds);
      if (particles) {
        const origin = runtime.definition.id === this.rules?.collectibles?.pickupEmitterId ? this.pickupOrigin : undefined;
        particles.update(deltaSeconds, origin);
      }
      const water = findWaterSurface(runtime.object);
      if (water) water.update(deltaSeconds);
      const flock = findFlockSystem(runtime.object);
      if (flock) flock.update(deltaSeconds);
      // The crowd walks inside the simulation step for the same reason: pause freezes it and
      // step advances it one deterministic slice.
      const crowd = findCrowdSystem(runtime.object);
      if (crowd) {
        crowd.update(deltaSeconds);
        // The contact-conversion rule reports which members it converted; surfacing that on
        // the stream is what lets a rules block or an agent react to an infection rather
        // than inferring it from a pursuerCount delta.
        const converted = crowd.drainConverted();
        if (converted.length > 0) {
          this.emit("crowd.converted", [runtime.definition.id], {
            entityId: runtime.definition.id,
            memberIndices: converted,
            pursuerCount: crowd.pursuerCount,
          });
        }
      }
      const field = findForceFieldVisual(runtime.object);
      if (field) field.update(deltaSeconds);
      // Growth and the seasonal leaf fall inherit pause/step exactly as the flock does.
      const dna = findDnaSystem(runtime.object);
      if (dna) dna.update(deltaSeconds);
    }
    for (const runtime of this.entities.values()) {
      for (const behavior of runtime.definition.behaviors) {
        if (behavior.type === "look-at") {
          const target = this.entities.get(behavior.targetId);
          if (target) runtime.object.lookAt(target.object.getWorldPosition(new Vector3()));
        }
      }
    }
    // Generative surfaces advance in this same pass, so they inherit pause/step for free and
    // never open a second frame loop.
    this.drawSurfaces(deltaSeconds);
    // Last, so the rules see the crossings this slice produced rather than last slice's.
    this.arduinoEffects?.step(deltaSeconds, burningActors);
    if (!synchronizeOnly) this.updateRules(deltaSeconds > 0);
  }

  private huntActors(): HuntActor[] {
    return (this.rules?.hunt?.actors ?? []).flatMap(actor => {
      const entity = this.entities.get(actor.id);
      return entity ? [{ id: actor.id, position: entity.object.position.toArray() as HuntVector, heading: entity.definition.steering?.headingDegrees ?? 0, tags: entity.definition.tags }] : [];
    });
  }

  private isHuntShot(entity: RuntimeEntity): boolean {
    return entity.definition.ephemeral && entity.definition.physics?.mode === "dynamic"
      && !this.isScopedTransientEntity(entity.definition.id)
      && entity.definition.id !== this.rules?.subjectId
      && !this.rules?.hunt?.actors.some(actor => actor.id === entity.definition.id)
      && entity.definition.tags.includes(this.rules?.hunt?.projectileTag ?? "hunt-projectile");
  }

  private updateHuntSteering(): void {
    const hunt = this.rules?.hunt, subject = this.rules?.subjectId ? this.entities.get(this.rules.subjectId) : null;
    if (!hunt || !subject) return;
    const active = this.run?.phase === "running";
    const result = huntSteering(hunt, this.huntActors(), subject.object.position.toArray() as HuntVector, this.run?.elapsedSeconds ?? 0, this.huntTurn);
    this.huntTurn = result.turn;
    for (const input of result.inputs) {
      const steering = this.entities.get(input.id)?.definition.steering;
      if (steering) { steering.headingDegrees = normalizeHeadingDegrees(input.headingDegrees); steering.thrust = active ? input.thrust : 0; steering.turn = 0; }
    }
    for (const entity of this.entities.values()) if (this.isHuntShot(entity) && !this.huntShots.has(entity.definition.id)) {
      this.huntShots.set(entity.definition.id, { born: this.elapsedSeconds, previous: entity.object.position.toArray() as HuntVector });
    }
  }

  private updateHuntContacts(): void {
    const hunt = this.rules?.hunt, subject = this.rules?.subjectId ? this.entities.get(this.rules.subjectId) : null;
    if (!hunt || !subject) return;
    if (this.run?.phase !== "running") {
      for (const id of this.huntShots.keys()) { const entity = this.entities.get(id); if (entity && this.isHuntShot(entity)) this.removeInternal(id); }
      this.huntShots.clear(); return;
    }
    const contacts = huntContacts(hunt, this.huntActors(), subject.object.position.toArray() as HuntVector, this.run.elapsedSeconds);
    const defeat = (id: string, cause: string): void => {
      const entity = this.entities.get(id);
      if (!entity || entity.definition.tags.includes(HUNT_DEFEATED)) return;
      entity.definition.tags.push(HUNT_DEFEATED); entity.definition.visible = false; entity.object.visible = false;
      if (entity.body) this.physicsWorld.removeBody(entity.body);
      entity.body = null;
      if (entity.definition.steering) entity.definition.steering.thrust = 0;
      this.emit("hunt.defeated", [id], { cause });
    };
    for (const id of contacts.defeated) defeat(id, "squash");
    // Segment sweeps catch fast shots between physics samples. Actual rigid bodies stop
    // them at the arena's walls/crypts; humans cannot be defeated by a shot.
    for (const [id, shot] of this.huntShots) {
      const entity = this.entities.get(id);
      if (!entity || !this.isHuntShot(entity)) { this.huntShots.delete(id); continue; }
      const position = entity.object.position.toArray() as HuntVector;
      let victim: string | null = null, first = Infinity;
      for (const actor of this.huntActors()) if (actor.tags.includes(HUNT_ZOMBIE) && !actor.tags.includes(HUNT_DEFEATED)) {
        const hit = huntShotHit(shot.previous, position, actor.position, hunt.projectileHitRadius ?? .65);
        if (hit !== null && hit < first) { first = hit; victim = actor.id; }
      }
      if (victim) defeat(victim, "shot");
      if (victim || this.elapsedSeconds - shot.born >= (hunt.projectileLifeSeconds ?? 1)) {
        this.removeInternal(id); this.huntShots.delete(id);
      } else shot.previous = position;
    }
    for (const id of huntContacts(hunt, this.huntActors(), subject.object.position.toArray() as HuntVector, this.run.elapsedSeconds).infected) {
      const entity = this.entities.get(id);
      if (!entity || entity.definition.tags.includes(HUNT_DEFEATED)) continue;
      entity.definition.tags = entity.definition.tags.filter(tag => tag !== HUNT_HUMAN);
      entity.definition.tags.push(HUNT_ZOMBIE);
      this.emit("hunt.infected", [id], {});
    }
    this.syncHuntVisuals();
  }

  /** Role markers are ordinary editable children; the authored body/material stays intact. */
  private syncHuntVisuals(): void {
    for (const entity of this.entities.values()) {
      const parent = entity.definition.parentId ? this.entities.get(entity.definition.parentId) : null;
      if (!parent || !this.rules?.hunt?.actors.some(actor => actor.id === parent.definition.id)) continue;
      const zombie = parent.definition.tags.includes(HUNT_ZOMBIE);
      if (entity.definition.tags.includes("hunt-zombie-visual")) entity.definition.visible = entity.object.visible = zombie;
      if (entity.definition.tags.includes("hunt-human-visual")) entity.definition.visible = entity.object.visible = !zombie;
    }
  }

  /**
   * Integrate steering for every entity that carries it: turn advances the heading, thrust
   * applies force along it. The speed limit is enforced PER DIRECTION — the push is skipped
   * only when the body is already fast along the push's own direction, so the brake and a
   * turned heading keep authority at top speed (a global cap silently kills both; see the
   * `AgentWorldSteering` doc). Runs inside the simulation step, so `pause` freezes steering
   * and a deterministic `step(dt)` drives it exactly — which is what lets an agent play.
   */
  private applySteering(deltaSeconds: number): void {
    for (const runtime of this.entities.values()) {
      const steering = runtime.definition.steering;
      if (!steering) continue;
      if (steering.vehicle) {
        if (runtime.body && runtime.definition.physics?.mode === "dynamic") this.physicsWorld.driveVehicle(runtime.body, { thrust: steering.thrust, turn: steering.turn, brake: steering.brake });
        continue;
      }
      if (runtime.wander) {
        if (runtime.body && runtime.definition.physics?.mode === "dynamic") {
          // Integrate force through the update so render frames with multiple physics
          // substeps neither double the push nor lose part of it.
          const impulse = runtime.wander.advance(deltaSeconds, this.steeringScratch).multiplyScalar(steering.force);
          this.physicsWorld.applyImpulse(runtime.body, impulse);
        }
        continue;
      }
      if (steering.turn !== 0) {
        steering.headingDegrees = normalizeHeadingDegrees(steering.headingDegrees + steering.turn * steering.turnRateDegrees * deltaSeconds);
      }
      if (!runtime.body || runtime.definition.physics?.mode !== "dynamic") continue;
      let thrust = steering.thrust;
      if (steering.waypoints) {
        const pilot = steering.waypoints, path = this.entities.get(pilot.pathId);
        if (!path?.definition.path?.points.length) { if (steering.driveMode === "torque") this.capSteeringAngularSpeed(runtime, steering.angularSpeedCap * runtime.slowdownFactor); continue; }
        const points = path.definition.path.points;
        pilot.index = Math.min(pilot.index, points.length - 1);
        path.object.updateWorldMatrix(true, false);
        const target = this.steeringScratch.fromArray(points[pilot.index]).applyMatrix4(path.object.matrixWorld);
        let dx = target.x - runtime.object.position.x, dz = target.z - runtime.object.position.z;
        const marker = pilot.markerId ? this.entities.get(pilot.markerId) : null;
        const reached = marker && marker.definition.type === "box" && marker.definition.physics?.mode === "trigger"
          && runtime.definition.tags.includes(BALLZ18_CONTACT)
          ? ballTouchesBox(runtime, marker, target)
          : Math.hypot(dx, dz) <= pilot.reachRadius;
        const character = pilot.markerId === BALLZ18_NAV_TARGET ? this.entities.get(BALLZ18_CHARACTER_ID) : undefined;
        const characterReached = character?.body && character.definition.tags.includes(BALLZ18_CHARACTER_TAG)
          && marker?.definition.type === "box" && marker.definition.physics?.mode === "trigger"
          && ballz18CharacterTouchesMarker(character, marker, target);
        if ((reached || characterReached) && this.elapsedSeconds + 1e-10 >= (runtime.waypointReadyAt ?? 0)) {
          if (pilot.index < points.length - 1 || path.definition.path.closed) {
            pilot.index = (pilot.index + 1) % points.length;
            runtime.waypointReadyAt = this.elapsedSeconds + pilot.cooldownSeconds;
            target.fromArray(points[pilot.index]).applyMatrix4(path.object.matrixWorld);
            dx = target.x - runtime.object.position.x; dz = target.z - runtime.object.position.z;
          }
        }
        if (marker && (!marker.body || marker.definition.physics?.mode === "trigger")) {
          const localTarget = this.physicsScratch.transform.position.copy(target);
          if (marker.object.parent) marker.object.parent.worldToLocal(localTarget);
          marker.object.position.copy(localTarget);
          marker.definition.transform.position[0] = localTarget.x; marker.definition.transform.position[1] = localTarget.y; marker.definition.transform.position[2] = localTarget.z;
          if (marker.body) this.physicsWorld.writeTransform(marker.body, {position:marker.object.position,rotation:marker.object.quaternion});
        }
        if (!path.definition.path.closed && pilot.index === points.length - 1 && Math.hypot(dx, dz) <= pilot.reachRadius) thrust = 0;
        else thrust = Math.hypot(dx, dz) > 1e-6 ? 1 : 0;
        if (thrust && pilot.cruiseSpeed) {
          // Optional velocity feedback counters lateral momentum around corners. Leaving
          // it absent retains constant-thrust source pursuit, including its overshoot.
          const distance = Math.hypot(dx, dz), velocity = this.physicsScratch.linearVelocity;
          this.physicsWorld.readLinearVelocity(runtime.body, velocity);
          dx = dx / distance * pilot.cruiseSpeed - velocity.x;
          dz = dz / distance * pilot.cruiseSpeed - velocity.z;
          thrust = Math.min(1, Math.hypot(dx, dz) / pilot.cruiseSpeed);
        }
        if (thrust) steering.headingDegrees = normalizeHeadingDegrees(Math.atan2(dx, -dz) * 180 / Math.PI);
      }
      if (steering.driveMode === "torque") {
        if (thrust !== 0) {
          const radians = steering.headingDegrees * Math.PI / 180, magnitude = thrust * steering.force * deltaSeconds / 2;
          // Equal/opposite impulses one unit above/below the centre form a pure torque
          // couple: zero net linear impulse, angular impulse (dz,0,-dx) * torque * dt.
          const point = this.physicsScratch.transform.position;
          point.copy(runtime.object.position); point.y += 1;
          this.steeringScratch.set(Math.sin(radians) * magnitude, 0, -Math.cos(radians) * magnitude);
          this.physicsWorld.applyImpulse(runtime.body, this.steeringScratch, point);
          point.y -= 2; this.steeringScratch.negate();
          this.physicsWorld.applyImpulse(runtime.body, this.steeringScratch, point);
        }
        // Preserve incoming spin for the Newton step. The authored steering
        // ceiling still applies to the outgoing velocity after the solver.
        if (!runtime.definition.tags.includes(SCENE3D_ROTATION_TAG)) {
          this.capSteeringAngularSpeed(runtime, steering.angularSpeedCap * runtime.slowdownFactor);
        }
        continue;
      }
      const speedCap = steering.speedCap * runtime.slowdownFactor;
      if (runtime.slowdownFactor < 1) {
        const velocity = this.physicsScratch.linearVelocity;
        this.physicsWorld.readLinearVelocity(runtime.body, velocity);
        const speed = Math.hypot(velocity.x, velocity.z);
        if (speed > speedCap) {
          const factor = Math.max(speedCap, speed * Math.exp(-2.5 * deltaSeconds)) / speed;
          velocity.x *= factor; velocity.z *= factor;
          this.physicsWorld.writeLinearVelocity(runtime.body, velocity, true);
        }
      }
      if (thrust === 0) continue;
      const radians = steering.headingDegrees * (Math.PI / 180);
      const sign = thrust < 0 ? -1 : 1;
      // The push's own direction (heading, or its reverse for the brake).
      const pushX = Math.sin(radians) * sign;
      const pushZ = -Math.cos(radians) * sign;
      this.physicsWorld.readLinearVelocity(runtime.body, this.physicsScratch.linearVelocity);
      const along = this.physicsScratch.linearVelocity.x * pushX + this.physicsScratch.linearVelocity.z * pushZ;
      if (along >= speedCap) continue;
      const magnitude = Math.abs(thrust) * steering.force * deltaSeconds;
      this.steeringScratch.set(pushX * magnitude, 0, pushZ * magnitude);
      this.physicsWorld.applyImpulse(runtime.body, this.steeringScratch);
      this.physicsWorld.wakeBody(runtime.body);
    }
  }

  private capSteeringAngularSpeed(runtime: RuntimeEntity, cap: number): void {
    if (!runtime.body) return;
    const velocity = this.physicsScratch.angularVelocity;
    this.physicsWorld.readAngularVelocity(runtime.body, velocity);
    const speed = velocity.length();
    if (speed > cap) this.physicsWorld.writeAngularVelocity(runtime.body, velocity.multiplyScalar(cap / speed));
  }

  /**
   * Anchor the steering arrow at its subject's centre plus the configured lift. Live steering
   * records the pose for export. Initial scene synchronization only places the visual, so
   * Rapier's float32 read-back cannot overwrite an authored or saved transform on load.
   * The reference is soft: a missing arrow entity is skipped.
   */
  private placeSteeringArrows(updateDocument = true): void {
    for (const runtime of this.entities.values()) {
      const steering = runtime.definition.steering;
      if (!steering?.arrowId) continue;
      const arrow = this.entities.get(steering.arrowId);
      if (!arrow || arrow.definition.physics) continue;
      const { x, y, z } = runtime.object.position;
      // Heading 0 must point the arrow's authored -Z toward world -Z: object yaw = -heading.
      const yaw = -(runtime.wander?.headingDegrees ?? steering.headingDegrees);
      arrow.object.position.set(x, y + steering.arrowLift, z);
      arrow.object.rotation.y = yaw * (Math.PI / 180);
      if (updateDocument) {
        arrow.object.position.toArray(arrow.definition.transform.position);
        arrow.definition.transform.rotationDegrees[1] = yaw;
      }
    }
  }

  private placeVehicleWheels(): void {
    for (const runtime of this.entities.values()) {
      const steering = runtime.definition.steering;
      if (!steering?.vehicle || !runtime.body || this.validatingCommands) continue;
      const readout = this.physicsWorld.readVehicle(runtime.body);
      if (!readout) continue;
      this.steeringScratch.set(0, 0, -1).applyQuaternion(runtime.object.quaternion);
      steering.headingDegrees = normalizeHeadingDegrees(Math.atan2(this.steeringScratch.x, -this.steeringScratch.z) * 180 / Math.PI);
      for (const [index, attachment] of steering.vehicle.wheels.entries()) {
        const wheel = this.entities.get(attachment.entityId), state = readout.wheels[index];
        // Soft references allow individual wheel editing/removal, just like the aim arrow.
        if (!wheel || wheel === runtime || wheel.body || wheel.definition.parentId) continue;
        wheel.object.position.set(...attachment.connection);
        wheel.object.position.y -= state.suspensionLength;
        wheel.object.position.applyQuaternion(runtime.object.quaternion).add(runtime.object.position);
        wheel.object.quaternion.copy(runtime.object.quaternion)
          .multiply(this.vehicleYaw.setFromAxisAngle(this.vehicleUpAxis, attachment.steer ? readout.steering : 0))
          .multiply(this.vehicleSpin.setFromAxisAngle(this.vehicleAxle, -state.rotation));
        wheel.definition.transform.position = wheel.object.position.toArray();
        wheel.definition.transform.rotationDegrees = [wheel.object.rotation.x, wheel.object.rotation.y, wheel.object.rotation.z].map(n => n * 180 / Math.PI) as AgentWorldVector3;
      }
    }
  }

  /**
   * Draw every live generative surface onto its CanvasTexture. Budget-gated three ways: at most
   * MAX_ACTIVE_SURFACES are driven per frame, each canvas is capped at 1024² by the resolver, and
   * each surface only redraws when its own `fps` interval has elapsed — a sign can idle at 8 fps
   * while a hero screen runs at 60. `surfacesDrawn` counts redraws so a smoke can prove this runs
   * in the shared loop (it must climb with frameCount), mirroring the overlay's frame counter.
   */
  private drawSurfaces(deltaSeconds: number): void {
    const MAX_ACTIVE_SURFACES = 8;
    let active = 0;
    for (const runtime of this.entities.values()) {
      const surface = findEntitySurface(runtime.object);
      if (!surface) continue;
      if (++active > MAX_ACTIVE_SURFACES) break;
      surface.accum += deltaSeconds;
      surface.elapsed += deltaSeconds;
      const interval = 1 / surface.fps;
      if (surface.accum < interval) continue;
      surface.sketch.draw(surface.ctx, surface.accum, surface.elapsed, surface.size, surface.size);
      surface.texture.needsUpdate = true;
      surface.accum = 0;
      this.surfaceRedraws += 1;
    }
  }

  /**
   * The force-field pass: the one place in the runtime that can see rigid bodies, particle
   * systems and flocks at once, which is exactly why the coupling lives here rather than
   * inside `agent-world-force-field.ts`.
   *
   * It runs once per simulation step, immediately before the physics step, and does three
   * things:
   *
   *  1. applies `a · mass` to every eligible **dynamic** body — static, kinematic and trigger
   *     bodies are left alone, because a field that shoved the ground would be a bug;
   *  2. installs (or clears) the per-step `externalAcceleration` hook on every flock and
   *     emitter, so those systems pick the field up inside their own integrator without
   *     either module having to know force fields exist;
   *  3. records what each field actually touched, so `state().forceField` can distinguish a
   *     working field from a present-but-inert one.
   *
   * Everything is sampled in the **field's** local space, so a rotated, scaled or parented
   * field is exactly as correct as an unrotated one at the origin — the box region of a
   * tilted drag volume really is tilted. The local↔world conversion uses two `applyMatrix4`
   * calls and a subtraction rather than a normal matrix, because that handles non-uniform
   * scale without a special case.
   */
  private driveBallz2015Slider(): void {
    const joint = this.joints.get(BALLZ2015_LIFT_JOINT);
    if (!joint?.handle || joint.definition.bodyA !== BALLZ2015_LIFT) return;
    const platform = this.entities.get(BALLZ2015_LIFT);
    const ball = this.entities.get(BALLZ2015_LIFT_TEST_DRIVER);
    if (platform?.body && ball?.body) {
      this.ballz2015SliderDrive.step(this.physicsWorld, platform.body, ball.body, platform.object.position.z);
    }
  }

  private applyForceFields(): void {
    const fields = this.forceFieldActive;
    fields.length = 0;
    for (const runtime of this.entities.values()) {
      if (runtime.definition.type === "force-field" && runtime.definition.forceField?.enabled) fields.push(runtime);
    }
    // Sum the fields in id order, not entity order: floating-point addition of three or more
    // fields depends on the order, and a world reloaded from its export lists its entities in
    // another order (the headless island service measured it), so a resumed flock would drift
    // from the one that never stopped by a last bit, then visibly.
    fields.sort((a, b) => (a.definition.id < b.definition.id ? -1 : a.definition.id > b.definition.id ? 1 : 0));
    // Drop cached readings and inverses for fields that stopped existing (or stopped being
    // enabled fields), and cached hooks for consumers that left the world — so state() never
    // reports a ghost field, and a scene reload does not leak last scene's closures.
    for (const id of this.forceFieldReadings.keys()) {
      const runtime = this.entities.get(id);
      if (!runtime || runtime.definition.type !== "force-field" || !runtime.definition.forceField?.enabled) {
        this.forceFieldReadings.delete(id);
        this.forceFieldInverses.delete(id);
      }
    }
    for (const id of this.forceFieldHooks.keys()) {
      if (!this.entities.has(id)) this.forceFieldHooks.delete(id);
    }
    // Clear last step's hooks unconditionally, so removing or disabling the last field really
    // does stop the pushing. This is the shape of bug this codebase keeps finding: state that
    // is written on the way in and never unwritten on the way out.
    for (const runtime of this.entities.values()) {
      const flock = findFlockSystem(runtime.object);
      if (flock) flock.externalAcceleration = null;
      const crowd = findCrowdSystem(runtime.object);
      if (crowd) crowd.externalAcceleration = null;
      const particles = findParticleSystem(runtime.object);
      if (particles) particles.externalAcceleration = null;
    }
    if (fields.length === 0) return;

    for (const field of fields) {
      field.object.updateWorldMatrix(true, false);
      const reading = this.forceFieldReadings.get(field.definition.id);
      if (reading) {
        reading.affected.clear();
        reading.peak = 0;
      } else {
        this.forceFieldReadings.set(field.definition.id, { affected: new Set<string>(), peak: 0 });
      }
      const inverse = this.forceFieldInverses.get(field.definition.id) ?? new Matrix4();
      this.forceFieldInverses.set(field.definition.id, inverse.copy(field.object.matrixWorld).invert());
    }

    const scratch = this.forceFieldScratch;

    let anyBodies = false;
    let anyFlocks = false;
    let anyParticles = false;
    for (const field of fields) {
      const config = field.definition.forceField!;
      if (config.affectsBodies) anyBodies = true;
      if (config.affectsFlocks) anyFlocks = true;
      if (config.affectsParticles) anyParticles = true;
    }

    for (const runtime of this.entities.values()) {
      const definition = runtime.definition;
      if (definition.type === "force-field") continue;

      // 1. Dynamic rigid bodies.
      if (anyBodies && runtime.body && definition.physics?.mode === "dynamic") {
        this.physicsWorld.readTransform(runtime.body, this.physicsScratch.transform);
        this.physicsWorld.readLinearVelocity(runtime.body, this.physicsScratch.linearVelocity);
        scratch.worldPoint.copy(this.physicsScratch.transform.position);
        scratch.worldVelocity.copy(this.physicsScratch.linearVelocity);
        this.accumulateForceFields(definition.id, definition.tags, "affectsBodies", scratch.worldPoint, scratch.worldVelocity, scratch.worldAcceleration);
        if (scratch.worldAcceleration.lengthSq() > 1e-12) {
          // F = m·a. Applying an acceleration rather than a force is the whole reason a heavy
          // crate and a light ball fall into an attractor together — the p5 original got there
          // by dividing the force back out by mass on the way in.
          const mass = definition.physics.mass || 1;
          scratch.force.set(scratch.worldAcceleration.x * mass, scratch.worldAcceleration.y * mass, scratch.worldAcceleration.z * mass);
          this.physicsWorld.applyForce(runtime.body, scratch.force);
        }
      }

      // 2. Flocks, crowds and emitters, via the per-step hook installed on the system. The
      //    consumer's own world matrix is captured once here rather than per member/particle.
      //
      //    Crowds ride the `affectsFlocks` channel rather than getting a fourth flag. The flag
      //    is really "steered populations, as opposed to rigid bodies and particles", and a
      //    crowd is one of those — it is steered by the same kind of integrator and takes the
      //    same `externalAcceleration` hook. A separate `affectsCrowds` would be a schema
      //    change to every serialised force field to express a distinction nothing makes.
      const flock = findFlockSystem(runtime.object);
      const crowd = findCrowdSystem(runtime.object);
      const particles = findParticleSystem(runtime.object);
      const steered = flock ?? crowd;
      if ((!steered || !anyFlocks) && (!particles || !anyParticles)) continue;
      runtime.object.updateWorldMatrix(true, false);
      let hookState = this.forceFieldHooks.get(definition.id);
      if (!hookState) {
        const entityId = definition.id;
        const created: ForceFieldHookState = {
          tags: definition.tags,
          channel: steered ? "affectsFlocks" : "affectsParticles",
          toWorld: new Matrix4(),
          toLocal: new Matrix4(),
          hook: (localPosition: Vector3, localVelocity: Vector3, out: Vector3): void => {
            // Consumer-local → world, sample every field, back to consumer-local. Reads its
            // matrices and channel off `created` so the closure survives across steps.
            const hookScratch = this.forceFieldScratch;
            hookScratch.hookWorldPoint.copy(localPosition).applyMatrix4(created.toWorld);
            hookScratch.hookWorldVelocity.copy(localPosition).add(localVelocity).applyMatrix4(created.toWorld).sub(hookScratch.hookWorldPoint);
            this.accumulateForceFields(entityId, created.tags, created.channel, hookScratch.hookWorldPoint, hookScratch.hookWorldVelocity, hookScratch.hookWorldAcceleration);
            out.copy(hookScratch.hookWorldPoint).add(hookScratch.hookWorldAcceleration).applyMatrix4(created.toLocal).sub(localPosition);
          }
        };
        hookState = created;
        this.forceFieldHooks.set(entityId, hookState);
      }
      hookState.tags = definition.tags;
      hookState.channel = steered ? "affectsFlocks" : "affectsParticles";
      hookState.toWorld.copy(runtime.object.matrixWorld);
      hookState.toLocal.copy(hookState.toWorld).invert();
      if (steered && anyFlocks) steered.externalAcceleration = hookState.hook;
      if (particles && anyParticles) particles.externalAcceleration = hookState.hook;
    }
  }

  /**
   * Sum every active field of a given channel that reaches `worldPoint` into `outWorld`, in
   * world space. `channel` selects which of the three `affects*` flags gates a field, so
   * bodies, flocks and particles share one path and differ only in the flag they read. A
   * method rather than a per-step closure inside {@link applyForceFields} so the cached
   * hooks in {@link forceFieldHooks} can keep calling it across frames.
   */
  private accumulateForceFields(
    targetId: string,
    targetTags: string[],
    channel: "affectsBodies" | "affectsFlocks" | "affectsParticles",
    worldPoint: Vector3,
    worldVelocity: Vector3,
    outWorld: Vector3,
  ): void {
    const scratch = this.forceFieldScratch;
    outWorld.set(0, 0, 0);
    for (const field of this.forceFieldActive) {
      const config = field.definition.forceField!;
      if (!config[channel]) continue;
      if (config.affectsTags.length > 0 && !config.affectsTags.some((tag) => targetTags.includes(tag))) continue;
      const inverse = this.forceFieldInverses.get(field.definition.id)!;
      // World → field-local, for both the point and the velocity direction.
      scratch.localPoint.copy(worldPoint).applyMatrix4(inverse);
      scratch.localVelocity.copy(worldPoint).add(worldVelocity).applyMatrix4(inverse).sub(scratch.localPoint);
      const influence = sampleForceFieldAcceleration(config, scratch.localPoint, scratch.localVelocity, this.elapsedSeconds, scratch.localAcceleration);
      if (influence <= 0 || scratch.localAcceleration.lengthSq() < 1e-12) continue;
      // Field-local → world, same trick in the other direction.
      scratch.worldA.copy(scratch.localPoint).applyMatrix4(field.object.matrixWorld);
      scratch.worldB.copy(scratch.localPoint).add(scratch.localAcceleration).applyMatrix4(field.object.matrixWorld).sub(scratch.worldA);
      outWorld.add(scratch.worldB);
      const reading = this.forceFieldReadings.get(field.definition.id)!;
      reading.affected.add(targetId);
      reading.peak = Math.max(reading.peak, scratch.worldB.length());
    }
  }

  private applyFollowSpline(runtime: RuntimeEntity, behavior: AgentWorldFollowSplineBehavior): void {
    const spline = this.entities.get(behavior.splineId);
    if (!spline?.definition.path) return;
    const path = spline.definition.path;
    const lookAhead = behavior.lookAheadNodes;
    let chord: ReturnType<typeof createSplineChordClock> | undefined;
    if (lookAhead !== undefined) {
      let cached = this.splineChordClocks.get(behavior);
      if (!cached || cached.path !== path || cached.lookAhead !== lookAhead) {
        cached = { path, lookAhead, clock: createSplineChordClock(createSplineCurve(path), lookAhead) };
        this.splineChordClocks.set(behavior, cached);
      }
      chord = cached.clock;
    }
    const curve = chord?.curve ?? createSplineCurve(path);
    const length = Math.max(0.0001, chord?.length ?? curve.getLength());
    const distance = clamp(behavior.phase ?? 0, 0, 1) * length + this.elapsedSeconds * clamp(behavior.speed ?? 2, -1000, 1000);
    const progress = behavior.loop === false
      ? clamp(distance / length, 0, 1)
      : ((distance % length) + length) % length / length;
    const parameter = chord?.parameterAtDistance(progress * length) ?? progress;
    const point = chord ? curve.getPoint(parameter) : curve.getPointAt(progress);
    const worldPoint = spline.object.localToWorld(point);
    const parent = runtime.object.parent;
    runtime.object.position.copy(parent ? parent.worldToLocal(worldPoint.clone()) : worldPoint);
    if (behavior.orientToPath) {
      const nextProgress = behavior.loop === false ? Math.min(1, progress + 0.002) : (progress + 0.002) % 1;
      const nextPoint = chord ? chord.pointAhead(parameter) : curve.getPointAt(nextProgress);
      const nextWorldPoint = spline.object.localToWorld(nextPoint);
      if (!chord || !nextWorldPoint.equals(worldPoint)) runtime.object.lookAt(nextWorldPoint);
    }
  }

  /**
   * Turns overlap into enter/exit events.
   *
   * Deliberately computed here from body AABBs rather than read off an engine contact list.
   * A trigger body is excluded from contact *resolution*, and depending on it also appearing
   * in the solver's reported contacts would tie the vocabulary to an implementation detail
   * of the physics engine. An AABB test is coarse — a checkpoint fires slightly before a
   * ball touches its visible surface — but it is predictable, survives pause/step exactly,
   * and is the same approximation the archive's gates used.
   *
   * Occupancy is diffed rather than reported raw so a ball resting inside a trigger fires
   * `trigger.enter` once, not sixty times a second.
   */
  private updateTriggers(): void {
    const triggers = [...this.entities.values()].filter((runtime) => runtime.definition.physics?.mode === "trigger" && runtime.body);
    if (triggers.length === 0) {
      // A world can lose its last trigger; leaving stale occupancy would replay exits later.
      if (this.triggerOccupants.size > 0) this.triggerOccupants.clear();
      return;
    }
    // Anything that can move through a trigger. Static scenery cannot cross anything, and a
    // trigger overlapping another trigger is not a crossing worth reporting.
    const movers = [...this.entities.values()].filter((runtime) => {
      const mode = runtime.definition.physics?.mode;
      return runtime.body && (mode === "dynamic" || mode === "kinematic");
    });

    const rules = this.rules;
    const subjectId = rules?.subjectId;
    const proximity = rules?.collectibles?.proximityRadius;
    const pickupIds = this.run?.collectibleIds ?? [];
    if (proximity !== undefined) {
      // RingSys samples before LapChecker. Keep that order even when a saved
      // document sorts its entities differently from the original composition.
      triggers.sort((a, b) => Number(pickupIds.includes(b.definition.id)) - Number(pickupIds.includes(a.definition.id))
        || a.definition.id.localeCompare(b.definition.id));
    }
    let sampledPickup = false;
    for (const trigger of triggers) {
      const triggerId = trigger.definition.id;
      const bounds = this.physicsScratch.triggerAabb;
      this.physicsWorld.readAabb(trigger.body!, bounds);
      const previous = this.triggerOccupants.get(triggerId) ?? new Set<string>();
      const current = new Set<string>();
      const isRulesCollectible = pickupIds.includes(triggerId);
      const centerOnly = (rules?.finish?.centerOnly && rules.finish.triggerId === triggerId)
        || rules?.checkpoints?.some(gate => gate.centerOnly && gate.triggerId === triggerId);

      for (const mover of movers) {
        const moverId = mover.definition.id;
        if (proximity !== undefined && isRulesCollectible) {
          if (sampledPickup || moverId !== subjectId || !trigger.definition.visible
            || mover.object.position.distanceToSquared(trigger.object.position) >= proximity ** 2) continue;
          sampledPickup = !rules?.collectibles?.allOverlaps;
        } else if (trigger.definition.type === "box" && mover.definition.type === "sphere"
          && mover.definition.tags.includes(BALLZ18_CONTACT)) {
          if (!ballTouchesBox(mover, trigger, trigger.object.position)) continue;
        } else if (centerOnly) {
          const { x, y, z } = mover.object.position;
          if (x <= bounds.min.x || x >= bounds.max.x || y <= bounds.min.y || y >= bounds.max.y || z <= bounds.min.z || z >= bounds.max.z) continue;
        } else {
          this.physicsWorld.readAabb(mover.body!, this.physicsScratch.moverAabb);
          if (!physicsAabbsOverlap(bounds, this.physicsScratch.moverAabb)) continue;
        }
        current.add(moverId);
        if (previous.has(moverId)) continue;
        this.recordEvent("trigger.enter", `${triggerId} <- ${moverId}`);
        this.emit("trigger.enter", [triggerId, moverId], { triggerId, entityId: moverId });
        // A trigger's interactions are its response to being crossed. This is what lets a
        // gate light up, a pickup vanish, or a launcher fire without any external agent in
        // the loop — the first in-world cause-and-effect the vocabulary has had.
        //
        // A hidden trigger is inert. A collected ring *is* its invisibility (the rules layer
        // re-derives the collected set from the visibility snapshot), so once restitution went
        // live a bouncing ball could re-cross a collected ring and toggle it back into the
        // world — un-collecting it. The enter/exit events still fire (occupancy is real);
        // only the trigger's own response is suppressed while it is hidden.
        // A rules-bound collectible belongs to the declared player(s), not to every dynamic
        // body in the world. Pushable archive walls can legitimately overlap ring triggers;
        // they still emit occupancy evidence, but must never consume the pickup. Generic
        // interaction triggers keep their original any-mover behaviour.
        const allowedCollector = !isRulesCollectible
          || (this.rules?.subjects?.some((subject) => subject.id === moverId)
            ?? (!this.rules?.subjectId || this.rules.subjectId === moverId));
        if (allowedCollector && trigger.definition.interactions.length > 0 && trigger.definition.visible !== false) {
          try {
            this.interactInternal(triggerId);
            if (isRulesCollectible && !trigger.definition.visible) {
              if (trigger.definition.tags.includes("arduino-ring")) this.arduinoEffects?.collect(trigger.object);
              const emitterId = rules?.collectibles?.pickupEmitterId;
              if (emitterId) this.playPickupEffect(emitterId, trigger.object);
            }
          } catch (error) {
            // One malformed trigger must not stop the simulation for everything else.
            this.recordEvent("trigger.rejected", `${triggerId}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }

      for (const moverId of previous) {
        if (current.has(moverId)) continue;
        this.recordEvent("trigger.exit", `${triggerId} -> ${moverId}`);
        this.emit("trigger.exit", [triggerId, moverId], { triggerId, entityId: moverId });
      }
      this.triggerOccupants.set(triggerId, current);
    }

    for (const triggerId of [...this.triggerOccupants.keys()]) {
      if (!triggers.some((trigger) => trigger.definition.id === triggerId)) this.triggerOccupants.delete(triggerId);
    }
  }

  private updateContactFinish(): void {
    const finish = this.rules?.finish;
    const entityId = this.rules?.subjectId;
    if (!finish?.contact || !entityId || this.run?.phase !== "running") return;
    const triggerId = finish.triggerId;
    const subject = this.entities.get(entityId)?.body;
    const solid = this.entities.get(triggerId)?.body;
    const contacts: Parameters<PhysicsEngine["readContacts"]>[1] = [];
    if (subject && solid) this.physicsWorld.readContacts(subject, contacts);
    const touching = Boolean(solid && contacts.includes(solid));
    if (touching === this.finishContactActive) return;
    this.finishContactActive = touching;
    const type = touching ? "trigger.enter" : "trigger.exit";
    this.recordEvent(type, `${triggerId} · ${entityId}`);
    this.emit(type, [triggerId, entityId], { triggerId, entityId });
  }

  private playPickupEffect(id: string, pickup: Object3D): void {
    const effect = this.entities.get(id);
    if (!effect?.definition.emitter) return;
    const particles = findParticleSystem(effect.object);
    if (!particles) return;
    // Keep the authored emitter dormant. Only the live particle system is moved and restarted.
    this.pickupOrigin = pickup.position.clone().sub(effect.object.position);
    particles.configure({ ...effect.definition.emitter, enabled: true });
    particles.restart();
    const sound = effect.definition.interactions.find(action => action.type === "play-sound");
    if (sound) this.interactInternal(id, sound.id);
  }

  private emit(type: AgentWorldStreamEventType, entityIds: string[], data: Record<string, unknown> = {}): void {
    if (this.validatingCommands) return;
    const pending = { type, atSeconds: Number(this.elapsedSeconds.toFixed(3)), entityIds, data };
    if (this.pendingCommandEvents) this.pendingCommandEvents.push(pending);
    else this.publishEvent(pending);
  }

  private publishEvent(pending: Omit<AgentWorldStreamEvent, "sequence">): void {
    const event: AgentWorldStreamEvent = { sequence: ++this.streamSequence, ...pending };
    this.stream.push(event);
    if (this.stream.length > 512) this.stream.shift();
    for (const listener of this.streamListeners) {
      try {
        listener(event);
      } catch {
        // A broken consumer must not take the simulation down with it.
      }
    }
  }

  /**
   * Everything that happened after `since`. Pull-based by default because the interesting
   * consumers — a rules layer, a relay, an agent on another machine — are not in this call
   * stack and cannot be handed a callback.
   */
  readEvents(since = 0): AgentWorldEventPage {
    const from = Number.isFinite(since) ? Math.max(0, Math.floor(since)) : 0;
    const oldest = this.stream.length > 0 ? this.stream[0].sequence : this.streamSequence + 1;
    return {
      events: this.stream.filter((event) => event.sequence > from).map((event) => deepClone(event)),
      sequence: this.streamSequence,
      // Asking for events older than the buffer holds means some are gone for good.
      dropped: from > 0 && from < oldest - 1,
    };
  }

  /** Push, for consumers that are in-process. Returns an unsubscribe. */
  subscribeEvents(listener: (event: AgentWorldStreamEvent) => void): () => void {
    this.streamListeners.add(listener);
    return () => this.streamListeners.delete(listener);
  }

  /** Ids currently inside a trigger. Empty for anything that is not one. */
  triggerOccupantIds(id: string): string[] {
    return [...(this.triggerOccupants.get(id) ?? [])];
  }

  private rebuildPhysicsBody(runtime: RuntimeEntity): void {
    if (this.rules?.hunt?.actors.some(actor => actor.id === runtime.definition.id) && runtime.definition.tags.includes(HUNT_DEFEATED)) {
      if (runtime.body && !this.validatingCommands) this.physicsWorld.removeBody(runtime.body);
      runtime.body = null; runtime.colliderStats = null;
      return;
    }
    if (runtime.definition.mesh) {
      const { positions, indices } = runtime.definition.mesh;
      runtime.collisionMesh = { vertices: positions, indices, vertexCount: positions.length / 3, triangleCount: indices.length / 3 };
    }
    // Terrain is the one type whose collider is implied by the entity rather than requested
    // through `physics` — a terrain you can fall through is not terrain.
    const prepared = runtime.definition.type === "terrain"
      ? createTerrainBody(runtime.definition, this.validatingCommands ? undefined : runtime.object)
      : runtime.definition.physics
        ? createPhysicsBody(runtime.definition, runtime.collisionMesh)
        : null;
    const affectedJoints = this.detachJointsForEntity(runtime.definition.id);
    if (this.validatingCommands) {
      if (prepared) validateRapierBody(prepared.definition);
      runtime.body = prepared ? VALIDATED_BODY : null;
    } else {
      if (runtime.body) this.physicsWorld.removeBody(runtime.body);
      runtime.body = prepared ? this.physicsWorld.createBody(prepared.definition) : null;
      if (runtime.body && runtime.definition.steering?.vehicle) this.physicsWorld.configureVehicle(runtime.body, runtime.definition.steering.vehicle);
    }
    runtime.colliderStats = prepared?.stats ?? null;
    if (runtime.body || runtime.definition.type === "terrain" || !runtime.definition.physics || runtime.definition.physics.collider === "auto") {
      runtime.colliderError = null;
    }
    this.refreshJointHandles(affectedJoints);
  }

  private startModelLoad(runtime: RuntimeEntity): void {
    const asset = runtime.definition.asset;
    if (!asset || !(runtime.object instanceof Group)) return;
    const wantsExactCollider = runtime.definition.physics?.collider !== undefined
      && runtime.definition.physics.collider !== "auto";
    runtime.collisionMesh = null;
    runtime.colliderError = null;
    runtime.colliderLoading = wantsExactCollider;
    const colliderLoadVersion = wantsExactCollider
      ? ++runtime.colliderLoadVersion
      : runtime.colliderLoadVersion;
    void loadAgentWorldModel(runtime.object, asset, wantsExactCollider ? {
      maxVertices: MAX_MODEL_COLLIDER_VERTICES,
      maxTriangles: MAX_MODEL_COLLIDER_TRIANGLES,
      onReady: (collisionMesh) => {
        if (this.entities.get(runtime.definition.id) !== runtime || runtime.object.userData.graphysxDisposed) return;
        if (runtime.colliderLoadVersion !== colliderLoadVersion || !runtime.definition.physics || runtime.definition.physics.collider === "auto") {
          if (runtime.colliderLoadVersion === colliderLoadVersion) runtime.colliderLoading = false;
          return;
        }
        runtime.colliderLoading = false;
        runtime.collisionMesh = collisionMesh;
        this.rebuildPhysicsBody(runtime);
        this.emit("asset.collider-ready", [runtime.definition.id], {
          assetId: asset.id ?? asset.url,
          vertexCount: collisionMesh.vertexCount,
          triangleCount: collisionMesh.triangleCount,
        });
      },
    } : undefined, this.modelRenderer).then(result => {
      if (this.entities.get(runtime.definition.id) !== runtime || runtime.object.userData.graphysxDisposed) return;
      runtime.assetState = { ...asset, ...result, status: "ready" };
      this.applyResolvedEntity(runtime);
      if (runtime.definition.tags.includes(BALLZ18_CHARACTER_MODEL_TAG)) stepModelAnimation(runtime.object, "Idle", 0);
      this.recordEvent("asset.ready", `${runtime.definition.id}: ${asset.id ?? asset.url}`);
      this.emit("asset.ready", [runtime.definition.id], { assetId: asset.id ?? asset.url });
    }).catch((error: unknown) => {
      if (this.entities.get(runtime.definition.id) !== runtime) return;
      const message = error instanceof Error ? error.message : String(error);
      const ownsColliderLoad = wantsExactCollider
        && runtime.colliderLoadVersion === colliderLoadVersion
        && runtime.definition.physics?.collider !== undefined
        && runtime.definition.physics?.collider !== "auto";
      if (ownsColliderLoad) runtime.colliderLoading = false;
      runtime.assetState = { ...asset, status: "error", error: message };
      if (ownsColliderLoad && !runtime.body) runtime.colliderError = message;
      this.recordEvent("asset.error", `${runtime.definition.id}: ${message}`);
      this.emit("asset.error", [runtime.definition.id], { assetId: asset.id ?? asset.url, error: message });
      if (ownsColliderLoad && !runtime.body) {
        this.emit("asset.collider-error", [runtime.definition.id], { assetId: asset.id ?? asset.url, error: message });
      }
    });
  }

  private startModelCollisionLoad(runtime: RuntimeEntity): void {
    const asset = runtime.definition.asset;
    if (!asset || runtime.collisionMesh || runtime.colliderLoading || runtime.definition.physics?.collider === "auto") return;
    runtime.colliderError = null;
    runtime.colliderLoading = true;
    const colliderLoadVersion = ++runtime.colliderLoadVersion;
    void loadAgentWorldCollisionMesh(asset, {
      maxVertices: MAX_MODEL_COLLIDER_VERTICES,
      maxTriangles: MAX_MODEL_COLLIDER_TRIANGLES,
    }).then((collisionMesh) => {
      if (this.entities.get(runtime.definition.id) !== runtime || runtime.colliderLoadVersion !== colliderLoadVersion || runtime.definition.physics?.collider === "auto") return;
      runtime.colliderLoading = false;
      runtime.collisionMesh = collisionMesh;
      this.rebuildPhysicsBody(runtime);
      this.emit("asset.collider-ready", [runtime.definition.id], {
        assetId: asset.id ?? asset.url,
        vertexCount: collisionMesh.vertexCount,
        triangleCount: collisionMesh.triangleCount,
      });
    }).catch((error: unknown) => {
      if (this.entities.get(runtime.definition.id) !== runtime || runtime.colliderLoadVersion !== colliderLoadVersion || runtime.definition.physics?.collider === "auto") return;
      runtime.colliderLoading = false;
      const message = error instanceof Error ? error.message : String(error);
      runtime.colliderError = message;
      this.recordEvent("collider.error", `${runtime.definition.id}: ${message}`);
      this.emit("asset.collider-error", [runtime.definition.id], { assetId: asset.id ?? asset.url, error: message });
    });
  }

  private applyResolvedEntity(runtime: RuntimeEntity): void {
    if (this.validatingCommands) return;
    // Restore bases before reconfiguring/caching. A native source slot may keep its material
    // identity across patches; caching its last animated value would compound modulation.
    if (runtime.emissionModulated) for (const entry of runtime.visualMaterials) entry.material.emissiveIntensity = entry.emissiveIntensity;
    if (runtime.lightModulated) for (const entry of runtime.visualLights) entry.light.intensity = entry.intensity;
    runtime.visualMaterials.length = 0;
    runtime.energyMaterials.length = 0;
    runtime.playgroundMaterials.length = 0;
    runtime.visualLights.length = 0;
    const { definition, object } = runtime;
    if (definition.type === "agent") applyAgentAppearance(object, definition);
    object.visible = definition.visible;
    if (definition.type === "model") {
      const issues = applyAgentWorldModelMaterialOverrides(object, definition.modelMaterialOverrides);
      if (runtime.assetState) {
        if (issues.length > 0) runtime.assetState.materialOverrideIssues = issues;
        else delete runtime.assetState.materialOverrideIssues;
      }
    }
    const particles = findParticleSystem(object);
    if (particles && definition.emitter) particles.configure(definition.emitter);
    const water = findWaterSurface(object);
    if (water && definition.water) water.configure(definition.water);
    const flock = findFlockSystem(object);
    if (flock && definition.flock) flock.configure(definition.flock);
    const crowd = findCrowdSystem(object);
    if (crowd && definition.crowd) crowd.configure(definition.crowd);
    const formula = findFormulaField(object);
    if (formula && definition.formula) formula.configure(definition.formula);
    const dnaSystem = findDnaSystem(object);
    if (dnaSystem && definition.dna) dnaSystem.configure(definition.dna);
    const field = findForceFieldVisual(object);
    if (field && definition.forceField) field.configure(definition.forceField);
    object.position.set(...definition.transform.position);
    object.rotation.set(...definition.transform.rotationDegrees.map((value) => value * Math.PI / 180) as AgentWorldVector3);
    object.scale.set(...definition.transform.scale);
    if (runtime.flightPose) {
      object.position.copy(runtime.flightPose.position); object.quaternion.copy(runtime.flightPose.rotation);
    }
    if (runtime.ballz18Navigator) {
      object.position.copy(runtime.ballz18Navigator.feet);
      object.position.y += definition.geometry.height * Math.abs(object.scale.y) / 2;
      object.rotation.set(0, runtime.ballz18Navigator.yaw, 0);
    }
    const seenMaterials = new Set<MeshStandardMaterial>();
    object.traverse((child) => {
      // A scene entity can parent other scene entities. `traverse` still walks through those
      // roots, but their meshes belong to their own definitions and must keep their own look.
      // Only apply this entity's visual fields to its root and unregistered implementation
      // children (agent markers, loaded-model meshes, particle internals, and similar).
      let owner = child;
      let belongsToRuntime = true;
      while (owner !== object) {
        if (typeof owner.userData.graphysxEntityId === "string") {
          belongsToRuntime = false;
          break;
        }
        if (!owner.parent) break;
        owner = owner.parent;
      }
      if (!belongsToRuntime) return;
      if (child instanceof Mesh) {
        if (definition.appearance) {
          // The sculpt owns its materials and suppresses self-shadow acne. Authored child
          // entities were excluded above and still keep their independent appearance.
          child.castShadow = definition.castShadow && child.userData.graphysxFaceCastShadow === true;
          child.receiveShadow = false;
          return;
        }
        child.castShadow = definition.castShadow;
        child.receiveShadow = definition.receiveShadow;
        // Some entity types own their own material, configured from their own field: water
        // from `water`, flock members from `flock.color`/`flock.emissive`. The generic entity
        // material pass would overwrite exactly what they just set, so they opt out.
        if (definition.mesh && child === runtime.object && Array.isArray(child.material)) {
          child.material.forEach((material, index) => {
            if (material instanceof MeshStandardMaterial) applyMaterial(material, resolveMaterial(definition.mesh?.materials?.[index], definition.material));
          });
        } else if (child.material instanceof MeshStandardMaterial && child.userData.graphysxMaterialLocked !== true) {
          applyMaterial(child.material, child.userData.graphysxAgentAccent === true
            ? { ...definition.material, color: "#ffffff", emissive: definition.material.color, emissiveIntensity: 1.15, texture: null }
            : definition.material);
        }
        // Cache once on configuration/late asset readiness. Never traverse the world or
        // allocate material lists every frame, and never include separately authored children.
        let useRoom2Depth = false;
        for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
          if (!(material instanceof MeshStandardMaterial)) continue;
          if (material.userData.graphysxArchiveMeshlight?.shadowKernel === ROOM2_SHADOW_KERNEL) useRoom2Depth = true;
          if (seenMaterials.has(material)) continue;
          seenMaterials.add(material);
          runtime.visualMaterials.push({ material, emissiveIntensity: material.emissiveIntensity });
          if (material.userData.graphysxEnergyUniforms) runtime.energyMaterials.push(material);
          if (material.userData.graphysxPlaygroundUniforms && material.userData.graphysxPlaygroundEffect === "morph") runtime.playgroundMaterials.push(material);
        }
        applyRoom2ShadowCaster(child, definition.castShadow && useRoom2Depth);
      }
      if (definition.type !== "model" && (child instanceof AmbientLight || child instanceof DirectionalLight || child instanceof PointLight)) {
        child.color.set(definition.material.color);
        child.intensity = definition.intensity;
        if (child instanceof PointLight) {
          child.distance = definition.distance;
          child.decay = definition.decay;
          const room2 = definition.tags.includes(ROOM2_SHADOW_LIGHT_TAG);
          child.castShadow = room2 && definition.castShadow;
          if (room2 && child.shadow.mapSize.x !== ROOM2_SHADOW_MAP_SIZE) {
            child.shadow.map?.dispose();
            child.shadow.map = null;
            child.shadow.mapSize.setScalar(ROOM2_SHADOW_MAP_SIZE);
            child.shadow.camera.near = ROOM2_SHADOW_NEAR;
            child.shadow.camera.far = ROOM2_SHADOW_FAR;
            child.shadow.camera.updateProjectionMatrix();
          }
        }
        if (child instanceof DirectionalLight) child.castShadow = definition.castShadow;
        runtime.visualLights.push({ light: child, intensity: definition.intensity });
      }
      if (child.userData.agentLightMarker === true) child.visible = definition.marker;
    });
    this.updateVisualEffects(runtime);
  }

  private updateVisualEffects(runtime: RuntimeEntity): void {
    let emissionFactor = 1, lightFactor = 1;
    let emissionActive = false, lightActive = false;
    for (const behavior of runtime.definition.behaviors) {
      if (behavior.type !== "modulate") continue;
      const elapsed = Math.max(0, this.elapsedSeconds - (behavior.startSeconds ?? 0));
      const phase = (behavior.phaseDegrees ?? 0) * Math.PI / 180;
      const mix = (Math.sin(elapsed * Math.PI * 2 * (behavior.frequencyHz ?? 0.5) + phase) + 1) * 0.5;
      const minimum = behavior.minimumFactor ?? 0.75;
      const factor = minimum + ((behavior.maximumFactor ?? 1.25) - minimum) * mix;
      if (behavior.property === "intensity") { lightFactor *= factor; lightActive = true; }
      else { emissionFactor *= factor; emissionActive = true; }
    }
    if (emissionActive || runtime.emissionModulated) {
      for (const entry of runtime.visualMaterials) entry.material.emissiveIntensity = clamp(entry.emissiveIntensity * emissionFactor, 0, 100);
    }
    for (const material of runtime.energyMaterials) updateEnergyShader(material, this.elapsedSeconds);
    for (const material of runtime.playgroundMaterials) updatePlaygroundShader(material, this.elapsedSeconds);
    if (lightActive || runtime.lightModulated) for (const entry of runtime.visualLights) entry.light.intensity = clamp(entry.intensity * lightFactor, 0, 100);
    runtime.emissionModulated = emissionActive;
    runtime.lightModulated = lightActive;
  }

  private resolveEntity(source: AgentWorldEntityDefinition, allowUnresolvedLookAt = false): ResolvedEntity {
    assertBillboardCycle(source);
    if (source.type === "mesh") {
      validateInlineMeshDefinition(source.mesh);
      assertInlineMesh(source.mesh);
      assertMeshTextureCoordinates(source.mesh, source.material);
      assertMeshSceneBudget([...Array.from(this.entities.values(), entry => entry.definition), { type: "mesh", mesh: source.mesh }]);
    } else if (source.mesh !== undefined) throw new Error("Only mesh entities accept mesh buffers");
    if (!source || typeof source !== "object" || !isEntityType(source.type)) throw new Error(`Unsupported entity type: ${String(source?.type)}`);
    const id = source.id?.trim() || `entity-${String(++this.entitySequence).padStart(3, "0")}`;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(id)) throw new Error(`Invalid entity id: ${id}`);
    const behaviors = (source.behaviors ?? []).map((behavior) => {
      validateBehavior(behavior, this.entities, allowUnresolvedLookAt);
      return { ...deepClone(behavior), id: behavior.id?.trim() || `behavior-${String(++this.behaviorSequence).padStart(3, "0")}` };
    });
    const interactions = this.resolveInteractions(source.interactions ?? [], allowUnresolvedLookAt);
    const path = resolveSplinePath(source.type, source.path);
    const asset = source.type === "model" ? resolveAgentWorldModelAsset(source.asset) : null;
    if (asset?.format === "gltf" && source.physics) throw new Error("Native glTF models use separate primitive physics proxies");
    if (source.type !== "model" && source.asset) throw new Error("Only model entities accept an asset");
    const modelMaterialOverrides = source.type === "model"
      ? resolveAgentWorldModelMaterialOverrides(source.modelMaterialOverrides)
      : {};
    if (source.type !== "model" && source.modelMaterialOverrides) {
      throw new Error("Only model entities accept modelMaterialOverrides");
    }
    const agent = source.type === "agent" ? resolveAgentProfile(source.agent) : null;
    const appearance = resolveAgentAppearance(source.appearance, source.type);
    if (source.type !== "agent" && source.agent) throw new Error("Only agent entities accept an agent profile");
    const emitter = source.type === "emitter" ? resolveAgentWorldEmitter(source.emitter) : null;
    if (source.type !== "emitter" && source.emitter) throw new Error("Only emitter entities accept an emitter configuration");
    if (source.type === "emitter" && source.physics) throw new Error("Emitter entities do not take a rigid body");
    const sound = source.type === "sound" ? resolveAgentWorldSound(source.sound) : null;
    if (source.type !== "sound" && source.sound) throw new Error("Only sound entities accept a sound configuration");
    // A sound source is a point in space, not matter — same reasoning as an emitter.
    if (source.type === "sound" && source.physics) throw new Error("Sound entities do not take a rigid body");
    const terrain = source.type === "terrain" ? resolveAgentWorldTerrain(source.terrain) : null;
    if (source.type !== "terrain" && source.terrain) throw new Error("Only terrain entities accept a terrain configuration");
    const water = source.type === "water" ? resolveAgentWorldWater(source.water) : null;
    if (source.type !== "water" && source.water) throw new Error("Only water entities accept a water configuration");
    // Water is a surface you look at and fall through, not a body you land on. A collider
    // here would be a lie about what the entity does.
    if (source.type === "water" && source.physics) throw new Error("Water entities do not take a rigid body");
    const flock = source.type === "flock" ? resolveAgentWorldFlock(source.flock) : null;
    if (source.type !== "flock" && source.flock) throw new Error("Only flock entities accept a flock configuration");
    // Members are steered, not simulated as rigid bodies — a collider on the flock entity
    // would describe a box the members do not live in.
    if (source.type === "flock" && source.physics) throw new Error("Flock entities do not take a rigid body");
    const crowd = source.type === "crowd" ? resolveAgentWorldCrowd(source.crowd) : null;
    if (source.type !== "crowd" && source.crowd) throw new Error("Only crowd entities accept a crowd configuration");
    // Members are steered and spaced by the crowd's own separation pass, not by the solver —
    // a collider on the crowd entity would describe a box the members do not live in, exactly
    // as for a flock. This is also the deliberate line where the recovered NPCs stop being
    // rigid bodies; see the header of agent-world-crowd.ts.
    if (source.type === "crowd" && source.physics) throw new Error("Crowd entities do not take a rigid body");
    const formula = source.type === "formula-field" ? resolveAgentWorldFormula(source.formula) : null;
    if (source.type !== "formula-field" && source.formula) throw new Error("Only formula-field entities accept a formula configuration");
    // The field is a plotted surface, not matter: a collider would describe a box its
    // molecules do not live in, exactly as for a flock.
    if (source.type === "formula-field" && source.physics) throw new Error("Formula-field entities do not take a rigid body");
    const dna = source.type === "dna-tree" ? resolveAgentWorldDna(source.dna) : null;
    if (source.type !== "dna-tree" && source.dna) throw new Error("Only dna-tree entities accept a dna configuration");
    // The forest is instanced growth, not matter — a collider would describe a box the
    // branches do not live in, exactly as for a flock or a formula field.
    if (source.type === "dna-tree" && source.physics) throw new Error("Dna-tree entities do not take a rigid body");
    const forceField = source.type === "force-field" ? resolveAgentWorldForceField(source.forceField) : null;
    if (source.type !== "force-field" && source.forceField) throw new Error("Only force-field entities accept a force field configuration");
    // A field acts on bodies; giving it one would let it act on itself, and a self-attracting
    // attractor is a divide-by-zero with a scene graph attached.
    if (source.type === "force-field" && source.physics) throw new Error("Force field entities do not take a rigid body");
    // Terrain always carries its own static Heightfield collider, built from the same height
    // array as the mesh. Accepting a physics field would let a scene ask for a box or a
    // dynamic body and quietly get neither.
    if (source.type === "terrain" && source.physics) {
      throw new Error("Terrain entities carry their own static heightfield collider; remove the physics field");
    }
    const surface = resolveAgentWorldSurface(source.surface, source.type);
    const physics = source.physics ? resolvePhysics(source.physics, source.type, source.parentId ?? null, behaviors) : null;
    // Steering drives a rigid body, so it demands one. The arrow reference is deliberately
    // soft (like look-at): the arrow entity commonly spawns in the same create() batch.
    if (source.steering && physics?.mode !== "dynamic") throw new Error("Steering requires dynamic physics");
    const steering = source.steering ? resolveAgentWorldSteering(source.steering) : null;
    return {
      formula,
      dna,
      surface,
      steering,
      id,
      label: source.label?.trim() || id,
      type: source.type,
      parentId: source.parentId ?? null,
      billboardCycle: source.billboardCycle,
      transform: mergeTransform(DEFAULT_TRANSFORM, source.transform ?? {}),
      material: resolveMaterial(source.material),
      modelMaterialOverrides,
      geometry: { ...DEFAULT_GEOMETRY, ...(source.geometry ?? {}) },
      mesh: source.mesh ? deepClone(source.mesh) : null,
      path,
      asset,
      agent,
      appearance,
      emitter,
      sound,
      terrain,
      water,
      flock,
      crowd,
      forceField,
      physics,
      intensity: clamp(source.intensity ?? 1, 0, 100),
      distance: clamp(source.distance ?? 0, 0, 1000),
      decay: clamp(source.decay ?? 2, 0, 4),
      marker: source.marker ?? true,
      visible: source.visible ?? true,
      castShadow: source.castShadow ?? true,
      receiveShadow: source.receiveShadow ?? true,
      ephemeral: source.ephemeral ?? false,
      tags: uniqueStrings(source.tags ?? []),
      behaviors,
      interactions
    };
  }

  private resolveInteractions(source: AgentWorldInteraction[], allowUnresolvedTargets = false): ResolvedEntity["interactions"] {
    const interactions = source.map((interaction) => {
      validateInteraction(interaction, this.entities, allowUnresolvedTargets);
      const id = interaction.id?.trim() || `interaction-${String(++this.interactionSequence).padStart(3, "0")}`;
      validateStableId(id, "interaction id");
      return {
        ...deepClone(interaction),
        id,
        label: interaction.label?.trim() || id,
        targetIds: uniqueStrings(interaction.targetIds ?? []),
        ...(interaction.type === "apply-impulse" ? {
          impulse: sanitizeVector(interaction.impulse, -100000, 100000, "interaction.impulse"),
          ...(interaction.relativePoint ? { relativePoint: sanitizeVector(interaction.relativePoint, -10000, 10000, "interaction.relativePoint") } : {})
        } : {}),
        // Normalised so the stored form always carries them: an interaction that reads
        // back without its volume would be the write-only-state defect again.
        ...(interaction.type === "play-sound" ? {
          sound: interaction.sound.trim(),
          volume: interaction.volume ?? 0.8,
          positional: interaction.positional ?? true,
          refDistance: interaction.refDistance ?? 8,
        } : {})
      };
    });
    if (new Set(interactions.map((interaction) => interaction.id)).size !== interactions.length) {
      throw new Error("Interaction ids must be unique on an entity");
    }
    return interactions;
  }

  private getEntityState(id: string): AgentWorldEntityState {
    const runtime = this.requireEntity(id);
    const worldPosition = runtime.object.getWorldPosition(new Vector3());
    // The derived surface travels with the config, so an agent reading state() sees the
    // curve the archive maths produced rather than having to re-evaluate it.
    const formulaField = findFormulaField(runtime.object);
    const formulaState = runtime.definition.formula && formulaField
      ? { ...runtime.definition.formula, ...formulaField.describe() }
      : null;
    const dnaSystem = findDnaSystem(runtime.object);
    const dnaState = runtime.definition.dna && dnaSystem
      ? { ...runtime.definition.dna, ...dnaSystem.describe() }
      : null;
    let physicsState: AgentWorldEntityState["physics"] = null;
    if (runtime.body) {
      if (runtime.definition.physics) {
        this.physicsWorld.readLinearVelocity(runtime.body, this.physicsScratch.linearVelocity);
        this.physicsWorld.readAngularVelocity(runtime.body, this.physicsScratch.angularVelocity);
        physicsState = {
          mode: runtime.definition.physics.mode,
          mass: runtime.definition.physics.mass,
          material: runtime.definition.physics.material,
          ...(runtime.definition.physics.boxEdgeRadius && { boxEdgeRadius: runtime.definition.physics.boxEdgeRadius }),
          linearVelocity: roundPhysicsVector(this.physicsScratch.linearVelocity),
          angularVelocity: roundPhysicsVector(this.physicsScratch.angularVelocity),
          sleeping: this.physicsWorld.readSleepState(runtime.body) === "sleeping",
          collider: {
            requested: runtime.definition.physics.collider,
            ...(runtime.colliderStats ?? { effective: "pending" as const, shapeCount: 0, vertexCount: 0, triangleCount: 0 }),
          },
        };
      } else {
        const terrainStats = runtime.colliderStats ?? { effective: "heightfield" as const, shapeCount: 1, vertexCount: 0, triangleCount: 0 };
        physicsState = {
          mode: "static",
          mass: 0,
          material: "ground",
          linearVelocity: [0, 0, 0],
          angularVelocity: [0, 0, 0],
          sleeping: false,
          collider: { requested: "heightfield", ...terrainStats },
        };
      }
    }
    if (!runtime.body && runtime.definition.physics) {
      const colliderError = runtime.colliderError;
      physicsState = {
        mode: runtime.definition.physics.mode,
        mass: runtime.definition.physics.mass,
        material: runtime.definition.physics.material,
        linearVelocity: [...runtime.definition.physics.linearVelocity],
        angularVelocity: [...runtime.definition.physics.angularVelocity],
        sleeping: false,
        collider: {
          requested: runtime.definition.physics.collider,
          effective: colliderError ? "error" : "pending",
          shapeCount: 0,
          vertexCount: 0,
          triangleCount: 0,
          ...(colliderError ? { error: colliderError } : {}),
        },
      };
    }
    const emitterSystem = runtime.definition.emitter ? findParticleSystem(runtime.object) : undefined;
    const emitterAnimation = emitterSystem?.animation;
    return {
      ...(runtime.definition.billboardCycle ? { billboardCycle: runtime.definition.billboardCycle } : {}),
      formula: formulaState,
      appearance: deepClone(runtime.definition.appearance),
      dna: dnaState,
      id,
      label: runtime.definition.label,
      type: runtime.definition.type,
      parentId: runtime.definition.parentId,
      position: roundVector(worldPosition),
      rotationDegrees: roundVector(new Vector3(runtime.object.rotation.x, runtime.object.rotation.y, runtime.object.rotation.z).multiplyScalar(180 / Math.PI)),
      scale: roundVector(runtime.object.scale),
      material: deepClone(runtime.definition.material),
      materialSlots: runtime.definition.type === "model"
        ? inspectAgentWorldModelMaterialSlots(runtime.object, runtime.definition.modelMaterialOverrides)
        : null,
      geometry: deepClone(runtime.definition.geometry),
      ...(runtime.definition.mesh ? { mesh: { vertexCount: runtime.definition.mesh.positions.length / 3, triangleCount: runtime.definition.mesh.indices.length / 3, materialCount: runtime.definition.mesh.materials?.length ?? 1 } } : {}),
      intensity: runtime.definition.intensity,
      distance: runtime.definition.distance,
      ...(runtime.definition.type === "point-light" ? { decay: runtime.definition.decay } : {}),
      marker: runtime.definition.marker,
      visible: runtime.object.visible,
      castShadow: runtime.definition.castShadow,
      receiveShadow: runtime.definition.receiveShadow,
      ephemeral: runtime.definition.ephemeral,
      runtimeOwnedTransient: this.isScopedTransientEntity(id),
      ...(runtime.definition.physics?.mode === "trigger" ? { occupants: this.triggerOccupantIds(id) } : {}),
      tags: [...runtime.definition.tags],
      behaviors: runtime.definition.behaviors.map((behavior) => ({ id: behavior.id, type: behavior.type })),
      interactions: runtime.definition.interactions.map((interaction) => ({
        id: interaction.id,
        label: interaction.label,
        type: interaction.type,
        targetIds: [...(interaction.targetIds ?? [])],
        ...(interaction.type === "apply-impulse" ? {
          impulse: [...interaction.impulse] as AgentWorldVector3,
          ...(interaction.relativePoint ? { relativePoint: [...interaction.relativePoint] as AgentWorldVector3 } : {})
        } : {}),
        // This projection is explicit, not a clone — a field omitted here is invisible to
        // `state()` and `query()` even though it round-trips through the document fine.
        ...(interaction.type === "play-sound" ? {
          sound: interaction.sound,
          volume: interaction.volume,
          positional: interaction.positional,
          refDistance: interaction.refDistance,
        } : {})
      })),
      ...(runtime.definition.steering ? {
        steering: {
          ...(runtime.definition.steering.driveMode === "torque" ? { driveMode: "torque" as const } : {}),
          ...(runtime.definition.steering.driveMode === "torque" || runtime.definition.steering.angularSpeedCap !== 25 ? { angularSpeedCap: runtime.definition.steering.angularSpeedCap } : {}),
          ...(runtime.definition.steering.waypoints ? { waypoints: deepClone(runtime.definition.steering.waypoints) } : {}),
          ...(runtime.definition.steering.wander ? { wander: deepClone(runtime.definition.steering.wander) } : {}),
          ...(runtime.definition.steering.vehicle && runtime.body && !this.validatingCommands ? { vehicle: this.physicsWorld.readVehicle(runtime.body) ?? undefined, brake: runtime.definition.steering.brake } : {}),
          headingDegrees: Number((runtime.wander?.headingDegrees ?? runtime.definition.steering.headingDegrees).toFixed(2)),
          thrust: runtime.definition.steering.thrust,
          turn: runtime.definition.steering.turn,
          force: runtime.definition.steering.force,
          speedCap: runtime.definition.steering.speedCap,
          turnRateDegrees: runtime.definition.steering.turnRateDegrees,
          kickImpulse: runtime.definition.steering.kickImpulse,
          jumpImpulse: runtime.definition.steering.jumpImpulse,
          arrowId: runtime.definition.steering.arrowId,
          arrowLift: runtime.definition.steering.arrowLift,
        }
      } : {}),
      // Terrain's collider is implied rather than requested, so report it here anyway —
      // an agent asking "can I land on this?" must be able to see the answer in state().
      physics: physicsState,
      path: runtime.definition.path ? { pointCount: runtime.definition.path.points.length, closed: runtime.definition.path.closed } : null,
      asset: runtime.assetState ? deepClone(runtime.assetState) : null,
      agent: runtime.definition.agent ? deepClone(runtime.definition.agent) : null,
      emitter: runtime.definition.emitter
        ? { ...deepClone(runtime.definition.emitter), liveParticles: emitterSystem?.activeCount ?? 0,
          ...(runtime.definition.emitter.preset.startsWith("tv3d-") ? { emittedParticles: emitterSystem?.emittedCount ?? 0, completed: emitterSystem?.completed ?? false,
            ...(emitterAnimation ? { animation: emitterAnimation } : {}) } : {}) }
        : null,
      sound: runtime.definition.sound ? deepClone(runtime.definition.sound) : null,
      terrain: runtime.definition.terrain ? terrainStateOf(runtime) : null,
      water: runtime.definition.water ? deepClone(runtime.definition.water) : null,
      surface: runtime.definition.surface ? deepClone(runtime.definition.surface) : null,
      flock: runtime.definition.flock ? flockStateOf(runtime) : null,
      crowd: runtime.definition.crowd ? crowdStateOf(runtime) : null,
      forceField: runtime.definition.forceField ? this.forceFieldStateOf(runtime) : null
    };
  }

  /**
   * Force-field state: the resolved config plus the live readings from the last step. The
   * readings are what make an inert field visible — `affectedCount: 0` on an enabled field
   * means the radius, tag filter or target set is wrong, which `state()` could not otherwise
   * tell from a field that is working perfectly.
   */
  private forceFieldStateOf(runtime: RuntimeEntity): NonNullable<AgentWorldEntityState["forceField"]> {
    const reading = this.forceFieldReadings.get(runtime.definition.id);
    const visual = findForceFieldVisual(runtime.object);
    return {
      ...deepClone(runtime.definition.forceField!),
      affectedCount: reading?.affected.size ?? 0,
      peakAcceleration: Number((reading?.peak ?? 0).toFixed(3)),
      visualVectors: visual?.visualVectorCount ?? 0
    };
  }

  private requireEntity(id: string): RuntimeEntity {
    const runtime = this.entities.get(id);
    if (!runtime) throw new Error("Unknown entity: " + id);
    if (!this.validatingCommands || this.validatingCommands.has(runtime)) return runtime;
    const copy = { ...runtime, definition: deepClone(runtime.definition) };
    this.validatingCommands.add(copy);
    this.entities.set(id, copy);
    return copy;
  }

  private descendantIds(id: string): string[] {
    this.requireEntity(id);
    const descendants: string[] = [];
    const visit = (parentId: string) => {
      for (const runtime of this.entities.values()) {
        if (runtime.definition.parentId === parentId) {
          descendants.push(runtime.definition.id);
          visit(runtime.definition.id);
        }
      }
    };
    visit(id);
    return descendants;
  }

  private nextPrefabPrefix(prefabId: AgentWorldPrefabId): string {
    let candidate = "";
    do {
      candidate = `prefab-${prefabId}-${String(++this.prefabSequence).padStart(3, "0")}`;
    } while (this.entities.has(candidate));
    return candidate;
  }

  private recordEvent(type: string, message: string, actorId?: string): void {
    this.events.push({ revision: this.revision, timeSeconds: Number(this.elapsedSeconds.toFixed(3)), type, message, ...(actorId ? { actorId } : {}) });
    if (this.events.length > 40) this.events.shift();
  }

  private success<T>(value: T): AgentWorldResult<T> {
    return { ok: true, revision: this.revision, value };
  }

  private failure<T = never>(error: unknown): AgentWorldResult<T> {
    return { ok: false, revision: this.revision, error: error instanceof Error ? error.message : String(error) };
  }
}

function createInlineMeshObject(definition: ResolvedEntity): Mesh {
  const source = definition.mesh!;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(source.positions, 3));
  geometry.setIndex(source.indices);
  if (source.normals) geometry.setAttribute("normal", new Float32BufferAttribute(source.normals, 3));
  else geometry.computeVertexNormals();
  if (source.uvs) geometry.setAttribute("uv", new Float32BufferAttribute(source.uvs, 2));
  for (const group of source.groups ?? [{ start: 0, count: source.indices.length, materialIndex: 0 }]) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return new Mesh(geometry, (source.materials ?? [{}]).map(() => new MeshStandardMaterial({ side: DoubleSide })));
}

function createEntityObject(definition: ResolvedEntity): Object3D {
  if (definition.type === "mesh") return createInlineMeshObject(definition);
  if (definition.type === "group") {
    const group = new Group();
    if (definition.billboardCycle) group.add(new ArchiveBillboardCycle(definition.billboardCycle));
    return group;
  }
  if (definition.type === "agent") return createAgentAvatar(definition);
  if (definition.type === "model") return new Group();
  if (definition.type === "emitter") {
    const system = new AgentWorldParticleSystem(definition.emitter ?? resolveAgentWorldEmitter(undefined));
    // The update loop finds the system here; the Points object is the entity object itself, so
    // particles inherit the entity transform.
    system.points.userData.graphysxParticleSystem = system;
    return system.points;
  }
  if (definition.type === "sound") {
    // A speaker glyph the author can find and select, exactly the point-light marker's
    // trick: the audio itself is host-side, so without a marker a placed sound would be
    // invisible AND intangible. `agentLightMarker` so `marker:false` hides the glyph
    // while the sound keeps playing.
    const group = new Group();
    const marker = new Mesh(
      new SphereGeometry(0.16, 12, 8),
      new MeshStandardMaterial({ color: definition.material.color, emissive: definition.material.color, emissiveIntensity: 0.7, wireframe: true })
    );
    marker.userData.agentLightMarker = true;
    marker.visible = definition.marker;
    group.add(marker);
    return group;
  }
  if (definition.type === "terrain") {
    const terrain = definition.terrain ?? resolveAgentWorldTerrain(undefined);
    const heights = sampleTerrainHeights(terrain);
    const material = new MeshStandardMaterial();
    applyMaterial(material, definition.material);
    const mesh = new Mesh(createTerrainGeometry(terrain, heights), material);
    // The collider is built from this same array, so cache it on the object rather than
    // resampling the field a second time when the body is made.
    mesh.userData.graphysxTerrainHeights = heights;
    return mesh;
  }
  if (definition.type === "water") {
    const surface = new AgentWorldWaterSurface(definition.water ?? resolveAgentWorldWater(undefined));
    // The update loop and `configure` find the surface here, the same way emitters are found.
    surface.object.userData.graphysxWaterSurface = surface;
    return surface.object;
  }
  if (definition.type === "formula-field") {
    const field = new AgentWorldFormulaField(definition.formula ?? resolveAgentWorldFormula(undefined));
    // Found by `configure` and disposal the same way emitters, water and flocks are.
    field.object.userData.graphysxFormulaField = field;
    return field.object;
  }
  if (definition.type === "dna-tree") {
    const system = new AgentWorldDnaSystem(definition.dna ?? resolveAgentWorldDna(undefined));
    // Found by the update loop, `configure` and disposal the same way flocks are.
    system.object.userData.graphysxDnaSystem = system;
    return system.object;
  }
  if (definition.type === "flock") {
    const system = new AgentWorldFlockSystem(definition.flock ?? resolveAgentWorldFlock(undefined));
    // Found by the update loop and `configure` exactly the way emitters and water are.
    system.object.userData.graphysxFlockSystem = system;
    return system.object;
  }
  if (definition.type === "crowd") {
    const system = new AgentWorldCrowdSystem(definition.crowd ?? resolveAgentWorldCrowd(undefined));
    // Found by the update loop, `configure` and disposal the same way flocks are.
    system.object.userData.graphysxCrowdSystem = system;
    return system.object;
  }
  if (definition.type === "force-field") {
    const visual = new AgentWorldForceFieldVisual(definition.forceField ?? resolveAgentWorldForceField(undefined));
    // Found by the update loop and `configure` exactly the way emitters, water and flocks are
    // — but this one is only the drawing; the force pass reads `definition.forceField`.
    visual.object.userData.graphysxForceFieldVisual = visual;
    return visual.object;
  }
  if (definition.type === "spline" && definition.path) {
    const curve = createSplineCurve(definition.path);
    const geometry = new BufferGeometry().setFromPoints(curve.getPoints(Math.max(24, definition.path.points.length * 16)));
    return new Line(geometry, new LineBasicMaterial({ color: definition.material.color, transparent: definition.material.opacity < 1, opacity: definition.material.opacity }));
  }
  if (definition.type === "ambient-light") return new AmbientLight(definition.material.color, definition.intensity);
  if (definition.type === "directional-light") {
    const light = new DirectionalLight(definition.material.color, definition.intensity);
    // `castShadow` on a v2 directional light was very nearly a no-op. three defaults a
    // directional light's shadow camera to a ±5 orthographic box with far=500, so a light
    // that opted in only cast inside a 10×10 window at the origin — everything beyond it,
    // including most of the demo world and every materialised level, silently received
    // nothing. The flag looked honoured and wasn't.
    //
    // Sized generously rather than fitted to the scene bounds on purpose: the bounds change
    // on every spawn, and refitting the frustum per edit would make shadow quality flicker
    // while an agent builds. ±38 covers the demo world, the starters and a full 64-cell
    // level at the default 2.6 cell size; larger worlds still clip, which is a documented
    // limit rather than a hidden one.
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.camera.left = -38;
    light.shadow.camera.right = 38;
    light.shadow.camera.top = 38;
    light.shadow.camera.bottom = -38;
    light.shadow.camera.near = 0.5;
    light.shadow.camera.far = 260;
    // Offsetting along the normal rather than a large constant bias keeps small props from
    // detaching from their own shadows.
    light.shadow.normalBias = 0.03;
    light.shadow.bias = -0.0004;
    return light;
  }
  if (definition.type === "point-light") {
    const group = new Group();
    const light = new PointLight(definition.material.color, definition.intensity, definition.distance, definition.decay);
    const marker = new Mesh(
      new SphereGeometry(0.12, 12, 8),
      new MeshStandardMaterial({ color: definition.material.color, emissive: definition.material.emissive, emissiveIntensity: Math.max(1, definition.material.emissiveIntensity) })
    );
    marker.userData.agentLightMarker = true;
    // Kept in the graph even when hidden, so a patch can toggle it without a rebuild.
    marker.visible = definition.marker;
    group.add(light, marker);
    return group;
  }
  const geometry = createGeometry(definition);
  const material = new MeshStandardMaterial();
  applyMaterial(material, definition.material);
  const mesh = new Mesh(geometry, material);
  if (definition.surface) mountEntitySurface(mesh, material, definition.surface);
  return mesh;
}

/** Per-entity live surface state, discovered off the mesh via userData (findParticleSystem idiom). */
type EntitySurfaceState = {
  ctx: CanvasRenderingContext2D;
  texture: CanvasTexture;
  sketch: SurfaceSketch;
  fps: number;
  size: number;
  accum: number;
  elapsed: number;
};

/**
 * Attach a generative Canvas2D surface to a primitive mesh: an offscreen canvas becomes a
 * CanvasTexture used as the material's colour (and, when emissive, its emissive map so it glows).
 * The draw itself happens in the runtime's one per-frame pass; this only builds and seeds it.
 */
function mountEntitySurface(mesh: Mesh, material: MeshStandardMaterial, surface: ResolvedAgentWorldSurface): void {
  // Without a page there is nothing to draw on; the same outcome as a missing 2D context.
  if (isHeadless()) return;
  const canvas = document.createElement("canvas");
  canvas.width = surface.resolution;
  canvas.height = surface.resolution;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sketch = createSurfaceSketch(surface.sketch);
  // Seed one frame so the surface is never blank before the first update pass.
  sketch.draw(ctx, 0, 0, surface.resolution, surface.resolution);
  texture.needsUpdate = true;
  material.map = texture;
  material.color = new Color(surface.tint);
  if (surface.emissive) {
    // Reuse the SAME texture as the emissive map: one object, disposed once by disposeObjectTree.
    material.emissiveMap = texture;
    material.emissive = new Color(surface.tint);
    material.emissiveIntensity = 0.7;
  }
  material.needsUpdate = true;
  // The surface owns this material; opt out of the generic per-entity material pass (the same
  // way water and flock members do) so it is not reset to the base colour every update.
  mesh.userData.graphysxMaterialLocked = true;
  mesh.userData.graphysxSurface = { ctx, texture, sketch, fps: surface.fps, size: surface.resolution, accum: 0, elapsed: 0 } satisfies EntitySurfaceState;
}

/**
 * Add, retune or remove a live surface on an already-built primitive mesh. Disposes the old
 * CanvasTexture, restores the entity's base material, and mounts the new surface if any — so an
 * agent or the editor can `update({ surface: ... })` or `update({ surface: null })` at runtime.
 */
function remountEntitySurface(object: Object3D, surface: ResolvedAgentWorldSurface | null, baseMaterial: AgentWorldMaterial): void {
  if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
  const material = object.material;
  const existing = findEntitySurface(object);
  if (existing) existing.texture.dispose();
  delete object.userData.graphysxSurface;
  object.userData.graphysxMaterialLocked = false;
  material.map = null;
  material.emissiveMap = null;
  // Restore the base look first; mountEntitySurface re-applies the surface over it (and re-locks).
  applyMaterial(material, baseMaterial);
  if (surface) mountEntitySurface(object, material, surface);
}

function findEntitySurface(object: Object3D): EntitySurfaceState | null {
  const state = object.userData.graphysxSurface;
  return state && typeof state === "object" && "sketch" in state ? state as EntitySurfaceState : null;
}

function createGeometry(definition: ResolvedEntity) {
  const geometry = definition.geometry;
  switch (definition.type) {
    case "box": return new BoxGeometry(geometry.width, geometry.height, geometry.depth);
    case "sphere": return new SphereGeometry(geometry.radius, Math.max(8, geometry.radialSegments), Math.max(6, Math.floor(geometry.radialSegments * 0.65)));
    case "icosahedron": return new IcosahedronGeometry(geometry.radius, Math.min(3, Math.max(0, Math.floor(geometry.radialSegments / 12))));
    case "cylinder": return new CylinderGeometry(geometry.radius, geometry.radius, geometry.height, Math.max(6, geometry.radialSegments));
    case "cone": return new ConeGeometry(geometry.radius, geometry.height, Math.max(5, geometry.radialSegments));
    case "torus": return new TorusGeometry(geometry.radius, geometry.tube, Math.max(6, Math.floor(geometry.radialSegments / 2)), Math.max(12, geometry.radialSegments));
    case "plane": {
      const plane = new PlaneGeometry(geometry.width, geometry.depth);
      plane.rotateX(-Math.PI / 2);
      return plane;
    }
    default: return new BoxGeometry(1, 1, 1);
  }
}

function createAgentAvatar(definition: ResolvedEntity): Group {
  const group = new Group();
  applyAgentAppearance(group, definition);
  return group;
}

function applyAgentAppearance(object: Object3D, definition: ResolvedEntity): void {
  const key = JSON.stringify(definition.appearance);
  if (object.userData.graphysxAgentAppearanceKey !== key) replaceAgentVisual(object, definition, key);
  const visual = object.userData.graphysxAgentVisual;
  if (visual instanceof Object3D) visual.position.y = -agentOriginHeight(definition);
}

/** How far above the agent's feet its position sits (see `AgentWorldAgentProfile.origin`). */
export function agentOriginHeight(definition: { agent: ResolvedAgentWorldAgentProfile | null; geometry: { height: number } }): number {
  return definition.agent?.origin === "center" ? definition.geometry.height / 2 : 0;
}

function replaceAgentVisual(object: Object3D, definition: ResolvedEntity, key: string): void {
  const previous = object.userData.graphysxAgentVisual;
  if (previous instanceof Object3D) {
    object.remove(previous);
    disposeObjectTree(previous);
  }
  let visual: Object3D;
  if (definition.appearance) {
    const face = new AgentWorldVoxelFace(resolveAgentWorldFace(definition.appearance));
    face.snapDrivers({ build: 1 });
    visual = face.object;
    visual.traverse((child) => {
      if (child instanceof Mesh) child.userData.graphysxFaceCastShadow = child.castShadow;
    });
  } else {
    visual = createDefaultAgentAvatar(definition);
  }
  object.add(visual);
  object.userData.graphysxAgentVisual = visual;
  object.userData.graphysxAgentAppearanceKey = key;
}

function createDefaultAgentAvatar(definition: ResolvedEntity): Group {
  const group = createAgentRobot({ height: definition.geometry.height, radius: definition.geometry.radius });
  const perception = new Mesh(
    new TorusGeometry(Math.min(3, Math.max(0.6, (definition.agent?.perceptionRadius ?? 6) * 0.12)), 0.025, 8, 48),
    new MeshStandardMaterial()
  );
  perception.rotation.x = Math.PI / 2;
  perception.position.y = 0.04;
  perception.userData.graphysxAgentAccent = true;
  group.add(perception);
  return group;
}

function applyMaterial(material: MeshStandardMaterial, definition: AgentWorldMaterial): void {
  if (definition.side !== undefined) material.side = definition.side === "double" ? DoubleSide : definition.side === "back" ? BackSide : FrontSide;
  material.color.set(definition.color);
  material.emissive.set(definition.emissive);
  material.emissiveIntensity = definition.emissiveIntensity;
  material.roughness = definition.roughness;
  material.metalness = definition.metalness;
  material.opacity = definition.opacity;
  const textureAlpha = definition.texture ? findAgentWorldTexture(definition.texture.id)?.alpha === true : false;
  material.transparent = textureAlpha || definition.opacity < 1;
  material.depthWrite = !textureAlpha && definition.opacity >= 0.5;
  material.wireframe = definition.wireframe;
  material.normalScale.set(definition.normalScale, definition.normalScale);
  material.needsUpdate = true;
  applyAgentTexture(material, definition.texture);
  applyAgentNormalTexture(material, definition.normalTexture);
  applyAgentArchiveShader(material, definition.shader);
}

const agentTextureLoader = new TextureLoader();
const agentDdsTextureLoader = new DDSLoader();
const agentTextureCache = new Map<AgentWorldTextureId, Promise<Texture>>();
const archiveMeshlightEmptySpecular = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
archiveMeshlightEmptySpecular.needsUpdate = true;

function applyAgentTexture(material: MeshStandardMaterial, settings: AgentWorldTexture | null): void {
  const previousAgentTexture = material.userData.graphysxAgentTexture instanceof Texture
    ? material.userData.graphysxAgentTexture as Texture
    : null;
  if (!settings) {
    material.userData.graphysxTextureToken = Symbol("no-agent-texture");
    if (material.userData.graphysxHasOriginalMap === true) {
      material.map = material.userData.graphysxOriginalMap instanceof Texture
        ? material.userData.graphysxOriginalMap as Texture
        : null;
      delete material.userData.graphysxOriginalMap;
      delete material.userData.graphysxHasOriginalMap;
    }
    previousAgentTexture?.dispose();
    delete material.userData.graphysxAgentTexture;
    delete material.userData.graphysxTextureKey;
    material.needsUpdate = true;
    return;
  }

  const resolved = resolveTexture(settings);
  if (!resolved) return;
  const key = JSON.stringify(resolved);
  if (material.userData.graphysxTextureKey === key && previousAgentTexture && material.map === previousAgentTexture) return;
  if (material.userData.graphysxHasOriginalMap !== true) {
    material.userData.graphysxOriginalMap = material.map;
    material.userData.graphysxHasOriginalMap = true;
  }
  const token = Symbol(`agent-texture:${resolved.id}`);
  material.userData.graphysxTextureToken = token;
  void loadAgentTexture(resolved.id, resolved.pixels).then((baseTexture) => {
    if (material.userData.graphysxTextureToken !== token) {
      if (resolved.pixels) baseTexture.dispose();
      return;
    }
    const texture = resolved.pixels ? baseTexture : baseTexture.clone();
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(...(resolved.repeat ?? [1, 1]));
    texture.offset.set(...(resolved.offset ?? [0, 0]));
    texture.center.set(0.5, 0.5);
    texture.rotation = (resolved.rotationDegrees ?? 0) * Math.PI / 180;
    texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
    const oldTexture = material.userData.graphysxAgentTexture instanceof Texture
      ? material.userData.graphysxAgentTexture as Texture
      : null;
    material.map = texture;
    material.userData.graphysxAgentTexture = texture;
    material.userData.graphysxTextureKey = key;
    oldTexture?.dispose();
    material.needsUpdate = true;
  }).catch((error: unknown) => {
    if (material.userData.graphysxTextureToken !== token) return;
    material.userData.graphysxTextureError = error instanceof Error ? error.message : String(error);
  });
}

function applyAgentNormalTexture(material: MeshStandardMaterial, settings: AgentWorldTexture | null): void {
  const previousAgentTexture = material.userData.graphysxAgentNormalTexture instanceof Texture
    ? material.userData.graphysxAgentNormalTexture as Texture
    : null;
  if (!settings) {
    material.userData.graphysxNormalTextureToken = Symbol("no-agent-normal-texture");
    if (material.userData.graphysxHasOriginalNormalMap === true) {
      material.normalMap = material.userData.graphysxOriginalNormalMap instanceof Texture
        ? material.userData.graphysxOriginalNormalMap as Texture
        : null;
      delete material.userData.graphysxOriginalNormalMap;
      delete material.userData.graphysxHasOriginalNormalMap;
    }
    previousAgentTexture?.dispose();
    delete material.userData.graphysxAgentNormalTexture;
    delete material.userData.graphysxNormalTextureKey;
    material.needsUpdate = true;
    return;
  }

  const resolved = resolveTexture(settings);
  if (!resolved) return;
  const key = JSON.stringify(resolved);
  if (material.userData.graphysxNormalTextureKey === key && previousAgentTexture && material.normalMap === previousAgentTexture) return;
  if (material.userData.graphysxHasOriginalNormalMap !== true) {
    material.userData.graphysxOriginalNormalMap = material.normalMap;
    material.userData.graphysxHasOriginalNormalMap = true;
  }
  const token = Symbol(`agent-normal-texture:${resolved.id}`);
  material.userData.graphysxNormalTextureToken = token;
  void loadAgentTexture(resolved.id, resolved.pixels).then((baseTexture) => {
    if (material.userData.graphysxNormalTextureToken !== token) {
      if (resolved.pixels) baseTexture.dispose();
      return;
    }
    const texture = resolved.pixels ? baseTexture : baseTexture.clone();
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(...(resolved.repeat ?? [1, 1]));
    texture.offset.set(...(resolved.offset ?? [0, 0]));
    texture.center.set(0.5, 0.5);
    texture.rotation = (resolved.rotationDegrees ?? 0) * Math.PI / 180;
    // Normal data is linear, never display colour.
    texture.colorSpace = NoColorSpace;
    texture.needsUpdate = true;
    const oldTexture = material.userData.graphysxAgentNormalTexture instanceof Texture
      ? material.userData.graphysxAgentNormalTexture as Texture
      : null;
    material.normalMap = texture;
    material.userData.graphysxAgentNormalTexture = texture;
    material.userData.graphysxNormalTextureKey = key;
    oldTexture?.dispose();
    material.needsUpdate = true;
  }).catch((error: unknown) => {
    if (material.userData.graphysxNormalTextureToken !== token) return;
    material.userData.graphysxNormalTextureError = error instanceof Error ? error.message : String(error);
  });
}

function applyAgentArchiveShader(material: MeshStandardMaterial, settings: AgentWorldMaterial["shader"]): void {
  const previous = material.userData.graphysxAgentSpecularTexture instanceof Texture
    ? material.userData.graphysxAgentSpecularTexture as Texture
    : null;
  // Both translations own onBeforeCompile. Clear whichever one was previously active before
  // selecting the document's discriminated shader id.
  applyArchiveMeshlightShader(material, null, archiveMeshlightEmptySpecular);
  applyArchivePplShader(material, null);
  if (settings?.id !== "energy") applyEnergyShader(material, null);
  if (settings?.id !== "archive-playground") applyPlaygroundShader(material, null);

  if (!settings || settings.id === "archive-ppl" || settings.id === "energy" || settings.id === "archive-playground") {
    material.userData.graphysxSpecularTextureToken = Symbol("no-agent-specular-texture");
    previous?.dispose();
    delete material.userData.graphysxAgentSpecularTexture;
    delete material.userData.graphysxSpecularTextureKey;
    if (settings?.id === "archive-ppl") applyArchivePplShader(material, settings);
    if (settings?.id === "energy") applyEnergyShader(material, settings);
    if (settings?.id === "archive-playground") applyPlaygroundShader(material, settings);
    return;
  }

  applyArchiveMeshlightShader(material, settings, previous ?? archiveMeshlightEmptySpecular);
  const specular = settings.specularTexture;
  if (!specular) {
    material.userData.graphysxSpecularTextureToken = Symbol("no-meshlight-specular-map");
    previous?.dispose();
    delete material.userData.graphysxAgentSpecularTexture;
    delete material.userData.graphysxSpecularTextureKey;
    setArchiveMeshlightSpecularMap(material, archiveMeshlightEmptySpecular);
    return;
  }
  const resolved = resolveTexture(specular);
  if (!resolved) return;
  const key = JSON.stringify(resolved);
  if (material.userData.graphysxSpecularTextureKey === key && previous) {
    setArchiveMeshlightSpecularMap(material, previous);
    return;
  }
  const token = Symbol(`meshlight-specular:${resolved.id}`);
  material.userData.graphysxSpecularTextureToken = token;
  void loadAgentTexture(resolved.id, resolved.pixels).then((baseTexture) => {
    if (material.userData.graphysxSpecularTextureToken !== token) {
      if (resolved.pixels) baseTexture.dispose();
      return;
    }
    const texture = resolved.pixels ? baseTexture : baseTexture.clone();
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(...(resolved.repeat ?? [1, 1]));
    texture.offset.set(...(resolved.offset ?? [0, 0]));
    texture.center.set(0.5, 0.5);
    texture.rotation = (resolved.rotationDegrees ?? 0) * Math.PI / 180;
    texture.colorSpace = NoColorSpace;
    texture.needsUpdate = true;
    const oldTexture = material.userData.graphysxAgentSpecularTexture instanceof Texture
      ? material.userData.graphysxAgentSpecularTexture as Texture
      : null;
    material.userData.graphysxAgentSpecularTexture = texture;
    material.userData.graphysxSpecularTextureKey = key;
    setArchiveMeshlightSpecularMap(material, texture);
    oldTexture?.dispose();
  }).catch((error: unknown) => {
    if (material.userData.graphysxSpecularTextureToken !== token) return;
    material.userData.graphysxSpecularTextureError = error instanceof Error ? error.message : String(error);
  });
}

function loadAgentTexture(id: AgentWorldTextureId, pixels?: AgentWorldInlinePixels): Promise<Texture> {
  if (id === "inline") {
    assertInlinePixels(pixels);
    return Promise.resolve(new DataTexture(new Uint8Array(pixels.rgba), pixels.width, pixels.height));
  }
  const cached = agentTextureCache.get(id);
  if (cached) return cached;
  const descriptor = findAgentWorldTexture(id);
  if (!descriptor) return Promise.reject(new Error(`Unknown GraphysX texture: ${id}`));
  const loader = descriptor.url.toLowerCase().endsWith(".dds") ? agentDdsTextureLoader : agentTextureLoader;
  const pending = loader.loadAsync(descriptor.url).then((texture) => {
    texture.name = `GraphysXTexture:${id}`;
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    return texture;
  });
  agentTextureCache.set(id, pending);
  return pending;
}

function resolveAgentProfile(source: AgentWorldAgentProfile = {}, base?: ResolvedAgentWorldAgentProfile): ResolvedAgentWorldAgentProfile {
  const role = (source.role ?? base?.role ?? "world participant").trim();
  const status = (source.status ?? base?.status ?? "ready").trim();
  if (!role || role.length > 80) throw new Error("Agent role must contain 1 to 80 characters");
  if (!status || status.length > 80) throw new Error("Agent status must contain 1 to 80 characters");
  const origin = source.origin ?? base?.origin ?? "feet";
  if (origin !== "feet" && origin !== "center") throw new Error(`Unsupported agent.origin: ${String(origin)}`);
  return {
    role,
    status,
    perceptionRadius: clamp(source.perceptionRadius ?? base?.perceptionRadius ?? 6, 0, 10000),
    capabilities: uniqueStrings(source.capabilities ?? base?.capabilities ?? []),
    ...(origin === "center" ? { origin } : {})
  };
}

function resolveMaterial(source?: Partial<AgentWorldMaterial>, base: AgentWorldMaterial = DEFAULT_MATERIAL): AgentWorldMaterial {
  const side = source?.side ?? base.side;
  if (side !== undefined && !["front", "back", "double"].includes(side)) throw new Error(`Unsupported material.side: ${String(side)}`);
  return {
    ...(side !== undefined ? { side } : {}),
    color: source?.color ?? base.color,
    emissive: source?.emissive ?? base.emissive,
    emissiveIntensity: clamp(source?.emissiveIntensity ?? base.emissiveIntensity, 0, 100),
    roughness: clamp(source?.roughness ?? base.roughness, 0, 1),
    metalness: clamp(source?.metalness ?? base.metalness, 0, 1),
    opacity: clamp(source?.opacity ?? base.opacity, 0, 1),
    wireframe: source?.wireframe ?? base.wireframe,
    texture: source?.texture === undefined ? deepClone(base.texture) : resolveTexture(source.texture),
    normalTexture: source?.normalTexture === undefined ? deepClone(base.normalTexture) : resolveTexture(source.normalTexture),
    normalScale: clamp(source?.normalScale ?? base.normalScale, 0, 8),
    shader: source?.shader === undefined ? deepClone(base.shader) : resolveArchiveShader(source.shader),
  };
}

function resolveArchiveShader(source: AgentWorldMaterial["shader"] | undefined): AgentWorldMaterial["shader"] {
  if (source === null || source === undefined) return null;
  if (source.id === "energy") { validateEnergyShader(source); return deepClone(source); }
  if (source.id === "archive-playground") {
    validatePlaygroundShader(source);
    return deepClone(source);
  }
  if (source.id === "archive-ppl") {
    return {
      id: "archive-ppl",
      bumpAmount: clamp(source.bumpAmount, 0, 0.5),
      lightPosition: sanitizeVector(source.lightPosition, -100000, 100000, "material.shader.lightPosition"),
    };
  }
  if (source.id !== "archive-meshlight") throw new Error(`Unknown material shader: ${String((source as { id?: unknown }).id)}`);
  if (typeof source.lightColor !== "string" || !source.lightColor.trim()) throw new Error("material.shader.lightColor must be a colour string");
  if (source.shadowKernel !== undefined && source.shadowKernel !== ROOM2_SHADOW_KERNEL) throw new Error("Unknown archive-meshlight shadow kernel");
  return {
    id: "archive-meshlight",
    parallaxStrength: clamp(source.parallaxStrength, 0, 0.5),
    specularMultiplier: clamp(source.specularMultiplier, 0, 20),
    specularTexture: source.specularTexture === null ? null : resolveTexture(source.specularTexture),
    lightPosition: sanitizeVector(source.lightPosition, -100000, 100000, "material.shader.lightPosition"),
    lightColor: source.lightColor,
    ...(source.shadowKernel !== undefined && { shadowKernel: source.shadowKernel }),
  };
}

function resolveTexture(source: AgentWorldTexture | null): AgentWorldTexture | null {
  if (source === null) return null;
  if (source.id === "inline") {
    assertInlinePixels(source.pixels);
    return {
      id: "inline", pixels: deepClone(source.pixels),
      repeat: sanitizeVector2(source.repeat ?? [1, 1], 0.01, 128, "material.texture.repeat"),
      offset: sanitizeVector2(source.offset ?? [0, 0], -128, 128, "material.texture.offset"),
      rotationDegrees: clamp(source.rotationDegrees ?? 0, -360000, 360000),
    };
  }
  if (source.pixels !== undefined) throw new Error("Texture pixels requires id inline");
  const descriptor = findAgentWorldTexture(source.id);
  if (!descriptor) throw new Error(`Unknown GraphysX texture: ${String(source.id)}`);
  return {
    id: descriptor.id as AgentWorldTextureId,
    repeat: sanitizeVector2(source.repeat ?? [...descriptor.defaultRepeat], 0.01, 128, "material.texture.repeat"),
    offset: sanitizeVector2(source.offset ?? [0, 0], -128, 128, "material.texture.offset"),
    rotationDegrees: clamp(source.rotationDegrees ?? 0, -360000, 360000)
  };
}

function resolveEnvironment(source?: AgentWorldDefinition["environment"]): AgentWorldEnvironment {
  const sky = source?.sky ?? DEFAULT_ENVIRONMENT.sky;
  if (sky !== null && !resolveAgentWorldSky(sky)) {
    // Lists imports too: with a store running, "use one of <curated six>" would be a lie
    // that sends the reader looking for a typo in an id that is genuinely registered.
    throw new Error(`Unknown sky: ${sky}. Use one of ${allAgentWorldSkies().map((s) => s.id).join(", ")}`);
  }
  const overlay = source?.overlay ?? DEFAULT_ENVIRONMENT.overlay;
  if (overlay !== null && !isOverlayId(overlay)) {
    throw new Error(`Unknown overlay: ${overlay}. Use one of ${GRAPHYSX_AGENT_WORLD_OVERLAYS.map((o) => o.id).join(", ")}`);
  }
  return {
    background: source?.background ?? DEFAULT_ENVIRONMENT.background,
    sky,
    envelope: resolveEnvelope(source?.envelope),
    post: resolvePost(source?.post),
    lighting: resolveLighting(source?.lighting),
    dayNight: resolveDayNight(source?.dayNight),
    overlay,
    ground: { ...DEFAULT_ENVIRONMENT.ground, ...(source?.ground ?? {}) },
    physics: {
      gravity: sanitizeVector(source?.physics?.gravity ?? DEFAULT_ENVIRONMENT.physics.gravity, -1000, 1000, "physics.gravity")
    }
  };
}

function resolveDayNight(source: AgentWorldEnvironment["dayNight"] | undefined): AgentWorldDayNight | null {
  if (source === null || source === undefined) return DEFAULT_ENVIRONMENT.dayNight;
  if (typeof source !== "object") throw new Error("environment.dayNight must be an object or null");
  if (!Number.isFinite(source.cycleSeconds) || source.cycleSeconds < 5 || source.cycleSeconds > 86_400) {
    throw new Error("dayNight.cycleSeconds must be a finite number between 5 and 86400");
  }
  if (!Number.isFinite(source.phaseOffset) || source.phaseOffset < 0 || source.phaseOffset >= 1) {
    throw new Error("dayNight.phaseOffset must be a finite number from 0 up to (but not including) 1");
  }
  const resolveLook = (look: AgentWorldDayNightLook, label: "day" | "night"): AgentWorldDayNightLook => {
    if (!look || typeof look !== "object") throw new Error(`dayNight.${label} must be an object`);
    if (look.sky !== null && !resolveAgentWorldSky(look.sky)) throw new Error(`Unknown dayNight.${label} sky: ${String(look.sky)}`);
    const lighting = resolveLighting(look.lighting);
    if (!lighting) throw new Error(`dayNight.${label}.lighting must select sky, studio, or hdri`);
    if (typeof look.background !== "string" || !look.background.trim()) throw new Error(`dayNight.${label}.background must be a colour string`);
    return { sky: look.sky, lighting, background: look.background };
  };
  return {
    cycleSeconds: source.cycleSeconds,
    phaseOffset: source.phaseOffset,
    day: resolveLook(source.day, "day"),
    night: resolveLook(source.night, "night"),
  };
}

function resolveLighting(source: AgentWorldEnvironment["lighting"] | undefined): AgentWorldLighting | null {
  if (source === null || source === undefined) return DEFAULT_ENVIRONMENT.lighting;
  if (typeof source !== "object" || (source.source !== "sky" && source.source !== "studio" && source.source !== "hdri")) {
    throw new Error('environment.lighting must have source "sky", "studio", or "hdri", or be null');
  }
  if (source.source === "hdri" && !resolveAgentWorldHdri(source.hdri)) {
    throw new Error(`Unknown HDRI: ${String(source.hdri)}. Use one of ${GRAPHYSX_AGENT_WORLD_HDRIS.map((entry) => entry.id).join(", ")}`);
  }
  const entries = [
    ["intensity", source.intensity, 0, 3],
    ["yawDegrees", source.yawDegrees, -180, 180],
    ["backgroundIntensity", source.backgroundIntensity, 0, 3],
    ["backgroundBlur", source.backgroundBlur, 0, 1],
  ] as const;
  for (const [label, value, minimum, maximum] of entries) {
    if (!Number.isFinite(value) || value < minimum || value > maximum) {
      throw new Error(`lighting.${label} must be a finite number between ${minimum} and ${maximum}`);
    }
  }
  const controls: AgentWorldLightingControls = {
    intensity: source.intensity,
    yawDegrees: source.yawDegrees,
    backgroundIntensity: source.backgroundIntensity,
    backgroundBlur: source.backgroundBlur,
  };
  return source.source === "hdri"
    ? { ...controls, source: "hdri", hdri: source.hdri }
    : { ...controls, source: source.source };
}

function resolvePost(source: AgentWorldEnvironment["post"] | undefined): AgentWorldPost | null {
  if (source === null || source === undefined) return DEFAULT_ENVIRONMENT.post;
  if (typeof source !== "object" || typeof source.bloom !== "object" || source.bloom === null) {
    throw new Error("environment.post must be { bloom } or null");
  }
  const entries = [["strength", source.bloom.strength, 0, 3], ["threshold", source.bloom.threshold, 0, 1], ["radius", source.bloom.radius, 0, 1]] as const;
  for (const [label, value, minimum, maximum] of entries) {
    if (!Number.isFinite(value) || value < minimum || value > maximum) {
      throw new Error(`post.bloom.${label} must be a finite number between ${minimum} and ${maximum}`);
    }
  }
  return { bloom: { strength: source.bloom.strength, threshold: source.bloom.threshold, radius: source.bloom.radius } };
}

function resolveEnvelope(source: AgentWorldEnvironment["envelope"] | undefined): AgentWorldEnvelope | null {
  if (source === null || source === undefined) return DEFAULT_ENVIRONMENT.envelope;
  if (typeof source !== "object") throw new Error("environment.envelope must be an object or null");
  const entries = [["fogNear", source.fogNear], ["fogFar", source.fogFar], ["cameraFar", source.cameraFar]] as const;
  for (const [label, value] of entries) {
    if (!Number.isFinite(value) || value < 0 || value > 100000) throw new Error(`envelope.${label} must be a finite number between 0 and 100000`);
  }
  if (source.fogFar <= source.fogNear) throw new Error("envelope.fogFar must be greater than envelope.fogNear");
  if (source.cameraFar <= source.fogNear) throw new Error("envelope.cameraFar must be greater than envelope.fogNear");
  return { fogNear: source.fogNear, fogFar: source.fogFar, cameraFar: source.cameraFar };
}

function mergeTransform(base: AgentWorldTransform, patch: Partial<AgentWorldTransform>): AgentWorldTransform {
  return {
    position: sanitizeVector(patch.position ?? base.position, -10000, 10000, "position"),
    rotationDegrees: sanitizeVector(patch.rotationDegrees ?? base.rotationDegrees, -360000, 360000, "rotationDegrees"),
    scale: sanitizeVector(patch.scale ?? base.scale, 0.001, 1000, "scale")
  };
}

function sanitizeVector(value: AgentWorldVector3, minimum: number, maximum: number, label: string): AgentWorldVector3 {
  if (!Array.isArray(value) || value.length !== 3 || value.some((component) => !Number.isFinite(component))) throw new Error(`${label} must contain three finite numbers`);
  return value.map((component) => clamp(component, minimum, maximum)) as AgentWorldVector3;
}

function sanitizeVector2(value: AgentWorldVector2, minimum: number, maximum: number, label: string): AgentWorldVector2 {
  if (!Array.isArray(value) || value.length !== 2 || value.some((component) => !Number.isFinite(component))) throw new Error(`${label} must contain two finite numbers`);
  return value.map((component) => clamp(component, minimum, maximum)) as AgentWorldVector2;
}

function resolveSplinePath(type: AgentWorldEntityType, source?: AgentWorldSplinePath): Required<AgentWorldSplinePath> | null {
  if (type !== "spline") {
    if (source) throw new Error("Only spline entities accept a path");
    return null;
  }
  if (!source || !Array.isArray(source.points) || source.points.length < 2) throw new Error("A spline requires at least two points");
  if (source.points.length > 256) throw new Error("A spline supports at most 256 points");
  const tension = source.tension ?? 0.5;
  if (!Number.isFinite(tension) || tension < 0 || tension > 1) throw new Error("Spline tension must be between 0 and 1");
  return {
    points: source.points.map((point, index) => sanitizeVector(point, -10000, 10000, `path.points[${index}]`)),
    closed: source.closed ?? false,
    tension
  };
}

function createSplineCurve(path: Required<AgentWorldSplinePath>): CatmullRomCurve3 {
  return new CatmullRomCurve3(path.points.map((point) => new Vector3(...point)), path.closed, "catmullrom", path.tension);
}

/** The six surface presets exposed by the engine-neutral scene vocabulary. */
const PHYSICS_MATERIAL_PRESETS: Record<AgentWorldPhysicsMaterial, { friction: number; restitution: number }> = {
  default: { friction: 0.18, restitution: 0.28 },
  wall: { friction: 0.32, restitution: 0.08 },
  finish: { friction: 0.16, restitution: 0.2 },
  ground: { friction: 0.45, restitution: 0.05 },
  ball: { friction: 0.12, restitution: 0.68 },
  human: { friction: 0.5, restitution: 0.02 }
};

const ZERO_PHYSICS_VECTOR = Object.freeze({ x: 0, y: 0, z: 0 });
const IDENTITY_PHYSICS_QUATERNION = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });

function newtonRotationLimit(tags: readonly string[]): boolean | number {
  return tags.includes(ARDUINO_CAN_ROTATION_TAG) ? ARDUINO_CAN_ROTATION_REDUCTION : tags.includes(SCENE3D_ROTATION_TAG);
}

function physicsMaterialDefinition(physics: ResolvedAgentWorldPhysics): PhysicsMaterialDefinition {
  const preset = PHYSICS_MATERIAL_PRESETS[physics.material];
  const isPreset = physics.friction === preset.friction && physics.restitution === preset.restitution;
  return {
    // Overrides are distinct named surfaces so the adapter can safely share native material
    // instances while honoring the authored coefficients in actual solver contacts.
    id: isPreset ? physics.material : `${physics.material}@${physics.friction}:${physics.restitution}`,
    friction: physics.friction,
    restitution: physics.restitution,
  };
}

function transformFromDefinition(transform: AgentWorldTransform): PhysicsBodyDefinition["transform"] {
  const rotation = transform.rotationDegrees.map((value) => value * Math.PI / 180) as AgentWorldVector3;
  const quaternion = new Quaternion().setFromEuler(new Euler(...rotation));
  return {
    position: vectorFromTuple(transform.position),
    rotation: quaternion,
  };
}

function vectorFromTuple(value: AgentWorldVector3): PhysicsVector3 {
  return { x: value[0], y: value[1], z: value[2] };
}

function resolvePhysics(
  source: AgentWorldPhysics,
  entityType: AgentWorldEntityType,
  parentId: string | null,
  behaviors: AgentWorldBehavior[]
): ResolvedAgentWorldPhysics {
  if (!source || !["static", "dynamic", "kinematic", "trigger"].includes(source.mode)) throw new Error(`Unsupported physics mode: ${String(source?.mode)}`);
  // Terrain owns a heightfield collider it builds itself; water deliberately has none.
  if (["group", "spline", "emitter", "sound", "terrain", "water", "flock", "crowd", "force-field", "formula-field", "dna-tree", "ambient-light", "directional-light", "point-light"].includes(entityType)) throw new Error(`Entity type cannot have physics: ${entityType}`);
  if (entityType === "plane" && source.mode === "dynamic") throw new Error("Plane physics can only be static or kinematic");
  const collider = source.collider ?? "auto";
  if (!["auto", "convex-hull", "trimesh"].includes(collider)) {
    throw new Error(`Unsupported physics collider: ${String(collider)}`);
  }
  if (collider !== "auto" && !["model", "mesh"].includes(entityType)) {
    throw new Error(`${collider} colliders are only available on model or mesh entities`);
  }
  if (entityType === "mesh" && collider === "auto") throw new Error("Mesh physics requires an explicit convex-hull or static trimesh collider");
  if (collider === "trimesh" && source.mode !== "static") {
    throw new Error("Trimesh colliders must be static; use convex-hull for moving models");
  }
  if (parentId) throw new Error("Physics entities must be spawned at the world root");
  // A trigger never responds to contact, so a behavior moving it cannot fight the solver.
  // Letting a checkpoint bob or orbit is the whole point of a moving gate.
  if (source.mode !== "kinematic" && source.mode !== "trigger" && behaviors.some(isMotionBehavior)) {
    throw new Error("Transform behaviors require kinematic physics");
  }
  const material = source.material ?? "default";
  if (!(material in PHYSICS_MATERIAL_PRESETS)) throw new Error(`Unsupported physics material: ${String(material)}`);
  const requestedMass = source.mass ?? 1;
  if (!Number.isFinite(requestedMass) || requestedMass < 0 || requestedMass > 100000) throw new Error("Physics mass must be between 0 and 100000");
  if (source.gravityScale !== undefined && (!Number.isFinite(source.gravityScale) || source.gravityScale < 0 || source.gravityScale > 10)) {
    throw new Error("Physics gravityScale must be between 0 and 10");
  }
  const edgeRadius = source.boxEdgeRadius ?? 0;
  if (!Number.isFinite(edgeRadius) || edgeRadius < 0 || edgeRadius > 10_000) {
    throw new Error("Physics boxEdgeRadius must be between 0 and 10000");
  }
  if (edgeRadius > 0 && (entityType !== "box" || source.mode !== "static")) {
    throw new Error("Only static boxes accept a boxEdgeRadius");
  }
  const inertia = source.principalInertia ?? undefined;
  if (inertia !== undefined && (!Array.isArray(inertia) || inertia.length !== 3
    || inertia.some(value => !Number.isFinite(value) || value < 1e-8 || value > 1e12))) {
    throw new Error("Physics principalInertia must contain three numbers between 1e-8 and 1e12");
  }
  return {
    mode: source.mode,
    mass: source.mode === "dynamic" ? Math.max(0.001, requestedMass) : 0,
    ...(inertia && { principalInertia: [...inertia] }),
    ...(edgeRadius > 0 && { boxEdgeRadius: edgeRadius }),
    material,
    friction: clamp(source.friction ?? PHYSICS_MATERIAL_PRESETS[material].friction, 0, 1),
    restitution: clamp(source.restitution ?? PHYSICS_MATERIAL_PRESETS[material].restitution, 0, 1),
    linearVelocity: sanitizeVector(source.linearVelocity ?? [0, 0, 0], -10000, 10000, "physics.linearVelocity"),
    angularVelocity: sanitizeVector(source.angularVelocity ?? [0, 0, 0], -10000, 10000, "physics.angularVelocity"),
    ...(source.linearDamping !== undefined ? { linearDamping: clamp(source.linearDamping, 0, 100) } : {}),
    ...(source.angularDamping !== undefined ? { angularDamping: clamp(source.angularDamping, 0, 100) } : {}),
    ...(source.gravityScale !== undefined ? { gravityScale: source.gravityScale } : {}),
    collider,
  };
}

function isMotionBehavior(behavior: AgentWorldBehavior): boolean {
  return ["spin", "bob", "orbit", "pulse", "look-at", "follow-spline", "keyframes", "flight"].includes(behavior.type);
}

type PreparedAgentPhysicsBody = {
  definition: PhysicsBodyDefinition;
  stats: NonNullable<RuntimeEntity["colliderStats"]>;
};

const MAX_CONVEX_HULL_VERTICES = 8_192;
const MAX_MODEL_COLLIDER_VERTICES = 100_000;
const MAX_MODEL_COLLIDER_TRIANGLES = 100_000;

function createPhysicsBody(
  definition: ResolvedEntity,
  collisionMesh: AgentWorldModelCollisionMesh | null,
): PreparedAgentPhysicsBody | null {
  const physics = definition.physics!;
  const shapes: PhysicsShapeDefinition[] = [];
  const scale = definition.transform.scale.map((value) => Math.abs(value)) as AgentWorldVector3;
  const geometry = definition.geometry;
  if (physics.collider !== "auto") {
    if (!collisionMesh) return null;
    if (collisionMesh.vertexCount > MAX_MODEL_COLLIDER_VERTICES || collisionMesh.triangleCount > MAX_MODEL_COLLIDER_TRIANGLES) {
      throw new Error(
        `Model colliders support at most ${MAX_MODEL_COLLIDER_VERTICES} vertices and ` +
        `${MAX_MODEL_COLLIDER_TRIANGLES} triangles; this asset has ${collisionMesh.vertexCount} vertices and ` +
        `${collisionMesh.triangleCount} triangles`,
      );
    }
    if (physics.collider === "convex-hull" && collisionMesh.vertexCount > MAX_CONVEX_HULL_VERTICES) {
      throw new Error(`Convex hull colliders support at most ${MAX_CONVEX_HULL_VERTICES} vertices; use a static trimesh for this model`);
    }
    const authoredScale = definition.transform.scale;
    const vertices = [...collisionMesh.vertices];
    for (let index = 0; index < vertices.length; index += 3) {
      vertices[index] *= authoredScale[0];
      vertices[index + 1] *= authoredScale[1];
      vertices[index + 2] *= authoredScale[2];
    }
    if (physics.collider === "convex-hull") {
      shapes.push({ kind: "convex", vertices });
    } else {
      shapes.push({ kind: "trimesh", vertices, indices: [...collisionMesh.indices] });
    }
  } else if (definition.type === "sphere" || definition.type === "icosahedron") {
    shapes.push({ kind: "sphere", radius: Math.max(0.001, geometry.radius * Math.max(...scale)) });
  } else if (definition.type === "cylinder" && definition.tags.includes(BALLZ18_CHARACTER_TAG)) {
    const radius = Math.max(0.001, Math.min(geometry.radius * Math.max(scale[0], scale[2]), geometry.height * scale[1] / 2));
    shapes.push({ kind: "capsule", radius, halfHeight: Math.max(0, geometry.height * scale[1] / 2 - radius) });
  } else if (definition.type === "cylinder" || definition.type === "cone") {
    const radius = Math.max(0.001, geometry.radius * Math.max(scale[0], scale[2]));
    shapes.push({
      kind: "cylinder",
      radiusTop: definition.type === "cone" ? 0 : radius,
      radiusBottom: radius,
      height: Math.max(0.001, geometry.height * scale[1]),
      segments: Math.max(6, geometry.radialSegments),
    });
  } else if (definition.type === "plane") {
    shapes.push({ kind: "plane" });
  } else {
    const torusDiameter = (geometry.radius + geometry.tube) * 2;
    const dimensions = definition.type === "torus"
      ? [torusDiameter, geometry.tube * 2, torusDiameter] as AgentWorldVector3
      : [geometry.width, geometry.height, geometry.depth] as AgentWorldVector3;
    shapes.push({
      kind: "box",
      ...(physics.boxEdgeRadius && { edgeRadius: physics.boxEdgeRadius * Math.min(...scale) }),
      halfExtents: {
        x: Math.max(0.001, dimensions[0] * scale[0] / 2),
        y: Math.max(0.001, dimensions[1] * scale[1] / 2),
        z: Math.max(0.001, dimensions[2] * scale[2] / 2),
      },
    });
  }
  return {
    definition: {
      mode: physics.mode,
      mass: physics.mass,
      ...(physics.principalInertia && { principalInertia: vectorFromTuple(physics.principalInertia) }),
      bounceThreshold: definition.tags.includes(BALLZ18_CONTACT) ? BALLZ18_BOUNCE_THRESHOLD : undefined,
      newtonRotationLimit: newtonRotationLimit(definition.tags),
      scene3dLanding: definition.tags.includes(SCENE3D_LANDING_TAG),
      newtonCanContactScale: definition.type === "cylinder" && definition.tags.includes(ARDUINO_CAN_SUPPORT_TAG)
        ? geometry.radius / .2 : undefined,
      material: physicsMaterialDefinition(physics),
      linearDamping: physics.mode === "dynamic" ? physics.linearDamping ?? 0.08 : 0,
      angularDamping: physics.mode === "dynamic" ? physics.angularDamping ?? 0.08 : 0,
      gravityScale: physics.gravityScale,
      allowSleep: physics.mode !== "trigger",
      transform: transformFromDefinition(definition.transform),
      shapes,
      linearVelocity: vectorFromTuple(physics.linearVelocity),
      angularVelocity: vectorFromTuple(physics.angularVelocity),
    },
    stats: {
      effective: physics.collider,
      shapeCount: shapes.length,
      vertexCount: physics.collider === "auto" ? 0 : collisionMesh?.vertexCount ?? 0,
      triangleCount: physics.collider === "trimesh" ? collisionMesh?.triangleCount ?? 0 : 0,
    },
  };
}

/**
 * The static heightfield collider for a terrain entity.
 *
 * Heights come off the mesh object rather than being resampled, so the collider is provably
 * the surface that was drawn. Terrain is always static and always uses the `ground` friction
 * preset — a rolling ball should slow on soil, not skate.
 */
function createTerrainBody(definition: ResolvedEntity, object?: Object3D): PreparedAgentPhysicsBody | null {
  const terrain = definition.terrain;
  if (!terrain) return null;
  const cached = object?.userData.graphysxTerrainHeights;
  const heights = cached instanceof Float32Array ? cached : sampleTerrainHeights(terrain);
  return {
    definition: {
      mode: "static",
      transform: transformFromDefinition(definition.transform),
      shapes: [createTerrainHeightfield(terrain, heights)],
      material: {
        id: "ground",
        ...PHYSICS_MATERIAL_PRESETS.ground,
      },
    },
    stats: {
      effective: "heightfield",
      shapeCount: 1,
      vertexCount: heights.length,
      triangleCount: terrain.segments * terrain.segments * 2,
    },
  };
}

/**
 * Terrain as an agent sees it: the configuration, plus the derived facts that answer
 * "where is the ground here?" without needing to raycast — the achieved height range and
 * the collider's vertex count, so the cost is visible too.
 */
/**
 * Flock state is configuration plus a live reading. Reporting only the configuration would
 * make a frozen flock indistinguishable from a flying one in `state()`, which is the same
 * mistake the old terrain entity made about its missing collider.
 */
function flockStateOf(runtime: RuntimeEntity): NonNullable<AgentWorldEntityState["flock"]> {
  const system = findFlockSystem(runtime.object);
  return {
    ...deepClone(runtime.definition.flock!),
    memberCount: system?.memberCount ?? 0,
    leadPosition: system?.leadPosition ?? [0, 0, 0],
    averageSpeed: system?.averageSpeed ?? 0
  };
}

/**
 * Crowd state is configuration plus a live reading, for the reason flock state is. The extra
 * field over flock is `pursuerCount`: rules convert roles at runtime through
 * `AgentWorldCrowdSystem.setRole`, so the configured `pursuers` is only where the crowd
 * started and the live count is what it has become. Reporting only the config would make an
 * entire crowd converted by a rule look untouched.
 */
function crowdStateOf(runtime: RuntimeEntity): NonNullable<AgentWorldEntityState["crowd"]> {
  const system = findCrowdSystem(runtime.object);
  return {
    ...deepClone(runtime.definition.crowd!),
    memberCount: system?.memberCount ?? 0,
    pursuerCount: system?.pursuerCount ?? 0,
    leadPosition: system?.leadPosition ?? [0, 0, 0],
    averageSpeed: system?.averageSpeed ?? 0
  };
}

function terrainStateOf(runtime: RuntimeEntity): NonNullable<AgentWorldEntityState["terrain"]> {
  const terrain = runtime.definition.terrain!;
  const cached = runtime.object.userData.graphysxTerrainHeights;
  const heights = cached instanceof Float32Array ? cached : sampleTerrainHeights(terrain);
  let minimumHeight = Infinity;
  let maximumHeight = -Infinity;
  for (const height of heights) {
    if (height < minimumHeight) minimumHeight = height;
    if (height > maximumHeight) maximumHeight = height;
  }
  return {
    ...deepClone(terrain),
    minimumHeight: Number(minimumHeight.toFixed(3)),
    maximumHeight: Number(maximumHeight.toFixed(3)),
    colliderVertices: heights.length
  };
}

/** Re-displace a terrain mesh in place after its configuration was patched. */
function rebuildTerrainMesh(runtime: RuntimeEntity): void {
  const terrain = runtime.definition.terrain;
  if (!terrain || !(runtime.object instanceof Mesh)) return;
  const heights = sampleTerrainHeights(terrain);
  runtime.object.geometry.dispose();
  runtime.object.geometry = createTerrainGeometry(terrain, heights);
  runtime.object.userData.graphysxTerrainHeights = heights;
}

function validateWorldDefinition(definition: AgentWorldDefinition): void {
  assertWorldDefinition(definition);
}

function resolveJoint(source: AgentWorldJointDefinition, entities: Map<string, RuntimeEntity>): ResolvedAgentWorldJoint {
  if (!source?.id?.trim()) throw new Error("Joint id is required");
  const id = source.id.trim();
  validateStableId(id, "joint id");
  if (!(["fixed", "revolute", "rope", "prismatic"] as const).includes(source.type)) throw new Error(`Unsupported joint type: ${String(source.type)}`);
  validateStableId(source.bodyA, "joint bodyA");
  validateStableId(source.bodyB, "joint bodyB");
  if (source.bodyA === source.bodyB) throw new Error(`Joint ${id} requires two different bodies`);
  const first = entities.get(source.bodyA);
  const second = entities.get(source.bodyB);
  if (!first || !second) throw new Error(`Joint ${id} references unknown bodies: ${source.bodyA}, ${source.bodyB}`);
  const firstPhysics = first.definition.physics;
  const secondPhysics = second.definition.physics;
  if (!firstPhysics || !secondPhysics) throw new Error(`Joint ${id} requires two physics entities`);
  if (firstPhysics.mode === "trigger" || secondPhysics.mode === "trigger") throw new Error(`Joint ${id} cannot connect trigger bodies`);
  if (firstPhysics.mode !== "dynamic" && secondPhysics.mode !== "dynamic") throw new Error(`Joint ${id} requires at least one dynamic body`);

  const anchorA = sanitizeVector(source.anchorA ?? [0, 0, 0], -10000, 10000, `joint ${id} anchorA`);
  const anchorB = sanitizeVector(source.anchorB ?? [0, 0, 0], -10000, 10000, `joint ${id} anchorB`);
  const frameRotationDegreesA = sanitizeVector(source.frameRotationDegreesA ?? [0, 0, 0], -360000, 360000, `joint ${id} frameRotationDegreesA`);
  const frameRotationDegreesB = sanitizeVector(source.frameRotationDegreesB ?? [0, 0, 0], -360000, 360000, `joint ${id} frameRotationDegreesB`);
  const rawAxis = sanitizeVector(source.axis ?? [0, 1, 0], -1, 1, `joint ${id} axis`);
  const axisLength = Math.hypot(...rawAxis);
  const usesAxis = source.type === "revolute" || source.type === "prismatic";
  if (usesAxis && axisLength === 0) throw new Error(`Joint ${id} axis cannot be zero`);
  const axis = axisLength > 0
    ? rawAxis.map((value) => value / axisLength) as AgentWorldVector3
    : [0, 1, 0] as AgentWorldVector3;
  const length = source.type === "rope"
    ? clampPositive(source.length, 0.001, 10000, `joint ${id} length`)
    : 0;
  if (source.type !== "rope" && source.length !== undefined) throw new Error(`Only rope joints accept length: ${id}`);
  if (!usesAxis && source.axis !== undefined) throw new Error(`Only revolute and prismatic joints accept axis: ${id}`);
  if (source.type !== "fixed" && (source.frameRotationDegreesA !== undefined || source.frameRotationDegreesB !== undefined)) {
    throw new Error(`Only fixed joints accept frame rotations: ${id}`);
  }
  return {
    id,
    type: source.type,
    bodyA: source.bodyA,
    bodyB: source.bodyB,
    anchorA,
    anchorB,
    axis,
    frameRotationDegreesA,
    frameRotationDegreesB,
    length,
  };
}

function clampPositive(value: number | undefined, minimum: number, maximum: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label} is required and must be finite`);
  if ((value as number) < minimum || (value as number) > maximum) throw new Error(`${label} must be between ${minimum} and ${maximum}`);
  return value as number;
}

function physicsJointDefinition(source: ResolvedAgentWorldJoint): PhysicsJointDefinition {
  const anchorOnFirst = vectorFromTuple(source.anchorA);
  const anchorOnSecond = vectorFromTuple(source.anchorB);
  if (source.type === "rope") return { kind: "rope", anchorOnFirst, anchorOnSecond, length: source.length };
  if (source.type === "revolute" || source.type === "prismatic") {
    return { kind: source.type, anchorOnFirst, anchorOnSecond, axis: vectorFromTuple(source.axis) };
  }
  const quaternion = (rotationDegrees: AgentWorldVector3) => {
    const radians = rotationDegrees.map((value) => value * Math.PI / 180) as AgentWorldVector3;
    return new Quaternion().setFromEuler(new Euler(...radians));
  };
  return {
    kind: "fixed",
    anchorOnFirst,
    anchorOnSecond,
    frameOnFirst: quaternion(source.frameRotationDegreesA),
    frameOnSecond: quaternion(source.frameRotationDegreesB),
  };
}

function resolveActor(actor?: AgentWorldActor): Required<AgentWorldActor> {
  if (!actor?.id?.trim()) throw new Error("A collaborative change set requires an actor id");
  const id = actor.id.trim();
  validateStableId(id, "actor id");
  const label = actor.label?.trim() || id;
  if (label.length > 80) throw new Error("Actor label must be 80 characters or fewer");
  const kind = actor.kind ?? "agent";
  if (!(["agent", "human", "system"] as const).includes(kind)) throw new Error(`Unsupported actor kind: ${String(kind)}`);
  return { id, label, kind };
}

function validateStableId(id: string, label: string): void {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(id)) throw new Error(`Invalid ${label}: ${id}`);
}

function assertModulateTargets(entity: AgentWorldEntityDefinition | ResolvedEntity): void {
  const error = findModulateTargetError(entity);
  if (error) throw new Error(error);
}

function validateBehavior(behavior: AgentWorldBehavior, entities: Map<string, RuntimeEntity>, allowUnresolvedLookAt = false): void {
  if (!behavior || !["spin", "bob", "orbit", "pulse", "modulate", "look-at", "follow-spline", "keyframes", "flight"].includes(behavior.type)) throw new Error(`Unsupported behavior: ${String(behavior?.type)}`);
  if (behavior.type === "modulate") validateModulateBehavior(behavior);
  if (behavior.type === "flight" || behavior.type === "keyframes") validateMotionBehavior(behavior);
  if (behavior.type === "look-at" && !allowUnresolvedLookAt && !entities.has(behavior.targetId)) throw new Error(`Unknown look-at target: ${behavior.targetId}`);
  if (behavior.type === "follow-spline") {
    validateStableId(behavior.splineId, "spline id");
    if (behavior.lookAheadNodes !== undefined
      && (!Number.isFinite(behavior.lookAheadNodes) || behavior.lookAheadNodes < 0.0001 || behavior.lookAheadNodes > 1)) {
      throw new Error("follow-spline lookAheadNodes must be within 0.0001 to 1");
    }
    const spline = entities.get(behavior.splineId);
    if (!allowUnresolvedLookAt && !spline) throw new Error(`Unknown spline: ${behavior.splineId}`);
    if (spline && spline.definition.type !== "spline") throw new Error(`follow-spline target is not a spline: ${behavior.splineId}`);
  }
}

function validateInteraction(interaction: AgentWorldInteraction, entities: Map<string, RuntimeEntity>, allowUnresolvedTargets = false): void {
  if (!interaction || !["toggle-visibility", "apply-impulse", "play-sound"].includes(interaction.type)) throw new Error(`Unsupported interaction: ${String(interaction?.type)}`);
  // `play-sound` is the one type that may name no targets — it then sounds at its own
  // entity. The requirement stays exactly as strict for the other two, which have nothing
  // to act on without a target.
  const targetIds = interaction.targetIds ?? [];
  if (interaction.type === "play-sound") {
    if (!Array.isArray(targetIds)) throw new Error("interaction.targetIds must be an array of entity ids");
  } else if (!Array.isArray(targetIds) || targetIds.length === 0) {
    throw new Error(`${interaction.type} requires at least one target id`);
  }
  if (targetIds.length > 32) throw new Error("An interaction can target at most 32 entities");
  for (const targetId of targetIds) {
    if (typeof targetId !== "string") throw new Error("Interaction target ids must be strings");
    validateStableId(targetId, "interaction target id");
    if (!allowUnresolvedTargets && !entities.has(targetId)) throw new Error(`Unknown interaction target: ${targetId}`);
    if (!allowUnresolvedTargets && interaction.type === "apply-impulse" && entities.get(targetId)?.definition.physics?.mode !== "dynamic") throw new Error(`apply-impulse target must be dynamic: ${targetId}`);
  }
  if (interaction.type === "apply-impulse") {
    sanitizeVector(interaction.impulse, -100000, 100000, "interaction.impulse");
    if (interaction.relativePoint) sanitizeVector(interaction.relativePoint, -10000, 10000, "interaction.relativePoint");
  }
  if (interaction.type === "play-sound") {
    // The source is NOT resolved against the registry here, deliberately: a document may
    // reference an imported sound before `media.refresh()` has run, exactly as a model's
    // asset id resolves when the loader runs rather than at spawn.
    if (typeof interaction.sound !== "string" || !interaction.sound.trim()) {
      throw new Error("play-sound requires interaction.sound (a sound id or URL)");
    }
    if (interaction.volume !== undefined && (!Number.isFinite(interaction.volume) || interaction.volume < 0 || interaction.volume > 1)) {
      throw new Error("interaction.volume must be between 0 and 1");
    }
    if (
      interaction.refDistance !== undefined
      && (!Number.isFinite(interaction.refDistance) || interaction.refDistance <= 0 || interaction.refDistance > 1000)
    ) {
      throw new Error("interaction.refDistance must be between 0 and 1000 world units");
    }
  }
  if ((interaction.label?.trim().length ?? 0) > 80) throw new Error("Interaction label must be 80 characters or fewer");
}

function isEntityType(value: unknown): value is AgentWorldEntityType {
  return WORLD_ENTITY_TYPES.includes(String(value));
}

const SURFACE_ENTITY_TYPES = new Set<AgentWorldEntityType>(["box", "sphere", "plane", "cylinder", "cone", "torus", "icosahedron"]);

/**
 * Validate and default an entity's generative surface. Null unless declared; only the primitive
 * mesh types can carry one (a light or a flock has no single face to paint). Every numeric lever
 * is clamped so a scene document can never ask the runtime for an unbounded canvas.
 */
function resolveAgentWorldSurface(source: AgentWorldSurface | null | undefined, type: AgentWorldEntityType): ResolvedAgentWorldSurface | null {
  if (source === null || source === undefined) return null;
  if (!SURFACE_ENTITY_TYPES.has(type)) throw new Error(`Only primitive mesh entities accept a surface (got ${type})`);
  if (!isSurfaceSketchId(source.sketch)) throw new Error(`Unknown surface sketch: ${String(source.sketch)}`);
  const tint = source.tint ?? "#ffffff";
  if (!/^#[0-9a-fA-F]{6}$/.test(tint)) throw new Error(`surface.tint must be #rrggbb: ${tint}`);
  return {
    sketch: source.sketch,
    resolution: Math.round(clamp(source.resolution ?? 256, 64, 1024)),
    fps: Math.round(clamp(source.fps ?? 30, 1, 60)),
    emissive: source.emissive ?? true,
    tint,
  };
}

/** Normalise any finite heading into [0, 360). */
function normalizeHeadingDegrees(value: number): number {
  const wrapped = value % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/**
 * Validate and default a steering block. Merged over `current` so a patch (or `api.steer`)
 * can set one input without resetting the rest. Every lever is clamped: a scene document or
 * an agent can never ask for an unbounded force or a NaN heading.
 */
function resolveAgentWorldSteering(source: AgentWorldSteering, current?: ResolvedAgentWorldSteering): ResolvedAgentWorldSteering {
  const heading = source.headingDegrees ?? current?.headingDegrees ?? 0;
  if (!Number.isFinite(heading)) throw new Error("steering.headingDegrees must be a finite number");
  const arrowId = source.arrowId !== undefined ? (source.arrowId?.trim() || null) : current?.arrowId ?? null;
  const vehicle = source.vehicle !== undefined ? source.vehicle : current?.vehicle ?? null;
  const driveMode = source.driveMode ?? current?.driveMode ?? "force";
  if (driveMode !== "force" && driveMode !== "torque") throw new Error("Unsupported steering.driveMode");
  const waypointSource = source.waypoints !== undefined ? source.waypoints : current?.waypoints ?? null;
  const waypoints = waypointSource ? { pathId: waypointSource.pathId, ...(waypointSource.markerId?{markerId:waypointSource.markerId}:{}), ...(waypointSource.cruiseSpeed!==undefined?{cruiseSpeed:waypointSource.cruiseSpeed}:{}), index: waypointSource.index ?? 0, reachRadius: waypointSource.reachRadius ?? 1, cooldownSeconds: waypointSource.cooldownSeconds ?? 0 } : null;
  const wander = source.wander !== undefined ? source.wander : current?.wander ?? null;
  if (wander !== null) {
    validateWanderDefinition(wander);
    if (driveMode === "torque" || waypoints || vehicle) throw new Error("steering.wander requires force steering without waypoints or a vehicle");
  }
  if (vehicle) validateVehicleDefinition(vehicle);
  if (vehicle && (driveMode === "torque" || waypoints)) throw new Error("Vehicle steering cannot combine torque or waypoint drive");
  return {
    driveMode,
    angularSpeedCap: clamp(source.angularSpeedCap ?? current?.angularSpeedCap ?? 25, 0.01, 10000),
    waypoints: waypoints ? deepClone(waypoints) : null,
    wander: wander ? deepClone(wander) : null,
    vehicle: vehicle ? deepClone(vehicle) : null,
    brake: current?.brake ?? 0,
    headingDegrees: normalizeHeadingDegrees(heading),
    thrust: clamp(source.thrust ?? current?.thrust ?? 0, -1, 1),
    turn: clamp(source.turn ?? current?.turn ?? 0, -1, 1),
    force: clamp(source.force ?? current?.force ?? 30, 0, 100000),
    speedCap: clamp(source.speedCap ?? current?.speedCap ?? 7, 0.1, 10000),
    turnRateDegrees: clamp(source.turnRateDegrees ?? current?.turnRateDegrees ?? 220, 1, 3600),
    kickImpulse: clamp(source.kickImpulse ?? current?.kickImpulse ?? 6, 0, 100000),
    jumpImpulse: clamp(source.jumpImpulse ?? current?.jumpImpulse ?? 8, 0, 100000),
    arrowId,
    arrowLift: clamp(source.arrowLift ?? current?.arrowLift ?? 0, -1000, 1000),
  };
}

/**
 * The steering that enters a document: pose and tuning, never the live inputs. A saved
 * scene reloading with a phantom thrust key held down would be the write-only-state defect
 * inverted — state that reads back *more* than was meant to persist.
 */
function serializeSteering(steering: ResolvedAgentWorldSteering): AgentWorldSteering {
  return {
    ...(steering.driveMode === "torque" ? { driveMode: steering.driveMode } : {}),
    ...(steering.driveMode === "torque" || steering.angularSpeedCap !== 25 ? { angularSpeedCap: steering.angularSpeedCap } : {}),
    ...(steering.waypoints ? { waypoints: deepClone(steering.waypoints) } : {}),
    ...(steering.wander ? { wander: deepClone(steering.wander) } : {}),
    ...(steering.vehicle ? { vehicle: deepClone(steering.vehicle) } : {}),
    headingDegrees: Number(steering.headingDegrees.toFixed(2)),
    force: steering.force,
    speedCap: steering.speedCap,
    turnRateDegrees: steering.turnRateDegrees,
    kickImpulse: steering.kickImpulse,
    jumpImpulse: steering.jumpImpulse,
    ...(steering.arrowId ? { arrowId: steering.arrowId } : {}),
    ...(steering.arrowLift !== 0 ? { arrowLift: steering.arrowLift } : {}),
  };
}

function serializeEntity(definition: ResolvedEntity): AgentWorldEntityDefinition {
  return {
    ...(definition.billboardCycle ? { billboardCycle: definition.billboardCycle } : {}),
    ...(definition.appearance ? { appearance: deepClone(definition.appearance) } : {}),
    // Carried explicitly: a formula field that does not serialise would round-trip into an
    // empty plot, which is the failure the write-only-state sweep exists to catch.
    ...(definition.formula ? { formula: deepClone(definition.formula) } : {}),
    // Same reason: a dna-tree without its genome would round-trip into the default grove.
    ...(definition.dna ? { dna: deepClone(definition.dna) } : {}),
    ...(definition.surface ? { surface: deepClone(definition.surface) } : {}),
    ...(definition.steering ? { steering: serializeSteering(definition.steering) } : {}),
    id: definition.id,
    label: definition.label,
    type: definition.type,
    ...(definition.parentId ? { parentId: definition.parentId } : {}),
    transform: deepClone(definition.transform),
    material: deepClone(definition.material),
    ...(Object.keys(definition.modelMaterialOverrides).length > 0
      ? { modelMaterialOverrides: deepClone(definition.modelMaterialOverrides) }
      : {}),
    geometry: deepClone(definition.geometry),
    ...(definition.mesh ? { mesh: deepClone(definition.mesh) } : {}),
    ...(definition.path ? { path: deepClone(definition.path) } : {}),
    ...(definition.asset ? {
      asset: {
        ...(definition.asset.id ? { id: definition.asset.id } : {}),
        url: definition.asset.url,
        format: definition.asset.format,
        fitSize: definition.asset.fitSize,
        ...(definition.asset.alphaTest ? { alphaTest: definition.asset.alphaTest } : {}),
        ...(definition.asset.colorKey ? { colorKey: definition.asset.colorKey, colorKeyTolerance: definition.asset.colorKeyTolerance } : {}),
        ...resolveModelPresentation(definition.asset),
      }
    } : {}),
    ...(definition.agent ? { agent: deepClone(definition.agent) } : {}),
    ...(definition.emitter ? { emitter: deepClone(definition.emitter) } : {}),
    ...(definition.sound ? { sound: deepClone(definition.sound) } : {}),
    // Inline heights round-trip as-is; a registry-backed terrain exports only the id, so a
    // scene file stays small and keeps naming its provenance rather than inlining a copy.
    ...(definition.terrain ? { terrain: deepClone(definition.terrain) } : {}),
    ...(definition.water ? { water: deepClone(definition.water) } : {}),
    ...(definition.flock ? { flock: deepClone(definition.flock) } : {}),
    ...(definition.crowd ? { crowd: deepClone(definition.crowd) } : {}),
    ...(definition.forceField ? { forceField: deepClone(definition.forceField) } : {}),
    ...(definition.physics ? { physics: serializePhysics(definition.physics) } : {}),
    intensity: definition.intensity,
    distance: definition.distance,
    ...(definition.type === "point-light" && definition.decay !== 2 ? { decay: definition.decay } : {}),
    // Only emitted when false, so ordinary authored documents stay unchanged.
    ...(definition.marker === false ? { marker: false } : {}),
    visible: definition.visible,
    castShadow: definition.castShadow,
    receiveShadow: definition.receiveShadow,
    // Only emitted when true, so ordinary authored documents stay unchanged.
    ...(definition.ephemeral ? { ephemeral: true } : {}),
    tags: [...definition.tags],
    behaviors: deepClone(definition.behaviors),
    interactions: deepClone(definition.interactions)
  };
}

function serializePhysics(physics: ResolvedAgentWorldPhysics): AgentWorldPhysics {
  const { collider, ...fields } = deepClone(physics);
  return collider === "auto" ? fields : { ...fields, collider };
}

function serializeJoint(joint: ResolvedAgentWorldJoint): AgentWorldJointDefinition {
  const base = {
    id: joint.id,
    type: joint.type,
    bodyA: joint.bodyA,
    bodyB: joint.bodyB,
    anchorA: [...joint.anchorA] as AgentWorldVector3,
    anchorB: [...joint.anchorB] as AgentWorldVector3,
  };
  if (joint.type === "rope") return { ...base, type: "rope", length: joint.length };
  if (joint.type === "revolute" || joint.type === "prismatic") return { ...base, axis: [...joint.axis] as AgentWorldVector3 };
  return {
    ...base,
    type: "fixed",
    frameRotationDegreesA: [...joint.frameRotationDegreesA] as AgentWorldVector3,
    frameRotationDegreesB: [...joint.frameRotationDegreesB] as AgentWorldVector3,
  };
}

function roundVector(vector: Vector3): AgentWorldVector3 {
  return [Number(vector.x.toFixed(3)), Number(vector.y.toFixed(3)), Number(vector.z.toFixed(3))];
}

function roundPhysicsVector(vector: PhysicsVector3): AgentWorldVector3 {
  return [Number(vector.x.toFixed(3)), Number(vector.y.toFixed(3)), Number(vector.z.toFixed(3))];
}

function physicsAabbsOverlap(a: PhysicsAabb, b: PhysicsAabb): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x
    && a.min.y <= b.max.y && a.max.y >= b.min.y
    && a.min.z <= b.max.z && a.max.z >= b.min.z;
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].slice(0, 32);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, Number.isFinite(value) ? value : minimum));
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function findParticleSystem(object: Object3D): AgentWorldParticleSystem | null {
  const system = object.userData.graphysxParticleSystem;
  return system instanceof AgentWorldParticleSystem ? system : null;
}

function disposeObjectTree(root: Object3D): void {
  root.userData.graphysxDisposed = true;
  const disposedTextures = new Set<Texture>();
  const disposedMaterials = new Set<Material>();
  const disposeMaterial = (material: Material): void => {
    if (disposedMaterials.has(material)) return;
    // Invalidates a pending applyAgentTexture completion before releasing the material.
    material.userData.graphysxTextureToken = {};
    material.userData.graphysxNormalTextureToken = {};
    material.userData.graphysxSpecularTextureToken = {};
    if (material.userData.graphysxAgentTexture instanceof Texture) {
      const texture = material.userData.graphysxAgentTexture as Texture;
      if (!disposedTextures.has(texture)) {
        texture.dispose();
        disposedTextures.add(texture);
      }
    }
    if (material.userData.graphysxAgentNormalTexture instanceof Texture) {
      const texture = material.userData.graphysxAgentNormalTexture as Texture;
      if (!disposedTextures.has(texture)) {
        texture.dispose();
        disposedTextures.add(texture);
      }
    }
    if (material.userData.graphysxAgentSpecularTexture instanceof Texture) {
      const texture = material.userData.graphysxAgentSpecularTexture as Texture;
      if (!disposedTextures.has(texture)) {
        texture.dispose();
        disposedTextures.add(texture);
      }
    }
    const map = "map" in material && material.map instanceof Texture ? material.map : null;
    // Native PBR models can own roughness, metalness, emissive, AO and baked light maps.
    for (const value of Object.values(material)) {
      if (value instanceof Texture && !disposedTextures.has(value)) {
        value.dispose(); disposedTextures.add(value);
        if (typeof ImageBitmap !== "undefined" && value.image instanceof ImageBitmap) value.image.close();
      }
    }
    if (map && !disposedTextures.has(map)) {
      map.dispose();
      disposedTextures.add(map);
    }
    const normalMap = "normalMap" in material && material.normalMap instanceof Texture ? material.normalMap : null;
    if (normalMap && !disposedTextures.has(normalMap)) {
      normalMap.dispose();
      disposedTextures.add(normalMap);
    }
    material.dispose();
    disposedMaterials.add(material);
  };
  // An overridden slot keeps its immutable source material detached from mesh.material.
  // Include it in whole-entity teardown, while the Sets protect shared source maps/materials.
  root.traverse(child => {
    // A whole-world replacement also owns pending loads on descendant entity roots.
    // Mark those roots before clearing the tree so late decodes cannot attach there.
    child.userData.graphysxDisposed = true;
    disposeModelAnimations(child);
    sourceAgentWorldModelMaterials(child).forEach(disposeMaterial);
  });
  root.traverse((child) => {
    if (child instanceof PointLight) child.shadow.dispose();
    if (child instanceof Mesh && child.customDistanceMaterial?.userData.graphysxRoom2ShadowDepth) child.customDistanceMaterial.dispose();
    if (child instanceof ArchiveBillboardCycle) {
      child.dispose();
      return;
    }
    const face = findVoxelFace(child);
    if (face) {
      face.dispose();
      return;
    }
    const particles = findParticleSystem(child);
    if (particles) {
      particles.dispose();
      return;
    }
    const water = findWaterSurface(child);
    if (water) {
      water.dispose();
      return;
    }
    const flock = findFlockSystem(child);
    if (flock) {
      flock.dispose();
      return;
    }
    const crowd = findCrowdSystem(child);
    if (crowd) {
      crowd.dispose();
      return;
    }
    const dna = findDnaSystem(child);
    if (dna) {
      dna.dispose();
      return;
    }
    const field = findForceFieldVisual(child);
    if (field) {
      field.dispose();
      return;
    }
    if (!(child instanceof Mesh) && !(child instanceof Line)) return;
    const ownedMesh = child as Mesh & { isInstancedMesh?: boolean; dispose?: () => void; skeleton?: { dispose(): void } };
    if (ownedMesh.isInstancedMesh) ownedMesh.dispose?.();
    ownedMesh.skeleton?.dispose();
    child.geometry?.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach(disposeMaterial);
  });
}
