import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, EdgesGeometry, Group,
  LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, type BufferGeometry, type Material,
  type Object3D,
} from "three";
import { ECOSYSTEM_NODES, ecoNode } from "../ecosystem-data";
import { reactorLook, RING_COLOURS, type ReactorLook } from "./station-data";

/**
 * The station: the AgentX homelab as an orbital station. One module per machine of the dated
 * ecosystem map (src/ecosystem-data.ts, ids `eco-node:<id>`), one reactor per GPU, the edge
 * devices as a sensor cluster, spare hardware as dim wireframe pods. Halos carry the live
 * state Core provides (contract agentx.ecosystem-live); without it they stay a neutral grey —
 * nothing is shown healthy that was not observed.
 */
const UNKNOWN = "#9aa8be";

/** GPUs per host, from the map's specs. The map, not telemetry, says how many cards there are. */
export const STATION_GPUS: Readonly<Record<string, readonly string[]>> = {
  ugfrank: ["RTX 3080 Ti"],
  ugalien: ["RTX 3090", "RTX 3090"],
  ugbrutal: ["RTX 5070 Ti"],
};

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
  /** The object a host-scoped satellite circles: the machine's module, or null if unknown. */
  anchorOf(id: string): Object3D | null;
  setReactor(hostId: string, index: number, look: ReactorLook): void;
  reactors(): Array<{ hostId: string; index: number; label: string }>;
  /** Turns the reactors' rotors and pulses their glow. */
  tick(elapsedSeconds: number, viewer: Vector3): void;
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

  // Truss and solar wings.
  const truss = new Mesh(keep(new BoxGeometry(1.7, 0.035, 0.035)), dark);
  group.add(truss);
  const panelGeometry = keep(new PlaneGeometry(0.46, 0.2));
  const frameGeometry = keep(new BoxGeometry(0.47, 0.006, 0.006));
  for (const side of [-1, 1]) {
    for (const offset of [-0.13, 0.13]) {
      const wing = new Group();
      wing.position.set(side * 0.62, 0, offset);
      const panel = new Mesh(panelGeometry, panelMaterial);
      panel.rotation.x = -Math.PI / 2;
      wing.add(panel);
      for (const z of [-0.1, 0.1]) {
        const bar = new Mesh(frameGeometry, frameMaterial);
        bar.position.z = z;
        wing.add(bar);
      }
      group.add(wing);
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
  const FORWARD = new Vector3(0, 0, 1);
  const haloGeometry = keep(new TorusGeometry(0.115, 0.006, 8, 48));
  const reactorTagGeometry = keep(new PlaneGeometry(0.096, 0.032));
  const vramTagGeometry = keep(new PlaneGeometry(0.04, 0.016));

  function addModule(id: string, radius: number, length: number, position: Vector3, axis: "x" | "z"): Group {
    const node = ecoNode(id);
    const anchor = new Group();
    anchor.name = `eco-node:${id}`;
    anchor.position.copy(position);
    const body = new Mesh(keep(new CylinderGeometry(radius, radius, length, 32)), hull);
    if (axis === "z") body.rotation.x = Math.PI / 2;
    else body.rotation.z = Math.PI / 2;
    anchor.add(body);
    for (const end of [-1, 1]) {
      const cap = new Mesh(keep(new CylinderGeometry(radius * 1.04, radius * 1.04, 0.012, 32)), dark);
      cap.rotation.copy(body.rotation);
      if (axis === "z") cap.position.z = (end * length) / 2;
      else cap.position.x = (end * length) / 2;
      anchor.add(cap);
    }
    const halo = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
    const ring = new Mesh(haloGeometry, halo);
    ring.scale.setScalar(radius / 0.1);
    if (axis === "x") ring.rotation.y = Math.PI / 2;
    anchor.add(ring);
    // Fifth headset test: floating name cards moved and hid the view. The machine's name is now
    // painted on its hull, along its length, on the top, the bottom and the outer face, like the
    // lettering on a real station, with a stripe in the colour of its rings.
    const texture = paintedText([
      { text: node?.name ?? id, font: "700 60px Inter, system-ui, sans-serif", colour: "#16203a" },
      { text: (node?.subtitle ?? "").slice(0, 34), font: "500 30px Inter, system-ui, sans-serif", colour: "#33405e" },
    ], 512, 128, RING_COLOURS[id] ?? "#9aa8be");
    textures.push(texture);
    const paint = mat(new MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.5, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const along = axis === "z" ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
    const outward = position.x === 0 ? new Vector3(0, 0, 1) : new Vector3(Math.sign(position.x), 0, 0);
    const faces = axis === "z" ? [new Vector3(0, 1, 0), new Vector3(0, -1, 0), outward] : [new Vector3(0, 0, 1), new Vector3(0, 0, -1), new Vector3(0, -1, 0)];
    const plateGeometry = keep(new PlaneGeometry(length * 0.74, length * 0.74 / 4));
    for (const normal of faces) {
      const x = along.clone();
      let y = new Vector3().crossVectors(normal, x);
      if (y.y < -0.1) { x.negate(); y = y.negate(); }
      const plate = new Mesh(plateGeometry, paint);
      plate.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, normal));
      plate.position.copy(normal).multiplyScalar(radius * 1.02);
      plate.scale.y = Math.min(1, (radius * 0.85) / (length * 0.74 / 4));
      plate.renderOrder = 2;
      anchor.add(plate);
    }
    group.add(anchor);
    modules.set(id, { id, halo, anchor });
    return anchor;
  }

  function addReactors(hostId: string, anchor: Group, at: Vector3, spread: Vector3): void {
    const cards = STATION_GPUS[hostId] ?? [];
    cards.forEach((_, index) => {
      const offset = spread.clone().multiplyScalar(index - (cards.length - 1) / 2);
      const holder = new Group();
      holder.name = `gpu:${hostId}:${index}`;
      holder.position.copy(at).add(offset);
      holder.quaternion.setFromUnitVectors(FORWARD, at.clone().normalize()); // Facing out of the module.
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
      gauge.position.set(0.058, 0, 0);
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
      nameTag.position.set(-0.098, 0, 0.004);
      const vramTag = new Mesh(vramTagGeometry, mat(new MeshBasicMaterial({ map: vramTexture, transparent: true, depthWrite: false })));
      vramTag.position.set(0.058, -0.047, 0.004);
      holder.add(housing, glowDisc, rotor, coilRing, gauge, fill, nameTag, vramTag);
      anchor.add(holder);
      reactors.push({ hostId, index, rotor, spin: 0, coil, glow, fill, fillMaterial, look: reactorLook(null) });
    });
  }


  // UGFrank (services and data) and its storage drum; UGAlien (local AI); UGBrutal with devX.
  const frank = addModule("ugfrank", 0.1, 0.42, new Vector3(-0.32, 0, 0), "z");
  addReactors("ugfrank", frank, new Vector3(0, 0, 0.25), new Vector3(0, 0, 0));
  const nas = new Mesh(keep(new CylinderGeometry(0.055, 0.055, 0.12, 24)), hull);
  nas.name = "eco-node:nas";
  nas.position.set(-0.32, -0.15, 0.05);
  group.add(nas);
  const alien = addModule("ugalien", 0.095, 0.4, new Vector3(0.32, 0, 0), "z");
  // Two cards stacked one above the other (fifth headset test: side by side, the second
  // reactor sat on the first one's VRAM gauge).
  addReactors("ugalien", alien, new Vector3(0, 0, 0.24), new Vector3(0, 0.1, 0));
  const brutal = addModule("ugbrutal", 0.08, 0.3, new Vector3(0, -0.2, 0), "x");
  addReactors("ugbrutal", brutal, new Vector3(0.18, 0, 0), new Vector3(0, 0, 0));
  const devx = new Mesh(keep(new SphereGeometry(0.045, 20, 14)), hull);
  devx.name = "eco-node:devx";
  devx.position.set(-0.2, -0.2, 0);
  group.add(devx);
  const hub = new Mesh(keep(new CylinderGeometry(0.07, 0.07, 0.26, 28)), hull);
  hub.rotation.x = Math.PI / 2;
  group.add(hub);
  const spine = new Mesh(keep(new BoxGeometry(0.025, 0.2, 0.025)), dark);
  spine.position.y = -0.1;
  group.add(spine);

  // Edge devices: a sensor cluster on a mast above the hub.
  const mast = new Mesh(keep(new BoxGeometry(0.012, 0.22, 0.012)), dark);
  mast.position.y = 0.11;
  group.add(mast);
  const edge = ECOSYSTEM_NODES.filter((node) => node.kind === "edge");
  edge.forEach((node, index) => {
    const pod = new Mesh(keep(new BoxGeometry(0.045, 0.03, 0.045)), hull);
    const angle = (index / edge.length) * Math.PI * 2;
    pod.name = `eco-node:${node.id}`;
    pod.position.set(Math.cos(angle) * 0.07, 0.22, Math.sin(angle) * 0.07);
    group.add(pod);
    const halo = mat(new MeshBasicMaterial({ color: UNKNOWN, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
    const light = new Mesh(keep(new SphereGeometry(0.009, 10, 8)), halo);
    light.position.y = 0.022;
    pod.add(light);
    modules.set(node.id, { id: node.id, halo, anchor: pod });
  });

  // Spare hardware, no role yet: dim wireframe pods on a side boom.
  const spares = ECOSYSTEM_NODES.filter((node) => node.kind === "spare");
  const wire = mat(new LineBasicMaterial({ color: "#5b6478", transparent: true, opacity: 0.3 }));
  const boom = new Mesh(keep(new BoxGeometry(0.012, 0.012, 0.3)), dark);
  boom.position.set(0, 0, -0.28);
  group.add(boom);
  spares.forEach((node, index) => {
    const box = new LineSegments(keep(new EdgesGeometry(keep(new BoxGeometry(0.04, 0.04, 0.04)))), wire);
    box.name = `eco-node:${node.id}`;
    box.position.set(index % 2 === 0 ? -0.045 : 0.045, 0, -0.2 - Math.floor(index / 2) * 0.07);
    group.add(box);
  });

  const colour = new Color();
  return {
    group,
    moduleIds: [...modules.keys()],
    reactorCount: reactors.length,
    anchorOf: (id) => modules.get(id)?.anchor ?? null,
    setNodeColour(id, value) {
      const module = modules.get(id);
      if (!module) return;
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
    tick(elapsed, _viewer) {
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
