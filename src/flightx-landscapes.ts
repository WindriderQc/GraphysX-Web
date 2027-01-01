import type { AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { ImprezaSource } from "./impreza-source";
import { buildImprezaWorld } from "./impreza-scene";
import { buildMotorPark } from "./motor-park";

type Route = { start: AgentWorldVector3; points: AgentWorldVector3[] };
export type Landscape = "ramps" | "ridge";
export const isLandscape = (mode: string | null): mode is Landscape => mode === "ramps" || mode === "ridge";

// Web courses in each garage scene's existing coordinate frame. The ridge
// returns behind the start after going around the RecTrack5 height field.
export const routes: Record<Landscape, Route> = {
  ramps: {
    start: [5,24,265],
    points: [
      [5,24,200], [40,39,135], [60,44,63], [48,26,5], [5,21,-44],
      [5,38,-123], [-35,62,-186], [-100,60,-229], [-175,36,-246], [-252,23,-220],
    ],
  },
  ridge: {
    start: [124,36,35],
    points: [
      [124,36,-5], [101,45,-31], [53,58,-33], [0,46,-33], [-53,33,-33],
      [-99,36,-29], [-124,49,8], [-119,58,51], [-80,44,74],
      [-28,32,74], [24,37,74], [76,52,74], [113,42,64],
    ],
  },
};

export function flightScenery(mode: Landscape, data: ImprezaSource) {
  const garage = mode === "ramps" ? buildMotorPark(data,"ramps","truck") : buildImprezaWorld(data,"racinx");
  // Only take the source surfaces. Neither the parked rigs nor the 100
  // diagonal car markers are part of the flight or its passage tests.
  const entities = garage.entities.filter(e => e.id === "impreza-terrain" || e.tags?.includes("park-surface"));
  for (const surface of entities) delete surface.physics;
  if (mode === "ridge") {
    // The DDS is flat along all four boundaries. Continue that plain to
    // the fog horizon so the flight never looks out over a cut mesh edge.
    entities.push({ id:"flightx-plain", type:"box", label:"Plaine au-delà du relief",
      transform:{position:[0,-.55,0]}, geometry:{width:1400,height:1,depth:1400},
      material:{color:"#8c9b80",roughness:1},tags:["web-air-race"] });
    return {environment:{...garage.environment, sky:null, background:"#b4d5e5",
      envelope:{cameraFar:1400,fogNear:125,fogFar:370}}, entities};
  }
  return { environment: garage.environment, entities };
}

// A pair of poles leads the eye from the terrain up to each gate.
export function pylons(position: AgentWorldVector3, yaw: number, index: number, finish: boolean): AgentWorldEntityDefinition[] {
  const [x,y,z] = position;
  return [-1,1].map(side => ({
    id: "flightx-gate-pylon-" + index + (side < 0 ? "-left" : "-right"),
    label: "Balise " + (index + 1), type: "cylinder",
    transform: {position: [x + side * 11 * Math.cos(yaw), (y-16)/2, z - side * 11 * Math.sin(yaw)]},
    geometry: {radius: .42, height: y+15.6, radialSegments: 12},
    material: {color: finish ? "#0c7466" : "#b63715", roughness: .6},
    tags: ["flightx-marker", "web-air-race"],
  }));
}
