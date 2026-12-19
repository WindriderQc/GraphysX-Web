import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { AgentWorldTextureId } from "./agent-world-textures";
import { ARCHIVE_MILKYWAY_CONSTANTS as milkyWay } from "./archive-milkyway";
import { SUZANNE_SCALE, suzanneWorldPosition } from "./suzanne-airplane-scene";
import { NATIVE_BALL_MAX_TORQUE, NATIVE_BALL_REFERENCE_HZ } from "./native-ball-mouse-drive";
import motion from "./content/arduino-human-motion.json";
import { SCENE3D_DAMPING, SCENE3D_LANDING_TAG, SCENE3D_ROTATION_TAG } from "./scene3d-contacts";

export const SCENE3D_PLANET_TAG = "scene3d-planets";
export const SCENE3D_MUSIC_TAG = "scene3d-score-audio";
const sourceTag = "scene3d-host";
const scale = SUZANNE_SCALE;
const ballFriction = .8;
const ballRestitution = .5;

export function scene3dPlayerEntities(entities: AgentWorldEntityDefinition[], subjectId: string | undefined): AgentWorldEntityDefinition[] {
  const player = entities.find(entity => entity.id === subjectId);
  const steering = player?.steering;
  if (!player?.id || !steering) return entities;
  const radius = .3 * scale;
  // ZombieKiller::ForceNTorque adds 275 units of force for one Newton step.
  // Rapier receives the corresponding impulse in the scaled Web scene.
  const jumpImpulse = 275 * scale / NATIVE_BALL_REFERENCE_HZ;
  // PhysGeom::matrix_setMass uses 0.7 times the cuboid moment with the
  // source radius on each axis. Use the scaled radius in the saved scene.
  const inertia = .7 * (2 * radius ** 2) / 12;
  return entities.map(entity => {
    if (entity.id === player.id) return {
      ...entity,
      geometry: { ...entity.geometry, radius },
      tags: [...(entity.tags ?? []), SCENE3D_ROTATION_TAG],
      physics: {
        ...entity.physics, mode: "dynamic", mass: 1, principalInertia: [inertia, inertia, inertia],
        friction: ballFriction, restitution: ballRestitution, linearDamping: SCENE3D_DAMPING, angularDamping: SCENE3D_DAMPING,
      },
      steering: {
        ...steering, driveMode: "torque", force: NATIVE_BALL_MAX_TORQUE * scale ** 2,
        jumpImpulse, angularSpeedCap: 60,
      },
    };
    // Rapier uses the geometric mean. The source call resolves WALL for
    // friction but sends the raw enum values for restitution, which bind
    // the 0.3 override to the BALL/GROUND pair in the created world.
    if (entity.physics?.material === "ground" && entity.tags?.includes("floor")) return {
      ...entity,
      tags: [...entity.tags, SCENE3D_LANDING_TAG],
      // Scene::addFloor and PhysGeom::loadBody put the top at -0.05
      // and the centre another half thickness below it.
      geometry: { ...entity.geometry, height: 2 * scale },
      transform: { ...entity.transform, position: suzanneWorldPosition([20, -1.05, 20]) },
      physics: { ...entity.physics, friction: .5 ** 2 / ballFriction, restitution: .3 ** 2 / ballRestitution },
    };
    if (entity.physics?.material === "wall" && entity.tags?.includes("wall")) return {
      ...entity, physics: {
        ...entity.physics, mode: "static", mass: 0,
        friction: .8 ** 2 / ballFriction, restitution: .4 ** 2 / ballRestitution,
      },
    };
    if (entity.parentId === player.id && entity.type === "model") return {
      ...entity, label: "SuperCage.x · cage d’origine", asset: { id: "archive-suzanne2-super-cage", fitSize: 2 * radius },
    };
    if (steering.arrowId && entity.id === steering.arrowId) return {
      ...entity, asset: { id: "archive-ballfire", fitSize: 1.5 * radius },
    };
    return entity;
  });
}

function planets(): AgentWorldEntityDefinition[] {
  const bodies: [string, { position: AgentWorldVector3; radius: number }, AgentWorldTextureId][] = [
    ["Earth", milkyWay.earth, "scene3d-earth"], ["Clouds", milkyWay.clouds, "scene3d-clouds"],
    ["Moon", milkyWay.moon, "moon"], ["Mars", milkyWay.mars, "scene3d-mars"], ["Venus", milkyWay.venus, "venus"],
  ];
  // Scene3D calls the static C++ composition, without the earlier planetary update routine.
  return bodies.map(([label, body, texture]) => ({
    id: `scene3d-${label.toLowerCase()}`, label, type: "sphere",
    transform: { position: suzanneWorldPosition(body.position), rotationDegrees: [0, 0, label === "Earth" ? milkyWay.earth.tiltDegrees : 0] },
    geometry: { radius: body.radius * scale, radialSegments: 32 },
    material: {
      color: "#ffffff", roughness: .9, texture: { id: texture },
      ...(label === "Clouds" && { opacity: .34 }),
    },
    castShadow: false, receiveShadow: false, tags: [sourceTag, SCENE3D_PLANET_TAG],
  }));
}

export function scene3dHostEntities(start: AgentWorldVector3, end: AgentWorldVector3): AgentWorldEntityDefinition[] {
  const [dx, dy, dz] = end.map((value, axis) => value - start[axis]);
  const middle: AgentWorldVector3 = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2 + 1, (start[2] + end[2]) / 2];
  const boardRotation: AgentWorldVector3 = [
    -Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI,
    Math.atan2(dx, dz) * 180 / Math.PI, 0,
  ];
  const campfire: AgentWorldEntityDefinition = {
    id: "scene3d-campfire", label: "Feu · Scene3D", type: "group", billboardCycle: "tv3d-fire",
    transform: { position: suzanneWorldPosition([5, .1, 5]), scale: [2 * scale, 2 * scale, 2 * scale] },
    tags: [sourceTag],
  };
  const entities: AgentWorldEntityDefinition[] = [
    {
      id: "scene3d-finish-board", label: "Finish board", type: "box",
      transform: { position: suzanneWorldPosition(middle), rotationDegrees: boardRotation },
      geometry: { width: .25 * scale, height: .75 * scale, depth: Math.hypot(dx, dy, dz) * scale },
      material: { color: "#ffffff", texture: { id: "classic-checkerboard", repeat: [1, 1] } }, tags: [sourceTag],
    },
    {
      id: "scene3d-finish-text", label: "Finish · TV3D", type: "model",
      asset: { id: "archive-scene3d-finish" },
      transform: { position: suzanneWorldPosition([end[0], end[1] + .7, end[2] - 1.5]), rotationDegrees: [0, 90, 0], scale: [scale, scale, scale] },
      castShadow: false, tags: [sourceTag],
    },
    {
      id: "scene3d-testcone", label: "Cône dynamique · Two Way", type: "cone",
      transform: { position: suzanneWorldPosition([5, 5, 5]), rotationDegrees: [45, 180, 0] },
      geometry: { radius: scale, height: scale, radialSegments: 24 },
      material: { color: "#ffffff", texture: { id: "two-way" } },
      physics: { mode: "dynamic", mass: 1 }, tags: [sourceTag],
    },
    campfire, ...planets(),
  ];
  // Both source boards have a width of 40. The C++ uses that extent for X and Z.
  const randomCoordinate = () => 2 + Math.random() * 36;
  for (let index = 1; index <= 10; ++index) {
    const id = `scene3d-human-${index}`;
    entities.push({
      id, type: "sphere", label: `Humain en flammes ${index}`,
      transform: { position: suzanneWorldPosition([randomCoordinate(), 2.5, randomCoordinate()]) },
      geometry: { radius: .3 * scale, radialSegments: 24 }, material: { color: "#0000ff", roughness: .6 },
      physics: {
        mode: "dynamic", material: "human", mass: 1,
        linearDamping: motion.nativeProbe.linearDamping, angularDamping: motion.nativeProbe.angularDamping,
      },
      steering: {
        force: .1 * scale,
        wander: { seed: Math.floor(Math.random() * 2 ** 32), turnEveryTicks: 21, maxTurnDegrees: 40 },
      },
      tags: [sourceTag, "scene3d-human"],
    }, {
      ...campfire, id: id + "-flame", label: "Flamme TV3D · 15 i/s", parentId: id,
      transform: { scale: campfire.transform!.scale }, tags: [sourceTag, "scene3d-human-flame"],
    });
  }
  for (const [id, label, loop, volume] of [
    ["scene3d-intro", "Introduction · StockRoom", false, .45], ["scene3d-piano", "Piano · StockRoom", true, .28],
  ] as const) {
    entities.push({
      id, label, type: "sound", marker: false,
      sound: { source: id, loop, volume, positional: false, autoplay: false }, tags: [sourceTag, SCENE3D_MUSIC_TAG],
    });
  }
  return entities;
}
