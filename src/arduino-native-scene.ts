import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import { ARDUINO_CAN_ROTATION_TAG, ARDUINO_CAN_SUPPORT_TAG } from "./arduino-can-contacts";
import type { AgentWorldRulesDefinition } from "./agent-world-rules";
import motion from "./content/arduino-human-motion.json";
import evidence from "./content/arduino-native.json";
import airplane from "./content/suzanne-airplane.json";
import { NATIVE_BALL_MAX_TORQUE, NATIVE_BALL_REFERENCE_HZ } from "./native-ball-mouse-drive";

export const ARDUINO_RESCUE_PLANE = "arduino-airplane";
export const ARDUINO_CONTROLS_SOURCE = "/assets/ports/arduino-native/controls-v1.json";
export const ARDUINO_MATERIALS_SOURCE = "/assets/ports/arduino-native/materials-v1.json";
export const ARDUINO_METAL03_VARIANTS_SOURCE = "/assets/ports/arduino-native/metal03-variants-v1.json";
export const ARDUINO_METAL03_TAG = "arduino-level3-metal03-wall";
export const ARDUINO_METAL03_VARIANTS = ["a", "b", "c"].map(variant => ({
  id: "arduino-metal03-normal-" + variant,
  label: "Metal03 " + variant.toUpperCase(),
}));

const FINISH_RED = "#ff0000";
const HALFWAY_BLUE = "#0000ff";
const FLOOR_REPEAT: [number, number] = [6, 6];
// Level 1 uses Newton's tolerance. Fit the Level 2 Z edges to the tick-90
// seam release and both wall rebounds in the isolated contact replay.
const ARDUINO_WALL_EDGE_RADII = [1 / 1024, .001225] as const;
const LEVEL_ONE_LIP_RADIUS = .00121;
const LEVEL_ONE_LIP_REBOUND = .37;
const LEVEL_ONE_FLOOR_REBOUND = .39;
// dgDynamicBody normalizes .1045 to a loss of .00209 per update.
// Rapier retains 1 / (1 + damping * dt); use the equivalent at 60 Hz.
const newtonDamping = (coefficient: number) => NATIVE_BALL_REFERENCE_HZ * (1 / (1 - coefficient * .02) - 1);
const NEWTON_LINEAR_DAMPING = newtonDamping(motion.nativeProbe.linearDamping);
const NEWTON_ANGULAR_DAMPING = newtonDamping(motion.nativeProbe.angularDamping);

// Rapier fit to the Level 3 platform lap and both short course replays.
const LEVEL_THREE_DAMPING = .123;
const LEVEL_THREE_EDGE_RADIUS = .0017;

function sphereInertia(radius: number, mass: number): AgentWorldVector3 {
  const inertia = .7 * mass * 2 * radius ** 2 / 12;
  return [inertia, inertia, inertia];
}

// Level 3 has one unit-mass player, identical cans and fixed scenery.
// Newton's heavy-body preconditioner caps their 100:1 contact ratio at 25:1.
// Scaling both mass and inertia preserves the free and equal-can response.
// This equivalence would break for Level 2's 0.2-mass humans.
function levelThreeCanPhysics(scale: number, playerMass: number) {
  const mass = Math.max(.01, playerMass / 25);
  const radius = .2 * scale, height = .5 * scale;
  const transverse = .7 * mass * (radius ** 2 + height ** 2) / 12;
  // PhysGeom rolls the Newton cylinder by 90 degrees about Z. Swap X and Y.
  const principalInertia: AgentWorldVector3 = [.7 * mass * 2 * radius ** 2 / 12, transverse, transverse];
  return {
    mode: "dynamic" as const, mass, principalInertia,
    linearDamping: NEWTON_LINEAR_DAMPING, angularDamping: NEWTON_ANGULAR_DAMPING,
    // Rapier has one coefficient. The static value fits the two raised strikes.
    // Retain Newton's elasticity. A higher value fits one collapse order
    // but increases the height error in native creation order.
    friction: .9, restitution: .4,
  };
}

// PhysGeom::matrix_setMass uses the radius on each axis. CLSceneEditor
// never calls loadPhysmat, so both pairs retain the Newton defaults.
export function arduinoContacts(scale: number, levelIndex?: number) {
  const damping = levelIndex === 0 ? NEWTON_LINEAR_DAMPING : levelIndex === 2 ? LEVEL_THREE_DAMPING : undefined;
  const ball = {
    mode: "dynamic" as const, material: "ball" as const, mass: 1,
    principalInertia: sphereInertia(.3 * scale, 1),
    linearDamping: damping ?? motion.nativeProbe.linearDamping,
    angularDamping: damping ?? motion.nativeProbe.angularDamping,
    friction: .5, restitution: .4,
  };
  const surface = { mode: "static" as const, friction: .5, restitution: .4 };
  const ground = {
    ...surface, material: "ground" as const,
    // The measured flat-floor rebound is lower than the native side-wall rebound.
    restitution: levelIndex === 0 ? LEVEL_ONE_FLOOR_REBOUND ** 2 / ball.restitution : surface.restitution,
  };
  return { ball, ground, wall: { ...surface, material: "wall" as const } };
}

function withArduinoMaterial(entity: AgentWorldEntityDefinition, levelIndex: number): AgentWorldEntityDefinition {
  const { id, material, tags } = entity;
  if ((id === "ballz-floor" || id === "archive-level3-floor") && material?.texture) {
    // TV3D passes six repeats on both axes. Its unbumped checker uses the
    // default diffuse multiplier (0.15 in linear color, approximately #6c6c6c).
    return { ...entity, material: {
      ...material,
      color: levelIndex === 1 ? "#6c6c6c" : material.color,
      texture: { ...material.texture, repeat: FLOOR_REPEAT },
      ...(material.normalTexture && { normalTexture: { ...material.normalTexture, repeat: FLOOR_REPEAT } }),
    } };
  }
  if (levelIndex === 1 && tags?.includes("wall")) {
    return { ...entity, material: { ...material, normalTexture: { id: "arduino-wood03-normal" } } };
  }
  if (levelIndex === 2 && tags?.includes("platform")) {
    // $, M and r retain the shared Two Way diffuse map via the T branch.
    // Their Metal03 normal filename does not resolve in the archive.
    return {
      ...entity,
      material: { color: "#ffffff", roughness: .54, metalness: .02, texture: { id: "two-way" } },
      tags: [...tags, ARDUINO_METAL03_TAG],
    };
  }
  return entity;
}

export function composeArduinoRules(
  definition: AgentWorldDefinition,
  rules: AgentWorldRulesDefinition,
  levelIndex: number,
  scale: number,
): AgentWorldEntityDefinition[] {
  const data = evidence.levels[levelIndex];
  const [width, depth] = data.size;
  const native = ([x, y, z]: number[]): AgentWorldVector3 => [(x - width / 2) * scale, y * scale, (z - depth / 2) * scale];
  const subject = rules.subjectId;
  const presentation = rules.presentation;
  const finish = rules.finish?.triggerId;
  const half = rules.checkpoints?.find(gate => /half/i.test(gate.triggerId))?.triggerId;
  if (!subject || !presentation || !finish || !half) throw Error("ArduinoGUI expects a ball, halfway gate and finish gate");

  const spawn = native([5, 2, 5]);
  const takeoff = [[30, .5, 5], [30, .5, 10], [32, 2, 20], [36, 4, 30]].map(native);
  rules.spawn = { entityId: subject, position: spawn };
  rules.rescue = { planeId: ARDUINO_RESCUE_PLANE, belowY: -5 * scale, minimumY: -7 * scale, takeoff, nodesPerSecond: 1.5, retargetUpdates: 26, catchRadius: 5 * scale };
  rules.scoring = { mode: "collectible-percent-per-lap-time", timeUnit: "milliseconds", scale: 1e8 };
  rules.collectibles = { tag: "collectible", requiredToFinish: false, proximityRadius: .6 * scale };
  rules.checkpoints = [{ triggerId: half, label: "Demi-tour source", centerOnly: true }];
  rules.finish = { triggerId: finish, centerOnly: true };
  presentation.hud = { fields: ["time", "score", "lap", "last-lap"], score: "source-lap-score", clock: "lap", ringTokens: true };
  presentation.lastLapTrace = true;
  presentation.camera = {
    mode: "arena-orbit", position: native([0, 10, -10]), target: native([10, 5, 10]), fov: 60, smoothing: 12,
    orbit: { center: native([width / 2, 0, depth / 2]), radius: (Math.hypot(width / 2, depth / 2) + 4) * scale, elevationDegrees: 15, radialElevationDegrees: 40 },
  };

  const player = definition.entities.find(entity => entity.id === subject);
  const arrow = player?.steering?.arrowId;
  const radius = .3 * scale;
  const contacts = arduinoContacts(scale, levelIndex);
  // The continuous ArduinoGUI sessions have no countdown. Leaving these
  // generated race glyphs in place makes the play layer's teardown look like
  // an authored visibility edit and prevents the source from restarting.
  // The Cup adds containment scenery, solid posts and a second crowd. The
  // source has visual posts only and its ten Level 2 humans are individual bodies.
  const cupTags = new Set(["collectible", "countdown", "platform-top", "post", "gate-post", "start", "pylon", "terrain", "plinth"]);
  const entities = definition.entities.filter(entity =>
    !entity.tags?.some(tag => cupTags.has(tag)) && entity.id !== "ballz-humans" && entity.type !== "point-light"
    && entity.id !== half && entity.id !== finish && entity.id !== `${half}-glow` && entity.id !== `${finish}-glow`)
    .map(entity => {
      if (entity.id === "ballz-lap-display") return { ...entity, visible: false };
      if (entity.tags?.includes("wall") && entity.transform?.position) {
        const [x, , z] = entity.transform.position;
        // Both T blocks under the start share a northern lip. Their measured
        // vertical bounce is weaker than the side-wall impacts on the track.
        const startLip = levelIndex === 0
          && Math.abs(z - spawn[2] - scale / 2) < 1e-6
          && Math.abs(Math.abs(x - spawn[0]) - scale / 2) < 1e-6;
        return withArduinoMaterial({
          ...entity, transform: { position: [x, scale / 2, z] },
          // A tiny inset-rounded Rapier collider reproduces the outward
          // landing normals measured at the original T/Z block joins.
          physics: levelIndex < 2
            ? {
              ...contacts.wall,
              boxEdgeRadius: (startLip ? LEVEL_ONE_LIP_RADIUS : ARDUINO_WALL_EDGE_RADII[levelIndex]) * scale,
              // Rapier combines the two authored coefficients by geometric mean.
              ...(startLip && { restitution: LEVEL_ONE_LIP_REBOUND ** 2 / contacts.ball.restitution }),
            }
            : contacts.wall,
          geometry: { width: scale, height: scale, depth: scale },
        }, levelIndex);
      }
      if (entity.id === "archive-level3-floor" || entity.id === "ballz-floor") {
        // addFloor(size.x) is square even on the 19-row map. PhysGeom
        // creates a two-unit box one unit below the plane.
        return withArduinoMaterial({
          ...entity, transform: { position: native([width / 2, -1, width / 2]) },
          geometry: { width: width * scale, height: 2 * scale, depth: width * scale },
          physics: contacts.ground,
        }, levelIndex);
      }
      if (entity.tags?.includes("platform")) {
        return withArduinoMaterial({
          ...entity, physics: { ...contacts.ground, boxEdgeRadius: LEVEL_THREE_EDGE_RADIUS * scale },
        }, levelIndex);
      }
      if (entity.id === subject) return {
        ...entity, transform: { ...entity.transform, position: spawn },
        geometry: { radius, radialSegments: 32 }, physics: contacts.ball,
        ...(entity.steering && { steering: {
          ...entity.steering, driveMode: "torque" as const, force: NATIVE_BALL_MAX_TORQUE * scale ** 2,
          jumpImpulse: 275 * scale / NATIVE_BALL_REFERENCE_HZ,
        } }),
      };
      if (entity.parentId === subject && entity.type === "model") return { ...entity, asset: { id: "archive-suzanne2-super-cage", fitSize: 2 * radius } };
      if (entity.id === arrow) return { ...entity, asset: { id: "archive-ballfire", fitSize: 1.8 * radius }, transform: { ...entity.transform, position: spawn } };
      return withArduinoMaterial(entity, levelIndex);
    });

  // TV3D's offset-bump pass uses a range fade even when CLLight changes
  // the attenuation coefficients. Keep Three's range fade and match the
  // previous Web exposure at the authored height: 2.08 / 20².
  for (const [index, coordinate] of [8, 32].entries()) {
    entities.push({
      id: `arduino-point-${index + 1}`, label: `pointlight${index + 1}`, type: "point-light",
      transform: { position: native([coordinate, 20, coordinate]) }, distance: 40 * scale,
      intensity: .0052, decay: 0, marker: false, material: { color: "#ffffff" },
      tags: ["lighting", "source-position", "adapted-exposure"],
    });
  }
  if (levelIndex === 2) {
    // The NightSky probe and distance-attenuated point lamps leave the
    // arrow surfaces too dark in PBR. The archived screenshot has a bright
    // overhead key across the board while the background stays near-black.
    entities.push({
      id: "arduino-level3-key", type: "directional-light", label: "Éclairage du plateau",
      transform: { position: [-4, 24, 8] },
      material: { color: "#fff5e0" }, intensity: 2.6, castShadow: true,
    });
  }

  for (const [index, point] of data.rings.entries()) {
    const id = `arduino-ring-${String(index + 1).padStart(2, "0")}`;
    entities.push({
      id, label: `Anneau ${index + 1} · Zorro`, type: "sphere", transform: { position: native(point) },
      geometry: { radius: .45 * scale, radialSegments: 32 },
      material: { color: "#ffffff", roughness: .32, texture: { id: "arduino-ring" }, normalTexture: { id: "arduino-ring-normal" } },
      physics: { mode: "trigger" }, castShadow: false, tags: ["collectible", "arduino-ring"],
      behaviors: [{ type: "spin", axis: "y", speedDegrees: 50 }],
      interactions: [{ id: "collect", type: "toggle-visibility", targetIds: [id] }],
    });
  }
  for (const [id, a, b] of [[half, data.gates.H, data.gates.h], [finish, data.gates.F, data.gates.f]] as const) {
    const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz);
    entities.push({
      id, type: "box", label: id === half ? "Volume natif · demi-tour" : "Volume natif · arrivée",
      transform: { position: native([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]) },
      geometry: { width: (Math.abs(dx) + .1 * Math.abs(dz) / length) * scale, height: 10 * scale, depth: (Math.abs(dz) + .1 * Math.abs(dx) / length) * scale },
      material: { opacity: 0 }, castShadow: false, physics: { mode: "trigger" }, tags: ["native-lap-zone"],
    });
    // BuildASCIIScene calls addMesh (no Newton body) at each cell center.
    for (const [index, point] of [a, b].entries()) {
      const isFinish = id === finish;
      entities.push({
        id: `${id}-post-${index + 1}`, type: "cylinder", label: isFinish ? "Tour d’arrivée" : "Tour de demi-tour",
        transform: { position: native(point) },
        geometry: { radius: .2 * scale, height: 2 * scale, radialSegments: 8 },
        material: { color: isFinish ? FINISH_RED : HALFWAY_BLUE, roughness: .48 },
        tags: ["gate-post", isFinish ? "finish" : "half"],
      });
    }
  }

  entities.push(
    { id: ARDUINO_RESCUE_PLANE, label: "Avion de secours", type: "group", transform: { position: takeoff[0] }, tags: ["arduino-airfield"] },
    {
      id: "arduino-airplane-model", parentId: ARDUINO_RESCUE_PLANE, label: "AirplaneLP · TVM", type: "model",
      asset: { ...airplane.model, format: "graphysx-mesh-json" }, transform: { scale: [scale, scale, scale], rotationDegrees: [0, 180, 0] }, castShadow: false,
    },
    {
      id: "arduino-runway", label: "Piste de décollage · ArduinoGUI", type: "box",
      transform: { position: native([30, 0, 15]), rotationDegrees: [0, 90, 0] },
      geometry: { width: 24 * scale, height: .1 * scale, depth: 4 * scale },
      material: { color: "#ffffff", texture: { id: "arduino-runway" } }, physics: { mode: "static", material: "ground" },
      tags: ["arduino-airfield"],
    },
  );
  for (let i = 0; i < 10; i++) {
    entities.push({
      id: `arduino-coke-${i + 1}`, label: `Cylindre Coke ${i + 1}`, type: "cylinder",
      transform: { position: native([5, .5 + i, 7.5]) },
      geometry: { radius: .2 * scale, height: .5 * scale, radialSegments: 16 },
      material: { color: "#ffffff", texture: { id: "arduino-coke" } },
      physics: levelIndex === 2 ? levelThreeCanPhysics(scale, contacts.ball.mass) : { mode: "dynamic", mass: .01 },
      ...(levelIndex === 2 && { tags: [ARDUINO_CAN_ROTATION_TAG, ARDUINO_CAN_SUPPORT_TAG] }),
    });
  }
  const { spawnInset, spawnY, radius: humanRadius, mass, force } = motion.actor;
  // The archived Level 2 draws both horizontal coordinates from the board's X extent.
  const spawnCoordinate = () => spawnInset + Math.random() * (width - 2 * spawnInset);
  for (let i = 0; i < data.humanCount; i++) {
    const id = `arduino-human-${i + 1}`;
    entities.push(
      {
        id, label: `Humain en flammes ${i + 1}`, type: "sphere",
        transform: { position: native([spawnCoordinate(), spawnY, spawnCoordinate()]) },
        geometry: { radius: humanRadius * scale, radialSegments: 24 }, material: { color: HALFWAY_BLUE, roughness: .6 },
        physics: {
          ...contacts.ball, material: "human", mass,
          // Newton's static friction is 0.9. Rapier's single coefficient
          // uses this calibrated value for the light human's rolling contact.
          friction: .9,
          principalInertia: sphereInertia(humanRadius * scale, mass),
          // Match free spin after release. Keep the tested linear wander response.
          angularDamping: NEWTON_ANGULAR_DAMPING,
        },
        steering: {
          force: force * scale,
          wander: { seed: Math.floor(Math.random() * 2 ** 32), turnEveryTicks: motion.turn.turnEveryTicks, maxTurnDegrees: motion.turn.maxTurnDegrees },
        },
      },
      {
        id: `${id}-flame`, parentId: id, type: "group", label: "Flamme TV3D · 15 i/s",
        billboardCycle: "tv3d-fire", transform: { scale: [2 * scale, 2 * scale, 2 * scale] },
      },
    );
  }
  return entities;
}
