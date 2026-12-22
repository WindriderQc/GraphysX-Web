import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import source from "../server/ballz2015-host.json";
import stockroom from "./content/ballz2015-stockroom.json";
import actors from "./content/ballz2015-actors.json";
import type { KeyframeTrackBehavior } from "./agent-world-motion";
import { cubxScreensaverEntities } from "./scene3d-cubx-scene";
import { BALLZ2015_LIFT, BALLZ2015_LIFT_FOOT, BALLZ2015_LIFT_TAG, ballz2015LiftPhysics, liftPositionAtNativeZ } from "./ballz2015-slider";

export { BALLZ2015_LIFT, BALLZ2015_LIFT_TAG, BALLZ2015_LIFT_HALF_HEIGHT, BALLZ2015_FALL_Y } from "./ballz2015-slider";
export const BALLZ2015_FORMATION_TAG = "ballz2015-formation";
export const BALLZ2015_FIRE_TAG = "ballz2015-fire";
export const BALLZ2015_BOXES_TAG = "ballz2015-boxes";
export const BALLZ2015_SHADER_TAG = "ballz2015-shader";
export const BALLZ2015_ZACK_TAG = "ballz2015-zack";
export const BALLZ2015_STOCKROOM_PLANE = "ballz2015-stockroom-airplane";
export const BALLZ2015_STOCKROOM_ZACK = "ballz2015-stockroom-magician";
export const BALLZ2015_POSITION_TEXT = "ballz2015-position-text";
export const BALLZ2015_HOST_ASSET_TAG = "ballz2015-host-asset";
export const BALLZ2015_GATE_ACTOR = "ballz2015-gate-actor";
export const BALLZ2015_CUBX_ACTOR = "ballz2015-cubx-actor";

const reflect = ([x, y, z]: number[]): AgentWorldVector3 => [x, y, -z];
const dimensions = ([width, height, depth]: number[]) => ({ width, height, depth });
const [checker, zack, spheres, twoWay] = source.reusedTextures;

export function ballz2015LiftEntities(linked = false): AgentWorldEntityDefinition[] {
  const lift = source.elevator;
  const start = reflect(lift.position);
  const end = liftPositionAtNativeZ(lift.gateZ);
  const delta = end.map((value, axis) => value - start[axis]);
  const physics = ballz2015LiftPhysics(linked);
  const rotation = Math.atan2(delta[2], delta[1]) * 180 / Math.PI;
  const rails = [-1, 1].map((side, index): AgentWorldEntityDefinition => ({
    id: `ballz2015-lift-guide-${index + 1}`, type: "box", label: "Guide de la glissière",
    transform: {
      position: [side * (lift.size[0] / 2 + .14), (start[1] + end[1]) / 2, (start[2] + end[2]) / 2],
      rotationDegrees: [rotation, 0, 0],
    },
    geometry: { width: .11, height: Math.hypot(...delta), depth: .11 },
    material: { color: "#619eab", roughness: .4, metalness: .5 },
    castShadow: false, tags: [BALLZ2015_LIFT_TAG],
  }));
  const tile = { color: "#ffffff", texture: { id: checker.id, repeat: [1, 1] as [number, number] } };
  return [
    {
      id: BALLZ2015_LIFT, type: "box", label: "ElevatorFloor · plateau sur glissière",
      geometry: dimensions(lift.size), transform: { position: start }, material: tile,
      physics: physics.platform, tags: [BALLZ2015_LIFT_TAG],
    },
    {
      id: BALLZ2015_LIFT_FOOT, type: "box", label: "ElevatorFoot · pied d’origine",
      geometry: dimensions(lift.footSize), transform: { position: reflect(lift.footPosition) }, material: tile,
      physics: physics.foot, tags: [BALLZ2015_LIFT_TAG],
    },
    ...rails,
  ];
}

function formation(): AgentWorldEntityDefinition[] {
  const { count, firstPosition: [x, y, z], spacing, cubeSize, leaderColor } = source.formation;
  return Array.from({ length: count }, (_, index) => ({
    id: `ballz2015-flyer-${index + 1}`, type: "box", label: `Flyer${index}${index === 0 ? " · meneur" : ""}`,
    transform: { position: reflect([x + index * spacing, y, z]) },
    geometry: { width: cubeSize, height: cubeSize, depth: cubeSize },
    material: { color: index === 0 ? leaderColor : "#ffffff", texture: { id: zack.id, repeat: [1, 1] } },
    physics: { mode: "static", material: "wall" }, tags: [BALLZ2015_FORMATION_TAG],
  }));
}

export function ballz2015FireEntity(): AgentWorldEntityDefinition {
  const { frames, framesPerSecond, position, width, height } = source.fire;
  return {
    id: "ballz2015-flame", type: "group", label: `Flame · ${frames.length} images à ${framesPerSecond} i/s`,
    transform: { position: reflect(position), scale: [width, height, 1] },
    billboardCycle: "tv3d-ballz2015-fire", tags: [BALLZ2015_FIRE_TAG],
  };
}

export function ballz2015HostEntities(): AgentWorldEntityDefinition[] {
  return [...ballz2015LiftEntities(), ...formation(), ballz2015FireEntity(), ...sceneProps(), ...stockroomAssembly(), ...sourceActors()];
}

export function ballz2015GateTrack(startSeconds = 0): KeyframeTrackBehavior {
  return {
    id: "ballz2015-gate1-x", type: "keyframes", durationSeconds: actors.gate.durationSeconds,
    startSeconds, loop: actors.gate.loop, positions: actors.gate.positions as [number, number, number, number][],
  };
}

function sourceActors(): AgentWorldEntityDefinition[] {
  const track = ballz2015GateTrack();
  const first = track.positions![0].slice(1) as AgentWorldVector3;
  return [
    {
      id: BALLZ2015_GATE_ACTOR, type: "model", label: "Gate1.x · acteur d’origine",
      asset: { url: actors.gate.url, format: "graphysx-mesh-json" },
      transform: { position: first }, behaviors: [track], castShadow: true, receiveShadow: true,
      tags: [BALLZ2015_GATE_ACTOR, BALLZ2015_HOST_ASSET_TAG],
    },
    ...cubxScreensaverEntities(BALLZ2015_CUBX_ACTOR, "CubX · acteur TVA", actors.cubx.position as AgentWorldVector3, actors.cubx.scale, BALLZ2015_CUBX_ACTOR),
  ];
}

function stockroomAssembly(): AgentWorldEntityDefinition[] {
  const { objects: [airplane, magician], flight, positionText } = stockroom;
  const pathId = "ballz2015-stockroom-flight";
  const carrierId = "ballz2015-stockroom-carrier";
  const [panelX, panelY, panelZ] = magician.position;
  const [width, height] = magician.scale;
  return [
    {
      id: pathId, label: "Spline BallZ2015", type: "spline", visible: false,
      path: { ...flight.path, points: flight.path.points as AgentWorldVector3[] },
    },
    {
      id: carrierId, label: "Airplane · pose StockRoom et trajet", type: "group",
      transform: { position: reflect(airplane.position) },
      behaviors: [{
        id: "ballz2015-stockroom-spline-follow", type: "follow-spline", splineId: pathId,
        speed: flight.speed, loop: flight.path.closed, orientToPath: flight.orientToPath, lookAheadNodes: flight.lookAheadNodes,
      }],
    },
    {
      id: BALLZ2015_STOCKROOM_PLANE, label: "Airplane.x · StockRoom", type: "model", parentId: carrierId,
      asset: { ...flight.asset, format: "graphysx-mesh-json" },
      transform: { position: flight.pivotOffset as AgentWorldVector3, rotationDegrees: [0, 180, 0], scale: airplane.scale as AgentWorldVector3 },
      visible: airplane.enabled, tags: [BALLZ2015_STOCKROOM_PLANE, BALLZ2015_HOST_ASSET_TAG],
    },
    {
      id: BALLZ2015_STOCKROOM_ZACK, label: magician.name, type: "plane",
      transform: { position: reflect([panelX, panelY + height / 2, panelZ]), rotationDegrees: [90, 0, 0] },
      geometry: { width, depth: height }, material: { color: "#ffffff", texture: { id: zack.id }, side: "double" },
      visible: magician.enabled, tags: [BALLZ2015_STOCKROOM_ZACK],
    },
    {
      id: BALLZ2015_POSITION_TEXT, label: positionText.text, type: "model",
      transform: { position: reflect(positionText.position) },
      asset: { url: positionText.url, format: "graphysx-mesh-json" },
      tags: [BALLZ2015_POSITION_TEXT, BALLZ2015_HOST_ASSET_TAG],
    },
  ];
}

function sceneProps(): AgentWorldEntityDefinition[] {
  const { testBoxes, testKinematic, shader, zack: billboard } = source.props;
  const dynamicBox = (id: string, label: string, position: AgentWorldVector3, size: number, mass: number, textureId: string): AgentWorldEntityDefinition => ({
    id, label, type: "box",
    transform: { position: reflect(position) },
    geometry: dimensions([size, size, size]),
    material: { color: "#ffffff", texture: { id: textureId } },
    physics: { mode: "dynamic", mass, material: "default" },
    tags: [BALLZ2015_BOXES_TAG],
  });
  const [x, y, z] = testBoxes.columnBase;
  const column = Array.from({ length: testBoxes.columnCount }, (_, index) =>
    dynamicBox(`ballz2015-column-${index}`, `Box${index}`, [x, y + index * testBoxes.columnSpacing, z], testBoxes.size, testBoxes.mass, spheres.id));
  const [pileX, pileY, pileZ] = testBoxes.pileBase;
  const pile = Array.from({ length: testBoxes.pileRows }, (_, row) =>
    Array.from({ length: row + 1 }, (_, cell) => dynamicBox(
      `ballz2015-pile-${row}-${cell}`, `Triangle · rang ${row + 1}`,
      [pileX + (cell - row / 2) * testBoxes.size, pileY + (testBoxes.pileRows - row) * testBoxes.size, pileZ],
      testBoxes.size, testBoxes.mass, zack.id,
    )),
  ).flat();
  const [zackX, zackY, zackZ] = billboard.position;
  return [
    ...column, ...pile,
    dynamicBox("ballz2015-test-kinematic", "TestKinematic · cube physique", testKinematic.position as AgentWorldVector3, testKinematic.size, testKinematic.mass, twoWay.id),
    {
      id: BALLZ2015_SHADER_TAG, label: "ShadedCube · ppl.shade", type: "box",
      transform: { position: reflect(shader.position) }, geometry: dimensions([shader.size, shader.size, shader.size]),
      physics: { mode: "kinematic" },
      material: {
        color: "#ffffff", texture: { id: shader.diffuse.id }, normalTexture: { id: "ballz2015-cube-normal" },
        shader: { id: "archive-ppl", bumpAmount: shader.bumpAmount, lightPosition: reflect(shader.lightPosition) },
      },
      behaviors: [{ type: "spin", axis: "y", speedDegrees: -shader.degreesPerUpdate * 60 }],
      tags: [BALLZ2015_SHADER_TAG],
    },
    {
      id: BALLZ2015_ZACK_TAG, label: "Zack · panneau d’origine", type: "plane",
      transform: { position: reflect([zackX, zackY + billboard.height / 2, zackZ]), rotationDegrees: [90, 0, 0] },
      geometry: { width: billboard.width, depth: billboard.height },
      material: { color: "#ffffff", texture: { id: zack.id }, side: "double" },
      tags: [BALLZ2015_ZACK_TAG],
    },
  ];
}
