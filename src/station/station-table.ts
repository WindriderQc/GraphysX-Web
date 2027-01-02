/**
 * The table at the lunar seat (V3D-C5): a low arc of smoked glass in front of the seat, at the
 * hands' height when seated, carrying four maquettes of about 25 cm and the ribbon of action.
 *
 * - The dock: a number, the decisions waiting for you, and its arm at work or at rest.
 * - The station: the three machines, their halos, how many reactors are lit, failed jobs.
 * - The house: its walls, and its most pressing lanterns once it is read; until then it is grey and says
 *   that it is being read, or that Core did not give it. The city: its place, « à venir », nothing invented.
 * - The ribbon along the front edge: at most seven decisions, verb, object, age, in Core's order
 *   (it is the sas: the same list).
 * Simplified models, not the scenes; a handful of draw calls. It lights up, model by model, with
 * the entry scene. Pinch a maquette to lift it (overview), pull it toward you to dive.
 */
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Line, LineBasicMaterial,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, BoxGeometry, PlaneGeometry, RingGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type Material,
} from "three";
import { DOCK_LOOK, type RibbonEntry } from "./dock-data";

export type TableModelId = "dock" | "station" | "house" | "city";
export type TableTarget = { id: string; kind: "model" | "ribbon"; name: string; position: Vector3; size: number };
export type TableReadings = {
  dock: { waiting: number | null; armBusy: boolean | null; demo: boolean; stale: boolean };
  station: { halos: (string | null)[]; reactorsLit: number; reactors: number; failed: number | null; demo: boolean };
  /** The house on the Earth: null while nothing was read. The lanterns' colours, the most pressing first. */
  house: { words: string; stale: boolean; lanterns: string[] } | null;
  /** What to say of a house that was not read. It is built: 2 January 2027, it was taken for unbuilt. */
  houseUnread: string;
  ribbon: RibbonEntry[];
};

/** The house's walls and floor: warm once read, grey before, or when the reading is old. */
const HOUSE_READ = { wall: "#e6dccb", floor: "#8a5f3c" };
const HOUSE_UNREAD = { wall: "#6d7688", floor: "#454c5a" };

/** In the seat's frame (the rig at home, facing −z): the table's height, distance and width. */
export const TABLE_HEIGHT = -0.42;
// 24 Dec, at the seat: "to touch the console I'm at arm's length; it could be at half the
// distance". The maquettes come from 64 to 40 cm and the arc wraps round the seat instead, so
// the four stay 25 cm apart (at 64 cm they were 15 cm apart on 20 cm pedestals: plates overlapped).
// 24 Dec, in the headset: "the console at the seat is a little too close": 12 cm further.
// 1 January 2027, same words again: 10 cm more, and everything on it a little larger.
const RADIUS_IN = 0.5;
const RADIUS_OUT = 0.81;
const HALF_ANGLE = 1.2; // The arc wraps about 140 degrees round the seat.
const MODEL_ANGLES: Record<TableModelId, number> = { dock: -0.93, station: -0.31, house: 0.31, city: 0.93 };
const MODEL_RADIUS = 0.66;
/** Further away, the maquettes and the ribbon grow so their words stay as large in the eye. */
const MODEL_SCALE = 1.45;

function canvasPlane(width: number, height: number, pixels = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = Math.round(pixels * (height / width));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: DoubleSide });
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  return { canvas, texture, material, mesh, key: "" };
}
type Plane = ReturnType<typeof canvasPlane>;
function paintPlane(plane: Plane, draw: (context: CanvasRenderingContext2D, width: number, height: number) => void, key: string): void {
  if (plane.key === key) return;
  plane.key = key;
  const context = plane.canvas.getContext("2d");
  if (!context) return;
  context.clearRect(0, 0, plane.canvas.width, plane.canvas.height);
  draw(context, plane.canvas.width, plane.canvas.height);
  plane.texture.needsUpdate = true;
}

export interface StationTable {
  group: Group;
  update(readings: TableReadings): void;
  /** `reveal` 0 to 1 lights the maquettes one by one (the entry scene). */
  tick(seconds: number, reveal: number, viewer: Vector3): void;
  /** How much of it shows, 0 to 1: it goes out as the observer really leaves the seat. */
  setShare(share: number): void;
  targets(): TableTarget[];
  lift(id: TableModelId | null): boolean;
  /** Turn the table to a heading (radians, 0 = −z) around a head, given in the parent's frame. */
  face(yaw: number, head: Vector3): void;
  lifted(): TableModelId | null;
  summary(): Record<string, unknown>;
  dispose(): void;
}

export function createStationTable(): StationTable {
  const group = new Group();
  group.name = "Station.Table";
  const materials: Material[] = [];
  const geometries: BufferGeometry[] = [];
  const own = <T extends Material>(material: T): T => { materials.push(material); return material; };
  const keep = <T extends BufferGeometry>(geometry: T): T => { geometries.push(geometry); return geometry; };

  // The arc: smoked glass and a lit edge. Its middle is straight ahead (−z).
  const slab = new Mesh(keep(new RingGeometry(RADIUS_IN, RADIUS_OUT, 48, 1, Math.PI / 2 - HALF_ANGLE, HALF_ANGLE * 2)),
    own(new MeshBasicMaterial({ color: "#0b1424", transparent: true, opacity: 0.78, side: DoubleSide, depthWrite: false })));
  slab.rotation.x = -Math.PI / 2; // The ring's +y becomes −z: the arc is centred straight ahead.
  slab.position.y = TABLE_HEIGHT;
  group.add(slab);
  const edgePoints: number[] = [];
  for (let step = 0; step <= 48; step += 1) {
    const angle = -HALF_ANGLE + (step / 48) * HALF_ANGLE * 2;
    edgePoints.push(Math.sin(angle) * RADIUS_IN, TABLE_HEIGHT + 0.002, -Math.cos(angle) * RADIUS_IN);
  }
  const edgeGeometry = keep(new BufferGeometry());
  edgeGeometry.setAttribute("position", new Float32BufferAttribute(edgePoints, 3));
  const edgeMaterial = own(new LineBasicMaterial({ color: "#6fd3ff", transparent: true, opacity: 0.9 }));
  const edge = new Line(edgeGeometry, edgeMaterial);
  group.add(edge);

  const place = (angle: number, radius: number, lift = 0) => new Vector3(Math.sin(angle) * radius, TABLE_HEIGHT + lift, -Math.cos(angle) * radius);
  const facing = (object: Mesh | Group, angle: number) => { object.rotation.y = -angle; };

  // ---- the four maquettes, each on a pedestal with its name plate
  const pedestalGeometry = keep(new CylinderGeometry(0.1, 0.11, 0.012, 32));
  const pedestalMaterial = own(new MeshLambertMaterial({ color: "#1b2740", emissive: "#081020" }));
  const futureMaterial = own(new MeshBasicMaterial({ color: "#5d6b88", wireframe: true, transparent: true, opacity: 0.6 }));
  type Model = { id: TableModelId; root: Group; body: Group; plate: Plane; name: string; reveal: number; liftAmount: number };
  const models = new Map<TableModelId, Model>();
  const names: Record<TableModelId, string> = { dock: "Le pont", station: "La station", house: "La maison", city: "La ville" };
  for (const id of Object.keys(MODEL_ANGLES) as TableModelId[]) {
    const root = new Group();
    root.position.copy(place(MODEL_ANGLES[id], MODEL_RADIUS));
    facing(root as unknown as Mesh, MODEL_ANGLES[id]);
    const pedestal = new Mesh(pedestalGeometry, pedestalMaterial);
    pedestal.position.y = 0.006;
    const body = new Group();
    body.position.y = 0.012;
    const plate = canvasPlane(0.2, 0.05, 384);
    plate.mesh.position.set(0, 0.02, 0.095);
    plate.mesh.rotation.x = -1.0;
    root.add(pedestal, body, plate.mesh);
    group.add(root);
    models.set(id, { id, root, body, plate, name: names[id], reveal: 1, liftAmount: 0 });
  }

  // The dock: a deck, its sas, the arm, and the number of decisions waiting, written large.
  const dockModel = models.get("dock") as Model;
  const deckMaterial = own(new MeshLambertMaterial({ color: "#3a4559" }));
  const deck = new Mesh(keep(new BoxGeometry(0.16, 0.01, 0.05)), deckMaterial);
  deck.position.y = 0.02;
  const sasMaterial = own(new MeshLambertMaterial({ color: DOCK_LOOK.review.colour, emissive: "#3a2400" }));
  const sasBox = new Mesh(keep(new BoxGeometry(0.04, 0.04, 0.03)), sasMaterial);
  sasBox.position.set(0.05, 0.045, 0);
  const armMaterial = own(new MeshLambertMaterial({ color: "#c8d2e4" }));
  const arm = new Mesh(keep(new BoxGeometry(0.008, 0.06, 0.008)), armMaterial);
  arm.position.set(-0.01, 0.055, 0);
  const dockNumber = canvasPlane(0.16, 0.08, 256);
  dockNumber.mesh.position.set(0, 0.13, 0);
  dockModel.body.add(deck, sasBox, arm, dockNumber.mesh);

  // The station: three machines in their shapes, a halo light each, reactors as small dots.
  const stationModel = models.get("station") as Model;
  const haloMaterials: MeshBasicMaterial[] = [];
  const machineMaterial = own(new MeshLambertMaterial({ color: "#d8dde8" }));
  // One station: the spine the three are docked on.
  const spine = new Mesh(keep(new CylinderGeometry(0.005, 0.005, 0.17, 12)), machineMaterial);
  spine.rotation.z = Math.PI / 2;
  spine.position.y = 0.056;
  stationModel.body.add(spine);
  [-0.06, 0, 0.06].forEach((x, index) => {
    const machine = new Mesh(keep(new CylinderGeometry(0.012, 0.012, 0.05, 16)), machineMaterial);
    machine.position.set(x, 0.05, 0);
    // The same shapes as the fleet, in its order from the seat: UGBrutal, UGFrank, UGAlien.
    const crown = new Mesh(keep([new TorusGeometry(0.009, 0.0032, 10, 28), new BoxGeometry(0.018, 0.018, 0.018), new OctahedronGeometry(0.0135)][index]), machineMaterial);
    crown.position.set(x, 0.089, 0);
    const halo = own(new MeshBasicMaterial({ color: "#8e98ad", transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    haloMaterials.push(halo);
    const ring = new Mesh(keep(new RingGeometry(0.018, 0.024, 24)), halo);
    ring.position.set(x, 0.05, 0.016);
    stationModel.body.add(machine, crown, ring);
  });
  const stationNumber = canvasPlane(0.16, 0.06, 256);
  stationNumber.mesh.position.set(0, 0.14, 0);
  stationModel.body.add(stationNumber.mesh);

  // The city: its place, announced, nothing invented.
  const cityShape = new Mesh(keep(new BoxGeometry(0.09, 0.07, 0.09)), futureMaterial);
  cityShape.position.y = 0.06;
  (models.get("city") as Model).body.add(cityShape);
  // The house: roof off, as over home, with its three most pressing lanterns once it is read.
  const houseModel = models.get("house") as Model;
  const houseBody = new Group();
  const houseWall = own(new MeshLambertMaterial({ color: HOUSE_UNREAD.wall }));
  const houseGround = own(new MeshLambertMaterial({ color: HOUSE_UNREAD.floor }));
  const houseFloor = new Mesh(keep(new BoxGeometry(0.13, 0.008, 0.1)), houseGround);
  houseFloor.position.y = 0.02;
  houseBody.add(houseFloor);
  for (const [x, z, w, d] of [[0, -0.05, 0.134, 0.005], [-0.065, 0, 0.005, 0.1], [0.065, 0, 0.005, 0.1], [-0.042, 0.05, 0.05, 0.005], [0.042, 0.05, 0.05, 0.005], [0, -0.015, 0.004, 0.07]] as const) {
    const wall = new Mesh(keep(new BoxGeometry(w, 0.032, d)), houseWall);
    wall.position.set(x, 0.036, z);
    houseBody.add(wall);
  }
  const houseLanterns = [-0.035, 0, 0.035].map((x) => {
    const lantern = new Mesh(keep(new SphereGeometry(0.008, 12, 8)), own(new MeshBasicMaterial({ color: "#48505f" })));
    lantern.position.set(x, 0.045, 0.078);
    houseBody.add(lantern);
    return lantern;
  });
  houseModel.body.add(houseBody);

  // ---- the ribbon along the front edge
  // It hangs on the front edge, turned up toward the eyes, clear of the maquettes' name plates.
  // 24 Dec: straight, its two ends ran under the dock's and the city's plates. It follows the arc.
  const RIBBON_WIDTH = 0.84;
  const RIBBON_RADIUS = RADIUS_IN - 0.03;
  const RIBBON_HALF_ANGLE = RIBBON_WIDTH / 2 / RIBBON_RADIUS;
  const ribbon = canvasPlane(RIBBON_WIDTH, 0.1018, 1024);
  ribbon.mesh.geometry.dispose();
  const RIBBON_STEPS = 28;
  const ribbonPoints: number[] = [];
  const ribbonUvs: number[] = [];
  const ribbonFaces: number[] = [];
  for (let step = 0; step <= RIBBON_STEPS; step += 1) {
    const share = step / RIBBON_STEPS;
    const angle = (share * 2 - 1) * RIBBON_HALF_ANGLE;
    // The far edge is higher and further out than the near one: a strip of a cone facing the eyes.
    ribbonPoints.push(...place(angle, RIBBON_RADIUS + 0.035, -0.014).toArray(), ...place(angle, RIBBON_RADIUS - 0.035, -0.088).toArray());
    ribbonUvs.push(share, 1, share, 0);
    if (step < RIBBON_STEPS) { const a = step * 2; ribbonFaces.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  ribbon.mesh.geometry = new PlaneGeometry();
  ribbon.mesh.geometry.setAttribute("position", new Float32BufferAttribute(ribbonPoints, 3));
  ribbon.mesh.geometry.setAttribute("uv", new Float32BufferAttribute(ribbonUvs, 2));
  ribbon.mesh.geometry.deleteAttribute("normal");
  ribbon.mesh.geometry.setIndex(ribbonFaces);
  ribbon.mesh.geometry.computeBoundingSphere();
  group.add(ribbon.mesh);
  let ribbonEntries: RibbonEntry[] = [];
  const RIBBON_ROWS = 7;

  // 1 January 2027: "I just move my hands, I've done nothing yet, and hop, the console disappears". It
  // goes out little by little: every material can fade, from the start (no shader to rebuild later).
  let share = 1;
  const fading = new Map<Material, number>();
  group.traverse((part) => {
    const look = (part as Mesh).material as Material | undefined;
    if (look && look !== edgeMaterial) { fading.set(look, look.opacity); look.transparent = true; }
  });

  let liftedId: TableModelId | null = null;
  let readings: TableReadings | null = null;

  function plateText(model: Model, line: string, colour: string): void {
    paintPlane(model.plate, (context, width, height) => {
      context.fillStyle = "rgba(5, 10, 22, 0.88)";
      context.beginPath();
      context.roundRect(4, 4, width - 8, height - 8, 18);
      context.fill();
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#e8eeff";
      context.font = "700 34px Inter, system-ui, sans-serif";
      context.fillText(model.name, width / 2, height * 0.36, width - 20);
      context.fillStyle = colour;
      context.font = "500 26px Inter, system-ui, sans-serif";
      context.fillText(line, width / 2, height * 0.74, width - 20);
    }, `${line}|${colour}`);
  }
  function bigNumber(plane: Plane, text: string, sub: string, colour: string): void {
    paintPlane(plane, (context, width, height) => {
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "rgba(5, 10, 22, 0.75)";
      context.beginPath();
      context.roundRect(4, 4, width - 8, height - 8, 20);
      context.fill();
      context.fillStyle = colour;
      context.font = `800 ${Math.floor(height * 0.5)}px Inter, system-ui, sans-serif`;
      context.fillText(text, width / 2, height * 0.4, width - 16);
      context.fillStyle = "#c9d3ee";
      context.font = `500 ${Math.floor(height * 0.2)}px Inter, system-ui, sans-serif`;
      context.fillText(sub, width / 2, height * 0.8, width - 16);
    }, `${text}|${sub}|${colour}`);
  }

  return {
    group,
    update(next) {
      readings = next;
      const grey = DOCK_LOOK.stale.colour;
      const { dock, station } = next;
      const waitingWords = dock.waiting === null ? "–" : String(dock.waiting);
      const dockColour = dock.waiting === null || dock.stale ? grey : dock.waiting > 0 ? DOCK_LOOK.review.colour : "#7fe0c4";
      bigNumber(dockNumber, waitingWords, dock.waiting === null ? "Core non lu" : dock.waiting === 1 ? "décision t'attend" : "décisions t'attendent", dockColour);
      sasMaterial.color.set(dockColour);
      arm.rotation.z = dock.armBusy ? 0 : 1.2;
      plateText(dockModel, dock.waiting === null ? "Core non lu" : `${dock.demo ? "Démo · " : ""}${dock.armBusy === null ? "bras non lu" : dock.armBusy ? "bras au travail" : "bras au repos"}${dock.stale ? " · périmé" : ""}`, dockColour);
      station.halos.forEach((colour, index) => { if (haloMaterials[index]) haloMaterials[index].color.set(colour ?? grey); });
      bigNumber(stationNumber, `${station.reactorsLit}/${station.reactors}`, "GPU mesurés", station.reactorsLit === 0 ? grey : station.reactorsLit < station.reactors ? DOCK_LOOK.review.colour : "#7fe0c4");
      const jobs = station.failed === null ? "tâches non lues" : station.failed === 0 ? "aucune tâche en échec" : `${station.failed} tâche${station.failed > 1 ? "s" : ""} en échec`;
      plateText(stationModel, `${station.demo ? "Démo · " : ""}${jobs}`, station.failed ? "#ff9aa8" : "#9fb0cc");
      const { house } = next;
      const look = house && !house.stale ? HOUSE_READ : HOUSE_UNREAD;
      houseWall.color.set(look.wall);
      houseGround.color.set(look.floor);
      houseLanterns.forEach((lantern, index) => {
        const colour = house?.lanterns[index];
        lantern.visible = !!colour;
        if (colour) (lantern.material as MeshBasicMaterial).color.set(colour);
      });
      plateText(houseModel, house ? house.words : next.houseUnread, house && !house.stale ? "#9fb0cc" : grey);
      plateText(models.get("city") as Model, "à venir", grey);
      ribbonEntries = next.ribbon.slice(0, RIBBON_ROWS);
      paintPlane(ribbon, (context, width, height) => {
        context.fillStyle = "rgba(4, 9, 20, 0.86)";
        context.beginPath();
        context.roundRect(4, 4, width - 8, height - 8, 22);
        context.fill();
        context.textBaseline = "middle";
        if (!ribbonEntries.length) {
          context.fillStyle = "#9fb0cc";
          context.font = "600 34px Inter, system-ui, sans-serif";
          context.textAlign = "center";
          context.fillText(dock.waiting === null ? "Décisions : Core non lu" : "Aucune décision ne t'attend", width / 2, height / 2);
          return;
        }
        const cell = (width - 16) / RIBBON_ROWS;
        ribbonEntries.forEach((entry, index) => {
          const x = 8 + index * cell;
          context.fillStyle = dock.stale ? DOCK_LOOK.stale.colour : DOCK_LOOK[entry.tone].colour;
          context.fillRect(x + 8, 18, 8, height - 36);
          context.fillStyle = dock.stale ? "#aab3c5" : "#ffffff";
          context.textAlign = "left";
          context.font = "700 26px Inter, system-ui, sans-serif";
          context.fillText(entry.verb, x + 24, height * 0.32, cell - 30);
          context.fillStyle = "#b9c4de";
          context.font = "500 24px Inter, system-ui, sans-serif";
          context.fillText(`${entry.object} · ${entry.age}`, x + 24, height * 0.7, cell - 30);
        });
      }, ribbonEntries.map((entry) => entry.text).join("|") + `|${dock.waiting}|${dock.stale}`);
    },
    tick(seconds, reveal, viewer) {
      const order: TableModelId[] = ["dock", "station", "house", "city"];
      edgeMaterial.opacity = 0.9 * Math.min(1, reveal * 1.5) * share;
      for (const [index, id] of order.entries()) {
        const model = models.get(id) as Model;
        // Lit one after the other, like the satellites in the entry scene.
        model.reveal = Math.min(1, Math.max(0, reveal * 5 - index));
        model.root.visible = model.reveal > 0.01;
        const goal = liftedId === id ? 1 : 0;
        model.liftAmount += (goal - model.liftAmount) * Math.min(1, seconds * 6);
        // Lifted: up and toward the eye, twice the size (the overview).
        const home = place(MODEL_ANGLES[id], MODEL_RADIUS);
        const toward = group.worldToLocal(viewer.clone()).sub(home).setY(0).normalize().multiplyScalar(0.12 * model.liftAmount);
        model.root.position.copy(home).add(toward).setY(TABLE_HEIGHT + 0.2 * model.liftAmount);
        model.root.scale.setScalar(Math.max(0.01, model.reveal) * MODEL_SCALE * (1 + model.liftAmount));
      }
      ribbon.mesh.visible = reveal > 0.6;
    },
    setShare(next) {
      if (next === share) return;
      share = next;
      for (const [look, opacity] of fading) look.opacity = opacity * share;
    },
    targets() {
      group.updateWorldMatrix(true, true);
      const list: TableTarget[] = [];
      for (const model of models.values()) {
        if (!model.root.visible) continue;
        list.push({ id: `table:${model.id}`, kind: "model", name: `${model.name}${model.id === "city" ? " · à venir" : model.id === "house" && !readings?.house ? ` · ${readings?.houseUnread ?? "lecture en cours"}` : ""}`,
          position: model.root.localToWorld(new Vector3(0, 0.08, 0)), size: 0.12 * MODEL_SCALE * (1 + model.liftAmount) });
      }
      if (ribbon.mesh.visible) {
        // 24 Dec: the ribbon went from 90 to 50 cm and its targets did not follow: a pinch on one
        // decision opened a neighbour, and the ends could not be reached.
        const cell = (RIBBON_HALF_ANGLE * 2) / RIBBON_ROWS;
        ribbonEntries.forEach((entry, index) => {
          list.push({ id: entry.id, kind: "ribbon", name: entry.text, position: ribbon.mesh.localToWorld(place(cell * (index + 0.5) - RIBBON_HALF_ANGLE, RIBBON_RADIUS, -0.051)), size: 0.08 });
        });
      }
      return list;
    },
    lift(id) {
      if (id === "city" || (id === "house" && !readings?.house)) return false; // Nothing to lift yet.
      liftedId = id;
      return true;
    },
    lifted: () => liftedId,
    face(yaw, head) {
      group.rotation.y = yaw;
      group.position.set(head.x, 0, head.z);
    },
    summary: () => ({
      visible: group.visible, share: Number(share.toFixed(2)), lifted: liftedId, ribbon: ribbonEntries.map((entry) => entry.text),
      models: [...models.values()].map((model) => ({ id: model.id, shown: model.root.visible })),
      dock: readings?.dock ?? null,
      house: readings?.house ?? null,
    }),
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      group.removeFromParent();
    },
  };
}
