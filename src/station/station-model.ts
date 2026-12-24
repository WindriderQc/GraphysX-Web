import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, EdgesGeometry, Group,
  LineBasicMaterial, LineSegments, Matrix4, Mesh, Quaternion, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, ConeGeometry, OctahedronGeometry, BufferGeometry, Float32BufferAttribute, type Material,
  type Object3D,
} from "three";
import { ECOSYSTEM_NODES, ecoNode } from "../ecosystem-data";
import { reactorLook, RING_COLOURS, type ReactorLook } from "./station-data";
import { stackColour, type HostInventory } from "./inventory";

/**
 * The fleet (eighth headset test, 21 Dec: "one station for three hosts hides which host runs a
 * job"): the AgentX homelab as a flotilla, one station per machine of the dated ecosystem map
 * (src/ecosystem-data.ts, ids `eco-node:<id>`), each with its own solar wings, one reactor per GPU,
 * and its machine's shape built into the hull (a cube crown for UGFrank, a diamond for UGAlien, a
 * collar for UGBrutal) instead of a floating logo. devX, a VM on UGBrutal, is a pod of its district.
 * The network is the fleet's own wiring, inside the great clock and under the stations: the
 * Internet's dish, the Fizz router, the Pi-hole gate, two Deco X90 units each with a switch and its
 * Wi-Fi, cables plugged into the stations' feet and the rest of the wired kit, Wi-Fi devices
 * drifting round borne 2; spare hardware stays as dim wireframe pods. Halos carry the live state Core provides
 * (contract agentx.ecosystem-live); without it they stay a neutral grey — nothing is shown healthy
 * that was not observed.
 *
 * Model frame: x across, +y toward the observer, +z up (the page stands the model up). Every
 * station keeps a clear circle of FLEET_CLOCK_ROOM around its centre for its own clock.
 */
const UNKNOWN = "#9aa8be";

/** GPUs per host, from the map's specs. The map, not telemetry, says how many cards there are. */
export const STATION_GPUS: Readonly<Record<string, readonly string[]>> = {
  ugfrank: ["RTX 3080 Ti"],
  ugalien: ["RTX 3090", "RTX 3090"],
  ugbrutal: ["RTX 5070 Ti"],
};

/** Where each station sits (model frame) and how big it is. Clocks are built around these centres. */
export const FLEET_LAYOUT: Readonly<Record<string, { at: [number, number, number]; radius: number; length: number }>> = {
  ugfrank: { at: [0, 0, 0.3], radius: 0.1, length: 0.42 },
  ugalien: { at: [-1.0, 0, 0.3], radius: 0.095, length: 0.4 },
  ugbrutal: { at: [1.0, 0, 0.3], radius: 0.09, length: 0.36 },
};
/** The shape built into each machine's hull; jobs on that machine wear the same shape. */
export const MACHINE_GLYPHS: Readonly<Record<string, string>> = { ugfrank: "■", ugalien: "◆", ugbrutal: "○", devx: "▲", fleet: "●" };

type Module = { id: string; halo: MeshBasicMaterial; anchor: Object3D };
/**
 * A GPU as a power generator (second headset test: "a reactor that does not move is not what we
 * want"): a rotor that spins with the load, a coil that glows in the temperature's colour, and a
 * glass gauge filled to the VRAM in use. Without telemetry the rotor stands still, grey.
 */
type Reactor = {
  hostId: string; index: number; rotor: Group; spin: number;
  coil: MeshBasicMaterial; glow: MeshBasicMaterial; fill: Mesh; fillMaterial: MeshBasicMaterial; look: ReactorLook;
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
  /** Turns the reactors' rotors and pulses their glow. */
  tick(elapsedSeconds: number, viewer: Vector3): void;
  /** Where the Sun is (world direction): the solar wings turn to face it. */
  setSun(direction: Vector3): void;
  dispose(): void;
}

/** A small painted text texture: the lettering on a hull, the name under a reactor. */
function paintedText(lines: { text: string; font: string; colour: string }[], width: number, height: number, stripe?: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    const left = stripe ? height * 0.28 : height * 0.12;
    if (stripe) {
      context.fillStyle = stripe;
      context.fillRect(height * 0.08, height * 0.14, height * 0.09, height * 0.72);
    }
    context.textBaseline = "middle";
    lines.forEach((line, index) => {
      context.fillStyle = line.colour;
      context.font = line.font;
      context.fillText(line.text, left, height * (lines.length === 1 ? 0.52 : 0.34 + index * 0.4), width - left - 8);
    });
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
  const panelMaterial = mat(new MeshStandardMaterial({ color: "#1c2a6b", emissive: "#0b1640", emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.7, side: DoubleSide }));
  const frameMaterial = mat(new MeshStandardMaterial({ color: "#c9a24a", roughness: 0.4, metalness: 0.8 }));

  // Solar wings, one pair per station. Ninth headset test: wings set square to the observer looked
  // odd; each wing now leans toward the real Sun (see tick).
  const wings: Group[] = [];
  const sunWorld = new Vector3(-1, 0.2, 0.06).normalize();
  const sunLocal = new Vector3();
  const wingQuaternion = new Quaternion();
  const wingFacing = new Vector3();
  const WING_NORMAL = new Vector3(0, 1, 0);
  const wingPanel = keep(new PlaneGeometry(0.15, 0.09));
  const wingFrame = keep(new BoxGeometry(0.155, 0.004, 0.004));
  const wingArm = keep(new BoxGeometry(0.06, 0.012, 0.012));
  function addWings(anchor: Group, radius: number, scale = 1): void {
    for (const side of [-1, 1]) {
      const wing = new Group();
      wing.position.set(side * (radius + 0.03 + 0.075 * scale), 0, 0);
      wing.scale.setScalar(scale);
      const panel = new Mesh(wingPanel, panelMaterial);
      panel.rotation.x = -Math.PI / 2;
      wing.add(panel);
      for (const z of [-0.047, 0.047]) {
        const bar = new Mesh(wingFrame, frameMaterial);
        bar.position.z = z;
        wing.add(bar);
      }
      const arm = new Mesh(wingArm, dark);
      arm.position.x = -side * 0.09;
      wing.add(arm);
      anchor.add(wing);
      wings.push(wing);
    }
  }

  const modules = new Map<string, Module>();
  const reactors: Reactor[] = [];
  const textures: CanvasTexture[] = [];
  const housingGeometry = keep(new CylinderGeometry(0.042, 0.042, 0.022, 32, 1, true));
  const hubGeometry = keep(new CylinderGeometry(0.01, 0.01, 0.026, 16));
  const bladeGeometry = keep(new BoxGeometry(0.006, 0.034, 0.003));
  const coilGeometry = keep(new TorusGeometry(0.042, 0.004, 8, 48));
  const glowGeometry = keep(new RingGeometry(0.0, 0.05, 40));
  const gaugeGeometry = keep(new CylinderGeometry(0.008, 0.008, 0.07, 16, 1, true));
  const fillGeometry = keep(new CylinderGeometry(0.0062, 0.0062, 0.07, 16));
  fillGeometry.translate(0, 0.035, 0); // Grows up from its base.
  const haloGeometry = keep(new TorusGeometry(0.115, 0.006, 8, 48));
  const reactorTagGeometry = keep(new PlaneGeometry(0.106, 0.035));
  const reactorPlateGeometry = keep(new PlaneGeometry(0.112, 0.04));
  const reactorPlate = mat(new MeshBasicMaterial({ color: "#0a1224", transparent: true, opacity: 0.88, depthWrite: false }));
  const vramTagGeometry = keep(new PlaneGeometry(0.04, 0.016));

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
    if (crown) {
      // The machine's shape, built into the top of its hull: hull metal with a band of its colour.
      const accent = mat(new MeshStandardMaterial({ color: "#dfe3ea", emissive: RING_COLOURS[id] ?? UNKNOWN, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.4 }));
      const top = new Mesh(crown, accent);
      top.position.z = length / 2 + 0.006;
      anchor.add(top);
      const collar = new Mesh(keep(new CylinderGeometry(radius * 1.06, radius * 1.06, 0.014, 32)), accent);
      collar.rotation.x = Math.PI / 2;
      collar.position.z = length / 2 - 0.01;
      anchor.add(collar);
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
    // Fifth headset test: floating name cards moved and hid the view. The machine's name is now
    // painted on its hull, along its length, on the top, the bottom and the outer face, like the
    // lettering on a real station, with a stripe in the colour of its rings.
    const texture = paintedText([
      { text: `${MACHINE_GLYPHS[id] ? `${MACHINE_GLYPHS[id]} ` : ""}${node?.name ?? id}`, font: "700 60px Inter, system-ui, sans-serif", colour: "#16203a" },
      { text: (node?.subtitle ?? "").slice(0, 34), font: "500 30px Inter, system-ui, sans-serif", colour: "#33405e" },
    ], 512, 128, RING_COLOURS[id] ?? "#9aa8be");
    textures.push(texture);
    // Unlit (ninth headset test: the lettering vanished on the shadowed side of a hull).
    const paint = mat(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const along = axis === "z" ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const outward = new Vector3(position.x < 0 ? -1 : 1, 0, 0);
    const faces = axis === "z" ? [new Vector3(0, 1, 0), new Vector3(0, -1, 0), outward] : [new Vector3(0, 0, 1), new Vector3(0, 0, -1), new Vector3(0, -1, 0)];
    // The lettering runs along the upper half; the reactors sit on the lower half of the front.
    const plateLength = length * 0.5;
    const plateGeometry = keep(new PlaneGeometry(plateLength, plateLength / 4));
    for (const normal of faces) {
      const x = along.clone();
      let y = new Vector3().crossVectors(normal, x);
      if (y.y < -0.1) { x.negate(); y = y.negate(); }
      const plate = new Mesh(plateGeometry, paint);
      plate.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, normal));
      plate.position.copy(normal).multiplyScalar(radius * 1.02).addScaledVector(along, length * 0.2);
      plate.scale.y = Math.min(1, (radius * 0.85) / (plateLength / 4));
      plate.renderOrder = 2;
      anchor.add(plate);
    }
    group.add(anchor);
    modules.set(id, { id, halo, anchor });
    return anchor;
  }

  function addReactors(hostId: string, anchor: Group, at: Vector3, spread: Vector3, hullRadius = 0.1): void {
    const cards = STATION_GPUS[hostId] ?? [];
    if (cards.length > 0) {
      // Ninth headset test: the reactors looked set down on the cylinder. They sit in a bay now: a
      // dark recessed band of the hull's front, framed in gold, the reactors flush inside it.
      const tall = Math.abs(spread.z) * (cards.length - 1) + 0.105;
      const bay = new Mesh(keep(new CylinderGeometry(hullRadius * 1.012, hullRadius * 1.012, tall, 32, 1, true, -Math.PI * 0.32, Math.PI * 0.64)), mat(new MeshStandardMaterial({ color: "#10151f", roughness: 0.8, metalness: 0.3, side: DoubleSide })));
      bay.rotation.x = Math.PI / 2;
      bay.position.set(0, 0, at.z);
      anchor.add(bay);
      for (const edge of [-1, 1]) {
        const rim = new Mesh(keep(new TorusGeometry(hullRadius * 1.018, 0.003, 6, 32, Math.PI * 0.64)), frameMaterial);
        rim.rotation.z = Math.PI / 2 - Math.PI * 0.32;
        rim.position.z = at.z + (edge * tall) / 2;
        anchor.add(rim);
      }
    }
    cards.forEach((_, index) => {
      const offset = spread.clone().multiplyScalar(index - (cards.length - 1) / 2);
      const holder = new Group();
      holder.name = `gpu:${hostId}:${index}`;
      holder.position.copy(at).add(offset);
      holder.position.y = hullRadius - 0.004; // Flush with the hull, in its bay.
      // Facing the observer, upright: the card's lettering reads left to right (the observer's right
      // is the model's −x) and its top is up (+z).
      holder.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)));
      const housing = new Mesh(housingGeometry, dark);
      housing.rotation.x = Math.PI / 2;
      const glow = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      const glowDisc = new Mesh(glowGeometry, glow);
      glowDisc.position.z = -0.004;
      const rotor = new Group();
      const hub = new Mesh(hubGeometry, hull);
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);
      for (let blade = 0; blade < 7; blade += 1) {
        const arm = new Mesh(bladeGeometry, hull);
        const angle = (blade / 7) * Math.PI * 2;
        arm.position.set(Math.sin(angle) * 0.02, Math.cos(angle) * 0.02, 0);
        arm.rotation.set(0, 0.5, -angle); // Pitched like fan blades.
        rotor.add(arm);
      }
      const coil = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
      const coilRing = new Mesh(coilGeometry, coil);
      coilRing.position.z = 0.012;
      const glass = mat(new MeshBasicMaterial({ color: "#b9d4ff", transparent: true, opacity: 0.18, depthWrite: false, side: DoubleSide }));
      const gauge = new Mesh(gaugeGeometry, glass);
      gauge.position.set(0.058, 0, 0.004);
      const fillMaterial = mat(new MeshBasicMaterial({ color: "#8f7bff", transparent: true, opacity: 0.85 }));
      const fill = new Mesh(fillGeometry, fillMaterial);
      fill.position.set(0.058, -0.035, 0);
      fill.scale.y = 0.0001;
      // Fifth headset test: what is this? Each reactor names its card, and its gauge says VRAM.
      const nameTexture = paintedText([
        { text: cards[index], font: "700 44px Inter, system-ui, sans-serif", colour: "#e8eeff" },
        { text: cards.length > 1 ? `GPU ${index + 1} · charge` : "GPU · charge", font: "500 30px Inter, system-ui, sans-serif", colour: "#9fb0d4" },
      ], 384, 128);
      const vramTexture = paintedText([{ text: "VRAM", font: "700 40px Inter, system-ui, sans-serif", colour: "#b9a8ff" }], 160, 64);
      textures.push(nameTexture, vramTexture);
      const nameTag = new Mesh(reactorTagGeometry, mat(new MeshBasicMaterial({ map: nameTexture, transparent: true, depthWrite: false })));
      // On the hull beside its fan, inside the bay: the name no longer hangs past the hull's edge.
      nameTag.position.set(-0.07, 0.012, 0.012);
      nameTag.scale.setScalar(0.6);
      nameTag.renderOrder = 3;
      // Ninth headset test: the card's name floated in the air, barely visible. It sits on a dark
      // plate now, a little larger, drawn over the hull and the halo.
      const plate = new Mesh(reactorPlateGeometry, reactorPlate);
      plate.position.set(-0.07, 0.012, 0.01);
      plate.scale.setScalar(0.6);
      plate.renderOrder = 2;
      const vramTag = new Mesh(vramTagGeometry, mat(new MeshBasicMaterial({ map: vramTexture, transparent: true, depthWrite: false })));
      vramTag.position.set(0.058, -0.047, 0.004);
      holder.add(housing, glowDisc, rotor, coilRing, gauge, fill, plate, nameTag, vramTag);
      anchor.add(holder);
      reactors.push({ hostId, index, rotor, spin: 0, coil, glow, fill, fillMaterial, look: reactorLook(null) });
    });
  }


  const crowns: Record<string, BufferGeometry> = {
    ugfrank: keep(new BoxGeometry(0.12, 0.12, 0.08)),
    ugalien: keep(new OctahedronGeometry(0.1)),
    ugbrutal: keep(new TorusGeometry(0.085, 0.024, 12, 36)),
  };
  crowns.ugalien.scale(1, 1, 1.25);
  crowns.ugfrank.translate(0, 0, 0.03);
  crowns.ugalien.translate(0, 0, 0.1);
  const front = (radius: number, z: number) => new Vector3(0, radius + 0.004, z);
  const at = (id: string) => new Vector3(...FLEET_LAYOUT[id].at);
  const station = (id: string, axis: "z" = "z") => {
    const { radius, length } = FLEET_LAYOUT[id];
    const anchor = addModule(id, radius, length, at(id), axis, crowns[id]);
    addWings(anchor, radius, 1);
    return anchor;
  };

  // UGFrank (services and data, the hub) with its storage drum; UGAlien (local AI) to its left;
  // UGBrutal to its right. devX, its VM, is a pod of UGBrutal's district (no station of its own,
  // no orbit round it: "je ne mettrai pas d'orbite autour").
  const frank = station("ugfrank");
  addReactors("ugfrank", frank, front(0.1, -0.09), new Vector3(0, 0, 0), 0.1);
  const nas = new Mesh(keep(new CylinderGeometry(0.05, 0.05, 0.1, 24)), hull);
  nas.name = "eco-node:nas";
  nas.rotation.x = Math.PI / 2;
  nas.position.set(0, 0, -0.29);
  frank.add(nas);
  const alien = station("ugalien");
  // Two cards stacked one above the other.
  addReactors("ugalien", alien, front(0.095, -0.06), new Vector3(0, 0, -0.1), 0.095);
  const brutal = station("ugbrutal");
  addReactors("ugbrutal", brutal, front(0.09, -0.08), new Vector3(0, 0, 0), 0.09);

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
  const nameGeometry = keep(new PlaneGeometry(0.11, 0.11 * 96 / 512));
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
    const radius = Math.max(0.24, pods.length * 0.018);
    pods.forEach((spec, index) => {
      // Round the station, starting at the top, clockwise as the observer sees it.
      const angle = (index / pods.length) * Math.PI * 2;
      const pod = new Group();
      pod.name = `eco-node:${spec.id}`;
      pod.position.set(-Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      if (spec.kind === "vm") {
        const colour = RING_COLOURS[spec.id] ?? RING_COLOURS[spec.id.split("/").pop() ?? ""] ?? ring;
        pod.add(new Mesh(vmGeometry, own(new MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 0.35, roughness: 0.45, metalness: 0.3 }))));
      } else {
        const cap = new Mesh(podCap, own(new MeshStandardMaterial({ color: ring, emissive: ring, emissiveIntensity: 0.4 })));
        cap.position.y = 0.026;
        pod.add(new Mesh(podGeometry, hull), cap);
      }
      const texture = own(paintedText([{ text: spec.name, font: "700 46px Inter, system-ui, sans-serif", colour: "#f2f6ff" }], 512, 96));
      const name = new Mesh(nameGeometry, own(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })));
      name.rotation.x = Math.PI / 2;
      name.rotation.y = Math.PI;
      name.position.set(0, 0.01, -0.04);
      pod.add(name);
      const halo = own(new MeshBasicMaterial({ color: spec.colour ?? UNKNOWN, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
      const light = new Mesh(lightGeometry, halo);
      light.position.set(0, 0.03, 0.018);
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
    districtGroup.position.copy(at(host)).add(new Vector3(0, 0.16, 0)); // In front of the hull and wings.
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
  const cable = mat(new MeshStandardMaterial({ color: "#8d96a8", roughness: 0.5, metalness: 0.6 }));
  const lit = mat(new MeshBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0.85 }));
  function bridge(from: Vector3, to: Vector3, width = 0.012, material: Material = cable): Mesh {
    const length = from.distanceTo(to);
    const tube = new Mesh(keep(new CylinderGeometry(width, width, length, 10)), material);
    tube.position.copy(from).add(to).multiplyScalar(0.5);
    tube.position.y -= 0.03; // Just behind the clock's lanes.
    tube.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
    group.add(tube);
    return tube;
  }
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
  const foot = (id: string) => at(id).add(new Vector3(0, 0, -FLEET_LAYOUT[id].length / 2 - 0.02));
  const BORNE_MAIN = new Vector3(1.0, 0, -0.45); // Under UGBrutal (the observer's left).
  const BORNE_SECOND = new Vector3(-0.5, 0, -0.45); // Between UGFrank and UGAlien.
  const GATE = new Vector3(0.3, 0, -0.95);
  const ROUTER = new Vector3(0.3, 0, -1.17);
  const DISH = new Vector3(0.3, 0, -1.4);
  const dish = new Group();
  dish.position.copy(DISH);
  const bowl = new Mesh(keep(new SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 3.2)), mat(new MeshStandardMaterial({ color: "#e6eaf2", roughness: 0.35, metalness: 0.3, side: DoubleSide })));
  bowl.rotation.x = Math.PI * 0.62; // Opened toward the sky behind.
  dish.add(bowl);
  const feed = new Mesh(keep(new CylinderGeometry(0.004, 0.004, 0.07, 8)), dark);
  feed.rotation.x = Math.PI * 0.62;
  feed.position.set(0, 0.02, 0.03);
  dish.add(feed);
  group.add(dish);
  label("Internet", DISH.clone().add(new Vector3(-0.22, 0.02, 0.0)));
  // The Fizz router: a dark flat box with a row of lights.
  const router = new Mesh(keep(new BoxGeometry(0.1, 0.03, 0.035)), dark);
  router.position.copy(ROUTER);
  group.add(router);
  for (let index = 0; index < 4; index += 1) {
    const led = new Mesh(keep(new SphereGeometry(0.004, 8, 6)), lit);
    led.position.set(ROUTER.x - 0.03 + index * 0.02, ROUTER.y + 0.017, ROUTER.z);
    group.add(led);
  }
  label("Routeur Fizz", ROUTER.clone().add(new Vector3(-0.24, 0.02, 0)));
  bridge(DISH.clone().add(new Vector3(0, 0, 0.04)), ROUTER.clone().add(new Vector3(0, 0, -0.018)), 0.008, lit);
  // The Pi-hole: a ring the line passes through, the network's door.
  const gate = new Mesh(keep(new TorusGeometry(0.045, 0.01, 10, 32)), mat(new MeshStandardMaterial({ color: "#ff5c7a", emissive: "#ff5c7a", emissiveIntensity: 0.5, roughness: 0.4 })));
  gate.position.copy(GATE);
  gate.rotation.x = Math.PI / 2;
  gate.name = "eco-node:piusb";
  group.add(gate);
  haloOn("piusb", gate, 0.01, 0.05);
  label("Pi-hole", GATE.clone().add(new Vector3(-0.2, 0.02, 0)));
  bridge(ROUTER.clone().add(new Vector3(0, 0, 0.018)), GATE, 0.008, lit);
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
    if (id) { unit.name = `eco-node:${id}`; haloOn(id, unit, 0.01, 0.055); }
    label(name, where.clone().add(new Vector3(-0.24, 0.02, 0.02)));
    return where.clone().add(new Vector3(0, 0, -0.065));
  };
  const switchMain = decoUnit(BORNE_MAIN, "deco", "Deco · borne 1");
  const switchSecond = decoUnit(BORNE_SECOND, null, "Deco · borne 2");
  bridge(GATE.clone().add(new Vector3(0.03, 0, 0.03)), BORNE_MAIN.clone().add(new Vector3(-0.03, 0, -0.04)), 0.008, lit);
  // The two Deco units talk over their mesh: a faint dotted arc under UGFrank.
  {
    const points: number[] = [];
    for (let t = 0; t <= 1.0001; t += 0.04) {
      points.push(BORNE_MAIN.x + (BORNE_SECOND.x - BORNE_MAIN.x) * t, -0.02, BORNE_MAIN.z + 0.05 + Math.sin(Math.PI * t) * 0.12);
    }
    const geometry = keep(new BufferGeometry());
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    group.add(new LineSegments(geometry, mat(new LineBasicMaterial({ color: "#7fd8ff", transparent: true, opacity: 0.4 }))));
  }

  // Which switch serves which machine (wired), as Yanik gave it on 22 Dec. The fleet's stations are
  // cabled at their feet; the rest of the kit hangs under its switch, with its halo.
  const WIRED: Readonly<Record<string, "main" | "second">> = { ugbrutal: "main", ps5: "main", tv: "main", ugfrank: "second", ugalien: "second", pit: "second", ugsmall: "second" };
  const port = (which: "main" | "second") => (which === "main" ? switchMain : switchSecond);
  for (const id of Object.keys(WIRED).filter((key) => FLEET_LAYOUT[key])) bridge(port(WIRED[id]), foot(id), 0.007);
  const wiredKit: Record<string, { name: string; build: () => Mesh }> = {
    ps5: { name: "PlayStation 5", build: () => new Mesh(keep(new BoxGeometry(0.03, 0.06, 0.09)), mat(new MeshStandardMaterial({ color: "#f4f6fa", roughness: 0.4 }))) },
    tv: { name: "TV Sony", build: () => new Mesh(keep(new BoxGeometry(0.13, 0.012, 0.075)), dark) },
    pit: { name: "OctoPi · PI-T", build: () => new Mesh(keep(new BoxGeometry(0.05, 0.034, 0.05)), hull) },
    ugsmall: { name: "UGSmall · cuisine", build: () => new Mesh(keep(new BoxGeometry(0.06, 0.05, 0.06)), hull) },
  };
  for (const which of ["main", "second"] as const) {
    const borne = which === "main" ? BORNE_MAIN : BORNE_SECOND;
    Object.keys(wiredKit).filter((id) => WIRED[id] === which).forEach((id, index, list) => {
      const kit = wiredKit[id];
      const spot = new Vector3(borne.x + (index - (list.length - 1) / 2) * 0.32, 0, borne.z - 0.3);
      const mesh = kit.build();
      mesh.position.copy(spot);
      mesh.name = `eco-node:${id}`;
      group.add(mesh);
      if (ECOSYSTEM_NODES.some((node) => node.id === id)) haloOn(id, mesh);
      label(kit.name, spot.clone().add(new Vector3(0, 0.02, -0.07)), 0.24);
      bridge(port(which), spot.clone().add(new Vector3(0, 0, 0.03)), 0.005);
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
  const stream = new Vector3(-0.85, 0, -0.52).normalize(); // From borne 2, out toward the observer's right and down.
  const placeDrifters = (elapsed: number) => {
    for (const drifter of drifters) {
      drifter.pod.position.copy(BORNE_SECOND).addScaledVector(stream, drifter.radius);
      drifter.pod.position.y = 0.02 + Math.sin(elapsed * 0.8 + drifter.phase) * 0.008;
    }
    // Wi-Fi: each wave swells from the drum to 0.4 and fades, the two half a cycle apart.
    for (const wave of waves) {
      const t = (elapsed / 4 + wave.phase) % 1;
      wave.ring.scale.setScalar(0.06 + t * 0.34);
      wave.material.opacity = 0.22 * (1 - t);
    }
  };
  placeDrifters(0);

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
      reactor.fill.scale.y = Math.max(0.0001, look.vramFraction);
      reactor.fillMaterial.color.set(look.vramFraction > 0.9 ? "#ff8aa0" : "#8f7bff");
    },
    reactors: () => reactors.map((reactor) => ({ hostId: reactor.hostId, index: reactor.index, label: reactor.look.label })),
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
    tick(elapsed, viewer) {
      placeDrifters(elapsed);
      // A district opens as the eye comes within about one station-spacing of its machine, and
      // closes again past one and a half (no flicker at the edge).
      districtEye.copy(viewer);
      for (const district of districts) {
        district.anchor.getWorldPosition(districtAt);
        district.anchor.getWorldScale(districtScale);
        const reach = districtEye.distanceTo(districtAt) / Math.max(1e-6, districtScale.x);
        const target = district.ids.length === 0 ? 0 : reach < 1.0 ? 1 : reach > 1.5 ? 0 : district.shown > 0.5 ? 1 : 0;
        district.shown += (target - district.shown) * Math.min(1, 0.12);
        district.group.visible = district.shown > 0.02;
        district.group.scale.setScalar(Math.max(0.001, district.shown));
      }
      // Each wing leans toward the Sun, about halfway from facing the observer: wings turned fully to
      // a Sun at the side are seen edge-on and the stations looked wingless.
      for (const wing of wings) {
        const parent = wing.parent;
        if (!parent) continue;
        parent.getWorldQuaternion(wingQuaternion).invert();
        sunLocal.copy(sunWorld).applyQuaternion(wingQuaternion);
        wingFacing.set(0, 1, 0).addScaledVector(sunLocal, 0.6).normalize();
        wing.quaternion.setFromUnitVectors(WING_NORMAL, wingFacing);
      }
      for (const reactor of reactors) {
        // The rotor eases toward its speed: up to about four turns a second at full load.
        const target = reactor.look.load * 25;
        const dt = Math.min(0.1, Math.max(0, elapsed - (reactor.rotor.userData.t ?? elapsed)));
        reactor.rotor.userData.t = elapsed;
        reactor.spin += (target - reactor.spin) * Math.min(1, dt * 1.5);
        reactor.rotor.rotation.z -= reactor.spin * dt;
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
