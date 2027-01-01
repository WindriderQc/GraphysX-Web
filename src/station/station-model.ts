import {
  AdditiveBlending, BackSide, Box3, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, EdgesGeometry, Group,
  LineBasicMaterial, LineSegments, Matrix4, Mesh, Quaternion, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, ConeGeometry, OctahedronGeometry, BufferGeometry, type Material,
  type Object3D,
} from "three";
import { ECOSYSTEM_NODES, ecoNode } from "../ecosystem-data";
import { reactorLook, RING_COLOURS, type ReactorLook } from "./station-data";
import { stackColour, type HostInventory } from "./inventory";
import { drawLinks, linkCurve, type LinkEnd, type LinkKind, type NetworkLink } from "./station-links";

/**
 * The station: the AgentX homelab as one station with three modules, one per machine of the dated
 * ecosystem map (src/ecosystem-data.ts, ids `eco-node:<id>`), on one spine with one pair of solar wings
 * (1 January 2027; it was a flotilla since 21 Dec, "one station for three hosts hides which host runs a
 * job": each module keeps its name, its colour and its shape for that). Each has one reactor per GPU,
 * and its machine's shape on a short neck over the hull (a cube for UGFrank, a diamond for UGAlien, a
 * standing ring for UGBrutal), their three centres on one level. devX, a VM on UGBrutal, is a pod of its district.
 * The network is the fleet's own wiring, inside the great clock and under the stations: the
 * Internet's dish, the Fizz router, the Pi-hole gate, two Deco X90 units each with a switch and its
 * Wi-Fi, links of light plugged into the stations' feet and the rest of the kit (station-links.ts); spare hardware stays as dim wireframe pods. Halos carry the live state Core provides
 * (contract agentx.ecosystem-live); without it they stay a neutral grey — nothing is shown healthy
 * that was not observed.
 *
 * Model frame: x across, +y toward the observer, +z up (the page stands the model up). The
 * services of the machine the eye is close to stand on each side of it, before its neighbours.
 *
 * 24 Dec headset test: "everything stands on one vertical wall". The depth is in the network, from the
 * dish far behind to the bornes in front; the great clock hangs behind and only frames the station.
 */
const UNKNOWN = "#9aa8be";
/**
 * A reactor's VRAM thermometer, in model units: how far to the side it stands, the height of its
 * tube, where 0 % is and where the tube stands on its face. 24 Dec, in the headset: a band round the
 * hull never showed its 100 %, "the old display was better, I like the thermometer".
 */
const GAUGE = { aside: 0.075, width: 0.038, height: 0.122, length: 0.082, zero: -0.041, tube: 0.008 };
const GAUGE_DARK = "#2a3350";

/** GPUs per host, from the map's specs. The map, not telemetry, says how many cards there are. */
export const STATION_GPUS: Readonly<Record<string, readonly string[]>> = {
  ugfrank: ["RTX 3080 Ti"],
  ugalien: ["RTX 3090", "RTX 3090"],
  ugbrutal: ["RTX 5070 Ti"],
};

/** A hull's top, over its centre: half its length and its lid. */
const hullTop = (length: number) => length / 2 + 0.006;
/** From a hull's top to the centre of its machine's shape, the same for the three. */
export const CROWN_CENTRE = 0.1;
/** How high the three shapes stand (model frame): one line across the station. */
export const CROWN_LEVEL = 0.8;
/** The machines are drawn this much larger than their own measures: they must read from « Station ». */
export const MODULE_SCALE = 1.7;
const standing = (x: number, radius: number, length: number): { at: [number, number, number]; radius: number; length: number } => (
  { at: [x, MODULE_Y, CROWN_LEVEL - MODULE_SCALE * (CROWN_CENTRE + hullTop(length))], radius, length });
/** The three machines' plane, and how far apart they stand on the station's spine. */
const MODULE_Y = 0.05;
const MODULE_PITCH = 0.62;
/**
 * Where each machine sits on the station (model frame), and its own measures before MODULE_SCALE.
 * 1 January 2027, in the headset: "I see my three machines badly; maybe just make one station with those
 * three silos". They were three stations spread in depth, each between its own solar panels. They are
 * three modules of one station now, side by side on one spine, with one pair of wings at its ends.
 * 24 December: "the centre of the logo should be at the same place for the three": the hulls differ in
 * length, so each one's height follows from the line its shape is on.
 */
export const FLEET_LAYOUT: Readonly<Record<string, { at: [number, number, number]; radius: number; length: number }>> = {
  ugfrank: standing(0, 0.1, 0.42),
  ugalien: standing(-MODULE_PITCH, 0.095, 0.4),
  ugbrutal: standing(MODULE_PITCH, 0.09, 0.36),
};
/** The spine the three are docked on: its height, its radius, and where its wings start. */
const SPINE = { z: 0.27, radius: 0.075, half: 0.88, wing: 1.75 };
/** The shape on top of each machine; jobs on that machine wear the same shape. */
export const MACHINE_GLYPHS: Readonly<Record<string, string>> = { ugfrank: "■", ugalien: "◆", ugbrutal: "○", devx: "▲", fleet: "●" };

type Module = { id: string; halo: MeshBasicMaterial; anchor: Object3D };
/**
 * A GPU as a power generator (second headset test: "a reactor that does not move is not what we
 * want"): a turbine in its own nacelle on the hull's front, its rotor spinning with the load, a coil
 * at its mouth glowing in the temperature's colour. Its VRAM is a
 * thermometer beside it, filled from the bottom. Without telemetry the rotor stands still and the
 * thermometer is empty and dark.
 */
type Reactor = {
  hostId: string; index: number; rotor: Group; spin: number;
  coil: MeshBasicMaterial; glow: MeshBasicMaterial; vram: MeshBasicMaterial; fill: Mesh; look: ReactorLook;
};

export interface StationModel {
  group: Group;
  moduleIds: string[];
  reactorCount: number;
  setNodeColour(id: string, colour: string | null): void;
  /** The machines whose services are shown round their station (the eye is close to them). */
  districts(): string[];
  /**
   * Core's live inventory: each machine it covers shows one pod per stack (`stack:<id>`), lit by the
   * stack's state; the machines it does not cover, and a null inventory, show the map's services.
   */
  setInventory(inventory: HostInventory | null): void;
  /** The object a host-scoped satellite circles: the machine's module, or null if unknown. */
  anchorOf(id: string): Object3D | null;
  setReactor(hostId: string, index: number, look: ReactorLook): void;
  reactors(): Array<{ hostId: string; index: number; label: string }>;
  /**
   * The network's links and, for each end, how far it stops from the box it plugs into (model units):
   * a link that floats beside its machine shows here.
   */
  links(): { kind: LinkKind; from: string; to: string; gaps: [number, number] }[];
  /** Turns the reactors' rotors and pulses their glow; `chosen` (a machine or one of its services) has its services shown. */
  tick(elapsedSeconds: number, viewer: Vector3, chosen?: string | null): void;
  /** Where the Sun is (world direction): the solar wings turn to face it. */
  setSun(direction: Vector3): void;
  dispose(): void;
}

/** A small painted text texture: the plates on a hull, a label beside a box. */
function paintedText(lines: { text: string; font: string; colour: string }[], width: number, height: number, look: { plate?: string; edge?: string; centre?: boolean } = {}): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    if (look.plate) {
      context.fillStyle = look.plate;
      context.beginPath();
      context.roundRect(1, 1, width - 2, height - 2, height * 0.16);
      context.fill();
    }
    if (look.edge) {
      context.fillStyle = look.edge;
      context.fillRect(height * 0.16, height - 9, width - height * 0.32, 5);
    }
    const left = look.centre ? width / 2 : height * 0.12;
    context.textAlign = look.centre ? "center" : "left";
    context.textBaseline = "middle";
    lines.forEach((line, index) => {
      context.fillStyle = line.colour;
      context.font = line.font;
      context.fillText(line.text, left, height * (lines.length === 1 ? 0.54 : 0.36 + index * 0.38), width - height * 0.24);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The face of a VRAM thermometer: its name, the tube's groove and a mark at each quarter. */
function gaugeScale(): CanvasTexture {
  const perUnit = 4000;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(GAUGE.width * perUnit);
  canvas.height = Math.round(GAUGE.height * perUnit);
  const context = canvas.getContext("2d");
  if (context) {
    const tube = (GAUGE.width / 2 - GAUGE.tube) * perUnit;
    const at = (fraction: number) => (GAUGE.height / 2 - GAUGE.zero - fraction * GAUGE.length) * perUnit;
    context.fillStyle = "#0d1628";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#c3b5ff";
    context.font = "700 38px Inter, system-ui, sans-serif";
    context.fillText("VRAM", canvas.width / 2, 32, canvas.width - 16);
    context.fillStyle = "#05080f";
    context.fillRect(tube - 24, at(1), 48, at(0) - at(1));
    context.fillStyle = "#e8eeff";
    context.textAlign = "left";
    context.font = "600 32px Inter, system-ui, sans-serif";
    for (const mark of [0, 0.25, 0.5, 0.75, 1]) {
      const whole = mark % 0.5 === 0;
      context.fillRect(tube + 28, at(mark) - 2, whole ? 18 : 10, 4);
      if (whole) context.fillText(String(mark * 100), tube + 50, at(mark) + 1, canvas.width - tube - 52);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A solar panel's face: rows of blue cells with their fine silver lines. */
function solarCells(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 144;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#8fa0c8";
    context.fillRect(0, 0, 128, 144);
    for (let row = 0; row < 6; row += 1) for (let column = 0; column < 4; column += 1) {
      const shade = context.createLinearGradient(0, row * 24, 0, row * 24 + 24);
      shade.addColorStop(0, "#2c43a0");
      shade.addColorStop(1, "#1a2966");
      context.fillStyle = shade;
      context.fillRect(column * 32 + 1.5, row * 24 + 1.5, 29, 21);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createStationModel(): StationModel {
  const group = new Group();
  group.name = "Station.Model";
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const keep = <T extends BufferGeometry>(geometry: T): T => { geometries.push(geometry); return geometry; };
  const mat = <T extends Material>(material: T): T => { materials.push(material); return material; };

  const hull = mat(new MeshStandardMaterial({ color: "#dfe3ea", roughness: 0.45, metalness: 0.35 }));
  const dark = mat(new MeshStandardMaterial({ color: "#3a404c", roughness: 0.6, metalness: 0.5 }));
  const frameMaterial = mat(new MeshStandardMaterial({ color: "#c9a24a", roughness: 0.4, metalness: 0.8 }));

  // Solar wings, one pair at the station's ends. 24 Dec: "the panels are off axis": each wing tipped freely
  // toward the Sun and left its arm. Like a real array it now only turns about its arm.
  const wings: Group[] = [];
  const sunWorld = new Vector3(-1, 0.2, 0.06).normalize();
  const sunLocal = new Vector3();
  const wingQuaternion = new Quaternion();
  const WING_TURN = 0.7; // Radians: never edge-on to the observer.
  const wingTexture = solarCells();
  const panelMaterial = mat(new MeshStandardMaterial({ map: wingTexture, emissive: "#16245c", emissiveIntensity: 0.4, roughness: 0.35, metalness: 0.6, side: DoubleSide }));
  const wingPanel = keep(new PlaneGeometry(0.1, 0.11));
  wingPanel.rotateX(-Math.PI / 2);
  const wingFrame = keep(new BoxGeometry(0.104, 0.005, 0.004));
  const wingArm = keep(new CylinderGeometry(0.0055, 0.0055, 1, 10));
  wingArm.rotateZ(Math.PI / 2);
  const wingHub = keep(new CylinderGeometry(0.014, 0.014, 0.024, 16));
  wingHub.rotateZ(Math.PI / 2);
  function addWings(anchor: Group, radius: number): void {
    for (const side of [-1, 1]) {
      const wing = new Group();
      const reach = 0.262; // Two panels and the gap between them, from the hull out.
      wing.position.set(side * radius, 0, 0);
      const arm = new Mesh(wingArm, dark);
      arm.scale.x = reach;
      arm.position.x = (side * reach) / 2;
      const hub = new Mesh(wingHub, dark);
      hub.position.x = side * 0.01;
      wing.add(arm, hub);
      for (const at of [0.092, 0.2]) {
        const panel = new Mesh(wingPanel, panelMaterial);
        panel.position.set(side * at, 0.0062, 0);
        wing.add(panel);
        for (const z of [-0.057, 0.057]) {
          const bar = new Mesh(wingFrame, frameMaterial);
          bar.position.set(side * at, 0.0045, z);
          wing.add(bar);
        }
      }
      wing.scale.setScalar(SPINE.wing);
      anchor.add(wing);
      wings.push(wing);
    }
  }

  const modules = new Map<string, Module>();
  const reactors: Reactor[] = [];
  const textures: CanvasTexture[] = [wingTexture];
  // The nacelle: a cowling that comes out of the hull, dark inside, open toward the observer.
  const NACELLE = { back: -0.035, mouth: 0.042, radius: 0.045 };
  const cowlGeometry = keep(new CylinderGeometry(NACELLE.radius, NACELLE.radius * 1.16, NACELLE.mouth - NACELLE.back, 36, 1, true));
  cowlGeometry.translate(0, (NACELLE.mouth + NACELLE.back) / 2, 0);
  const throatGeometry = keep(new CylinderGeometry(NACELLE.radius * 0.96, NACELLE.radius * 0.96, 0.05, 36, 1, true));
  throatGeometry.translate(0, NACELLE.mouth - 0.025, 0);
  const backGeometry = keep(new CircleGeometry(NACELLE.radius * 0.96, 36));
  backGeometry.rotateX(-Math.PI / 2);
  const spinnerGeometry = keep(new ConeGeometry(0.011, 0.024, 20));
  const bladeGeometry = keep(new BoxGeometry(0.0085, 0.0025, 0.031));
  const coilGeometry = keep(new TorusGeometry(NACELLE.radius, 0.0038, 10, 56));
  coilGeometry.rotateX(Math.PI / 2);
  const haloGeometry = keep(new TorusGeometry(0.108, 0.005, 8, 64));
  const throat = mat(new MeshStandardMaterial({ color: "#1a2130", roughness: 0.7, metalness: 0.5, side: BackSide }));
  const nacelleBack = mat(new MeshStandardMaterial({ color: "#0c111b", roughness: 0.9, metalness: 0.2 }));
  // A cylinder's own frame is y up, z toward its seam's opposite: turned so that y is the hull's
  // length (+z) and the text faces the observer (+y), left to right (the observer's right is −x).
  const WRAPPED = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)));
  /**
   * A painted plate that follows the hull's curve, on the front and on the back (24 Dec: the names and
   * labels floated beside the hull). Lit text on a dark plate reads on the hull's sunlit side and in
   * its shadow alike.
   */
  function wrap(anchor: Group, texture: CanvasTexture, radius: number, z: number, height: number, width: number): void {
    const angle = width / radius;
    const geometry = keep(new CylinderGeometry(radius * 1.015, radius * 1.015, height, 24, 1, true, -angle / 2, angle));
    const paint = mat(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    for (const back of [false, true]) {
      const plate = new Mesh(geometry, paint);
      plate.quaternion.copy(WRAPPED);
      if (back) plate.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
      plate.position.z = z;
      plate.renderOrder = 2;
      anchor.add(plate);
    }
  }

  /** From the top of a hull down: its name, its reactors. */
  const NAME_BELOW_TOP = 0.064;
  const REACTOR_BELOW_TOP = 0.176;

  function addModule(id: string, radius: number, length: number, position: Vector3, axis: "x" | "z", crown?: BufferGeometry): Group {
    const node = ecoNode(id);
    const anchor = new Group();
    anchor.name = `eco-node:${id}`;
    anchor.position.copy(position);
    const body = new Mesh(keep(new CylinderGeometry(radius, radius, length, 32)), hull);
    if (axis === "z") body.rotation.x = Math.PI / 2;
    else body.rotation.z = Math.PI / 2;
    anchor.add(body);
    for (const end of [-1, 1]) {
      if (crown && end === 1) continue;
      const cap = new Mesh(keep(new CylinderGeometry(radius * 1.04, radius * 1.04, 0.012, 32)), dark);
      cap.rotation.copy(body.rotation);
      if (axis === "z") cap.position.z = (end * length) / 2;
      else cap.position.x = (end * length) / 2;
      anchor.add(cap);
    }
    const ringTint = RING_COLOURS[id] ?? UNKNOWN;
    if (crown) {
      // The machine's shape, over the top of its hull: hull metal with a band of its colour.
      const accent = mat(new MeshStandardMaterial({ color: "#dfe3ea", emissive: ringTint, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.4 }));
      const top = new Mesh(crown, accent);
      top.position.z = hullTop(length);
      top.name = `crown:${id}`;
      // The short neck that carries it: the shape is held by the station, not floating over it.
      const neck = new Mesh(keep(new CylinderGeometry(0.018, 0.026, 0.045, 24)), dark);
      neck.rotation.x = Math.PI / 2;
      neck.position.z = hullTop(length) + 0.0225;
      anchor.add(top, neck);
      const lid = new Mesh(keep(new CylinderGeometry(radius * 0.98, radius * 1.04, 0.012, 48)), dark);
      lid.rotation.x = Math.PI / 2;
      lid.position.z = length / 2 + 0.002;
      anchor.add(lid);
    }
    const halo = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
    const ring = new Mesh(haloGeometry, halo);
    ring.scale.setScalar(radius / 0.1);
    if (axis === "x") ring.rotation.y = Math.PI / 2;
    // Ninth headset test: the halo round the middle of the hull washed over its lettering and the
    // reactors' names. It is a band round the foot of the station now.
    if (axis === "z") ring.position.z = -length / 2 - 0.012;
    ring.renderOrder = 1;
    anchor.add(ring);
    // The machine's name, across the front of its hull under its crown, big enough to read from
    // the resting view; its role under it.
    const texture = paintedText([
      { text: `${MACHINE_GLYPHS[id] ? `${MACHINE_GLYPHS[id]} ` : ""}${node?.name ?? id}`, font: "700 78px Inter, system-ui, sans-serif", colour: "#f4f7ff" },
      { text: (node?.subtitle ?? "").slice(0, 34), font: "500 32px Inter, system-ui, sans-serif", colour: ringTint },
    ], 512, 160, { plate: "#0d1628", edge: ringTint, centre: true });
    textures.push(texture);
    const nameWidth = Math.min(0.2, radius * 2.05);
    wrap(anchor, texture, radius, length / 2 - NAME_BELOW_TOP, nameWidth * (160 / 512), nameWidth);
    group.add(anchor);
    modules.set(id, { id, halo, anchor });
    return anchor;
  }

  // One set of parts for every thermometer. Its face: the tube's groove, marks at each quarter.
  const gaugeBodyGeometry = keep(new BoxGeometry(GAUGE.width, 0.006, GAUGE.height));
  const gaugeFaceGeometry = keep(new PlaneGeometry(GAUGE.width, GAUGE.height));
  const gaugeFillGeometry = keep(new CylinderGeometry(0.0046, 0.0046, 1, 16));
  gaugeFillGeometry.rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const gaugeBulbGeometry = keep(new SphereGeometry(0.0078, 18, 12));
  const gaugeGlassGeometry = keep(new CylinderGeometry(0.0062, 0.0062, GAUGE.length, 16, 1, true));
  gaugeGlassGeometry.rotateX(Math.PI / 2);
  const gaugeGlass = mat(new MeshBasicMaterial({ color: "#b8c8ff", transparent: true, opacity: 0.22, depthWrite: false }));
  /** A plane's face toward the hull's front (+y), its top toward the crown (+z). */
  const FACING_OUT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)));
  const gaugeFaceTexture = gaugeScale();
  textures.push(gaugeFaceTexture);
  const gaugeFace = mat(new MeshBasicMaterial({ map: gaugeFaceTexture }));

  const reactorHolders: Group[] = [];
  function addReactors(hostId: string, anchor: Group): void {
    const cards = STATION_GPUS[hostId] ?? [];
    const { radius, length } = FLEET_LAYOUT[hostId];
    cards.forEach((name, index) => {
      // 24 Dec: "the reactors are half hidden in the cylinder; keep the propeller". Each sits in its own
      // nacelle now, out of the hull, one above the other when there are two.
      const holder = new Group();
      holder.name = `gpu:${hostId}:${index}`;
      holder.position.set(0, radius, length / 2 - REACTOR_BELOW_TOP - index * 0.128);
      const glow = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false }));
      const back = new Mesh(backGeometry, nacelleBack);
      back.position.y = NACELLE.mouth - 0.048;
      const glowDisc = new Mesh(backGeometry, glow);
      glowDisc.position.y = NACELLE.mouth - 0.044;
      const rotor = new Group();
      rotor.position.y = NACELLE.mouth - 0.018;
      const spinner = new Mesh(spinnerGeometry, frameMaterial);
      spinner.position.y = 0.008;
      rotor.add(spinner);
      for (let blade = 0; blade < 9; blade += 1) {
        const arm = new Group();
        arm.rotation.y = (blade / 9) * Math.PI * 2;
        const vane = new Mesh(bladeGeometry, hull);
        vane.position.z = 0.0235;
        vane.rotation.z = 0.6; // Pitched like fan blades.
        arm.add(vane);
        rotor.add(arm);
      }
      const coil = mat(new MeshBasicMaterial({ color: UNKNOWN }));
      const coilRing = new Mesh(coilGeometry, coil);
      coilRing.position.y = NACELLE.mouth;
      holder.add(new Mesh(cowlGeometry, hull), new Mesh(throatGeometry, throat), back, glowDisc, rotor, coilRing);
      anchor.add(holder);
      reactorHolders.push(holder);

      // Its name, on the hull right above it: the view looks down a little, so a nacelle hides what is
      // under it.
      const nameTexture = paintedText([
        { text: cards.length > 1 ? `GPU ${index + 1} · ${name}` : name, font: "700 46px Inter, system-ui, sans-serif", colour: "#e8eeff" },
      ], 448, 72, { plate: "#0d1628", centre: true });
      textures.push(nameTexture);
      wrap(anchor, nameTexture, radius, holder.position.z + 0.0635, 0.0185, 0.115);

      // Its VRAM: a thermometer standing beside the nacelle, at the depth of its mouth so the nacelle
      // never hides it. The whole scale, 0 to 100 %, stays within the hull's front quarter.
      const vram = mat(new MeshBasicMaterial({ color: GAUGE_DARK }));
      const gauge = new Group();
      gauge.name = `vram:${hostId}:${index}`;
      gauge.position.set(-GAUGE.aside, radius + 0.026, holder.position.z);
      const face = new Mesh(gaugeFaceGeometry, gaugeFace);
      face.position.y = 0.0032;
      face.quaternion.copy(FACING_OUT);
      const fill = new Mesh(gaugeFillGeometry, vram);
      fill.position.set(GAUGE.tube, 0.007, GAUGE.zero);
      fill.scale.z = 0.0001;
      const bulb = new Mesh(gaugeBulbGeometry, vram);
      bulb.position.set(GAUGE.tube, 0.007, GAUGE.zero - 0.006);
      const glass = new Mesh(gaugeGlassGeometry, gaugeGlass);
      glass.position.set(GAUGE.tube, 0.007, GAUGE.zero + GAUGE.length / 2);
      gauge.add(new Mesh(gaugeBodyGeometry, dark), face, fill, bulb, glass);
      anchor.add(gauge);
      reactors.push({ hostId, index, rotor, spin: 0, coil, glow, vram, fill, look: reactorLook(null) });
    });
  }

  // 24 Dec, live test: UGBrutal's ring lay flat on its hull, "a flattened torus; with the other two you
  // really see a 3D shape stand out". It stands up now, facing the observer, no wider than its hull,
  // and the three shapes are centred on one height (CROWN_CENTRE) and about the same size.
  const crowns: Record<string, BufferGeometry> = {
    ugfrank: keep(new BoxGeometry(0.135, 0.135, 0.135)),
    ugalien: keep(new OctahedronGeometry(0.092)),
    ugbrutal: keep(new TorusGeometry(0.067, 0.023, 20, 64)),
  };
  crowns.ugalien.scale(1, 1, 1.15);
  crowns.ugbrutal.rotateX(Math.PI / 2);
  crowns.ugfrank.rotateZ(Math.PI / 4); // Edge first: face on, a cube is only a square.
  for (const crown of Object.values(crowns)) crown.translate(0, 0, CROWN_CENTRE);
  const at = (id: string) => new Vector3(...FLEET_LAYOUT[id].at);
  const collar = keep(new TorusGeometry(SPINE.radius * 1.12, 0.013, 12, 40));
  collar.rotateY(Math.PI / 2);
  const station = (id: string, axis: "z" = "z") => {
    const { radius, length } = FLEET_LAYOUT[id];
    const anchor = addModule(id, radius, length, at(id), axis, crowns[id]);
    anchor.scale.setScalar(MODULE_SCALE);
    // Where the spine meets its hull: a docking ring on each side.
    for (const side of [-1, 1]) {
      const ring = new Mesh(collar, dark);
      ring.position.set(at(id).x + side * (radius * MODULE_SCALE + 0.004), MODULE_Y, SPINE.z);
      group.add(ring);
    }
    return anchor;
  };
  // The spine: one tube through the three machines, a gold band between them, the wings at its ends.
  const spine = new Group();
  spine.name = "Station.Spine";
  spine.position.set(0, MODULE_Y, SPINE.z);
  const tube = new Mesh(keep(new CylinderGeometry(SPINE.radius, SPINE.radius, SPINE.half * 2, 32)), hull);
  tube.rotation.z = Math.PI / 2;
  spine.add(tube);
  const bandGeometry = keep(new CylinderGeometry(SPINE.radius * 1.03, SPINE.radius * 1.03, 0.022, 32));
  bandGeometry.rotateZ(Math.PI / 2);
  for (const x of [-MODULE_PITCH / 2, MODULE_PITCH / 2, -SPINE.half + 0.03, SPINE.half - 0.03]) {
    const band = new Mesh(bandGeometry, frameMaterial);
    band.position.x = x;
    spine.add(band);
  }
  const endGeometry = keep(new SphereGeometry(SPINE.radius, 32, 16));
  for (const side of [-1, 1]) {
    const cap = new Mesh(endGeometry, dark);
    cap.position.x = side * SPINE.half;
    cap.scale.x = 0.55;
    spine.add(cap);
  }
  addWings(spine, SPINE.half + 0.03);
  group.add(spine);

  // UGFrank (services and data, the hub) with its storage drum; UGAlien (local AI) to its left;
  // UGBrutal to its right. devX, its VM, is a pod of UGBrutal's district (no station of its own,
  // no orbit round it: "je ne mettrai pas d'orbite autour").
  const frank = station("ugfrank");
  addReactors("ugfrank", frank);
  const nas = new Mesh(keep(new CylinderGeometry(0.05, 0.05, 0.1, 24)), hull);
  nas.name = "eco-node:nas";
  nas.rotation.x = Math.PI / 2;
  nas.position.set(0, 0, -0.29);
  frank.add(nas);
  const alien = station("ugalien");
  addReactors("ugalien", alien);
  const brutal = station("ugbrutal");
  addReactors("ugbrutal", brutal);

  // Districts (the "city" level, 22 Dec): each machine's services as small pods around its
  // station, shown only when the eye comes close ("not from afar": the fleet view stays clean).
  // A pod's light is its service's live state, like a station's halo; pinched, it opens its fiche.
  // The pods come from Core's live inventory (one per stack: a compose project, a lone container, a
  // native service or a VM) when it has the machine; otherwise from the dated map's services.
  type PodSpec = { id: string; name: string; kind: "service" | "vm" | "stack"; colour: string | null; live?: boolean };
  type District = { host: string; anchor: Object3D; group: Group; shown: number; ids: string[]; owned: { dispose(): void }[] };
  const districts: District[] = [];
  const inventoryIds = new Set<string>();
  const podGeometry = keep(new CylinderGeometry(0.022, 0.022, 0.05, 16));
  podGeometry.rotateX(Math.PI / 2);
  const podCap = keep(new CylinderGeometry(0.023, 0.023, 0.006, 16));
  podCap.rotateX(Math.PI / 2);
  const nameGeometry = keep(new PlaneGeometry(0.17, 0.17 * 96 / 512));
  const lightGeometry = keep(new SphereGeometry(0.008, 10, 8));
  // A virtual machine is a pod in the shape its jobs wear (devX: the tetrahedron ▲).
  const vmGeometry = keep(new ConeGeometry(0.03, 0.05, 4));
  vmGeometry.rotateX(Math.PI / 2);
  const staticPods = (host: string): PodSpec[] => ECOSYSTEM_NODES
    .filter((node) => (node.kind === "service" || node.kind === "vm") && node.host === host)
    .map((node) => ({ id: node.id, name: node.name, kind: node.kind === "vm" ? "vm" : "service", colour: null }));
  function fillDistrict(district: District, pods: PodSpec[]): void {
    for (const id of district.ids) { modules.delete(id); inventoryIds.delete(id); }
    for (const item of district.owned) item.dispose();
    district.group.clear();
    district.ids = [];
    district.owned = [];
    const own = <T extends { dispose(): void }>(item: T): T => { district.owned.push(item); return item; };
    const { host } = district;
    const ring = RING_COLOURS[host] ?? "#9aa8be";
    // A column on each side of the hull, in the gap before its neighbour: a service never hides a
    // machine's name, its VRAM or its reactors, its own or the next one's.
    const right = Math.ceil(pods.length / 2);
    pods.forEach((spec, index) => {
      const [place, count, side] = index < right ? [index, right, -1] : [index - right, pods.length - right, 1];
      const pitch = Math.min(0.12, 0.72 / Math.max(1, count - 1));
      const pod = new Group();
      pod.name = `eco-node:${spec.id}`;
      pod.position.set(side * MODULE_PITCH / 2, 0, ((count - 1) / 2 - place) * pitch);
      if (spec.kind === "vm") {
        const colour = RING_COLOURS[spec.id] ?? RING_COLOURS[spec.id.split("/").pop() ?? ""] ?? ring;
        pod.add(new Mesh(vmGeometry, own(new MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.35, roughness: 0.45, metalness: 0.3 }))));
      } else {
        const cap = new Mesh(podCap, own(new MeshStandardMaterial({ color: ring, emissive: ring, emissiveIntensity: 0.4 })));
        cap.position.y = 0.026;
        pod.add(new Mesh(podGeometry, hull), cap);
      }
      const texture = own(paintedText([{ text: spec.name, font: "700 46px Inter, system-ui, sans-serif", colour: "#f2f6ff" }], 512, 96, { plate: "#0d1628", centre: true }));
      const name = new Mesh(nameGeometry, own(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })));
      name.rotation.x = Math.PI / 2;
      name.rotation.y = Math.PI;
      name.position.set(0, 0.03, -0.043);
      pod.add(name);
      const halo = own(new MeshBasicMaterial({ color: spec.colour ?? UNKNOWN, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
      const light = new Mesh(lightGeometry, halo);
      if (spec.kind === "vm") light.position.set(0, 0, 0.03); // On its tip.
      else light.position.set(0, 0.03, 0.018);
      pod.add(light);
      district.group.add(pod);
      modules.set(spec.id, { id: spec.id, halo, anchor: pod });
      district.ids.push(spec.id);
      if (spec.live) inventoryIds.add(spec.id);
    });
  }
  for (const host of ["ugfrank", "ugalien", "ugbrutal"] as const) {
    const anchor = modules.get(host)?.anchor;
    if (!anchor) continue;
    const districtGroup = new Group();
    districtGroup.name = `Station.District:${host}`;
    districtGroup.position.copy(at(host)).add(new Vector3(0, 0.12, 0)); // Beside the hull, in front of the spine.
    districtGroup.visible = false;
    districtGroup.scale.setScalar(0.001);
    group.add(districtGroup);
    const district: District = { host, anchor, group: districtGroup, shown: 0, ids: [], owned: [] };
    districts.push(district);
    fillDistrict(district, staticPods(host));
  }
  let inventoryHosts = "";
  const districtEye = new Vector3();
  const districtAt = new Vector3();
  const districtScale = new Vector3();

  // The network (ninth headset test, 22 Dec: "the walkways should follow the real network"). The
  // Internet arrives at a dish; the Pi-hole is the gate every request passes; the main Deco X90 and
  // its switch feed the wired machines by cable; the second Deco and its switch feed the rest. What
  // is on Wi-Fi floats free around its Deco. Which switch serves which machine is a single table.
  const lit = mat(new MeshBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0.85 }));
  const links: NetworkLink[] = [];
  /** The box each end of a link plugs into, by the id its end carries. */
  const linkBoxes = new Map<string, Object3D>();
  const DOWN = new Vector3(0, 0, -1), UP = new Vector3(0, 0, 1);
  const end = (id: string, at: Vector3, out: Vector3): LinkEnd => ({ id, at, out: out.clone().normalize() });
  const label = (text: string, at: Vector3, width = 0.26) => {
    const texture = paintedText([{ text, font: "700 58px Inter, system-ui, sans-serif", colour: "#f2f6ff" }], 512, 96);
    textures.push(texture);
    const tag = new Mesh(keep(new PlaneGeometry(width, width * 96 / 512)), mat(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })));
    tag.position.copy(at);
    tag.rotation.x = Math.PI / 2; // Facing the observer (+y), upright (+z).
    tag.rotation.y = Math.PI;
    group.add(tag);
  };
  const haloOn = (id: string, anchor: Object3D, size = 0.009, height = 0.022) => {
    const halo = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
    const light = new Mesh(keep(new SphereGeometry(size, 10, 8)), halo);
    light.position.y = height;
    anchor.add(light);
    modules.set(id, { id, halo, anchor });
  };

  // The network is the fleet's own wiring (23 Dec: "the Wi-Fi, the network, sits apart from the
  // fleet: that's weird; we want the whole ecosystem blended together"). It runs inside the great
  // clock, under the stations, in the order Yanik gave: the Internet arrives at a dish at the
  // bottom, through the Fizz router and the Pi-hole, up to Deco borne 1, whose switch cables
  // UGBrutal (with the PlayStation 5 and the Sony TV); borne 1 reaches borne 2 over its mesh, and
  // borne 2's switch cables UGFrank and UGAlien (with OctoPi and UGSmall). What is on Wi-Fi drifts
  // around borne 2. The cables plug into the stations' feet. Orbits stay on the rings outside.
  // 24 Dec: spread in depth: the Internet comes from far behind, the bornes stand in front.
  const foot = (id: string): LinkEnd => {
    // UGFrank's storage drum hangs under its hull: its cable plugs in under the drum.
    const below = MODULE_SCALE * (id === "ugfrank" ? 0.34 : FLEET_LAYOUT[id].length / 2 + 0.006);
    linkBoxes.set(id, modules.get(id)!.anchor);
    return end(id, at(id).add(new Vector3(0, 0, -below)), DOWN);
  };
  const BORNE_MAIN = new Vector3(0.86, 0.2, -0.46); // Under UGBrutal (the observer's left), a little forward.
  const BORNE_SECOND = new Vector3(-0.3, 0.12, -0.5); // Between UGFrank and UGAlien.
  const GATE = new Vector3(0.3, -0.1, -0.86);
  const ROUTER = new Vector3(0.24, -0.45, -1.02);
  const DISH = new Vector3(0.16, -0.95, -1.16);
  const dish = new Group();
  dish.position.copy(DISH);
  // The bowl's own origin is the back of its shell, where the line leaves; it opens along −y.
  const bowlGeometry = keep(new SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2));
  bowlGeometry.translate(0, -0.1, 0);
  const bowl = new Mesh(bowlGeometry, mat(new MeshStandardMaterial({ color: "#e6eaf2", roughness: 0.35, metalness: 0.3, side: DoubleSide })));
  dish.rotation.x = -0.93; // Opened up, toward the sky behind.
  dish.add(bowl);
  const feed = new Mesh(keep(new CylinderGeometry(0.004, 0.004, 0.07, 8)), dark);
  feed.position.set(0, -0.035, 0);
  dish.add(feed);
  group.add(dish);
  label("Internet", DISH.clone().add(new Vector3(-0.22, 0.02, 0.0)));
  // The Fizz router: a dark flat box with a row of lights.
  const router = new Mesh(keep(new BoxGeometry(0.1, 0.03, 0.035)), dark);
  router.name = "Station.Router";
  router.position.copy(ROUTER);
  group.add(router);
  for (let index = 0; index < 4; index += 1) {
    const led = new Mesh(keep(new SphereGeometry(0.004, 8, 6)), lit);
    led.position.set(ROUTER.x - 0.03 + index * 0.02, ROUTER.y + 0.017, ROUTER.z);
    group.add(led);
  }
  label("Routeur Fizz", ROUTER.clone().add(new Vector3(-0.24, 0.02, 0)));
  linkBoxes.set("internet", dish);
  linkBoxes.set("router", router);
  links.push({ kind: "internet", from: end("internet", DISH.clone(), new Vector3(0, 0.6, -0.8)), to: end("router", ROUTER.clone().add(new Vector3(0, -0.015, 0)), new Vector3(0, -1, 0)) });
  // The Pi-hole: a ring the line passes through, the network's door.
  const gate = new Mesh(keep(new TorusGeometry(0.045, 0.01, 10, 32)), mat(new MeshStandardMaterial({ color: "#ff5c7a", emissive: "#ff5c7a", emissiveIntensity: 0.5, roughness: 0.4 })));
  gate.position.copy(GATE);
  gate.rotation.x = Math.PI / 2;
  gate.name = "eco-node:piusb";
  group.add(gate);
  haloOn("piusb", gate, 0.01, 0.05);
  label("Pi-hole", GATE.clone().add(new Vector3(-0.2, 0.02, 0)));
  linkBoxes.set("piusb", gate);
  links.push({ kind: "internet", from: end("router", ROUTER.clone().add(new Vector3(0, 0.015, 0)), new Vector3(0, 1, 0)), to: end("piusb", GATE.clone().add(new Vector3(0, 0, -0.045)), DOWN) });
  // A Deco X90 unit: the white drum, its switch (a flat box) under it, and its Wi-Fi: two faint
  // rings that slowly swell from it.
  const waves: { ring: Mesh; material: MeshBasicMaterial; phase: number }[] = [];
  const decoUnit = (where: Vector3, id: string | null, name: string) => {
    const unit = new Group();
    unit.position.copy(where);
    const drum = new Mesh(keep(new CylinderGeometry(0.045, 0.05, 0.09, 24)), mat(new MeshStandardMaterial({ color: "#f2f4f8", roughness: 0.5 })));
    drum.rotation.x = Math.PI / 2;
    unit.add(drum);
    const ring = new Mesh(keep(new TorusGeometry(0.047, 0.004, 8, 32)), lit);
    ring.position.z = 0.03;
    unit.add(ring);
    const sw = new Mesh(keep(new BoxGeometry(0.11, 0.035, 0.022)), dark);
    sw.position.set(0, 0, -0.065);
    unit.add(sw);
    for (let index = 0; index < 2; index += 1) {
      const material = mat(new MeshBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }));
      const wave = new Mesh(keep(new RingGeometry(0.98, 1, 48)), material);
      wave.rotation.x = Math.PI / 2; // In the clock's plane, facing the observer.
      unit.add(wave);
      waves.push({ ring: wave, material, phase: index / 2 });
    }
    group.add(unit);
    linkBoxes.set(id ?? "borne2", unit);
    if (id) { unit.name = `eco-node:${id}`; haloOn(id, unit, 0.01, 0.055); }
    label(name, where.clone().add(new Vector3(-0.24, 0.02, 0.02)));
  };
  decoUnit(BORNE_MAIN, "deco", "Deco · borne 1");
  decoUnit(BORNE_SECOND, null, "Deco · borne 2");
  links.push({ kind: "internet", from: end("piusb", GATE.clone().add(new Vector3(0, 0, 0.045)), UP), to: end("deco", BORNE_MAIN.clone().add(new Vector3(0, -0.0175, -0.065)), new Vector3(0, -1, -0.4)) });
  // The two Deco units talk over their mesh, without a cable.
  links.push({ kind: "wifi", from: end("deco", BORNE_MAIN.clone().add(new Vector3(-0.047, 0, 0.01)), new Vector3(-1, 0.3, 0.5)), to: end("borne2", BORNE_SECOND.clone().add(new Vector3(0.047, 0, 0.01)), new Vector3(1, 0.3, 0.5)) });

  // Which switch serves which machine (wired), as Yanik gave it on 22 Dec. The fleet's stations are
  // cabled at their feet; the rest of the kit hangs under its switch, with its halo.
  const WIRED: Readonly<Record<string, "main" | "second">> = { ugbrutal: "main", ps5: "main", tv: "main", ugfrank: "second", ugalien: "second", pit: "second", ugsmall: "second" };
  /** A socket of a switch: on the side its cable goes to, or underneath for the kit that hangs below. */
  const socket = (which: "main" | "second", side: -1 | 0 | 1, slot = 0): LinkEnd => {
    const box = (which === "main" ? BORNE_MAIN : BORNE_SECOND).clone().add(new Vector3(0, 0, -0.065));
    const id = which === "main" ? "deco" : "borne2";
    return side === 0 ? end(id, box.add(new Vector3(slot, 0, -0.011)), DOWN) : end(id, box.add(new Vector3(side * 0.055, 0, 0)), new Vector3(side, 0, 0));
  };
  // UGFrank's cable leaves borne 2 toward it (+x), UGAlien's away from it, UGBrutal's outward.
  const SIDES: Readonly<Record<string, -1 | 1>> = { ugbrutal: 1, ugfrank: 1, ugalien: -1 };
  for (const id of Object.keys(WIRED).filter((key) => FLEET_LAYOUT[key])) links.push({ kind: "cable", from: socket(WIRED[id], SIDES[id]), to: foot(id) });
  const wiredKit: Record<string, { name: string; build: () => Mesh }> = {
    ps5: { name: "PlayStation 5", build: () => new Mesh(keep(new BoxGeometry(0.03, 0.06, 0.09)), mat(new MeshStandardMaterial({ color: "#f4f6fa", roughness: 0.4 }))) },
    tv: { name: "TV Sony", build: () => new Mesh(keep(new BoxGeometry(0.13, 0.012, 0.075)), dark) },
    pit: { name: "OctoPi · PI-T", build: () => new Mesh(keep(new BoxGeometry(0.05, 0.034, 0.05)), hull) },
    ugsmall: { name: "UGSmall · cuisine", build: () => new Mesh(keep(new BoxGeometry(0.06, 0.05, 0.06)), hull) },
  };
  /** Half the height of each box (its light sits in front, not on top). */
  const KIT_TOP: Readonly<Record<string, number>> = { ps5: 0.045, tv: 0.0375, pit: 0.025, ugsmall: 0.03 };
  for (const which of ["main", "second"] as const) {
    const borne = which === "main" ? BORNE_MAIN : BORNE_SECOND;
    Object.keys(wiredKit).filter((id) => WIRED[id] === which).forEach((id, index, list) => {
      const kit = wiredKit[id];
      // One a little in front of its switch, the other behind.
      const spot = new Vector3(borne.x + (index - (list.length - 1) / 2) * 0.32, borne.y + (index % 2 === 0 ? 0.2 : -0.16), borne.z - 0.3);
      const mesh = kit.build();
      mesh.position.copy(spot);
      mesh.name = `eco-node:${id}`;
      group.add(mesh);
      if (ECOSYSTEM_NODES.some((node) => node.id === id)) haloOn(id, mesh);
      label(kit.name, spot.clone().add(new Vector3(0, 0.02, -0.07)), 0.24);
      const height = new Box3().setFromObject(mesh).getSize(new Vector3()).z / 2;
      linkBoxes.set(id, mesh);
      links.push({ kind: "cable", from: socket(which, 0, (index - (list.length - 1) / 2) * 0.05), to: end(id, spot.clone().add(new Vector3(0, 0, Math.min(height, KIT_TOP[id]))), UP) });
    });
  }

  // On Wi-Fi: no cable. 24 Dec: "no need to turn; aligned in the direction of a Wi-Fi stream":
  // they stand in a row going out from borne 2, along the way its rings swell, barely bobbing.
  const wireless = ECOSYSTEM_NODES.filter((node) => node.kind === "edge" && !WIRED[node.id] && node.id !== "piusb");
  const drifters: { pod: Mesh; phase: number; radius: number }[] = [];
  wireless.forEach((node, index) => {
    const pod = new Mesh(keep(new BoxGeometry(0.045, 0.03, 0.045)), hull);
    pod.name = `eco-node:${node.id}`;
    group.add(pod);
    haloOn(node.id, pod);
    drifters.push({ pod, phase: index * 1.7, radius: 0.24 + index * 0.13 });
  });
  const stream = new Vector3(-0.8, 0.5, -0.16).normalize(); // From borne 2, out toward the observer and their right.
  const placeDrifters = (elapsed: number) => {
    for (const drifter of drifters) {
      drifter.pod.position.copy(BORNE_SECOND).addScaledVector(stream, drifter.radius);
      drifter.pod.position.z += Math.sin(elapsed * 0.8 + drifter.phase) * 0.004;
    }
    // Wi-Fi: each wave swells from the drum to 0.4 and fades, the two half a cycle apart.
    for (const wave of waves) {
      const t = (elapsed / 4 + wave.phase) % 1;
      wave.ring.scale.setScalar(0.06 + t * 0.34);
      wave.material.opacity = 0.22 * (1 - t);
    }
  };
  placeDrifters(0);
  // The stream itself: dots from the borne to the first device, then on to the next.
  drifters.forEach((drifter, index) => {
    const at = (radius: number) => BORNE_SECOND.clone().addScaledVector(stream, radius);
    const previous = index === 0 ? null : drifters[index - 1];
    linkBoxes.set(drifter.pod.name.slice(9), drifter.pod);
    links.push({
      kind: "wifi",
      from: previous ? end(previous.pod.name.slice(9), at(previous.radius + 0.026), stream) : end("borne2", at(0.05), stream),
      to: end(drifter.pod.name.slice(9), at(drifter.radius - 0.026), stream.clone().negate()),
    });
  });
  drawLinks(group, links, keep, mat);

  // Spare hardware, no role yet: dim wireframe pods beside the dish.
  const spares = ECOSYSTEM_NODES.filter((node) => node.kind === "spare" && !WIRED[node.id]);
  const wire = mat(new LineBasicMaterial({ color: "#5b6478", transparent: true, opacity: 0.3 }));
  spares.forEach((node, index) => {
    const box = new LineSegments(keep(new EdgesGeometry(keep(new BoxGeometry(0.04, 0.04, 0.04)))), wire);
    box.name = `eco-node:${node.id}`;
    box.position.set(DISH.x - 0.45 - (index % 3) * 0.06, 0, DISH.z + 0.05 - Math.floor(index / 3) * 0.06);
    group.add(box);
  });

  const colour = new Color();
  return {
    group,
    get moduleIds() { return [...modules.keys()]; },
    reactorCount: reactors.length,
    anchorOf: (id) => modules.get(id)?.anchor ?? null,
    setNodeColour(id, value) {
      const module = modules.get(id);
      if (!module || inventoryIds.has(id)) return; // A stack's light is the inventory's.
      module.halo.color.set(value ?? UNKNOWN);
    },
    setReactor(hostId, index, look) {
      const reactor = reactors.find((entry) => entry.hostId === hostId && entry.index === index);
      if (!reactor) return;
      reactor.look = look;
      colour.set(look.colour);
      reactor.coil.color.copy(colour).multiplyScalar(0.4 + look.intensity * 0.8);
      reactor.glow.color.copy(colour);
      reactor.glow.opacity = 0.04 + look.intensity * 0.4;
      reactor.fill.scale.z = Math.max(0.0001, look.vramFraction * GAUGE.length);
      reactor.vram.color.set(look.vramFraction <= 0 ? GAUGE_DARK : look.vramFraction > 0.9 ? "#ff8aa0" : "#a48fff");
    },
    reactors: () => reactors.map((reactor) => ({ hostId: reactor.hostId, index: reactor.index, label: reactor.look.label })),
    links: () => links.map((link) => {
      group.updateWorldMatrix(true, true);
      const toModel = group.matrixWorld.clone().invert();
      const curve = linkCurve(link);
      const gap = (link_: LinkEnd, point: Vector3) => {
        // Measured on the meshes themselves, in the model's frame.
        let nearest = Number.POSITIVE_INFINITY;
        linkBoxes.get(link_.id)?.traverse((object) => {
          const mesh = object as Mesh;
          if (!mesh.isMesh || (mesh.material as Material).depthWrite === false) return; // Halos, waves and lettering are not the box.
          mesh.geometry.computeBoundingBox();
          const local = new Matrix4().multiplyMatrices(toModel, mesh.matrixWorld);
          nearest = Math.min(nearest, mesh.geometry.boundingBox!.distanceToPoint(point.clone().applyMatrix4(local.clone().invert())));
        });
        return nearest;
      };
      return { kind: link.kind, from: link.from.id, to: link.to.id, gaps: [gap(link.from, curve.getPoint(0)), gap(link.to, curve.getPoint(1))] as [number, number] };
    }),
    districts: () => districts.filter((district) => district.group.visible).map((district) => district.host),
    setInventory(inventory) {
      // Rebuilt only when what is shown changes (stacks, names, kinds or lights), not every poll.
      const key = JSON.stringify(inventory?.hosts.map((host) => [host.id, host.stale, host.stacks.map((stack) => [stack.id, stack.name, stack.kind, stack.state])]) ?? null);
      if (key === inventoryHosts) return;
      inventoryHosts = key;
      for (const district of districts) {
        const host = inventory?.hosts.find((entry) => entry.id === district.host);
        fillDistrict(district, host
          ? host.stacks.map((stack) => ({ id: `stack:${stack.id}`, name: stack.name, kind: stack.kind === "vm" ? "vm" : "stack", colour: stackColour(stack, host), live: true }))
          : staticPods(district.host));
      }
    },
    setSun(direction) {
      sunWorld.copy(direction).normalize();
    },
    tick(elapsed, viewer, chosen = null) {
      placeDrifters(elapsed);
      // A district opens as the eye comes close to its machine, and closes again a little further (no
      // flicker at the edge). One at a time, since the machines are neighbours: the chosen one, even seen
      // from its neighbour's side, or else the nearest.
      districtEye.copy(viewer);
      let nearest: District | null = null, least = Number.POSITIVE_INFINITY;
      const own = chosen ? districts.find((district) => district.host === chosen || district.ids.includes(chosen)) : null;
      for (const district of own ? [own] : districts) {
        district.anchor.getWorldPosition(districtAt);
        // The one open keeps its place until another is clearly closer.
        const away = districtEye.distanceTo(districtAt) * (district.shown > 0.5 ? 0.9 : 1);
        if (away < least) { least = away; nearest = district; }
      }
      for (const district of districts) {
        district.anchor.getWorldPosition(districtAt);
        district.anchor.getWorldScale(districtScale);
        const reach = districtEye.distanceTo(districtAt) / Math.max(1e-6, districtScale.x);
        const target = district.ids.length === 0 || district !== nearest ? 0 : reach < 1.0 ? 1 : reach > 1.3 ? 0 : district.shown > 0.5 ? 1 : 0;
        district.shown += (target - district.shown) * Math.min(1, 0.12);
        district.group.visible = district.shown > 0.02;
        district.group.scale.setScalar(Math.max(0.001, district.shown));
      }
      for (const wing of wings) {
        const parent = wing.parent;
        if (!parent) continue;
        parent.getWorldQuaternion(wingQuaternion).invert();
        sunLocal.copy(sunWorld).applyQuaternion(wingQuaternion);
        // About its arm (x) only: the turn that brings its face, or its back, nearest the Sun.
        const turn = Math.atan(sunLocal.z / (Math.abs(sunLocal.y) < 1e-3 ? 1e-3 : sunLocal.y));
        wing.rotation.x = Math.max(-WING_TURN, Math.min(WING_TURN, turn));
      }
      for (const reactor of reactors) {
        // The rotor eases toward its speed: up to about four turns a second at full load.
        const target = reactor.look.load * 25;
        const dt = Math.min(0.1, Math.max(0, elapsed - (reactor.rotor.userData.t ?? elapsed)));
        reactor.rotor.userData.t = elapsed;
        reactor.spin += (target - reactor.spin) * Math.min(1, dt * 1.5);
        reactor.rotor.rotation.y += reactor.spin * dt;
        const pulse = 1 + Math.sin(elapsed * (1.5 + reactor.look.intensity * 4) + reactor.index) * 0.1 * reactor.look.intensity;
        reactor.glow.opacity = (0.04 + reactor.look.intensity * 0.4) * pulse;
      }
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      group.removeFromParent();
    },
  };
}
