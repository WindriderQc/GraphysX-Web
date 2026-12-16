import { Euler, MathUtils, Quaternion } from "three";
import type { KeyframeTrackBehavior } from "./agent-world-motion";
import type { AgentWorldVector3 } from "./agent-world-runtime";
import hostSource from "../server/ballz2015-host.json";

export const BIGWAY_BEHAVIOR = "ballz2015-bigway";
export const BIGWAY_IDS = Array.from({ length: hostSource.formation.count }, (_, index) => "ballz2015-flyer-" + (index + 1));
export const BIGWAY_MAX_KEYS = 1024;
export const BIGWAY_MAX_XML = 2 * 1024 * 1024;
export const BIGWAY_POSITION_LIMIT = 10000;
export const BIGWAY_ROTATION_LIMIT = 360000;
const STEP_SECONDS = 1;

export type BigWayPose = { position: AgentWorldVector3; rotationDegrees: AgentWorldVector3 };
export type BigWayPaths = BigWayPose[][];

export function bigWayTrack(poses: BigWayPose[], startSeconds = 0): KeyframeTrackBehavior {
  const orientation = new Quaternion();
  const euler = new Euler();
  return {
    id: BIGWAY_BEHAVIOR, type: "keyframes", startSeconds, loop: false,
    durationSeconds: Math.max(1, poses.length - 1) * STEP_SECONDS,
    positions: poses.map(({ position }, index) => [index * STEP_SECONDS, ...position]),
    rotations: poses.map(({ rotationDegrees: [x, y, z] }, index) => {
      euler.set(MathUtils.degToRad(x), MathUtils.degToRad(y), MathUtils.degToRad(z));
      orientation.setFromEuler(euler);
      return [index * STEP_SECONDS, orientation.x, orientation.y, orientation.z, orientation.w];
    }),
  };
}

// Reflect the archive's Z axis and the corresponding X/Y rotation signs.
const positionInOtherSystem = ([x, y, z]: AgentWorldVector3): AgentWorldVector3 => [x, y, -z];
const rotationInOtherSystem = ([x, y, z]: AgentWorldVector3): AgentWorldVector3 => [-x, -y, z];

function vectors(path: Element, name: string, limit: number): AgentWorldVector3[] {
  const lists = Array.from(path.children).filter(child => child.tagName === name);
  if (lists.length > 1) throw new Error("Le XML contient des pistes en double.");
  if (!lists.length) return [];
  if (lists[0].children.length > BIGWAY_MAX_KEYS) throw new Error("Une piste dépasse 1 024 poses.");
  return Array.from(lists[0].children, node => {
    if (node.tagName !== "m_Vector3" || node.children.length) throw new Error("Point BigWay invalide.");
    const coordinate = (axis: string) => {
      const raw = node.getAttribute(axis)?.trim();
      const value = Number(raw);
      if (!raw || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw) ||
          !Number.isFinite(value) || Math.abs(value) > limit) throw new Error("Coordonnée BigWay invalide.");
      return value;
    };
    return [coordinate("x"), coordinate("y"), coordinate("z")];
  });
}

/** Reads the archived .NET list format without applying it to the current scene. */
export function readBigWayXml(text: string): BigWayPaths {
  if (text.length > BIGWAY_MAX_XML || /<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("Fichier BigWay invalide.");
  const xml = new DOMParser().parseFromString(text, "application/xml");
  const root = xml.documentElement;
  if (xml.querySelector("parsererror") || root.tagName !== "ArrayOfM_Flyer") throw new Error("Format XML BigWay attendu.");
  if (root.children.length !== BIGWAY_IDS.length) throw new Error("Cette scène attend une formation de huit cubes.");
  return Array.from(root.children, flyer => {
    const paths = Array.from(flyer.children).filter(child => child.tagName === "Path3D");
    if (flyer.tagName !== "m_Flyer" || paths.length !== 1) throw new Error("Trajet de cube BigWay invalide.");
    const positions = vectors(paths[0], "Positions", BIGWAY_POSITION_LIMIT);
    const rotations = vectors(paths[0], "Orientations", BIGWAY_ROTATION_LIMIT);
    if (!positions.length || rotations.length > positions.length) throw new Error("Les poses et rotations du XML ne concordent pas.");
    return positions.map((position, index) => ({
      position: positionInOtherSystem(position),
      rotationDegrees: rotationInOtherSystem(rotations[index] ?? [0, 0, 0]),
    }));
  });
}

const vectorXml = ([x, y, z]: AgentWorldVector3) => '<m_Vector3 x="' + x + '" y="' + y + '" z="' + z + '" />';

/** The original reader also accepts the optional orientations saved by this editor. */
export function writeBigWayXml(paths: BigWayPaths): string {
  const record = (poses: BigWayPose[]) => [
    "  <m_Flyer>",
    '    <Pos x="0" y="0" z="0" />',
    '    <Orientation x="0" y="0" z="0" />',
    "    <Lifetime>-1</Lifetime>",
    "    <Alive>true</Alive>",
    "    <Path3D>",
    "      <Positions>",
    ...poses.map(pose => "        " + vectorXml(positionInOtherSystem(pose.position))),
    "      </Positions>",
    "      <Orientations>",
    ...poses.map(pose => "        " + vectorXml(rotationInOtherSystem(pose.rotationDegrees))),
    "      </Orientations>",
    "    </Path3D>",
    "    <iColor>0</iColor>",
    "    <iGroup>0</iGroup>",
    "    <iMeshID>0</iMeshID>",
    "  </m_Flyer>",
  ];
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    "<ArrayOfM_Flyer>",
    ...paths.flatMap(record),
    "</ArrayOfM_Flyer>",
    "",
  ].join("\n");
}
