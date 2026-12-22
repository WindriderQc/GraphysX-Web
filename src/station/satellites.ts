import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, FrontSide, Group, Line, LineBasicMaterial,
  IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry,
  SphereGeometry, SRGBColorSpace, TetrahedronGeometry, TorusGeometry, Vector3, type Object3D,
} from "three";
import { CLOCK_RINGS, clockFraction, clockRing, holdReading, idHash, machineShape, RUN_GLOW_MS, ringColour, ringRadius, type OrbitResult, type OrbitSatellite } from "./station-data";

/**
 * The satellites, as a clock (sixth headset test: "rethink the whole concept").
 *
 * The station stands upright and faces the observer. Around it, one ring per frequency (every
 * minute, 5 minutes, 15 minutes, hour, 3 hours, day, week), wide enough to clear the solar wings.
 * Every recurring job of Core's orbit-live contract is a satellite on the ring of its frequency.
 * A fixed hand at twelve o'clock crosses every ring: it is the moment a job runs. A satellite
 * leaves the hand when its job runs and goes once round its ring, clockwise, at the job's real
 * pace, so it is back at the hand when the job is due. One that is late waits on the hand.
 *
 * The satellite's light says its last run: success teal, failure red (with a flicker), missed or
 * late amber, unobserved a grey wireframe. A job with no place in time (never seen running, or no
 * known frequency) waits in a row under the clock, at six, not on a ring. Its solar panel carries
 * the colour of its machine. A run flashes it and keeps it lit, with a beam to its moon, for its
 * first minute. Readings are held across Core's brief gaps (holdReading), so a satellite only
 * moves back to the hand when its job really ran.
 *
 * Machine and job, linked three ways (seventh headset test: "no link between the two at all"):
 * - a shape per machine: a job's satellite has its machine's shape (UGFrank a cube, UGAlien a
 *   diamond, UGBrutal a ring, devX a pyramid, the fleet a sphere), and the same shape, larger,
 *   floats in front of the machine's module as its emblem;
 * - a tether: pointing at a job, or opening its card, draws a line from its satellite to its
 *   machine's module;
 * - moons: each machine job also has a moon on a clock of its own around the module (wide enough
 *   to clear the platform, its twelve o'clock marked): the moon stands where the satellite does
 *   on the big clock, so the machine shows which of its jobs is about to run. A run lights a beam
 *   from the satellite to its moon.
 *
 * Everything is drawn in the station model's frame: the clock face is the model's x–z plane, the
 * model's +z is twelve o'clock and its +y faces the observer (the page stands the model up).
 */
const COLOURS: Record<OrbitResult | "unobserved" | "stale" | "late", string> = {
  success: "#35d6b0",
  failure: "#ff667a",
  missed: "#ffb13b",
  late: "#ffb13b",
  unknown: "#9aa8be",
  unobserved: "#6f7a90",
  stale: "#7d8698",
};

type Live = {
  satellite: OrbitSatellite;
  pivot: Group;
  body: Group;
  material: MeshStandardMaterial;
  panelMaterial: MeshStandardMaterial;
  /** Its moon at its machine, and the beam that joins them when it runs (machine jobs only). */
  moon: Mesh | null;
  moonMaterial: MeshBasicMaterial | null;
  beam: Line | null;
  beamMaterial: LineBasicMaterial | null;
  radius: number;
  lastRunMs: number | null;
  flash: number;
  late: boolean;
  /** When this job's reading last carried an observation (for holdReading). */
  observedSeenMs: number | null;
  /** When the scene first saw this job's latest run: its minute of light counts from here. */
  litAtMs: number | null;
};

export interface StationSatellites {
  group: Group;
  update(satellites: OrbitSatellite[], status: "none" | "available" | "stale" | "unavailable"): void;
  tick(seconds: number, nowMs: number): void;
  summary(): { count: number; byResult: Record<string, number>; status: string; revealed: number; late: number; moons: number; emblems: number; tethered: string | null; flashing: number };
  /** The satellites a pinch can reach, with their positions in world space (fresh each call). */
  targets(): { id: string; satellite: OrbitSatellite; position: Vector3 }[];
  /** Entry scene: the share of satellites lit, 0 to 1, in a stable order. */
  setReveal(fraction: number): void;
  /** Flash a satellite (and its beam and moon) as if its job had just run. */
  pulse(id: string): boolean;
  /** The job being pointed at or read: its tether to its machine shows. */
  setLinked(id: string | null): void;
  /** The moons a pinch can reach (same ids as their satellites). */
  moonTargets(): { id: string; satellite: OrbitSatellite; position: Vector3 }[];
  dispose(): void;
}

/** A machine's shape: its jobs' satellites, its moons and its emblem share it. */
const SHAPES: Record<string, () => BufferGeometry> = {
  ugfrank: () => new BoxGeometry(0.024, 0.024, 0.024),
  ugalien: () => new OctahedronGeometry(0.018),
  ugbrutal: () => new TorusGeometry(0.014, 0.005, 8, 20),
  devx: () => new TetrahedronGeometry(0.02),
  fleet: () => new IcosahedronGeometry(0.015, 0),
};
const shapeCache = new Map<string, BufferGeometry>();
function shapeGeometry(key: string): BufferGeometry {
  let geometry = shapeCache.get(key);
  if (!geometry) { geometry = (SHAPES[key] ?? SHAPES.fleet)(); shapeCache.set(key, geometry); }
  return geometry;
}
/** A machine's own clock: its radius around the module (clear of the platform) and its tilt. */
const MOON_ORBIT = 0.34;
/** The moons' clock leans toward the observer so it circles out in front of the platform. */
const MOON_TILT = 1.1;
/** Where jobs with no place in time wait: an arc just outside the clock, at six o'clock. */
const DOCK_RADIUS = Math.max(...CLOCK_RINGS.map((ring) => ring.radius).filter(Number.isFinite)) + 0.14;
const panelGeometry = new PlaneGeometry(0.05, 0.015);

/** Clockwise from twelve o'clock, as the observer sees the face. */
function clockPoint(angle: number, radius: number, target: Vector3): Vector3 {
  return target.set(-Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
}

function ringGeometry(radius: number): BufferGeometry {
  const points: number[] = [];
  const segments = 120;
  const point = new Vector3();
  for (let index = 0; index <= segments; index += 1) {
    clockPoint((index / segments) * Math.PI * 2, radius, point);
    points.push(point.x, point.y, point.z);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return geometry;
}

function labelTexture(text: string, colour: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "600 40px Inter, system-ui, sans-serif";
    context.textBaseline = "middle";
    context.fillStyle = colour;
    context.fillText(text, 8, 34, 240);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The face: the rings, the hand at twelve and the frequency of each ring written along it. */
function buildFace(group: Group): () => void {
  const disposers: (() => void)[] = [];
  const ringMaterial = new LineBasicMaterial({ color: "#f3e6b0", transparent: true, opacity: 0.32, depthWrite: false });
  disposers.push(() => ringMaterial.dispose());
  // Text faces the observer (+y), reads left to right (−x) and upright (+z).
  const facing = new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0));
  const labelGeometry = new PlaneGeometry(0.16, 0.04);
  disposers.push(() => labelGeometry.dispose());
  for (const ring of CLOCK_RINGS) {
    const geometry = ringGeometry(ring.radius);
    const line = new Line(geometry, ringMaterial);
    line.name = `Station.ClockRing:${ring.id}`;
    group.add(line);
    const texture = labelTexture(ring.label, "#f6ecc4");
    const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: FrontSide });
    const label = new Mesh(labelGeometry, material);
    label.quaternion.setFromRotationMatrix(facing);
    // Just right of the hand, sitting on its ring.
    label.position.set(-0.095, 0.002, ring.radius + 0.018);
    group.add(label);
    disposers.push(() => { geometry.dispose(); texture.dispose(); material.dispose(); });
  }
  const outer = CLOCK_RINGS[CLOCK_RINGS.length - 1].radius;
  const inner = CLOCK_RINGS[0].radius;
  const handGeometry = new BoxGeometry(0.008, 0.004, outer - inner + 0.16);
  const handMaterial = new MeshBasicMaterial({ color: "#fff4cf", transparent: true, opacity: 0.85, depthWrite: false });
  const hand = new Mesh(handGeometry, handMaterial);
  hand.name = "Station.ClockHand";
  hand.position.set(0, 0, (outer + inner) / 2 + 0.02);
  group.add(hand);
  const nowTexture = labelTexture("maintenant", "#fff4cf");
  const nowMaterial = new MeshBasicMaterial({ map: nowTexture, transparent: true, depthWrite: false, side: FrontSide });
  const now = new Mesh(labelGeometry, nowMaterial);
  now.quaternion.setFromRotationMatrix(facing);
  now.position.set(0.065, 0.002, outer + 0.13);
  group.add(now);
  disposers.push(() => { handGeometry.dispose(); handMaterial.dispose(); nowTexture.dispose(); nowMaterial.dispose(); });
  return () => disposers.forEach((dispose) => dispose());
}

export function createSatellites(stationRoot: Object3D, anchorOf?: (hostId: string) => Object3D | null): StationSatellites {
  const group = new Group();
  group.name = "Station.Satellites";
  stationRoot.add(group);
  const disposeFace = buildFace(group);
  const live = new Map<string, Live>();
  // Per machine: its emblem, its moons' clock (a faint circle and a tick at twelve) and its tether.
  type Machine = { emblem: Mesh; emblemMaterial: MeshBasicMaterial; dial: Line; tick: Mesh; tether: Line; tetherMaterial: LineBasicMaterial; packet: Mesh; centre: Vector3 };
  const machines = new Map<string, Machine>();
  const dialMaterial = new LineBasicMaterial({ color: "#f3e6b0", transparent: true, opacity: 0.22, depthWrite: false });
  const tickGeometry = new BoxGeometry(0.006, 0.006, 0.05);
  const tickMaterial = new MeshBasicMaterial({ color: "#fff4cf", transparent: true, opacity: 0.8, depthWrite: false });
  let linked: string | null = null;
  // The scene's clock (it can be set with ?at=), as of the last frame.
  let clockNow = Date.now();
  let tetheredHost: string | null = null;
  // A light runs down the tether, satellite to machine, so a one-pixel line still catches the eye.
  const packetGeometry = new SphereGeometry(0.012, 10, 8);
  let packetPhase = 0;
  function dialPoint(centre: Vector3, angle: number, out: Vector3): Vector3 {
    // Clockwise from twelve on a circle of the face plane (x across, z up), then leaned toward
    // the observer (+y) about the x axis: the moons circle out in front of the platform.
    const across = -Math.sin(angle) * MOON_ORBIT;
    const up = Math.cos(angle) * MOON_ORBIT;
    return out.set(centre.x + across, centre.y + up * Math.sin(MOON_TILT), centre.z + up * Math.cos(MOON_TILT));
  }
  function machineFor(host: string, centre: Vector3): Machine {
    let machine = machines.get(host);
    if (!machine) {
      const emblemMaterial = new MeshBasicMaterial({ color: ringColour({ scope: "host", hostId: host }), wireframe: true, transparent: true, opacity: 0.9 });
      const emblem = new Mesh(shapeGeometry(machineShape({ scope: "host", hostId: host })), emblemMaterial);
      emblem.scale.setScalar(2.6);
      emblem.name = `Station.Emblem:${host}`;
      const points: number[] = [];
      const p = new Vector3();
      for (let index = 0; index <= 64; index += 1) {
        dialPoint(new Vector3(), (index / 64) * Math.PI * 2, p);
        points.push(p.x, p.y, p.z);
      }
      const dialGeometry = new BufferGeometry();
      dialGeometry.setAttribute("position", new Float32BufferAttribute(points, 3));
      const dial = new Line(dialGeometry, dialMaterial);
      const tick = new Mesh(tickGeometry, tickMaterial);
      const tetherMaterial = new LineBasicMaterial({ color: ringColour({ scope: "host", hostId: host }), transparent: true, opacity: 0.9, depthWrite: false });
      const tetherGeometry = new BufferGeometry();
      tetherGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
      const tether = new Line(tetherGeometry, tetherMaterial);
      tether.frustumCulled = false;
      tether.visible = false;
      const packet = new Mesh(packetGeometry, tetherMaterial);
      packet.visible = false;
      group.add(emblem, dial, tick, tether, packet);
      machine = { emblem, emblemMaterial, dial, tick, tether, tetherMaterial, packet, centre: new Vector3() };
      machines.set(host, machine);
    }
    machine.centre.copy(centre);
    // Above its module and a little toward the observer, clear of the hull.
    machine.emblem.position.set(centre.x, centre.y + 0.08, centre.z + 0.3);
    machine.dial.position.copy(centre);
    dialPoint(centre, 0, machine.tick.position);
    return machine;
  }
  let viewStatus: "none" | "available" | "stale" | "unavailable" = "none";
  let reveal = 1;
  const colour = new Color();
  const point = new Vector3();

  function build(satellite: OrbitSatellite): Live {
    const pivot = new Group();
    pivot.name = `Station.Satellite:${satellite.id}`;
    const material = new MeshStandardMaterial({ color: "#d9dee8", emissive: COLOURS.unknown, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.5, side: DoubleSide });
    const panelMaterial = new MeshStandardMaterial({ color: ringColour(satellite), emissive: ringColour(satellite), emissiveIntensity: 0.55, roughness: 0.5, metalness: 0.3, side: DoubleSide });
    const body = new Group();
    const panel = new Mesh(panelGeometry, panelMaterial);
    panel.rotation.x = Math.PI / 2; // Flat on the face, so its machine's colour shows.
    // Its machine's shape (a fleet job keeps the sphere), so the job and its host match on sight.
    body.add(new Mesh(shapeGeometry(machineShape(satellite)), material), panel);
    pivot.add(body);
    group.add(pivot);
    let moon: Mesh | null = null, moonMaterial: MeshBasicMaterial | null = null, beam: Line | null = null, beamMaterial: LineBasicMaterial | null = null;
    if (satellite.scope === "host" && satellite.hostId && anchorOf?.(satellite.hostId)) {
      moonMaterial = new MeshBasicMaterial({ color: COLOURS.unknown });
      moon = new Mesh(shapeGeometry(machineShape(satellite)), moonMaterial);
      moon.name = `Station.Moon:${satellite.id}`;
      group.add(moon);
      beamMaterial = new LineBasicMaterial({ color: ringColour(satellite), transparent: true, opacity: 0, depthWrite: false });
      const beamGeometry = new BufferGeometry();
      beamGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(6), 3));
      beam = new Line(beamGeometry, beamMaterial);
      beam.frustumCulled = false;
      beam.visible = false;
      group.add(beam);
    }
    return {
      satellite, pivot, body, material, panelMaterial, moon, moonMaterial, beam, beamMaterial,
      radius: ringRadius(clockRing(satellite.cadenceSeconds)),
      lastRunMs: satellite.lastRunAt ? Date.parse(satellite.lastRunAt) : null,
      flash: 0,
      late: false,
      observedSeenMs: null,
      litAtMs: null,
    };
  }

  function remove(entry: Live): void {
    entry.pivot.removeFromParent();
    entry.material.dispose();
    entry.panelMaterial.dispose();
    entry.moon?.removeFromParent();
    entry.moonMaterial?.dispose();
    entry.beam?.removeFromParent();
    entry.beam?.geometry.dispose();
    entry.beamMaterial?.dispose();
  }

  function paint(entry: Live): void {
    const { satellite } = entry;
    const key = viewStatus !== "available" ? "stale" : !satellite.observed ? "unobserved" : entry.late && satellite.lastResult === "success" ? "late" : satellite.lastResult;
    colour.set(COLOURS[key]);
    entry.material.emissive.copy(colour);
    entry.material.wireframe = key === "unobserved" || key === "stale";
    entry.moonMaterial?.color.copy(colour);
    if (entry.moon) entry.moon.material = entry.moonMaterial!;
    if (entry.moonMaterial) entry.moonMaterial.wireframe = key === "unobserved" || key === "stale";
  }

  return {
    group,
    update(satellites, status) {
      viewStatus = status;
      const ids = new Set(satellites.map((satellite) => satellite.id));
      for (const [id, entry] of live) if (!ids.has(id)) { remove(entry); live.delete(id); }
      for (const satellite of satellites) {
        const existing = live.get(satellite.id);
        // A new frequency or machine: rebuild; otherwise keep it and update.
        const rebuild = !existing || clockRing(existing.satellite.cadenceSeconds) !== clockRing(satellite.cadenceSeconds)
          || existing.satellite.hostId !== satellite.hostId || existing.satellite.scope !== satellite.scope;
        let entry = existing;
        if (rebuild) {
          if (existing) remove(existing);
          entry = build(satellite);
          live.set(satellite.id, entry);
        }
        if (!entry) continue;
        // A reading never takes a job backward: brief gaps in Core's view keep the last reading.
        const reading = holdReading(existing?.satellite ?? null, satellite, clockNow, entry.observedSeenMs);
        if (satellite.observed) entry.observedSeenMs = clockNow;
        const runMs = reading.lastRunAt ? Date.parse(reading.lastRunAt) : null;
        const newer = runMs !== null && (entry.lastRunMs === null || runMs > entry.lastRunMs);
        if (existing && newer) {
          // Lit from the moment the scene sees the run, not from its start: Core can list a run a
          // minute late, and the headset's clock need not agree with Core's.
          entry.flash = 1;
          entry.litAtMs = clockNow;
        } else if (!existing && runMs !== null && clockNow - runMs < RUN_GLOW_MS) {
          entry.litAtMs = runMs;
        }
        entry.lastRunMs = runMs;
        entry.satellite = reading;
        paint(entry);
      }
    },
    tick(seconds, nowMs) {
      clockNow = nowMs;
      // Each machine's moons share its circle, evenly spaced, turning slowly.
      const anchors = new Map<string, Vector3>();
      const crews = new Map<string, Live[]>();
      for (const entry of live.values()) {
        const host = entry.moon ? entry.satellite.hostId : null;
        if (!host) continue;
        if (!anchors.has(host)) {
          const anchor = anchorOf?.(host);
          if (!anchor) continue;
          anchors.set(host, group.worldToLocal(anchor.getWorldPosition(new Vector3())));
        }
        const crew = crews.get(host) ?? [];
        crew.push(entry);
        crews.set(host, crew);
      }
      for (const [host, crew] of crews) {
        const centre = anchors.get(host)!;
        const machine = machineFor(host, centre);
        machine.emblem.rotation.y += seconds * 0.6;
        for (const entry of crew) {
          // The moon stands on its machine's clock where its satellite stands on the big one.
          const place = clockFraction(entry.satellite, nowMs);
          const fraction = place ? (place.late ? 0 : place.fraction) : idHash(`${entry.satellite.id}#phase`);
          dialPoint(centre, fraction * Math.PI * 2, entry.moon!.position);
        }
      }
      for (const [host, machine] of machines) {
        const visible = crews.has(host);
        machine.emblem.visible = visible;
        machine.dial.visible = visible;
        machine.tick.visible = visible;
        machine.tether.visible = false;
        machine.packet.visible = false;
      }
      packetPhase = (packetPhase + seconds * 0.9) % 1;
      const order = [...live.keys()].sort();
      const lit = Math.round(reveal * order.length);
      order.forEach((id, index) => { const entry = live.get(id); if (entry) entry.pivot.visible = index < lit; });
      let tethered: string | null = null;
      // Jobs with no place in time (never seen running) wait in a row under the clock instead of
      // standing still on a ring, where they read as stuck (seventh headset test).
      const docked = [...live.values()].filter((entry) => !clockFraction(entry.satellite, nowMs)).map((entry) => entry.satellite.id).sort();
      for (const entry of live.values()) {
        const place = clockFraction(entry.satellite, nowMs);
        const wasLate = entry.late;
        entry.late = !!place?.late;
        if (entry.late !== wasLate) paint(entry);
        let angle: number;
        let radius = entry.radius;
        if (!place) {
          const slot = docked.indexOf(entry.satellite.id);
          angle = Math.PI + (slot - (docked.length - 1) / 2) * 0.075;
          radius = DOCK_RADIUS;
        } else {
          // Late jobs wait on the hand, spread a little so they do not stack.
          angle = entry.late ? -0.06 - idHash(entry.satellite.id) * 0.12 : place.fraction * Math.PI * 2;
        }
        clockPoint(angle, radius, point);
        entry.body.position.copy(point);
        entry.body.rotation.y = -angle;
        // Two lights: the flash is the burst of a newly seen run (summary().flashing counts it); the
        // glow keeps any run lit for its first minute by its start time, even when its satellite
        // was just built or came back after a gap, so a real run is never missed.
        const since = entry.litAtMs === null ? Number.POSITIVE_INFINITY : nowMs - entry.litAtMs;
        const glow = since >= 0 && since < RUN_GLOW_MS ? 1 - since / RUN_GLOW_MS : 0;
        entry.flash = Math.max(0, entry.flash - seconds / 4);
        const light = Math.max(entry.flash, glow * 0.6);
        const failing = viewStatus === "available" && entry.satellite.observed && entry.satellite.lastResult === "failure";
        const flicker = failing ? 0.55 + 0.45 * Math.abs(Math.sin(nowMs / 37) * Math.sin(nowMs / 113)) : 1;
        entry.material.emissiveIntensity = (0.9 + light * 3.5) * flicker;
        entry.body.scale.setScalar(1.4 * (1 + light * 0.8));
        if (entry.moon && entry.moonMaterial) {
          entry.moon.visible = entry.pivot.visible;
          entry.moon.scale.setScalar((1 + light * 1.4) * (failing ? flicker : 1));
        }
        // The tether: pointed at or opened, a job shows the machine it runs on.
        if (entry.satellite.id === linked && entry.satellite.hostId) {
          const machine = machines.get(entry.satellite.hostId);
          if (machine) {
            const positions = machine.tether.geometry.attributes.position as Float32BufferAttribute;
            positions.setXYZ(0, entry.body.position.x, entry.body.position.y, entry.body.position.z);
            positions.setXYZ(1, machine.emblem.position.x, machine.emblem.position.y, machine.emblem.position.z);
            positions.needsUpdate = true;
            machine.tether.visible = entry.pivot.visible;
            machine.packet.visible = entry.pivot.visible;
            machine.packet.position.lerpVectors(entry.body.position, machine.emblem.position, packetPhase);
            tethered = entry.satellite.hostId;
          }
        }
        if (entry.beam && entry.beamMaterial && entry.moon) {
          // The run's beam: from the satellite on the clock to its moon at the machine, fading.
          entry.beam.visible = entry.pivot.visible && light > 0.04;
          if (entry.beam.visible) {
            const positions = entry.beam.geometry.attributes.position as Float32BufferAttribute;
            positions.setXYZ(0, entry.body.position.x, entry.body.position.y, entry.body.position.z);
            positions.setXYZ(1, entry.moon.position.x, entry.moon.position.y, entry.moon.position.z);
            positions.needsUpdate = true;
            entry.beamMaterial.opacity = Math.min(1, light * 1.4);
          }
        }
      }
      // The machine at the other end of the tether swells, so the eye lands on it.
      for (const [host, machine] of machines) machine.emblem.scale.setScalar(host === tethered ? 3.6 : 2.6);
      tetheredHost = tethered;
    },
    setLinked(id) { linked = id; },
    moonTargets() {
      return [...live.values()].filter((entry) => entry.moon?.visible).map((entry) => ({
        id: entry.satellite.id,
        satellite: entry.satellite,
        position: entry.moon!.getWorldPosition(new Vector3()),
      }));
    },
    summary() {
      const byResult: Record<string, number> = {};
      let late = 0;
      for (const entry of live.values()) {
        const key = !entry.satellite.observed ? "unobserved" : entry.satellite.lastResult;
        byResult[key] = (byResult[key] ?? 0) + 1;
        if (entry.late) late += 1;
      }
      const moons = [...live.values()].filter((entry) => entry.moon).length;
      // D1: "a satellite lights within a minute of a real run". The probe reads this to prove it.
      const flashing = [...live.values()].filter((entry) => entry.flash > 0).length;
      return { count: live.size, byResult, status: viewStatus, revealed: reveal, late, moons, emblems: [...machines.values()].filter((machine) => machine.emblem.visible).length, tethered: tetheredHost, flashing };
    },
    targets() {
      return [...live.values()].filter((entry) => entry.pivot.visible).map((entry) => ({
        id: entry.satellite.id,
        satellite: entry.satellite,
        position: entry.body.getWorldPosition(new Vector3()),
      }));
    },
    /** For tests and the probe: flash a satellite as if its job had just run. */
    pulse(id: string) {
      const entry = live.get(id);
      if (!entry) return false;
      entry.flash = 1;
      return true;
    },
    setReveal(fraction) { reveal = Math.min(1, Math.max(0, fraction)); },
    dispose() {
      for (const entry of live.values()) remove(entry);
      live.clear();
      disposeFace();
      for (const machine of machines.values()) {
        machine.emblemMaterial.dispose();
        machine.dial.geometry.dispose();
        machine.tether.geometry.dispose();
        machine.tetherMaterial.dispose();
      }
      dialMaterial.dispose();
      packetGeometry.dispose();
      tickGeometry.dispose();
      tickMaterial.dispose();
      for (const geometry of shapeCache.values()) geometry.dispose();
      shapeCache.clear();
      group.removeFromParent();
    },
  };
}
