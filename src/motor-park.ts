import type { AgentWorldDefinition, AgentWorldEntityDefinition as Entity } from "./agent-world-runtime";
import type { ImprezaSource, ImprezaVector } from "./impreza-source";
import { IMPREZA_PLAYER, imprezaVehicle } from "./impreza-scene";
import park from "./content/motor-park.json";

export const vehicles = {
  truck: "Camion", jeep: "Jeep", primera: "Primera · FreeCar", gt4: "GT4",
};
export type ParkVehicle = keyof typeof vehicles;
export type ParkWorld = "ramps" | "valley";
export const isPark = (world: string): world is ParkWorld => world === "ramps" || world === "valley";
export const vehicleFor = (key: string | null): ParkVehicle =>
  key && Object.hasOwn(vehicles, key) ? key as ParkVehicle : "truck";

function asset(part: string) {
  const {id} = park.parts[part as keyof typeof park.parts];
  return {id, url: "/assets/ports/" + id + ".json", format: "graphysx-mesh-json" as const};
}
const add = (v: number[], w: number[]) => v.map((n, i) => n + w[i]) as ImprezaVector;

// TVM wheel pivots are measured in the transformed source mesh. The truck
// has a separate X tyre. The Jeep has a spare but no four mounted road wheels.
function axles(car: ParkVehicle) {
  if (car === "primera" || car === "gt4") return park.wheels[car];
  const [halfTrack, y, front, rear] = car === "jeep" ? [.93, -1.18, -1.36, 1.36] : [.98, -.28, -1.35, 1.93];
  return [front, rear].flatMap(z => [-halfTrack, halfTrack].map(x => ({ part: "tire", offset: [x, y, z] })));
}

function assemble(source: ImprezaSource, car: ParkVehicle, x: number, z: number, player: boolean): Entity[] {
  const id = player ? IMPREZA_PLAYER : "park-" + car;
  const tires = axles(car);
  const radius = car === "primera" ? .2943 : car === "gt4" ? .33 : .497;
  const position: ImprezaVector = [x, radius - tires[0].offset[1] + (player ? .24 : 0), z];
  const vehicle = imprezaVehicle(source, id);
  vehicle.radius = radius;
  vehicle.suspensionRestLength = .4;
  vehicle.engineForce = 4600;
  vehicle.wheels = tires.map(({offset}, i) => ({
    entityId: id + "-wheel-" + i, connection: add(offset, [0, .2, 0]),
    steer: i < 2, driven: i >= 2, brake: i >= 2,
  }));
  return [
    { id, label: vehicles[car], type: "model", asset: asset(car), transform: {position},
      tags: ["motor-park", "vehicle:" + car, player ? "park-driver" : "park-display"],
      ...(player ? {physics: {mode: "dynamic" as const, mass: 1500, collider: "convex-hull" as const}, steering: {vehicle}} : {}) },
    // Keep the 7,542-vertex GT4 shell under the shared hull limit. Attach
    // glass, lamps and trim without adding a second rigid body.
    ...(car === "gt4" ? [{id: id + "-trim", label: "GT4 · finition", type: "model" as const,
      asset: asset("gt4-trim"), parentId: id, tags: ["park-trim"]}] : []),
    ...tires.map(({part, offset}, i) => ({
      id: vehicle.wheels[i].entityId, label: vehicles[car] + " · " + ["AV G","AV D","AR G","AR D"][i],
      type: "model" as const, asset: asset(part), tags: ["park-wheel", "vehicle:" + car],
      ...(!player ? {parentId:id} : {}),
      transform: {position: player ? add(position, offset) : offset as ImprezaVector},
    })),
  ];
}

export function buildMotorPark(source: ImprezaSource, world: ParkWorld, vehicle: ParkVehicle): AgentWorldDefinition {
  const ramps = world === "ramps";
  // Box01's deck is at 3.9. Place the valley's flat basin at the same datum.
  const lift = ramps ? -3.9 - park.frames.jumps[13] : 19.988014;
  const surfaces: Entity[] = park.surfaces.filter(s => ramps || s.key === "valley").map(s => {
    const matrix = s.key === "valley" ? park.frames.terrain : park.frames.jumps;
    const scale: ImprezaVector = ramps ? [matrix[0], matrix[5], matrix[10]] : [1,1,1];
    const position = add(s.pivot.map((value,i) => value * scale[i]), [0, lift + (ramps ? matrix[13] : 0), 0]);
    return {
      id:"park-" + s.key, label:s.name, type:"model", asset:asset(ramps ? s.key : "basin"),
      transform:{position,scale}, physics:{mode:"static",collider:"trimesh"},
      tags:["park-surface","source:" + (ramps ? "terrain.dbo" : "terrainbase.obj")],
    };
  });
  const other = (Object.keys(vehicles) as ParkVehicle[]).filter(car => car !== vehicle);
  return {
    schema: "graphysx.agent-world/v2", id: "archive-impreza-" + world,
    label: vehicles[vehicle] + (ramps ? " · Les tremplins" : " · La vallée"),
    environment: {
      background: ramps ? "#b0cbd9" : "#c1d9dc",
      ground: {visible:false, grid:false, size:400, color:"#536457", gridColor:"#cad4b5"},
      physics: {gravity:[0,-9.81,0]}, envelope:{cameraFar:2600, fogNear:ramps ? 450 : 210, fogFar:ramps ? 1600 : 515},
      lighting: {source:"hdri", hdri:"studio-small-08", intensity:.75, yawDegrees:-25, backgroundIntensity:1, backgroundBlur:0},
    },
    entities: [
      {id:"park-sun",type:"directional-light",intensity:2.2,transform:{position:[25,60,20]},material:{color:"#fff2da"}},
      {id:"park-fill",type:"ambient-light",intensity:.75,material:{color:"#d9ecff"}},
      ...surfaces,
      ...assemble(source,vehicle,ramps ? 5 : 0,ramps ? 16 : 0,true),
      ...other.flatMap((car,i) => assemble(source,car,(ramps ? -5 : -9) + 4*i,ramps ? 25 : 9,false)),
    ],
  };
}
