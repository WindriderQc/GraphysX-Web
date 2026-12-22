// Applying commands to a scene *document* — no runtime, no Three.js, no physics engine.
//
// The browser runtime is deliberately more capable than this module. This boundary accepts
// only the document-authoring subset whose validation and merge semantics can be proven here.
// An untrusted live member must never be able to commit JSON that every browser subsequently
// refuses to load; declining an unproven command is safer than persisting it.

import { resolveAgentAppearance } from "./agent-appearance.mjs";
import { resolveModelPresentation } from "./model-presentation.mjs";
import { materializeMeshCommand } from "./mesh-authoring.mjs";
import { entitySubtreeIds } from "./entity-subtree.mjs";
import { MOTION_FIELDS, validateMotionBehavior } from "./motion-behaviors.mjs";
import { ENERGY_FIELDS, PLAYGROUND_SHADER_FIELDS, MODULATE_FIELDS, VISUAL_LIMITS, findModulateTargetError, modulateTargetError, validateEnergyShader, validatePlaygroundShader, validateModulateBehavior } from "./visual-effects.mjs";
import { assertInlineMesh, assertInlinePixels, assertMeshSceneBudget, assertMeshTextureCoordinates, MESH_FIELDS, MESH_GROUP_FIELDS, MESH_LIMITS, PIXEL_FIELDS, PIXEL_LIMITS } from "./inline-mesh.mjs";
import {
  assertAuthoredSceneCommandNamespaces,
  assertAuthoredWorldEntityNamespaces,
} from "./host-entity-id-policy.mjs";
import { WORLD_SCHEMA, WORLD_ENTITY_TYPES, assertBillboardCycle, assertWorldDefinition, assertRulesDefinition } from "./scene-document.mjs";
import nativeParticles from "./native-particles-v2.json" with { type: "json" };
import ballzPickup from "./ballz2015-pickup.json" with { type: "json" };

export const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/;
const MAX_AUTHORED_ENTITIES = 1_024;
const MAX_DEFINITION_BYTES = 8 * 1024 * 1024;

const ENTITY_TYPES = new Set(WORLD_ENTITY_TYPES);
const PRIMITIVE_TYPES = new Set(["box", "sphere", "icosahedron", "cylinder", "cone", "torus", "plane"]);
const PHYSICS_FORBIDDEN_TYPES = new Set([
  "group", "spline", "emitter", "sound", "terrain", "water", "flock", "crowd", "force-field",
  "formula-field", "dna-tree", "ambient-light", "directional-light", "point-light",
]);
const MOTION_BEHAVIORS = new Set(["spin", "bob", "orbit", "pulse", "look-at", "follow-spline", "keyframes", "flight"]);

/**
 * The field names each block accepts. One table, read by the validators below and by
 * `world-vocabulary.mjs`, so the vocabulary a model composes against is the vocabulary this
 * boundary enforces rather than a description of it that can drift.
 */
export const FIELDS = Object.freeze({
  entity: Object.freeze([
    "appearance", "billboardCycle",
    "id", "label", "type", "parentId", "transform", "material", "modelMaterialOverrides", "geometry",
    "path", "mesh", "asset", "emitter", "sound", "terrain", "water", "flock", "crowd", "formula", "surface",
    "steering", "dna", "forceField", "agent", "physics", "intensity", "distance", "decay", "marker", "visible",
    "castShadow", "receiveShadow", "ephemeral", "tags", "behaviors", "interactions",
  ]),
  patch: Object.freeze([
    "path", "mesh", "meshBuild", "meshEdits", "pixelEdits",
    "appearance",
    "label", "parentId", "transform", "material", "modelMaterialOverrides", "surface", "steering", "visible",
    "castShadow", "receiveShadow", "ephemeral", "tags", "intensity", "distance", "decay", "marker", "physics", "agent",
    "emitter", "sound", "terrain", "water", "flock", "crowd", "formula", "dna", "forceField", "interactions",
  ]),
  environment: Object.freeze([
    "background", "sky", "envelope", "post", "lighting", "dayNight", "overlay", "ground", "physics",
  ]),
  transform: Object.freeze(["position", "rotationDegrees", "scale"]),
  texture: Object.freeze(["id", "pixels", "repeat", "offset", "rotationDegrees"]),
  mesh: MESH_FIELDS,
  meshGroup: MESH_GROUP_FIELDS,
  pixels: PIXEL_FIELDS,
  material: Object.freeze([
    "color", "emissive", "emissiveIntensity", "roughness", "metalness", "opacity", "wireframe", "texture",
    "normalTexture", "normalScale", "shader", "side",
  ]),
  energyShader: ENERGY_FIELDS,
  playgroundShader: PLAYGROUND_SHADER_FIELDS,
  geometry: Object.freeze(["width", "height", "depth", "radius", "tube", "radialSegments"]),
  path: Object.freeze(["points", "closed", "tension"]),
  asset: Object.freeze(["id", "url", "format", "fitSize", "alphaTest", "colorKey", "colorKeyTolerance", "instances", "lods", "lightmap"]),
  agent: Object.freeze(["role", "status", "perceptionRadius", "capabilities", "origin"]),
  sound: Object.freeze(["source", "volume", "loop", "autoplay", "positional", "refDistance"]),
  emitter: Object.freeze([
    "preset", "rate", "maxParticles", "lifetimeSeconds", "speed", "sizeScale", "volumeScale", "color", "gravity",
    "direction", "spread", "seed", "enabled",
  ]),
  terrain: Object.freeze([
    "heightmap", "heights", "size", "segments", "heightScale", "heightOffset", "flattenRadius", "flattenFalloff", "flattenHeight",
  ]),
  water: Object.freeze([
    "size", "color", "sunColor", "sunDirection", "distortionScale", "rippleScale", "flowSpeed", "opacity", "reflectance",
    "tintStrength", "tintDistance", "specularStrength", "reflection", "reflectionResolution", "profile",
  ]),
  flock: Object.freeze([
    "preset", "count", "bounds", "radius", "size", "separation", "alignment", "cohesion", "separationDistance",
    "neighborDistance", "speed", "maxForce", "memberSize", "color", "emissive", "emissiveIntensity", "trails",
    "trailLength", "trailColor", "seed", "members",
  ]),
  flockMember: Object.freeze(["color", "scale", "speed", "separation", "alignment", "cohesion"]),
  crowd: Object.freeze([
    "preset", "count", "pursuers", "size", "speed", "pursuitSpeedRatio", "turnRate", "separationDistance", "separation",
    "focus", "conversion", "memberSize", "wanderColor", "pursuerColor", "emissiveIntensity", "seed",
  ]),
  crowdConversion: Object.freeze(["from", "to", "radius", "afterSeconds"]),
  formula: Object.freeze([
    "preset", "kind", "layout", "expression", "a", "b", "c", "m", "xOffset", "lanes", "perLane", "spacing", "moleculeSize", "nearColor", "farColor",
  ]),
  dna: Object.freeze([
    "preset", "seed", "generation", "mutationRate", "trees", "columns", "spacing", "layoutJitter", "genome", "growSeconds",
    "seasonSeconds", "barkColor", "leaves",
  ]),
  dnaGenome: Object.freeze([
    "trunkLength", "lengthRatio", "branchAngle", "rollTurns", "depth", "splitChance", "leafHue", "leafHueSpread",
    "leafSize", "branchThickness",
  ]),
  forceField: Object.freeze([
    "preset", "kind", "shape", "radius", "size", "strength", "minimumDistance", "scale", "speed", "edgeSoftness",
    "affectsTags", "affectsBodies", "affectsParticles", "affectsFlocks", "visualize", "visualizeResolution", "color", "enabled",
  ]),
  surface: Object.freeze(["sketch", "resolution", "fps", "emissive", "tint"]),
  // thrust/turn are live inputs and are intentionally not document-authoring fields.
  steering: Object.freeze([
    "driveMode", "angularSpeedCap", "waypoints", "wander",
    "headingDegrees", "force", "speedCap", "turnRateDegrees", "kickImpulse", "jumpImpulse", "arrowId", "arrowLift", "vehicle",
  ]),
  physics: Object.freeze([
    "linearDamping", "angularDamping", "principalInertia", "gravityScale", "boxEdgeRadius",
    "mode", "mass", "material", "friction", "restitution", "linearVelocity", "angularVelocity", "collider",
  ]),
  behaviors: Object.freeze({
    spin: Object.freeze(["id", "type", "axis", "speedDegrees"]),
    bob: Object.freeze(["id", "type", "axis", "amplitude", "frequencyHz", "phaseDegrees"]),
    orbit: Object.freeze(["id", "type", "center", "radius", "speedDegrees", "phaseDegrees", "axis"]),
    pulse: Object.freeze(["id", "type", "minimumScale", "maximumScale", "frequencyHz", "phaseDegrees"]),
    modulate: MODULATE_FIELDS,
    "look-at": Object.freeze(["id", "type", "targetId"]),
    "follow-spline": Object.freeze(["id", "type", "splineId", "speed", "phase", "loop", "orientToPath", "lookAheadNodes"]),
    keyframes: MOTION_FIELDS.keyframes,
    flight: MOTION_FIELDS.flight,
  }),
  interactions: Object.freeze({
    "toggle-visibility": Object.freeze(["id", "label", "type", "targetIds"]),
    "apply-impulse": Object.freeze(["id", "label", "type", "targetIds", "impulse", "relativePoint"]),
    "play-sound": Object.freeze(["id", "label", "type", "targetIds", "sound", "volume", "positional", "refDistance"]),
  }),
  ground: Object.freeze(["visible", "size", "color", "grid", "gridColor"]),
  environmentPhysics: Object.freeze(["gravity"]),
  envelope: Object.freeze(["fogNear", "fogFar", "cameraFar"]),
  post: Object.freeze(["bloom"]),
  bloom: Object.freeze(["strength", "threshold", "radius"]),
  lighting: Object.freeze(["source", "hdri", "intensity", "yawDegrees", "backgroundIntensity", "backgroundBlur"]),
  dayNight: Object.freeze(["cycleSeconds", "phaseOffset", "day", "night"]),
  dayNightLook: Object.freeze(["sky", "lighting", "background"]),
  joint: Object.freeze(["id", "type", "bodyA", "bodyB", "anchorA", "anchorB", "axis", "length", "frameRotationDegreesA", "frameRotationDegreesB"]),
});

/** Closed enumerations the validators compare against; strings outside them are refused. */
export const ENUMS = Object.freeze({
  materialSides: Object.freeze(["front", "back", "double"]),
  physicsModes: Object.freeze(["static", "dynamic", "kinematic", "trigger"]),
  physicsMaterials: Object.freeze(["default", "wall", "finish", "ground", "ball", "human"]),
  colliders: Object.freeze(["auto", "convex-hull", "trimesh"]),
  axes: Object.freeze(["x", "y", "z"]),
  jointTypes: Object.freeze(["fixed", "revolute", "rope", "prismatic"]),
  lightingSources: Object.freeze(["sky", "studio", "hdri"]),
  flockBounds: Object.freeze(["sphere", "box"]),
  crowdRoles: Object.freeze(["wander", "pursue"]),
  formulaKinds: Object.freeze(["parabola", "slope"]),
  forceFieldKinds: Object.freeze(["attractor", "flow", "drag", "vortex"]),
  forceFieldShapes: Object.freeze(["sphere", "box", "infinite"]),
  surfaceSketches: Object.freeze(["waveform", "grid-pulse", "plasma"]),
  shaderIds: Object.freeze(["archive-ppl", "archive-meshlight", "energy", "archive-playground"]),
  assetFormats: Object.freeze(["graphysx-mesh-json", "gltf"]),
});

/**
 * Numeric bounds, as `[minimum, maximum]`. The validators spread these into `requireFinite` /
 * `requireVector`; the vocabulary publishes them so a model is told the same numbers the
 * boundary will hold it to.
 */
export const LIMITS = Object.freeze({
  entity: Object.freeze({ decay: [0, 4] }),
  transform: Object.freeze({ position: [-10_000, 10_000], rotationDegrees: [-360_000, 360_000], scale: [0.001, 1_000] }),
  texture: Object.freeze({ repeat: [0.01, 128], offset: [-128, 128], rotationDegrees: [-360_000, 360_000] }),
  material: Object.freeze({ emissiveIntensity: [0, 100], roughness: [0, 1], metalness: [0, 1], opacity: [0, 1], normalScale: [0, 8] }),
  shader: Object.freeze({ bumpAmount: [0, 0.5], parallaxStrength: [0, 0.5], specularMultiplier: [0, 20], lightPosition: [-100_000, 100_000] }),
  energyShader: VISUAL_LIMITS,
  modulate: VISUAL_LIMITS,
  modelMaterialOverride: Object.freeze({ unit: [0, 1], emissiveIntensity: [0, 100] }),
  geometry: Object.freeze({ size: [0.0001, 10_000], radialSegments: [3, 512] }),
  mesh: MESH_LIMITS,
  pixels: PIXEL_LIMITS,
  path: Object.freeze({ points: [2, 256], point: [-10_000, 10_000], tension: [0, 1] }),
  asset: Object.freeze({ fitSize: [0.0001, 10_000], alphaTest: [0, 1], colorKeyTolerance: [0, 1] }),
  agent: Object.freeze({ perceptionRadius: [0, 10_000] }),
  sound: Object.freeze({ volume: [0, 1], refDistance: [Number.MIN_VALUE, 1_000] }),
  terrain: Object.freeze({ heightsSamples: [2, 513] }),
  formula: Object.freeze({ molecules: [1, 10_000] }),
  physics: Object.freeze({ mass: [0, 100_000], principalInertia: [1e-8, 1e12], boxEdgeRadius: [0, 10_000], friction: [0, 1], restitution: [0, 1], linearVelocity: [-10_000, 10_000], angularVelocity: [-10_000, 10_000] }),
  interactions: Object.freeze({ impulse: [-100_000, 100_000], relativePoint: [-10_000, 10_000], volume: [0, 1], refDistance: [Number.MIN_VALUE, 1_000], targetIds: [0, 32] }),
  joint: Object.freeze({ anchor: [-10_000, 10_000], length: [0.001, 10_000], axis: [-1, 1], frameRotationDegrees: [-360_000, 360_000] }),
  ground: Object.freeze({ size: [0.001, 100_000] }),
  gravity: Object.freeze([-1_000, 1_000]),
  envelope: Object.freeze([0, 100_000]),
  bloom: Object.freeze({ strength: [0, 3], threshold: [0, 1], radius: [0, 1] }),
  lighting: Object.freeze({ intensity: [0, 3], yawDegrees: [-180, 180], backgroundIntensity: [0, 3], backgroundBlur: [0, 1] }),
  dayNight: Object.freeze({ cycleSeconds: [5, 86_400], phaseOffset: [0, 1 - Number.EPSILON] }),
  strings: Object.freeze({ label: 240, agentText: 80, interactionLabel: 80, color: 128, textureId: 160, skyId: 160, url: 2_048, arrayItem: 128 }),
  arrays: Object.freeze({ behaviors: 128, interactions: 128, tags: 128, affectsTags: 32, materialSlots: 128 }),
  document: Object.freeze({ entities: MAX_AUTHORED_ENTITIES, bytes: MAX_DEFINITION_BYTES }),
});
const ENTITY_KEYS = new Set(FIELDS.entity);
const PATCH_KEYS = new Set(FIELDS.patch);
const ENVIRONMENT_KEYS = new Set(FIELDS.environment);
const setOf = (keys) => new Set(keys);

const SKY_IDS = new Set(["clearblue", "ballz18-clear-sky", "lostvalley", "skyx", "winter", "clearnight", "nightsky", "playground-asteroids"]);
const OVERLAY_IDS = new Set(["vignette", "starfield", "scanlines"]);
const HDRI_IDS = new Set(["studio-small-08", "studio-garden", "overcast-soil", "lilienstein", "vignaioli-night"]);
const TEXTURE_IDS = new Set([
  "playground-two-way", "playground-earth",
  "checker", "green-grid", "abstract-cubes", "two-way", "eroded-metal", "rusted-metal", "marble", "notes-marble10",
  "wood-floor", "classic-alien01", "classic-alien01-normal", "classic-checkerboard", "classic-alien02",
  "classic-alien02-normal", "classic-wood03", "worn-wood", "earth", "moon", "mars", "venus",
  "scene3d-earth-hi", "scene3d-damier", "scene3d-earth", "scene3d-clouds", "scene3d-mars",
  "earth-clouds", "earth-clouds-alpha", "earth-surface", "electronic-board", "concrete", "objet39", "podium", "grass-sample",
  "z-ring", "archive-ball-normal", "spheres", "common-tv3dlogo-diffuse", "common-tv3dlogo-normal", "zack",
  "arduino-metal03-normal-a", "arduino-metal03-normal-b", "arduino-metal03-normal-c",
]);
// Generated browser catalog mirrored at this trust boundary. Imported/store-backed assets
// remain authorable when they carry their HTTPS URL; an id alone is only safe when every
// released client is guaranteed to know it.
const MODEL_ASSET_IDS = new Set([
  "archive-playground-airplane", "archive-dominus-port-crateshed", "archive-dominus-renzokscale",
  "archive-cuisine", "archive-maison", "archive-unity-arena",
  "bush-01", "bush-02", "bush-03", "bush-04", "camp1-post", "camp1-tent1", "camp1-tent2", "camp1-tent3",
  "doman-m", "grass-flower01", "grass-flower02", "grass-reed01", "grass-reed02", "grass-reed03", "ishad-f",
  "port-const1", "port-const2", "port-cottage", "port-cottage2", "port-cottage4", "port-cottage5", "port-fishhouse",
  "port-house01", "port-hut", "port-hut01", "port-hut02", "port-hut03", "port-hut04", "port-hut05", "port-inn01",
  "port-lighthouse", "port-maindocks", "port-market", "port-minidock", "port-pub1", "port-shed1", "port-shippiece",
  "port-shipyard", "port-smalldocks", "port-sunkship", "port-weathervain", "port-windmill", "renzok", "renzok1",
  "renzok-m", "scale-renzok", "scale-renzok1", "shield", "shield1", "sword", "sword1", "tree-dead01", "tree-dead02",
  "tree-dead03", "tree-green01", "tree-green02", "tree-green03", "tree-green04", "tree-green05", "tree-green06",
  "tree-green07", "zokshield", "zoksword", "archive-cobra", "archive-impreza", "archive-piste-ovale",
  "archive-ballctrl-gridxl", "archive-ballctrl", "archive-ballfire", "archive-ballshell", "archive-glyph-0", "archive-glyph-1",
  "archive-glyph-2", "archive-glyph-3", "archive-glyph-4", "archive-glyph-5", "archive-glyph-6", "archive-glyph-7",
  "archive-glyph-8", "archive-glyph-9", "archive-glyph-a", "archive-glyph-b", "archive-glyph-c", "archive-glyph-d",
  "archive-glyph-e", "archive-glyph-f", "archive-glyph-g", "archive-glyph-h", "archive-glyph-i", "archive-glyph-j",
  "archive-glyph-k", "archive-glyph-l", "archive-glyph-m", "archive-glyph-n", "archive-glyph-o", "archive-glyph-p",
  "archive-glyph-q", "archive-glyph-r", "archive-glyph-s", "archive-glyph-t", "archive-glyph-u", "archive-glyph-v",
  "archive-glyph-w", "archive-glyph-x", "archive-glyph-y", "archive-glyph-z", "archive-level1-2011", "archive-map1",
  "archive-slide-large", "archive-suzanne-door-gate", "archive-suzanne-finish-line", "archive-suzanne-level",
  "archive-suzanne-piston-stand", "archive-suzanne-piston-trigger", "archive-suzanne-piston",
  "archive-suzanne-rotator-cube", "archive-suzanne-rotator", "archive-suzanne2-airplane", "archive-suzanne2-boned-gate",
  "archive-flightx-airplane", "archive-flightx-pipe",
  "archive-suzanne2-super-cage", "archive-tvm-90right", "archive-tvm-ballz-track1", "archive-tvm-corridor",
  "archive-tvm-cubx-btn1", "archive-tvm-cubx-btn2", "archive-tvm-cubx", "archive-tvm-finish-tvm", "archive-tvm-fleche",
  "archive-tvm-half-empty-ball", "archive-tvm-invert-sphere", "archive-tvm-pipe1", "archive-tvm-prisme",
  "archive-tvm-ring-tvm", "archive-tvm-slide1",
]);
const EMITTER_PRESETS = new Set([
  "campfire", "fireball", "ember-smoke", "spark-burst", "plasma-trail", "energy-orb", "firetrail", "shockwave",
  ...nativeParticles.readable.flatMap(p => p.emitters.flatMap(e => [`tv3d-${p.id}-${e.id}`, ...(nativeParticles.reconstructedTextures.some(t => t.sourceTextureFile.toLowerCase() === e.textureFile.toLowerCase()) ? [`tv3d-${p.id}-${e.id}-reconstructed-v1`] : [])])),
  ...ballzPickup.emitters.map(emitter => `tv3d-${ballzPickup.id}-${emitter.id}`),
]);
const HEIGHTMAP_IDS = new Set(["canyon", "highlands", "basin", "carx", "rolling"]);
const FLOCK_PRESETS = new Set(["starlings", "koi", "orbital-swarm"]);
const CROWD_PRESETS = new Set(["promenade", "pursuit", "throng"]);
const FORMULA_PRESETS = new Set(["parabola-bowl", "slope-ramp", "archive-molecules"]);
const DNA_PRESETS = new Set(["archive-grove", "single-specimen", "mutant-orchard"]);
const FORCE_FIELD_PRESETS = new Set(["gravity-well", "repulsor", "flow-garden", "liquid-pool", "whirlpool"]);

const NESTED_PATCH_FIELDS = new Set([
  "agent", "emitter", "sound", "terrain", "water", "flock", "crowd", "dna", "forceField", "steering",
]);
const PRESET_RESET_FIELDS = new Set(["emitter", "flock", "crowd", "dna", "forceField"]);

/**
 * Everything above, for `world-vocabulary.mjs`. Read-only views of the same values the
 * validators close over: there is no second copy to keep in step.
 */
export const SCENE_COMMAND_TABLES = Object.freeze({
  entityTypes: WORLD_ENTITY_TYPES,
  primitiveTypes: Object.freeze([...PRIMITIVE_TYPES]),
  physicsForbiddenTypes: Object.freeze([...PHYSICS_FORBIDDEN_TYPES]),
  motionBehaviors: Object.freeze([...MOTION_BEHAVIORS]),
  skyIds: Object.freeze([...SKY_IDS]),
  overlayIds: Object.freeze([...OVERLAY_IDS]),
  hdriIds: Object.freeze([...HDRI_IDS]),
  textureIds: Object.freeze([...TEXTURE_IDS]),
  modelAssetIds: Object.freeze([...MODEL_ASSET_IDS]),
  emitterPresets: Object.freeze([...EMITTER_PRESETS]),
  heightmapIds: Object.freeze([...HEIGHTMAP_IDS]),
  flockPresets: Object.freeze([...FLOCK_PRESETS]),
  crowdPresets: Object.freeze([...CROWD_PRESETS]),
  formulaPresets: Object.freeze([...FORMULA_PRESETS]),
  dnaPresets: Object.freeze([...DNA_PRESETS]),
  forceFieldPresets: Object.freeze([...FORCE_FIELD_PRESETS]),
  nestedPatchFields: Object.freeze([...NESTED_PATCH_FIELDS]),
  presetResetFields: Object.freeze([...PRESET_RESET_FIELDS]),
  /** Commands `applyCommands` accepts; the browser runtime also runs spawn-prefab, interact, steer and select. */
  documentOps: Object.freeze([
    "spawn", "update", "remove", "set-environment", "attach-behavior", "detach-behavior", "add-joint", "update-joint", "remove-joint",
  ]),
});

export class SceneCommandError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "SceneCommandError";
    this.status = status;
  }
}

function reject(message) {
  throw new SceneCommandError(message);
}

function isRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function requireRecord(value, label) {
  if (!isRecord(value)) reject(`${label} must be an object`);
  return value;
}

function allowedKeys(value, allowed, label) {
  requireRecord(value, label);
  for (const key of Object.keys(value)) if (!allowed.has(key)) reject(`Unsupported ${label}.${key}`);
}

function requireStableId(value, label) {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) reject(`Invalid ${label}: ${String(value)}`);
}

function requireString(value, label, { allowEmpty = false, maximum = 512 } = {}) {
  if (typeof value !== "string" || (!allowEmpty && !value.trim()) || value.length > maximum) {
    reject(`${label} must be ${allowEmpty ? "a" : "a non-empty"} string of at most ${maximum} characters`);
  }
}

function requireResolvedColor(value, label) {
  // Live authoring deliberately accepts the canonical form emitted by every shipping colour
  // input. Three.js also accepts a large CSS vocabulary, but its parser logs-and-keeps-state
  // for unknown strings; limiting the trust boundary to hex makes acceptance unambiguous.
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value)) reject(`${label} must be #rrggbb`);
}

function requireBoolean(value, label) {
  if (typeof value !== "boolean") reject(`${label} must be a boolean`);
}

function requireFinite(value, label, minimum = -Infinity, maximum = Infinity) {
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    reject(`${label} must be a finite number between ${minimum} and ${maximum}`);
  }
}

function requireInteger(value, label, minimum, maximum) {
  requireFinite(value, label, minimum, maximum);
  if (!Number.isInteger(value)) reject(`${label} must be an integer`);
}

function requireVector(value, length, label, minimum = -Infinity, maximum = Infinity) {
  if (!Array.isArray(value) || value.length !== length) reject(`${label} must contain ${length} finite numbers`);
  value.forEach((component, index) => requireFinite(component, `${label}[${index}]`, minimum, maximum));
}

/**
 * Every other string here has a length cap; this one did not, so an array bounded at 128
 * *entries* was unbounded in bytes. Tags, agent capabilities and force-field tag filters are
 * all short labels — the longest in the shipped vocabulary is around 30 characters — and an
 * entity carrying 128 megabyte-long "tags" is not authoring, it is a way to fill the store's
 * 8 MB document budget and the live session's retained operation log with one command.
 */
const MAX_ARRAY_STRING_CHARS = 128;

function requireStringArray(value, label, maximum = 128) {
  if (!Array.isArray(value) || value.length > maximum || value.some((entry) => typeof entry !== "string")) {
    reject(`${label} must be an array of at most ${maximum} strings`);
  }
  const index = value.findIndex((entry) => entry.length > MAX_ARRAY_STRING_CHARS);
  if (index !== -1) reject(`${label}[${index}] must be ${MAX_ARRAY_STRING_CHARS} characters or fewer`);
}

function validateJsonValue(value, label, depth = 0) {
  if (depth > 24) reject(`${label} is nested too deeply`);
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) reject(`${label} must not contain a non-finite number`);
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 300_000) reject(`${label} is too large`);
    value.forEach((entry, index) => validateJsonValue(entry, `${label}[${index}]`, depth + 1));
    return;
  }
  if (!isRecord(value)) reject(`${label} must contain only JSON values`);
  for (const [key, entry] of Object.entries(value)) validateJsonValue(entry, `${label}.${key}`, depth + 1);
}

function validateTransform(value, label) {
  allowedKeys(value, setOf(FIELDS.transform), label);
  if (value.position !== undefined) requireVector(value.position, 3, `${label}.position`, ...LIMITS.transform.position);
  if (value.rotationDegrees !== undefined) requireVector(value.rotationDegrees, 3, `${label}.rotationDegrees`, ...LIMITS.transform.rotationDegrees);
  if (value.scale !== undefined) requireVector(value.scale, 3, `${label}.scale`, ...LIMITS.transform.scale);
}

function validateTexture(value, label, allowImportedMedia = false) {
  if (value === null) return;
  allowedKeys(value, setOf(FIELDS.texture), label);
  requireString(value.id, `${label}.id`, { maximum: LIMITS.strings.textureId });
  if (value.id === "inline") assertInlinePixels(value.pixels, `${label}.pixels`);
  else {
    if (value.pixels !== undefined) reject(`${label}.pixels requires id inline`);
    if (!allowImportedMedia && !TEXTURE_IDS.has(value.id)) reject(`${label}.id is not a curated live texture: ${String(value.id)}`);
  }
  if (value.repeat !== undefined) requireVector(value.repeat, 2, `${label}.repeat`, ...LIMITS.texture.repeat);
  if (value.offset !== undefined) requireVector(value.offset, 2, `${label}.offset`, ...LIMITS.texture.offset);
  if (value.rotationDegrees !== undefined) requireFinite(value.rotationDegrees, `${label}.rotationDegrees`, ...LIMITS.texture.rotationDegrees);
}

function validateShader(value, label, allowImportedMedia = false) {
  if (value === null) return;
  requireRecord(value, label);
  if (value.id === "archive-playground") {
    try { validatePlaygroundShader(value); }
    catch (error) { reject(error instanceof Error ? error.message : String(error)); }
    return;
  }
  if (value.id === "energy") {
    try { validateEnergyShader(value); }
    catch (error) { reject(error instanceof Error ? error.message : String(error)); }
    return;
  }
  if (value.id === "archive-ppl") {
    allowedKeys(value, new Set(["id", "bumpAmount", "lightPosition"]), label);
    requireFinite(value.bumpAmount, `${label}.bumpAmount`, ...LIMITS.shader.bumpAmount);
    requireVector(value.lightPosition, 3, `${label}.lightPosition`, ...LIMITS.shader.lightPosition);
    return;
  }
  if (value.id === "archive-meshlight") {
    allowedKeys(value, new Set([
      "id", "parallaxStrength", "specularMultiplier", "specularTexture", "lightPosition", "lightColor", "shadowKernel",
    ]), label);
    requireFinite(value.parallaxStrength, `${label}.parallaxStrength`, ...LIMITS.shader.parallaxStrength);
    requireFinite(value.specularMultiplier, `${label}.specularMultiplier`, ...LIMITS.shader.specularMultiplier);
    validateTexture(value.specularTexture, `${label}.specularTexture`, allowImportedMedia);
    requireVector(value.lightPosition, 3, `${label}.lightPosition`, ...LIMITS.shader.lightPosition);
    requireString(value.lightColor, `${label}.lightColor`, { maximum: LIMITS.strings.color });
    if (value.shadowKernel !== undefined && value.shadowKernel !== "tv3d-room2") reject(`Unsupported ${label}.shadowKernel`);
    return;
  }
  reject(`Unknown ${label}.id: ${String(value.id)}`);
}

function validateMaterial(value, label, allowImportedMedia = false) {
  allowedKeys(value, setOf(FIELDS.material), label);
  if (value.side !== undefined && !ENUMS.materialSides.includes(value.side)) reject(`Unsupported ${label}.side: ${String(value.side)}`);
  for (const key of ["color", "emissive"]) if (value[key] !== undefined) requireString(value[key], `${label}.${key}`, { maximum: LIMITS.strings.color });
  if (value.emissiveIntensity !== undefined) requireFinite(value.emissiveIntensity, `${label}.emissiveIntensity`, ...LIMITS.material.emissiveIntensity);
  for (const key of ["roughness", "metalness", "opacity"]) if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`, ...LIMITS.material[key]);
  if (value.wireframe !== undefined) requireBoolean(value.wireframe, `${label}.wireframe`);
  if (value.texture !== undefined) validateTexture(value.texture, `${label}.texture`, allowImportedMedia);
  if (value.normalTexture !== undefined) validateTexture(value.normalTexture, `${label}.normalTexture`, allowImportedMedia);
  if (value.normalScale !== undefined) requireFinite(value.normalScale, `${label}.normalScale`, ...LIMITS.material.normalScale);
  if (value.shader !== undefined) validateShader(value.shader, `${label}.shader`, allowImportedMedia);
}

const MODEL_OVERRIDE_KEYS = new Set([
  "color", "roughness", "metalness", "clearcoat", "clearcoatRoughness", "opacity", "emissive", "emissiveIntensity",
]);

function validateModelMaterialOverrides(value, label, { patch = false } = {}) {
  if (value === null && patch) return;
  requireRecord(value, label);
  if (Object.keys(value).length > LIMITS.arrays.materialSlots) reject(`${label} supports at most ${LIMITS.arrays.materialSlots} material slots`);
  for (const [slotId, override] of Object.entries(value)) {
    if (!/^mesh:\d+:[a-z0-9-]+:material:\d+:[a-z0-9-]+$/.test(slotId)) reject(`Invalid material slot id: ${slotId}`);
    if (override === null && patch) continue;
    allowedKeys(override, MODEL_OVERRIDE_KEYS, `${label}.${slotId}`);
    if (Object.keys(override).length === 0) reject(`${label}.${slotId} must change at least one property`);
    for (const key of ["color", "emissive"]) {
      if (override[key] !== undefined && (typeof override[key] !== "string" || !/^#[0-9a-fA-F]{6}$/.test(override[key]))) {
        reject(`${label}.${slotId}.${key} must be #rrggbb`);
      }
    }
    for (const key of ["roughness", "metalness", "clearcoat", "clearcoatRoughness", "opacity"]) {
      if (override[key] !== undefined) requireFinite(override[key], `${label}.${slotId}.${key}`, ...LIMITS.modelMaterialOverride.unit);
    }
    if (override.emissiveIntensity !== undefined) requireFinite(override.emissiveIntensity, `${label}.${slotId}.emissiveIntensity`, ...LIMITS.modelMaterialOverride.emissiveIntensity);
  }
}

function validateGeometry(value, label) {
  allowedKeys(value, setOf(FIELDS.geometry), label);
  for (const key of ["width", "height", "depth", "radius", "tube"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`, ...LIMITS.geometry.size);
  }
  if (value.radialSegments !== undefined) requireInteger(value.radialSegments, `${label}.radialSegments`, ...LIMITS.geometry.radialSegments);
}

function validateMesh(value, label, allowImportedMedia = false) {
  assertInlineMesh(value, label);
  for (const material of value.materials ?? []) validateMaterial(material, `${label}.materials`, allowImportedMedia);
}

export function validateInlineMeshDefinition(value) {
  validateMesh(value, "mesh", true);
}

function validatePath(value, label) {
  allowedKeys(value, setOf(FIELDS.path), label);
  if (!Array.isArray(value.points) || value.points.length < LIMITS.path.points[0] || value.points.length > LIMITS.path.points[1]) {
    reject(`${label}.points must contain ${LIMITS.path.points[0]} to ${LIMITS.path.points[1]} vectors`);
  }
  value.points.forEach((point, index) => requireVector(point, 3, `${label}.points[${index}]`, ...LIMITS.path.point));
  if (value.closed !== undefined) requireBoolean(value.closed, `${label}.closed`);
  if (value.tension !== undefined) requireFinite(value.tension, `${label}.tension`, ...LIMITS.path.tension);
}

function validateAsset(value, label, allowImportedMedia = false) {
  allowedKeys(value, setOf(FIELDS.asset), label);
  resolveModelPresentation(value);
  if (value.id !== undefined) requireString(value.id, `${label}.id`, { maximum: LIMITS.strings.textureId });
  if (value.url !== undefined) {
    requireString(value.url, `${label}.url`, { maximum: LIMITS.strings.url });
    const protocols = allowImportedMedia ? /^(?:\/|https?:\/\/)/i : /^(?:\/|https:\/\/)/i;
    if (!protocols.test(value.url)) reject(`${label}.url must be root-relative or ${allowImportedMedia ? "HTTP(S)" : "HTTPS"}`);
  }
  if (!value.url && !MODEL_ASSET_IDS.has(value.id)) reject(`${label} requires a curated asset id or a root-relative/HTTPS URL`);
  if (value.format !== undefined && !ENUMS.assetFormats.includes(value.format)) reject(`Unsupported ${label}.format: ${String(value.format)}`);
  if (value.fitSize !== undefined) requireFinite(value.fitSize, `${label}.fitSize`, ...LIMITS.asset.fitSize);
  if (value.alphaTest !== undefined) requireFinite(value.alphaTest, `${label}.alphaTest`, ...LIMITS.asset.alphaTest);
  if (value.colorKey !== undefined && (typeof value.colorKey !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value.colorKey))) {
    reject(`${label}.colorKey must be #rrggbb`);
  }
  if (value.colorKeyTolerance !== undefined) requireFinite(value.colorKeyTolerance, `${label}.colorKeyTolerance`, ...LIMITS.asset.colorKeyTolerance);
}

function validateAgent(value, label) {
  allowedKeys(value, setOf(FIELDS.agent), label);
  for (const key of ["role", "status"]) if (value[key] !== undefined) requireString(value[key], `${label}.${key}`, { maximum: LIMITS.strings.agentText });
  if (value.perceptionRadius !== undefined) requireFinite(value.perceptionRadius, `${label}.perceptionRadius`, ...LIMITS.agent.perceptionRadius);
  if (value.capabilities !== undefined) requireStringArray(value.capabilities, `${label}.capabilities`, LIMITS.arrays.tags);
  if (value.origin !== undefined && value.origin !== "feet" && value.origin !== "center") {
    reject(`${label}.origin must be "feet" or "center"`);
  }
}

function validateSound(value, label, { requireSource = false } = {}) {
  allowedKeys(value, setOf(FIELDS.sound), label);
  if (requireSource || value.source !== undefined) requireString(value.source, `${label}.source`, { maximum: LIMITS.strings.url });
  if (value.volume !== undefined) requireFinite(value.volume, `${label}.volume`, ...LIMITS.sound.volume);
  for (const key of ["loop", "autoplay", "positional"]) if (value[key] !== undefined) requireBoolean(value[key], `${label}.${key}`);
  if (value.refDistance !== undefined) requireFinite(value.refDistance, `${label}.refDistance`, ...LIMITS.sound.refDistance);
}

function validateEmitter(value, label) {
  allowedKeys(value, setOf(FIELDS.emitter), label);
  if (value.preset !== undefined && !EMITTER_PRESETS.has(value.preset)) reject(`Unknown ${label}.preset: ${String(value.preset)}`);
  for (const key of ["rate", "maxParticles", "lifetimeSeconds", "speed", "sizeScale", "volumeScale", "spread", "seed"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  }
  if (value.color !== undefined && value.color !== null) requireString(value.color, `${label}.color`, { maximum: LIMITS.strings.color });
  if (value.gravity !== undefined) requireVector(value.gravity, 3, `${label}.gravity`);
  if (value.direction !== undefined) requireVector(value.direction, 3, `${label}.direction`);
  if (value.enabled !== undefined) requireBoolean(value.enabled, `${label}.enabled`);
}

function validateTerrain(value, label) {
  allowedKeys(value, setOf(FIELDS.terrain), label);
  if (value.heightmap !== undefined && value.heightmap !== null && !HEIGHTMAP_IDS.has(value.heightmap)) {
    reject(`Unknown ${label}.heightmap: ${String(value.heightmap)}`);
  }
  if (value.heights !== undefined && value.heights !== null) {
    if (!Array.isArray(value.heights)) reject(`${label}.heights must be an array or null`);
    const samples = Math.round(Math.sqrt(value.heights.length));
    if (samples < LIMITS.terrain.heightsSamples[0] || samples > LIMITS.terrain.heightsSamples[1] || samples * samples !== value.heights.length) {
      reject(`${label}.heights must be a square grid from 2x2 through 513x513`);
    }
    value.heights.forEach((height, index) => requireFinite(height, `${label}.heights[${index}]`));
  }
  for (const key of ["size", "segments", "heightScale", "heightOffset", "flattenRadius", "flattenFalloff", "flattenHeight"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  }
}

function validateWater(value, label) {
  allowedKeys(value, setOf(FIELDS.water), label);
  for (const key of ["color", "sunColor"]) if (value[key] !== undefined) requireResolvedColor(value[key], `${label}.${key}`);
  if (value.sunDirection !== undefined) requireVector(value.sunDirection, 3, `${label}.sunDirection`);
  for (const key of [
    "size", "distortionScale", "rippleScale", "flowSpeed", "opacity", "reflectance", "tintStrength", "tintDistance",
    "specularStrength", "reflectionResolution",
  ]) if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  if (value.reflection !== undefined) requireBoolean(value.reflection, `${label}.reflection`);
  if (value.profile != null && value.profile !== "tv3d-selector") reject(`Unknown ${label}.profile: ${String(value.profile)}`);
}

function validateFlock(value, label) {
  allowedKeys(value, setOf(FIELDS.flock), label);
  if (value.preset !== undefined && value.preset !== null && !FLOCK_PRESETS.has(value.preset)) reject(`Unknown ${label}.preset: ${String(value.preset)}`);
  if (value.bounds !== undefined && !ENUMS.flockBounds.includes(value.bounds)) reject(`${label}.bounds must be sphere or box`);
  if (value.size !== undefined) requireVector(value.size, 3, `${label}.size`);
  for (const key of [
    "count", "radius", "separation", "alignment", "cohesion", "separationDistance", "neighborDistance", "speed",
    "maxForce", "memberSize", "emissiveIntensity", "trailLength", "seed",
  ]) if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  for (const key of ["color", "emissive", "trailColor"]) if (value[key] !== undefined) requireResolvedColor(value[key], `${label}.${key}`);
  if (value.trails !== undefined) requireBoolean(value.trails, `${label}.trails`);
  if (value.members !== undefined && value.members !== null) {
    if (!Array.isArray(value.members) || value.members.length > 240) reject(`${label}.members must be an array of at most 240 entries or null`);
    value.members.forEach((member, index) => {
      const at = `${label}.members[${index}]`;
      requireRecord(member, at);
      allowedKeys(member, setOf(FIELDS.flockMember), at);
      for (const key of ["scale", "speed", "separation", "alignment", "cohesion"]) if (member[key] !== undefined) requireFinite(member[key], `${at}.${key}`);
      if (member.color !== undefined) requireResolvedColor(member.color, `${at}.color`);
    });
  }
}

function validateCrowd(value, label) {
  allowedKeys(value, setOf(FIELDS.crowd), label);
  if (value.preset !== undefined && value.preset !== null && !CROWD_PRESETS.has(value.preset)) reject(`Unknown ${label}.preset: ${String(value.preset)}`);
  if (value.size !== undefined) requireVector(value.size, 2, `${label}.size`);
  if (value.focus !== undefined) requireVector(value.focus, 3, `${label}.focus`);
  for (const key of [
    "count", "pursuers", "speed", "pursuitSpeedRatio", "turnRate", "separationDistance", "separation", "memberSize",
    "emissiveIntensity", "seed",
  ]) if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  for (const key of ["wanderColor", "pursuerColor"]) if (value[key] !== undefined) requireResolvedColor(value[key], `${label}.${key}`);
  if (value.conversion !== undefined && value.conversion !== null) {
    allowedKeys(value.conversion, setOf(FIELDS.crowdConversion), `${label}.conversion`);
    if (!ENUMS.crowdRoles.includes(value.conversion.from) || !ENUMS.crowdRoles.includes(value.conversion.to)) {
      reject(`${label}.conversion roles must be wander or pursue`);
    }
    if (value.conversion.from === value.conversion.to) reject(`${label}.conversion roles must differ`);
    if (value.conversion.radius !== undefined) requireFinite(value.conversion.radius, `${label}.conversion.radius`);
    if (value.conversion.afterSeconds !== undefined) requireFinite(value.conversion.afterSeconds, `${label}.conversion.afterSeconds`);
  }
}

function validateFormula(value, label) {
  allowedKeys(value, setOf(FIELDS.formula), label);
  // Canonical parabola/slope exports explicitly carry expression:null. General
  // expression persistence is outside this two-equation storage vocabulary.
  if (value.expression !== undefined && value.expression !== null) reject(`${label}.expression must be null for stored parabola/slope fields`);
  if (value.preset !== undefined && value.preset !== null && !FORMULA_PRESETS.has(value.preset)) reject(`Unknown ${label}.preset: ${String(value.preset)}`);
  if (value.kind !== undefined && !ENUMS.formulaKinds.includes(value.kind)) reject(`${label}.kind must be parabola or slope`);
  if (value.layout !== undefined && !["board", "native-grid"].includes(value.layout)) reject(`${label}.layout must be board or native-grid`);
  for (const key of ["a", "b", "c", "m", "xOffset", "lanes", "perLane", "spacing", "moleculeSize"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  }
  for (const key of ["nearColor", "farColor"]) if (value[key] !== undefined) requireString(value[key], `${label}.${key}`, { maximum: LIMITS.strings.color });
  const presetSize = value.preset === "archive-molecules" ? 100 : 48;
  const lanes = value.lanes ?? presetSize;
  const perLane = value.perLane ?? presetSize;
  if (Math.min(200, Math.max(1, Math.round(lanes))) * Math.min(200, Math.max(1, Math.round(perLane))) > LIMITS.formula.molecules[1]) {
    reject(`${label} exceeds the ${LIMITS.formula.molecules[1]} molecule budget`);
  }
}

function validateDna(value, label) {
  allowedKeys(value, setOf(FIELDS.dna), label);
  if (value.preset !== undefined && value.preset !== null && !DNA_PRESETS.has(value.preset)) reject(`Unknown ${label}.preset: ${String(value.preset)}`);
  for (const key of ["seed", "generation", "mutationRate", "trees", "columns", "layoutJitter", "growSeconds", "seasonSeconds"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  }
  if (value.spacing !== undefined) requireVector(value.spacing, 2, `${label}.spacing`);
  if (value.barkColor !== undefined) requireString(value.barkColor, `${label}.barkColor`, { maximum: LIMITS.strings.color });
  if (value.leaves !== undefined) requireBoolean(value.leaves, `${label}.leaves`);
  if (value.genome !== undefined) {
    allowedKeys(value.genome, setOf(FIELDS.dnaGenome), `${label}.genome`);
    for (const [key, entry] of Object.entries(value.genome)) requireFinite(entry, `${label}.genome.${key}`);
  }
}

function validateForceField(value, label) {
  allowedKeys(value, setOf(FIELDS.forceField), label);
  if (value.preset !== undefined && value.preset !== null && !FORCE_FIELD_PRESETS.has(value.preset)) reject(`Unknown ${label}.preset: ${String(value.preset)}`);
  if (value.kind !== undefined && !ENUMS.forceFieldKinds.includes(value.kind)) reject(`Unknown ${label}.kind: ${String(value.kind)}`);
  if (value.shape !== undefined && !ENUMS.forceFieldShapes.includes(value.shape)) reject(`Unknown ${label}.shape: ${String(value.shape)}`);
  if (value.size !== undefined) requireVector(value.size, 3, `${label}.size`);
  for (const key of ["radius", "strength", "minimumDistance", "scale", "speed", "edgeSoftness", "visualizeResolution"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  }
  if (value.affectsTags !== undefined) requireStringArray(value.affectsTags, `${label}.affectsTags`, LIMITS.arrays.affectsTags);
  for (const key of ["affectsBodies", "affectsParticles", "affectsFlocks", "visualize", "enabled"]) {
    if (value[key] !== undefined) requireBoolean(value[key], `${label}.${key}`);
  }
  if (value.color !== undefined) requireResolvedColor(value.color, `${label}.color`);
}

function validateSurface(value, label) {
  if (value === null) return;
  allowedKeys(value, setOf(FIELDS.surface), label);
  if (!ENUMS.surfaceSketches.includes(value.sketch)) reject(`Unknown ${label}.sketch: ${String(value.sketch)}`);
  if (value.resolution !== undefined) requireFinite(value.resolution, `${label}.resolution`);
  if (value.fps !== undefined) requireFinite(value.fps, `${label}.fps`);
  if (value.emissive !== undefined) requireBoolean(value.emissive, `${label}.emissive`);
  if (value.tint !== undefined && (typeof value.tint !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value.tint))) reject(`${label}.tint must be #rrggbb`);
}

function validateSteering(value, label) {
  if (value === null) return;
  allowedKeys(value, setOf(FIELDS.steering), label);
  if (value.driveMode !== undefined && !["force", "torque"].includes(value.driveMode)) reject(`${label}.driveMode must be force or torque`);
  if (value.angularSpeedCap !== undefined) requireFinite(value.angularSpeedCap, `${label}.angularSpeedCap`, 0.01, 10000);
  if (value.waypoints !== undefined && value.waypoints !== null) {
    const path = value.waypoints;
    allowedKeys(path, setOf(["pathId", "markerId", "index", "reachRadius", "cooldownSeconds", "cruiseSpeed"]), `${label}.waypoints`);
    requireStableId(path.pathId, `${label}.waypoints.pathId`);
    if (path.markerId !== undefined) requireStableId(path.markerId, `${label}.waypoints.markerId`);
    if (path.index !== undefined) { requireFinite(path.index, `${label}.waypoints.index`, 0, 511); if (!Number.isInteger(path.index)) reject(`${label}.waypoints.index must be an integer`); }
    if (path.reachRadius !== undefined) requireFinite(path.reachRadius, `${label}.waypoints.reachRadius`, 0.001, 100);
    if (path.cooldownSeconds !== undefined) requireFinite(path.cooldownSeconds, `${label}.waypoints.cooldownSeconds`, 0, 60);
    if (path.cruiseSpeed !== undefined) requireFinite(path.cruiseSpeed, `${label}.waypoints.cruiseSpeed`, 0.1, 10000);
  }
  if (value.wander !== undefined && value.wander !== null) {
    try { validateWanderDefinition(value.wander, `${label}.wander`); }
    catch (error) { reject(error.message); }
    if (value.driveMode === "torque" || value.waypoints || value.vehicle) {
      reject(`${label}.wander requires force steering without waypoints or a vehicle`);
    }
  }
  if (value.vehicle && (value.driveMode === "torque" || value.waypoints)) reject(`${label}.vehicle cannot combine torque or waypoint drive`);
  for (const key of ["headingDegrees", "force", "speedCap", "turnRateDegrees", "kickImpulse", "jumpImpulse", "arrowLift"]) {
    if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`);
  }
  if (value.arrowId !== undefined) requireStableId(value.arrowId, `${label}.arrowId`);
  if (value.vehicle !== undefined && value.vehicle !== null) {
    try { validateVehicleDefinition(value.vehicle, `${label}.vehicle`); }
    catch (error) { reject(error.message); }
  }
}

function validatePhysics(value, label, entity) {
  if (value === null) return;
  allowedKeys(value, setOf(FIELDS.physics), label);
  if (!ENUMS.physicsModes.includes(value.mode)) reject(`Unsupported ${label}.mode: ${String(value.mode)}`);
  if (PHYSICS_FORBIDDEN_TYPES.has(entity.type)) reject(`Entity type cannot have physics: ${entity.type}`);
  if (entity.type === "plane" && value.mode === "dynamic") reject("Plane physics can only be static or kinematic");
  if (entity.parentId) reject("Physics entities must remain at the world root");
  if (value.mass !== undefined) requireFinite(value.mass, `${label}.mass`, ...LIMITS.physics.mass);
  if (value.principalInertia != null) requireVector(value.principalInertia, 3, `${label}.principalInertia`, ...LIMITS.physics.principalInertia);
  if (value.boxEdgeRadius !== undefined) {
    requireFinite(value.boxEdgeRadius, `${label}.boxEdgeRadius`, ...LIMITS.physics.boxEdgeRadius);
    if (value.boxEdgeRadius > 0 && (entity.type !== "box" || value.mode !== "static")) reject("Only static boxes accept a boxEdgeRadius");
  }
  for (const key of ["linearDamping", "angularDamping"]) if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`, 0, 100);
  if (value.gravityScale !== undefined) requireFinite(value.gravityScale, `${label}.gravityScale`, 0, 10);
  if (value.material !== undefined && !ENUMS.physicsMaterials.includes(value.material)) {
    reject(`Unsupported ${label}.material: ${String(value.material)}`);
  }
  for (const key of ["friction", "restitution"]) if (value[key] !== undefined) requireFinite(value[key], `${label}.${key}`, ...LIMITS.physics[key]);
  if (value.linearVelocity !== undefined) requireVector(value.linearVelocity, 3, `${label}.linearVelocity`, ...LIMITS.physics.linearVelocity);
  if (value.angularVelocity !== undefined) requireVector(value.angularVelocity, 3, `${label}.angularVelocity`, ...LIMITS.physics.angularVelocity);
  const collider = value.collider ?? "auto";
  if (!ENUMS.colliders.includes(collider)) reject(`Unsupported ${label}.collider: ${String(collider)}`);
  if (collider !== "auto" && !["model", "mesh"].includes(entity.type)) reject(`${collider} colliders are only available on model or mesh entities`);
  if (entity.type === "mesh" && collider === "auto") reject("Mesh physics requires an explicit convex-hull or static trimesh collider");
  if (collider === "trimesh" && value.mode !== "static") reject("Trimesh colliders must be static");
}

function validateBehaviors(value, label) {
  if (!Array.isArray(value) || value.length > LIMITS.arrays.behaviors) reject(`${label} must be an array of at most ${LIMITS.arrays.behaviors} behaviors`);
  const ids = new Set();
  for (let index = 0; index < value.length; index += 1) {
    const behavior = value[index];
    const itemLabel = `${label}[${index}]`;
    requireRecord(behavior, itemLabel);
    requireStableId(behavior.id, `${itemLabel}.id`);
    if (ids.has(behavior.id)) reject(`Behavior ids must be unique on an entity: ${behavior.id}`);
    ids.add(behavior.id);
    if (behavior.type === "spin") {
      allowedKeys(behavior, setOf(FIELDS.behaviors.spin), itemLabel);
      if (behavior.axis !== undefined && !ENUMS.axes.includes(behavior.axis)) reject(`${itemLabel}.axis is invalid`);
      if (behavior.speedDegrees !== undefined) requireFinite(behavior.speedDegrees, `${itemLabel}.speedDegrees`);
    } else if (behavior.type === "bob") {
      allowedKeys(behavior, setOf(FIELDS.behaviors.bob), itemLabel);
      if (behavior.axis !== undefined && !ENUMS.axes.includes(behavior.axis)) reject(`${itemLabel}.axis is invalid`);
      for (const key of ["amplitude", "frequencyHz", "phaseDegrees"]) if (behavior[key] !== undefined) requireFinite(behavior[key], `${itemLabel}.${key}`);
    } else if (behavior.type === "orbit") {
      allowedKeys(behavior, setOf(FIELDS.behaviors.orbit), itemLabel);
      if (behavior.axis !== undefined && !ENUMS.axes.includes(behavior.axis)) reject(`${itemLabel}.axis is invalid`);
      if (behavior.center !== undefined) requireVector(behavior.center, 3, `${itemLabel}.center`);
      for (const key of ["radius", "speedDegrees", "phaseDegrees"]) if (behavior[key] !== undefined) requireFinite(behavior[key], `${itemLabel}.${key}`);
    } else if (behavior.type === "pulse") {
      allowedKeys(behavior, setOf(FIELDS.behaviors.pulse), itemLabel);
      for (const key of ["minimumScale", "maximumScale", "frequencyHz", "phaseDegrees"]) if (behavior[key] !== undefined) requireFinite(behavior[key], `${itemLabel}.${key}`);
    } else if (behavior.type === "modulate") {
      try { validateModulateBehavior(behavior); }
      catch (error) { reject(error instanceof Error ? error.message : String(error)); }
    } else if (behavior.type === "look-at") {
      allowedKeys(behavior, setOf(FIELDS.behaviors["look-at"]), itemLabel);
      requireStableId(behavior.targetId, `${itemLabel}.targetId`);
    } else if (behavior.type === "follow-spline") {
      allowedKeys(behavior, setOf(FIELDS.behaviors["follow-spline"]), itemLabel);
      requireStableId(behavior.splineId, `${itemLabel}.splineId`);
      if (behavior.speed !== undefined) requireFinite(behavior.speed, `${itemLabel}.speed`);
      if (behavior.phase !== undefined) requireFinite(behavior.phase, `${itemLabel}.phase`);
      if (behavior.lookAheadNodes !== undefined) requireFinite(behavior.lookAheadNodes, `${itemLabel}.lookAheadNodes`, 0.0001, 1);
      for (const key of ["loop", "orientToPath"]) if (behavior[key] !== undefined) requireBoolean(behavior[key], `${itemLabel}.${key}`);
    } else if (behavior.type === "keyframes" || behavior.type === "flight") {
      allowedKeys(behavior, setOf(FIELDS.behaviors[behavior.type]), itemLabel);
      try { validateMotionBehavior(behavior); }
      catch (error) { reject(error instanceof Error ? error.message : String(error)); }
    } else {
      reject(`Unsupported behavior: ${String(behavior.type)}`);
    }
  }
}

function validateInteractions(value, label) {
  if (!Array.isArray(value) || value.length > LIMITS.arrays.interactions) reject(`${label} must be an array of at most ${LIMITS.arrays.interactions} interactions`);
  const ids = new Set();
  for (let index = 0; index < value.length; index += 1) {
    const interaction = value[index];
    const itemLabel = `${label}[${index}]`;
    requireRecord(interaction, itemLabel);
    requireStableId(interaction.id, `${itemLabel}.id`);
    if (ids.has(interaction.id)) reject(`Interaction ids must be unique on an entity: ${interaction.id}`);
    ids.add(interaction.id);
    if (interaction.type === "toggle-visibility") {
      allowedKeys(interaction, setOf(FIELDS.interactions["toggle-visibility"]), itemLabel);
    } else if (interaction.type === "apply-impulse") {
      allowedKeys(interaction, setOf(FIELDS.interactions["apply-impulse"]), itemLabel);
      requireVector(interaction.impulse, 3, `${itemLabel}.impulse`, ...LIMITS.interactions.impulse);
      if (interaction.relativePoint !== undefined) requireVector(interaction.relativePoint, 3, `${itemLabel}.relativePoint`, ...LIMITS.interactions.relativePoint);
    } else if (interaction.type === "play-sound") {
      allowedKeys(interaction, setOf(FIELDS.interactions["play-sound"]), itemLabel);
      requireString(interaction.sound, `${itemLabel}.sound`, { maximum: LIMITS.strings.url });
      if (interaction.volume !== undefined) requireFinite(interaction.volume, `${itemLabel}.volume`, ...LIMITS.interactions.volume);
      if (interaction.positional !== undefined) requireBoolean(interaction.positional, `${itemLabel}.positional`);
      if (interaction.refDistance !== undefined) requireFinite(interaction.refDistance, `${itemLabel}.refDistance`, ...LIMITS.interactions.refDistance);
    } else {
      reject(`Unsupported interaction: ${String(interaction.type)}`);
    }
    if (interaction.label !== undefined) requireString(interaction.label, `${itemLabel}.label`, { maximum: LIMITS.strings.interactionLabel });
    const targets = interaction.targetIds ?? [];
    if (!Array.isArray(targets) || targets.length > LIMITS.interactions.targetIds[1]) reject(`${itemLabel}.targetIds must be an array of at most ${LIMITS.interactions.targetIds[1]} ids`);
    if (interaction.type !== "play-sound" && targets.length === 0) reject(`${interaction.type} requires at least one target id`);
    targets.forEach((targetId, targetIndex) => requireStableId(targetId, `${itemLabel}.targetIds[${targetIndex}]`));
  }
}

function validateTypedConfig(entity, key, value, label, { merged = false } = {}) {
  const expected = {
    agent: "agent", emitter: "emitter", sound: "sound", terrain: "terrain", water: "water", flock: "flock",
    crowd: "crowd", formula: "formula-field", dna: "dna-tree", forceField: "force-field",
  }[key];
  if (expected && entity.type !== expected) reject(`Only ${expected} entities accept ${key}`);
  if (key === "agent") validateAgent(value, label);
  else if (key === "emitter") validateEmitter(value, label);
  else if (key === "sound") validateSound(value, label, { requireSource: merged });
  else if (key === "terrain") validateTerrain(value, label);
  else if (key === "water") validateWater(value, label);
  else if (key === "flock") validateFlock(value, label);
  else if (key === "crowd") validateCrowd(value, label);
  else if (key === "formula") validateFormula(value, label);
  else if (key === "dna") validateDna(value, label);
  else if (key === "forceField") validateForceField(value, label);
}

function validateEntityFields(entity, label, allowImportedMedia = false, previousEntity) {
  allowedKeys(entity, ENTITY_KEYS, label);
  try { assertBillboardCycle(entity); } catch (error) { reject(error.message); }
  validateAppearance(entity.appearance, entity.type);
  requireStableId(entity.id, `${label}.id`);
  if (!ENTITY_TYPES.has(entity.type)) reject(`Unsupported entity type: ${String(entity.type)}`);
  if (entity.label !== undefined) requireString(entity.label, `${label}.label`, { maximum: LIMITS.strings.label });
  if (entity.parentId !== undefined) requireStableId(entity.parentId, `${label}.parentId`);
  if (entity.transform !== undefined) validateTransform(entity.transform, `${label}.transform`);
  if (entity.material !== undefined) validateMaterial(entity.material, `${label}.material`, allowImportedMedia);
  if (entity.modelMaterialOverrides !== undefined) {
    if (entity.type !== "model") reject("Only model entities accept modelMaterialOverrides");
    validateModelMaterialOverrides(entity.modelMaterialOverrides, `${label}.modelMaterialOverrides`);
  }
  if (entity.geometry !== undefined) validateGeometry(entity.geometry, `${label}.geometry`);
  if (entity.type === "mesh") {
    validateMesh(entity.mesh, `${label}.mesh`, allowImportedMedia);
    assertMeshTextureCoordinates(entity.mesh, entity.material);
  }
  else if (entity.mesh !== undefined) reject("Only mesh entities accept mesh buffers");
  if (entity.type === "spline") validatePath(entity.path, `${label}.path`);
  else if (entity.path !== undefined) reject("Only spline entities accept a path");
  if (entity.type === "model") validateAsset(entity.asset, `${label}.asset`, allowImportedMedia);
  else if (entity.asset !== undefined) reject("Only model entities accept an asset");
  if (entity.asset?.format === "gltf" && entity.physics) reject("Native glTF models use separate primitive physics proxies");
  for (const key of ["agent", "emitter", "sound", "terrain", "water", "flock", "crowd", "formula", "dna", "forceField"]) {
    if (entity[key] !== undefined) validateTypedConfig(entity, key, entity[key], `${label}.${key}`, { merged: true });
  }
  if (entity.type === "sound" && entity.sound === undefined) reject("A sound entity requires sound.source");
  if (entity.surface !== undefined) {
    if (!PRIMITIVE_TYPES.has(entity.type)) reject(`Only primitive mesh entities accept a surface (got ${entity.type})`);
    validateSurface(entity.surface, `${label}.surface`);
  }
  if (entity.steering !== undefined) validateSteering(entity.steering, `${label}.steering`);
  if (entity.physics !== undefined) validatePhysics(entity.physics, `${label}.physics`, entity);
  if (entity.steering && entity.physics?.mode !== "dynamic") reject("Steering requires dynamic physics");
  for (const key of ["intensity", "distance"]) if (entity[key] !== undefined) requireFinite(entity[key], `${label}.${key}`);
  if (entity.decay !== undefined) {
    if (entity.type !== "point-light") reject("Only point lights accept decay");
    requireFinite(entity.decay, `${label}.decay`, ...LIMITS.entity.decay);
  }
  for (const key of ["marker", "visible", "castShadow", "receiveShadow", "ephemeral"]) {
    if (entity[key] !== undefined) requireBoolean(entity[key], `${label}.${key}`);
  }
  if (entity.ephemeral === true) reject("Cannot store a session-only entity: the scene store holds authored content, not session state");
  if (entity.tags !== undefined) requireStringArray(entity.tags, `${label}.tags`, 128);
  if (entity.behaviors !== undefined) validateBehaviors(entity.behaviors, `${label}.behaviors`);
  const modulationError = findModulateTargetError(entity, previousEntity);
  if (modulationError) reject(modulationError);
  if (entity.interactions !== undefined) validateInteractions(entity.interactions, `${label}.interactions`);
  if (entity.physics && !["kinematic", "trigger"].includes(entity.physics.mode) && (entity.behaviors ?? []).some((behavior) => MOTION_BEHAVIORS.has(behavior.type))) {
    reject("Transform behaviors require kinematic physics");
  }
}

function validatePatchFields(current, patch, label) {
  allowedKeys(patch, PATCH_KEYS, label);
  if (patch.mesh !== undefined) {
    if (current.type !== "mesh") reject("Only mesh entities accept mesh buffers");
    validateMesh(patch.mesh, `${label}.mesh`);
  }
  if (patch.path !== undefined) {
    if (current.type !== "spline") reject("Only spline entities accept path");
    validatePath(patch.path, `${label}.path`);
  }
  validateAppearance(patch.appearance, current.type);
  if (patch.label !== undefined) requireString(patch.label, `${label}.label`, { maximum: 240 });
  if (patch.parentId !== undefined && patch.parentId !== null) requireStableId(patch.parentId, `${label}.parentId`);
  if (patch.transform !== undefined) validateTransform(patch.transform, `${label}.transform`);
  if (patch.material !== undefined) {
    if (current.type === "model") reject("Model source materials use modelMaterialOverrides, not the generic material patch");
    validateMaterial(patch.material, `${label}.material`);
  }
  if (patch.modelMaterialOverrides !== undefined) {
    if (current.type !== "model") reject("Only model entities accept modelMaterialOverrides");
    validateModelMaterialOverrides(patch.modelMaterialOverrides, `${label}.modelMaterialOverrides`, { patch: true });
  }
  if (patch.surface !== undefined) {
    if (!PRIMITIVE_TYPES.has(current.type)) reject(`Only primitive mesh entities accept a surface (got ${current.type})`);
    validateSurface(patch.surface, `${label}.surface`);
  }
  if (patch.steering !== undefined) validateSteering(patch.steering, `${label}.steering`);
  for (const key of ["visible", "castShadow", "receiveShadow", "ephemeral", "marker"]) {
    if (patch[key] !== undefined) requireBoolean(patch[key], `${label}.${key}`);
  }
  if (patch.ephemeral === true) reject("Cannot store a session-only entity: the scene store holds authored content, not session state");
  if (patch.tags !== undefined) requireStringArray(patch.tags, `${label}.tags`, 128);
  for (const key of ["intensity", "distance"]) if (patch[key] !== undefined) requireFinite(patch[key], `${label}.${key}`);
  if (patch.decay !== undefined) {
    if (current.type !== "point-light") reject("Only point lights accept decay");
    requireFinite(patch.decay, `${label}.decay`, ...LIMITS.entity.decay);
  }
  if (patch.physics !== undefined && patch.physics !== null) {
    const mergedPhysics = { ...(current.physics ?? { mode: "static" }), ...patch.physics };
    validatePhysics(mergedPhysics, `${label}.physics`, { ...current, ...patch, physics: mergedPhysics });
  }
  for (const key of ["agent", "emitter", "sound", "terrain", "water", "flock", "crowd", "formula", "dna", "forceField"]) {
    if (patch[key] !== undefined) validateTypedConfig(current, key, patch[key], `${label}.${key}`);
  }
  if (patch.interactions !== undefined) validateInteractions(patch.interactions, `${label}.interactions`);
}

function mergeModelMaterialOverrides(current, patch) {
  if (patch === undefined) return current;
  if (patch === null) return undefined;
  const next = { ...(current ?? {}) };
  for (const [slotId, values] of Object.entries(patch)) {
    if (values === null) delete next[slotId];
    else next[slotId] = { ...(next[slotId] ?? {}), ...values };
  }
  return Object.keys(next).length ? next : undefined;
}

function mergeNestedConfig(key, current, patch) {
  if (patch === undefined) return current;
  if (patch === null) return undefined;
  // Supplying a real preset makes the browser resolver start from that preset rather than
  // from the current resolved block. Retaining old overrides here would make the next
  // snapshot mean something different from the operation every connected browser applied.
  if (PRESET_RESET_FIELDS.has(key) && patch.preset !== undefined && patch.preset !== null) {
    return { ...patch };
  }
  const next = { ...(current ?? {}), ...patch };
  if (key === "dna" && patch.genome !== undefined) next.genome = { ...(current?.genome ?? {}), ...patch.genome };
  if (key === "terrain" && Array.isArray(next.heights)) next.heightmap = null;
  if (key === "terrain" && next.heights === null && next.heightmap == null) next.heightmap = "rolling";
  return next;
}

function mergeEntityPatch(current, patch) {
  const next = { ...current, ...patch };
  if (patch.transform !== undefined) next.transform = { ...(current.transform ?? {}), ...patch.transform };
  if (patch.material !== undefined) next.material = { ...(current.material ?? {}), ...patch.material };
  next.modelMaterialOverrides = mergeModelMaterialOverrides(current.modelMaterialOverrides, patch.modelMaterialOverrides);
  if (patch.physics !== undefined) next.physics = patch.physics === null
    ? undefined
    : { ...(current.physics ?? { mode: "static" }), ...patch.physics };
  for (const key of NESTED_PATCH_FIELDS) {
    if (patch[key] !== undefined) next[key] = mergeNestedConfig(key, current[key], patch[key]);
  }
  // The runtime replaces these blocks; it does not merge them.
  if (patch.formula !== undefined) next.formula = structuredClone(patch.formula);
  if (patch.interactions !== undefined) next.interactions = structuredClone(patch.interactions);
  if (patch.surface !== undefined) next.surface = patch.surface === null ? undefined : structuredClone(patch.surface);
  for (const key of ["modelMaterialOverrides", "physics", "steering", "surface"]) if (next[key] === undefined) delete next[key];
  return next;
}

function validateUpdatedEntity(entity, label) {
  if (entity.mesh) assertMeshTextureCoordinates(entity.mesh, entity.material);
  validateAppearance(entity.appearance, entity.type);
  if (entity.parentId && entity.parentId === entity.id) reject("An entity cannot parent itself");
  if (entity.physics !== undefined) validatePhysics(entity.physics, `${label}.physics`, entity);
  if (entity.steering !== undefined) {
    validateSteering(entity.steering, `${label}.steering`);
    if (entity.physics?.mode !== "dynamic") reject("Steering requires dynamic physics");
  }
  for (const key of ["agent", "emitter", "sound", "terrain", "water", "flock", "crowd", "formula", "dna", "forceField"]) {
    if (entity[key] !== undefined) validateTypedConfig(entity, key, entity[key], `${label}.${key}`, { merged: true });
  }
  if (entity.physics && !["kinematic", "trigger"].includes(entity.physics.mode) && (entity.behaviors ?? []).some((behavior) => MOTION_BEHAVIORS.has(behavior.type))) {
    reject("Transform behaviors require kinematic physics");
  }
}

function validateAppearance(value, type) {
  try { resolveAgentAppearance(value, type); }
  catch (error) { reject(error.message); }
}

function validateEnvironmentBlock(value, label, allowImportedMedia = false) {
  allowedKeys(value, ENVIRONMENT_KEYS, label);
  if (value.background !== undefined) requireString(value.background, `${label}.background`, { maximum: LIMITS.strings.color });
  if (value.sky !== undefined && value.sky !== null) {
    requireString(value.sky, `${label}.sky`, { maximum: LIMITS.strings.skyId });
    if (!allowImportedMedia && !SKY_IDS.has(value.sky)) reject(`Unknown ${label}.sky: ${String(value.sky)}`);
  }
  if (value.overlay !== undefined && value.overlay !== null && !OVERLAY_IDS.has(value.overlay)) reject(`Unknown ${label}.overlay: ${String(value.overlay)}`);
  if (value.ground !== undefined) {
    allowedKeys(value.ground, setOf(FIELDS.ground), `${label}.ground`);
    for (const key of ["visible", "grid"]) if (value.ground[key] !== undefined) requireBoolean(value.ground[key], `${label}.ground.${key}`);
    if (value.ground.size !== undefined) requireFinite(value.ground.size, `${label}.ground.size`, ...LIMITS.ground.size);
    for (const key of ["color", "gridColor"]) if (value.ground[key] !== undefined) requireString(value.ground[key], `${label}.ground.${key}`, { maximum: LIMITS.strings.color });
  }
  if (value.physics !== undefined) {
    allowedKeys(value.physics, setOf(FIELDS.environmentPhysics), `${label}.physics`);
    if (value.physics.gravity !== undefined) requireVector(value.physics.gravity, 3, `${label}.physics.gravity`, ...LIMITS.gravity);
  }
  if (value.envelope !== undefined && value.envelope !== null) {
    allowedKeys(value.envelope, setOf(FIELDS.envelope), `${label}.envelope`);
    for (const key of FIELDS.envelope) requireFinite(value.envelope[key], `${label}.envelope.${key}`, ...LIMITS.envelope);
    if (value.envelope.fogFar <= value.envelope.fogNear) reject(`${label}.envelope.fogFar must exceed fogNear`);
    if (value.envelope.cameraFar <= value.envelope.fogNear) reject(`${label}.envelope.cameraFar must exceed fogNear`);
  }
  if (value.post !== undefined && value.post !== null) {
    allowedKeys(value.post, setOf(FIELDS.post), `${label}.post`);
    allowedKeys(value.post.bloom, setOf(FIELDS.bloom), `${label}.post.bloom`);
    for (const key of FIELDS.bloom) requireFinite(value.post.bloom[key], `${label}.post.bloom.${key}`, ...LIMITS.bloom[key]);
  }
  if (value.lighting !== undefined && value.lighting !== null) validateLighting(value.lighting, `${label}.lighting`);
  if (value.dayNight !== undefined && value.dayNight !== null) {
    allowedKeys(value.dayNight, setOf(FIELDS.dayNight), `${label}.dayNight`);
    requireFinite(value.dayNight.cycleSeconds, `${label}.dayNight.cycleSeconds`, ...LIMITS.dayNight.cycleSeconds);
    requireFinite(value.dayNight.phaseOffset, `${label}.dayNight.phaseOffset`, ...LIMITS.dayNight.phaseOffset);
    for (const key of ["day", "night"]) {
      const look = value.dayNight[key];
      allowedKeys(look, setOf(FIELDS.dayNightLook), `${label}.dayNight.${key}`);
      if (look.sky !== null) {
        requireString(look.sky, `${label}.dayNight.${key}.sky`, { maximum: LIMITS.strings.skyId });
        if (!allowImportedMedia && !SKY_IDS.has(look.sky)) reject(`Unknown ${label}.dayNight.${key}.sky: ${String(look.sky)}`);
      }
      validateLighting(look.lighting, `${label}.dayNight.${key}.lighting`);
      requireString(look.background, `${label}.dayNight.${key}.background`, { maximum: LIMITS.strings.color });
    }
  }
}

function validateLighting(value, label) {
  allowedKeys(value, setOf(FIELDS.lighting), label);
  if (!ENUMS.lightingSources.includes(value.source)) reject(`${label}.source must be sky, studio, or hdri`);
  if (value.source === "hdri") {
    if (!HDRI_IDS.has(value.hdri)) reject(`Unknown ${label}.hdri: ${String(value.hdri)}`);
  } else if (value.hdri !== undefined) reject(`${label}.hdri is only valid for an hdri source`);
  for (const key of ["intensity", "yawDegrees", "backgroundIntensity", "backgroundBlur"]) requireFinite(value[key], `${label}.${key}`, ...LIMITS.lighting[key]);
}

function entityMap(entities) {
  const map = new Map();
  for (const entity of entities) {
    requireRecord(entity, "scene entity");
    requireStableId(entity.id, "entity id");
    if (!ENTITY_TYPES.has(entity.type)) reject(`Unsupported entity type: ${String(entity.type)}`);
    if (map.has(entity.id)) reject(`Duplicate entity id: ${entity.id}`);
    map.set(entity.id, entity);
  }
  return map;
}

function validateReferencesForEntity(entity, map, { spawning = false } = {}) {
  if (entity.parentId) {
    requireStableId(entity.parentId, `${entity.id}.parentId`);
    if (!map.has(entity.parentId)) reject(`Unknown parent entity: ${entity.parentId}`);
  }
  for (const behavior of entity.behaviors ?? []) {
    if (behavior.type === "look-at" && !map.has(behavior.targetId)) reject(`Unknown look-at target: ${behavior.targetId}`);
    if (behavior.type === "follow-spline") {
      const spline = map.get(behavior.splineId);
      if (!spline) reject(`Unknown spline: ${behavior.splineId}`);
      if (spline.type !== "spline") reject(`follow-spline target is not a spline: ${behavior.splineId}`);
    }
  }
  for (const interaction of entity.interactions ?? []) {
    for (const targetId of interaction.targetIds ?? []) {
      const target = map.get(targetId);
      if (!target) reject(`Unknown interaction target: ${targetId}`);
      if (interaction.type === "apply-impulse" && target.physics?.mode !== "dynamic") {
        reject(`apply-impulse target must be dynamic: ${targetId}`);
      }
    }
  }
  if (!spawning && entity.steering?.arrowId && !map.has(entity.steering.arrowId)) {
    reject(`Unknown steering arrow: ${entity.steering.arrowId}`);
  }
}

function validateGraph(definition) {
  if (definition.entities.length > MAX_AUTHORED_ENTITIES) {
    reject(`A live-authored scene supports at most ${MAX_AUTHORED_ENTITIES} entities`);
  }
  const map = entityMap(definition.entities);
  for (const entity of definition.entities) {
    if (entity.behaviors !== undefined) validateBehaviors(entity.behaviors, `${entity.id}.behaviors`);
    if (entity.interactions !== undefined) validateInteractions(entity.interactions, `${entity.id}.interactions`);
    if (entity.steering !== undefined) validateSteering(entity.steering, `${entity.id}.steering`);
    validateReferencesForEntity(entity, map);
  }
  for (const entity of definition.entities) {
    const seen = new Set([entity.id]);
    let parentId = entity.parentId;
    while (parentId) {
      if (seen.has(parentId)) reject(`Parenting would create a cycle involving ${entity.id}`);
      seen.add(parentId);
      parentId = map.get(parentId)?.parentId;
    }
  }
  if (definition.joints !== undefined) {
    if (!Array.isArray(definition.joints)) reject("Scene joints must be an array");
    const jointIds = new Set();
    for (const joint of definition.joints) {
      if (!isRecord(joint)) reject("Scene joints must contain objects");
      requireStableId(joint.id, "joint id");
      if (jointIds.has(joint.id)) reject(`Duplicate joint id: ${joint.id}`);
      jointIds.add(joint.id);
      if (!ENUMS.jointTypes.includes(joint.type)) reject(`Unsupported joint type: ${String(joint.type)}`);
      if (joint.bodyA === joint.bodyB) reject(`Joint ${joint.id} requires two different bodies`);
      for (const key of ["anchorA", "anchorB"]) {
        if (joint[key] !== undefined) requireVector(joint[key], 3, `joint ${joint.id}.${key}`, ...LIMITS.joint.anchor);
      }
      if (joint.type === "rope") requireFinite(joint.length, `joint ${joint.id}.length`, ...LIMITS.joint.length);
      else if (joint.length !== undefined) reject(`Only rope joints accept length: ${joint.id}`);
      if (joint.axis !== undefined) {
        if (joint.type !== "revolute" && joint.type !== "prismatic") reject(`Only revolute and prismatic joints accept axis: ${joint.id}`);
        requireVector(joint.axis, 3, `joint ${joint.id}.axis`, ...LIMITS.joint.axis);
        if (Math.hypot(...joint.axis) === 0) reject(`Joint ${joint.id} axis cannot be zero`);
      }
      for (const key of ["frameRotationDegreesA", "frameRotationDegreesB"]) {
        if (joint[key] === undefined) continue;
        if (joint.type !== "fixed") reject(`Only fixed joints accept frame rotations: ${joint.id}`);
        requireVector(joint[key], 3, `joint ${joint.id}.${key}`, ...LIMITS.joint.frameRotationDegrees);
      }
      const bodyA = map.get(joint.bodyA);
      const bodyB = map.get(joint.bodyB);
      if (!bodyA || !bodyB) reject(`Joint ${String(joint.id)} references an unknown body`);
      if (!bodyA.physics || !bodyB.physics) reject(`Joint ${String(joint.id)} requires two physics entities`);
      if (bodyA.physics.mode === "trigger" || bodyB.physics.mode === "trigger") reject(`Joint ${String(joint.id)} cannot connect trigger bodies`);
      if (bodyA.physics.mode !== "dynamic" && bodyB.physics.mode !== "dynamic") reject(`Joint ${String(joint.id)} requires at least one dynamic body`);
    }
  }
  if (definition.rules !== undefined && definition.rules !== null) {
    const rules = requireRecord(definition.rules, "scene rules");
    assertRulesDefinition(rules, new Set(map.keys()));
    if (rules.rescue) {
      const plane = map.get(rules.rescue.planeId), body = map.get(rules.subjectId);
      if (plane.parentId || plane.physics || body.physics?.mode !== "dynamic") {
        reject("Rescue needs a visual airplane at the scene root and a dynamic subject");
      }
    }
    const collectibleIds = new Set(rules.collectibles?.triggerIds ?? []);
    if (rules.collectibles?.tag) {
      for (const entity of map.values()) if (entity.tags?.includes(rules.collectibles.tag)) collectibleIds.add(entity.id);
    }
    if (rules.collectibles?.targetCount > collectibleIds.size) reject("Rules collectible target exceeds the resolved inventory");
  }
}

function validateSpawnReferences(entity, entities) {
  const map = entityMap(entities);
  // Parent, look-at, spline and interaction references are resolved synchronously by a
  // browser transaction. They must already exist before this command, not merely appear in
  // a later command in the same batch. Steering arrows are soft during spawn and checked on
  // the final graph, which preserves the runtime's documented arrow-then-subject batching.
  validateReferencesForEntity(entity, map, { spawning: true });
}

function validateUpdateReferences(entity, entities) {
  const map = entityMap(entities);
  map.set(entity.id, entity);
  validateReferencesForEntity(entity, map, { spawning: true });
  const seen = new Set([entity.id]);
  let parentId = entity.parentId;
  while (parentId) {
    if (seen.has(parentId)) reject(`Parenting would create a cycle involving ${entity.id}`);
    seen.add(parentId);
    parentId = map.get(parentId)?.parentId;
  }
}

function applyCommand(definition, command) {
  requireRecord(command, "command");
  const entities = definition.entities;

  if (command.op === "spawn") {
    allowedKeys(command, new Set(["op", "entity"]), "spawn command");
    const entity = command.entity;
    validateEntityFields(entity, "spawn.entity");
    if (entities.some((existing) => existing.id === entity.id)) reject(`Entity id already exists: ${entity.id}`);
    validateSpawnReferences(entity, entities);
    entities.push(structuredClone(entity));
    return { op: "spawn", id: entity.id };
  }

  if (command.op === "update") {
    allowedKeys(command, new Set(["op", "id", "patch"]), "update command");
    requireStableId(command.id, "update entity id");
    const index = entities.findIndex((entity) => entity.id === command.id);
    if (index === -1) reject(`Unknown entity: ${command.id}`);
    const current = entities[index];
    validatePatchFields(current, command.patch, "update.patch");
    const next = mergeEntityPatch(current, command.patch);
    validateUpdatedEntity(next, `entity ${command.id}`);
    validateUpdateReferences(next, entities);
    entities[index] = next;
    return { op: "update", id: command.id };
  }

  if (command.op === "remove") {
    allowedKeys(command, new Set(["op", "id"]), "remove command");
    requireStableId(command.id, "remove entity id");
    if (!entities.some((entity) => entity.id === command.id)) reject(`Unknown entity: ${command.id}`);
    const removedSet = entitySubtreeIds(entities, command.id);
    definition.entities = entities.filter((entity) => !removedSet.has(entity.id));
    if (Array.isArray(definition.joints)) {
      definition.joints = definition.joints.filter((joint) => !removedSet.has(joint.bodyA) && !removedSet.has(joint.bodyB));
    }
    return { op: "remove", ids: [...removedSet] };
  }

  if (command.op === "set-environment") {
    allowedKeys(command, new Set(["op", "environment"]), "set-environment command");
    validateEnvironmentBlock(command.environment, "set-environment.environment");
    definition.environment = { ...(definition.environment ?? {}), ...structuredClone(command.environment) };
    return { op: "set-environment" };
  }

  if (command.op === "attach-behavior" || command.op === "detach-behavior") {
    allowedKeys(command, new Set(["op", "id", command.op === "attach-behavior" ? "behavior" : "behaviorId"]), "behavior command");
    requireStableId(command.id, "behavior entity id");
    const entity = entities.find(entry => entry.id === command.id);
    if (!entity) reject(`Unknown entity: ${command.id}`);
    entity.behaviors ??= [];
    if (command.op === "attach-behavior") {
      validateBehaviors([command.behavior], "behavior");
      const modulationError = modulateTargetError(command.behavior, entity);
      if (modulationError) reject(modulationError);
      if (entity.behaviors.some(entry => entry.id === command.behavior.id)) reject(`Duplicate behavior: ${command.behavior.id}`);
      entity.behaviors.push(structuredClone(command.behavior));
    } else {
      requireStableId(command.behaviorId, "behavior id");
      const index = entity.behaviors.findIndex(entry => entry.id === command.behaviorId);
      if (index < 0) reject(`Unknown behavior: ${command.behaviorId}`);
      entity.behaviors.splice(index, 1);
    }
    validateUpdatedEntity(entity, `entity ${command.id}`);
    return { op: command.op, id: command.id };
  }

  if (["add-joint", "update-joint", "remove-joint"].includes(command.op)) {
    const adding = command.op === "add-joint";
    allowedKeys(command, new Set(adding ? ["op", "joint"] : command.op === "update-joint" ? ["op", "id", "patch"] : ["op", "id"]), "joint command");
    const id = adding ? command.joint?.id : command.id;
    requireStableId(id, "joint id");
    definition.joints ??= [];
    const index = definition.joints.findIndex(joint => joint.id === id);
    if (adding ? index >= 0 : index < 0) reject(`${adding ? "Duplicate" : "Unknown"} joint: ${id}`);
    if (command.op === "remove-joint") definition.joints.splice(index, 1);
    else {
      const values = adding ? command.joint : command.patch;
      allowedKeys(values, new Set(FIELDS.joint.filter((key) => adding || key !== "id")), "joint");
      const joint = { ...(adding ? {} : definition.joints[index]), ...structuredClone(values), id };
      if (adding) definition.joints.push(joint); else definition.joints[index] = joint;
    }
    return { op: command.op, id };
  }

  reject(`Unsupported command for document editing: ${String(command.op)}`);
}

/** Full writes use the same authored-field and graph checks as incremental writes. */
export function validateStoredSceneDefinition(definition, previousDefinition) {
  assertWorldDefinition(definition);
  validateJsonValue(definition, "scene");
  // A complete authored document may refer to imported media registered by its store. The
  // browser resolves those resources; the curated-only live-command policy stays separate.
  if (definition.environment !== undefined) validateEnvironmentBlock(definition.environment, "scene.environment", true);
  const previous = new Map((previousDefinition?.entities ?? []).map(entity => [entity.id, entity]));
  for (const entity of definition.entities) validateEntityFields(entity, `entity ${entity.id}`, true, previous.get(entity.id));
  assertMeshSceneBudget(definition.entities);
  validateGraph(definition);
}

export function applyCommands(definition, commands) {
  if (!Array.isArray(commands) || commands.length === 0) reject("At least one command is required");
  validateJsonValue(commands, "commands");
  if (!isRecord(definition)) reject("Scene definition must be an object");
  if (definition.schema !== WORLD_SCHEMA) reject(`Scene schema must be ${WORLD_SCHEMA}`);
  if (!Array.isArray(definition.entities)) reject("Scene entities must be an array");
  try {
    assertAuthoredWorldEntityNamespaces(definition);
    for (const command of commands) assertAuthoredSceneCommandNamespaces(command);
  } catch (error) {
    reject(error instanceof Error ? error.message : String(error));
  }
  const next = structuredClone(definition);
  entityMap(next.entities);
  const resolvedCommands = [];
  const outputs = commands.map((command) => {
    const resolved = materializeMeshCommand(command, next.entities);
    const output = applyCommand(next, resolved);
    resolvedCommands.push(resolved);
    // Match the runtime's pre-allocation budget at each step, including temporary peaks
    // in a batch. A whole-mesh update avoids a spawn-before-remove peak entirely.
    assertMeshSceneBudget(next.entities);
    return output;
  });
  validateGraph(next);
  const serializedBytes = new TextEncoder().encode(JSON.stringify(next)).byteLength;
  if (serializedBytes > MAX_DEFINITION_BYTES) {
    reject(`A live-authored scene supports at most ${MAX_DEFINITION_BYTES} serialized bytes`);
  }
  return { definition: next, outputs, resolvedCommands };
}

/** A short human sentence for a change, used when the caller supplies no intent. */
export function describeCommands(commands, outputs) {
  if (commands.length === 1) {
    const [command] = commands;
    if (command.op === "spawn") return `added ${command.entity.label ?? command.entity.type} ${outputs[0]?.id ?? ""}`.trim();
    if (command.op === "remove") return `removed ${outputs[0]?.ids?.join(", ") ?? command.id}`;
    if (command.op === "update") return `changed ${command.id}`;
    if (command.op === "set-environment") return "changed the environment";
  }
  return `applied ${commands.length} changes`;
}
import { validateVehicleDefinition } from "./vehicle-definition.mjs";
import { validateWanderDefinition } from "./steering-wander.mjs";
