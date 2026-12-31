import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { PlatformHost } from "./platform-host";
import data from "./content/ballz2015-early.json";
import rings from "./content/ballz-ring-field.json";
import flightSource from "./content/ballz2015-stockroom.json";
import { ballz2015FireEntity, ballz2015LiftEntities } from "./ballz2015-host-scene";
import { BALLZ2015_LIFT_TEST_DRIVER, ballz2015LiftJoint } from "./ballz2015-slider";
import { BALLZ2015_PICKUP_PRESET } from "./agent-world-native-particles";
import { NATIVE_BALL_REFERENCE_HZ } from "./native-ball-mouse-drive";

export const BALLZ2015_EARLY_ID = "archive-ballz2015-early";
export const EARLY_RING_PREFIX = "early-ring-";
const { placements, gameplay } = data;
const ringTag = "early-collectible";
const reflect = ([x, y, z]: number[]): AgentWorldVector3 => [x, y, -z || 0];
export const earlyChaseOffset = reflect(data.authoring.chase.offset);
export const earlyChaseFov = data.authoring.chase.fov;
const tag = "ballz2015-early";
const placementTag = (name: string) => [tag, "source-placement", name];

export function earlyRingIndex(id: string): number | null {
  const suffix = id.startsWith(EARLY_RING_PREFIX) ? id.slice(EARLY_RING_PREFIX.length) : "";
  return /^\d+$/.test(suffix) && Number.isSafeInteger(Number(suffix)) ? Number(suffix) : null;
}

export function earlyRingEntity(index: number, position: AgentWorldVector3, recorded = false): AgentWorldEntityDefinition {
  return {
    id: EARLY_RING_PREFIX + index, type: "sphere", label: "Anneau " + (index + 1) + (recorded ? " · relevé" : " · XML"),
    transform: { position }, geometry: { radius: gameplay.ringRadius },
    material: { color: "#ffff00", emissive: "#9e7a00", emissiveIntensity: .35 },
    tags: [tag, recorded ? "recorded-anneau" : "companion-xml-draft", ringTag],
    physics: { mode: "trigger" },
    interactions: [{ id: "collect", type: "toggle-visibility", label: "Ramasser", targetIds: [EARLY_RING_PREFIX + index] }],
  };
}

/** The C++ writer appends point attributes in the native left-handed coordinates. */
export function encodeEarlyRingXml(points: readonly AgentWorldVector3[]): string {
  const { root, element } = data.authoring;
  const body = points.map(point => {
    if (!point.every(Number.isFinite)) throw new Error("Position d’anneau invalide.");
    const [x,y,z] = reflect(point);
    return `    <${element} x="${x}" y="${y}" z="${z}" />`;
  });
  return ['<?xml version="1.0" ?>', `<${root}>`, ...body, `</${root}>`, ""].join("\n");
}

function cube(id: string, label: string, position: number[], size: number, texture: string, mass = 0, color = "#ffffff"): AgentWorldEntityDefinition {
  return {
    id, type: "box", label, transform: { position: reflect(position) },
    geometry: { width: size, height: size, depth: size },
    material: { color, texture: { id: texture } },
    physics: mass ? { mode: "dynamic", mass, material: "default" } : { mode: "static", material: "wall" },
    tags: [...placementTag("cube"), "early-wood"],
  };
}

function planets(): AgentWorldEntityDefinition[] {
  return placements.planets.map(planet => {
    const clouds = planet.name === "EarthClouds";
    const moon = planet.name === "Moon";
    // The old constructor uses different positions and no active Earth tilt.
    // The Web integrates the two per-update rotations at 60 Hz and the Moon
    // orbit at 3 degrees/sec using the direction of the reflected source pose.
    const position = reflect(planet.position);
    return {
      id: "early-planet-" + planet.name.toLowerCase(), label: planet.name, type: "sphere",
      transform: { position },
      geometry: { radius: planet.radius, radialSegments: 48 },
      material: { color: "#ffffff", texture: { id: clouds ? "earth-clouds-alpha" : planet.texture }, roughness: 1, metalness: 0 },
      ...(clouds ? { castShadow: false, receiveShadow: false } : {}),
      ...(planet.spin ? { behaviors: [{ type: "spin", axis: "y", speedDegrees: -planet.spin }] } : moon ? {
        behaviors: [{ type: "orbit", axis: "y", center: [-10, 0, 0], radius: 8,
          speedDegrees: 3, phaseDegrees: Math.atan2(position[2], position[0] + 10) * 180 / Math.PI }],
      } : {}),
      tags: placementTag("planet"),
    };
  });
}

export function buildBallz2015Early(): AgentWorldDefinition {
  const { formation, referenceCube, referenceModel, testKinematic, finish, marker, column, pile, airplane, ball } = placements;
  const { atmosphere } = data;
  const skyLighting = { source: "sky", yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 } as const;
  const { flight } = flightSource;
  const reference = data.models.find(model => model.id === "ballz2015-ref-cube-native")!;
  const finishModel = data.models.find(model => model.id === "ballz2015-finish-native")!;
  const entities: AgentWorldEntityDefinition[] = [
    { id: "early-ambient", type: "ambient-light", intensity: 1.1, material: { color: "#c4dced" } },
    { id: "early-key", type: "directional-light", intensity: 2.5, transform: { position: [30, 45, 35] }, material: { color: "#fff1da" }, castShadow: false },
    cube("early-ref-cube", "RefCube · cube TV3D", referenceCube.position, referenceCube.size, "two-way", referenceCube.mass),
    // The constructor names it TestKinematic but explicitly creates a dynamic PHYSICALL body.
    cube("early-test-kinematic", "TestKinematic · cube d’essai", testKinematic.position, testKinematic.size, "two-way", testKinematic.mass),
    {
      id: "early-ref-model", label: "RefCubeBlender · export TVM", type: "model",
      transform: { position: reflect(referenceModel.position) }, asset: { id: reference.id, url: reference.url, format: "graphysx-mesh-json" },
      physics: { mode: "dynamic", mass: referenceModel.mass, collider: "convex-hull" }, tags: [...placementTag("reference"), "early-wood"],
    },
    {
      id: "early-finish", label: "Finish · plaque TVM", type: "model",
      transform: { position: reflect(finish) }, asset: { id: finishModel.id, url: finishModel.url, format: "graphysx-mesh-json" },
      physics: { mode: "static", collider: "trimesh", material: "finish", friction: gameplay.finishFriction[0], restitution: gameplay.finishElasticity },
      tags: placementTag("finish"),
    },
    cube("early-marker", "NoWhere · repère caméra", marker.position, marker.size, "two-way"),
    {
      id: BALLZ2015_LIFT_TEST_DRIVER, type: "sphere", label: "BallZShell · bille 0,02",
      transform: { position: reflect(ball.position) }, geometry: { radius: ball.radius, radialSegments: 24 },
      material: { color: "#b9eaff", opacity: .35, roughness: .18 },
      physics: { mode: "dynamic", material: "ball", mass: ball.mass, friction: gameplay.finishFriction[0], restitution: gameplay.finishElasticity },
      // Rules identify the subject. The generic player tag would force play on every Studio undo.
      tags: [...placementTag("ball"), "early-bench-player"],
      steering: { driveMode: "torque", force: gameplay.maximumTorque, arrowId: "early-ball-control", arrowLift: 0,
        jumpImpulse: gameplay.jumpForce / NATIVE_BALL_REFERENCE_HZ, angularSpeedCap: 50 },
      interactions: [{ id: "jump", type: "play-sound", label: "Saut", sound: "jump", positional: false }],
    },
    {
      id: "early-ball-control", type: "sphere", label: "BallZCtrl",
      transform: { position: reflect(ball.position), rotationDegrees: [-90, 0, 0] },
      geometry: { radius: ball.radius * .85, radialSegments: 24 },
      material: { color: "#ffffff", texture: { id: "ballz2015-fire-arrow" } }, tags: placementTag("ball"),
    },
    {
      id: "early-pickup", type: "emitter", label: "Éclat de ramassage",
      emitter: { preset: BALLZ2015_PICKUP_PRESET, enabled: false },
      interactions: [{ id: "coin", type: "play-sound", label: "Son de pièce", sound: "coin", positional: false }],
    },
  ];
  for (let i = 0; i < formation.count; i++) {
    const [x, y, z] = formation.first;
    entities.push(cube("early-flyer-" + i, "Flyer" + i, [x + i * formation.spacing, y, z], formation.size, "zack", 0, i === 0 ? "#00ff00" : "#ffffff"));
  }
  for (let i = 0; i < column.count; i++) {
    const [x, y, z] = column.first;
    entities.push(cube("early-column-" + i, "Box" + i, [x, y + i, z], column.size, "spheres", column.mass));
  }
  for (let row = 0; row < pile.rows; row++) {
    const [x, y, z] = pile.base;
    for (let column = 0; column <= row; column++) {
      entities.push(cube("early-pile-" + row + "-" + column, "Triangle " + (row + 1) + "." + (column + 1), [
        x - pile.size * row / 2 + column * pile.size, y + (pile.rows - row) * pile.size, z,
      ], pile.size, "zack", pile.mass));
    }
  }
  entities.push(...ballz2015LiftEntities(true), ballz2015FireEntity(), ...planets());
  entities.push(
    {
      id: "early-zack", type: "plane", label: "Zack · panneau",
      transform: { position: [-20, 3, 30], rotationDegrees: [90, 0, 0] },
      geometry: { width: 8, depth: 6 }, material: { color: "#ffffff", texture: { id: "zack" }, side: "double" },
      tags: placementTag("billboard"),
    },
    {
      id: "early-airplane-path", type: "spline", label: "Spline.xml · trajet à sept points",
      material: { color: "#ffffff" },
      path: { ...flight.path, points: flight.path.points as AgentWorldVector3[] }, tags: placementTag("spline"),
    },
    {
      id: "early-airplane-carrier", type: "group", label: "AirplaneLP · suivi TV3D",
      transform: { position: reflect(airplane) },
      behaviors: [{ type: "follow-spline", splineId: "early-airplane-path", speed: gameplay.planeSpeed,
        loop: true, lookAheadNodes: flight.lookAheadNodes, orientToPath: true }], tags: placementTag("airplane"),
    },
    {
      id: "early-airplane", parentId: "early-airplane-carrier", label: "AirplaneLP.TVM", type: "model",
      asset: { id: "archive-xml-airplane-lp", format: "graphysx-mesh-json" }, tags: placementTag("airplane"),
    },
    // This lower catch floor is a Studio convenience for the experimental
    // falling cubes; the old C++ landscape render was commented.
    {
      id: "early-catch", type: "box", label: "Sol de récupération · Studio",
      transform: { position: [0, -18, -15] }, geometry: { width: 100, height: .5, depth: 100 },
      visible: false, physics: { mode: "static", material: "ground" }, tags: [tag, "adapted-catch-floor"],
    },
  );
  // The surviving Media/Anneaux.xml from the companion backup is a draft.
  // Keep its 60 original placements visible without assigning a race target.
  for (const [index, point] of rings.find(entry => entry.id === "draft")!.points.entries()) {
    entities.push(earlyRingEntity(index, reflect(point)));
  }
  return {
    schema: "graphysx.agent-world/v2", id: BALLZ2015_EARLY_ID, label: "BallZ2015 · le premier banc C++",
    environment: {
      background: "#10283c", sky: atmosphere.skies.night.id,
      dayNight: {
        cycleSeconds: atmosphere.dayMilliseconds / atmosphere.timeScale / 1000, phaseOffset: 0,
        day: { sky: atmosphere.skies.day.id, background: "#a3b8c6", lighting: { ...skyLighting, intensity: 1 } },
        night: { sky: atmosphere.skies.night.id, background: "#1d2a38", lighting: { ...skyLighting, intensity: .6 } },
      },
      envelope: { cameraFar: 420, fogNear: 130, fogFar: 360 },
      ground: { visible: false, grid: false, size: 100, color: "#243546", gridColor: "#496174" },
    },
    entities, joints: [ballz2015LiftJoint],
    rules: {
      schema: "graphysx.agent-rules/v1", subjectId: BALLZ2015_LIFT_TEST_DRIVER, completion: "manual",
      spawn: { entityId: BALLZ2015_LIFT_TEST_DRIVER, position: reflect(ball.position) },
      collectibles: { tag: ringTag, requiredToFinish: false, proximityRadius: ball.radius + gameplay.ringRadius, allOverlaps: true, pickupEmitterId: "early-pickup" },
      finish: { triggerId: "early-finish", contact: true, resetPosition: reflect(gameplay.finishReturn) },
      presentation: {
        sourceId: tag,
        camera: { mode: "follow", position: earlyChaseOffset, fov: earlyChaseFov, smoothing: 15 },
        hud: { fields: ["time", "score", "lap", "speed"], score: "collectibles", speed: "velocity" },
      },
    },
  };
}

export function frameBallz2015Early(host: PlatformHost, view: "overview" | "bench" | "planets" = "overview"): void {
  if (view === "bench") host.frameView([27, 23, 36], [0, 2, -6], 0);
  else if (view === "planets") host.frameView([-47, 22, 55], [-21, 15, 0], 0);
  else host.frameView([58, 55, 75], [2, 6, -18], 0);
}
