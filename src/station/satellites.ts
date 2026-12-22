import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, FrontSide, Group, Line, LineBasicMaterial,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3, type Object3D,
} from "three";
import { CLOCK_RINGS, clockFraction, clockRing, idHash, ringColour, ringRadius, type OrbitResult, type OrbitSatellite } from "./station-data";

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
 * late amber, unobserved a grey wireframe (it never ran under observation, so it has no place in
 * time). Its solar panel carries the colour of its machine. A new run flashes it.
 *
 * Machine moons (the two other concepts, folded in, as Yanik asked): every job that belongs to a
 * machine also has a small moon circling that machine's module, in the same colour as its
 * satellite. Read at the machine, the moons say how its own jobs are doing; read on the clock,
 * the satellites say when they run. When a job runs, a beam of light joins its satellite on
 * the clock to its moon at the machine, so "who ran it" needs no reading.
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
};

export interface StationSatellites {
  group: Group;
  update(satellites: OrbitSatellite[], status: "none" | "available" | "stale" | "unavailable"): void;
  tick(seconds: number, nowMs: number): void;
  summary(): { count: number; byResult: Record<string, number>; status: string; revealed: number; late: number; moons: number; flashing: number };
  /** The satellites a pinch can reach, with their positions in world space (fresh each call). */
  targets(): { id: string; satellite: OrbitSatellite; position: Vector3 }[];
  /** Entry scene: the share of satellites lit, 0 to 1, in a stable order. */
  setReveal(fraction: number): void;
  /** Flash a satellite (and its beam and moon) as if its job had just run. */
  pulse(id: string): boolean;
  dispose(): void;
}

const bodyGeometry = new BoxGeometry(0.03, 0.018, 0.018);
const moonGeometry = new SphereGeometry(0.02, 14, 10);
/** How far a machine's moons circle from its module, and how fast (radians a second). */
const MOON_ORBIT = 0.17;
const MOON_SPEED = 0.35;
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
    body.add(new Mesh(bodyGeometry, material), panel);
    pivot.add(body);
    group.add(pivot);
    let moon: Mesh | null = null, moonMaterial: MeshBasicMaterial | null = null, beam: Line | null = null, beamMaterial: LineBasicMaterial | null = null;
    if (satellite.scope === "host" && satellite.hostId && anchorOf?.(satellite.hostId)) {
      moonMaterial = new MeshBasicMaterial({ color: COLOURS.unknown });
      moon = new Mesh(moonGeometry, moonMaterial);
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
        const runMs = satellite.lastRunAt ? Date.parse(satellite.lastRunAt) : null;
        if (existing && !rebuild && runMs !== null && (entry.lastRunMs === null || runMs > entry.lastRunMs)) entry.flash = 1;
        entry.lastRunMs = runMs;
        entry.satellite = satellite;
        paint(entry);
      }
    },
    tick(seconds, nowMs) {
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
        crew.sort((a, b) => a.satellite.id.localeCompare(b.satellite.id));
        const centre = anchors.get(host)!;
        crew.forEach((entry, index) => {
          const angle = (index / crew.length) * Math.PI * 2 + (nowMs / 1000) * MOON_SPEED;
          entry.moon!.position.set(centre.x + Math.cos(angle) * MOON_ORBIT, centre.y + 0.02, centre.z + Math.sin(angle) * MOON_ORBIT);
        });
      }
      const order = [...live.keys()].sort();
      const lit = Math.round(reveal * order.length);
      order.forEach((id, index) => { const entry = live.get(id); if (entry) entry.pivot.visible = index < lit; });
      for (const entry of live.values()) {
        const place = clockFraction(entry.satellite, nowMs);
        // Never ran under observation: no place in time, a fixed spot of its own on its ring.
        const fraction = place ? place.fraction : idHash(`${entry.satellite.id}#phase`);
        const wasLate = entry.late;
        entry.late = !!place?.late;
        if (entry.late !== wasLate) paint(entry);
        // Late jobs wait on the hand, spread a little so they do not stack.
        const angle = entry.late ? -0.06 - idHash(entry.satellite.id) * 0.12 : fraction * Math.PI * 2;
        clockPoint(angle, entry.radius, point);
        entry.body.position.copy(point);
        entry.body.rotation.y = -angle;
        entry.flash = Math.max(0, entry.flash - seconds / 1.8);
        const failing = viewStatus === "available" && entry.satellite.observed && entry.satellite.lastResult === "failure";
        const flicker = failing ? 0.55 + 0.45 * Math.abs(Math.sin(nowMs / 37) * Math.sin(nowMs / 113)) : 1;
        entry.material.emissiveIntensity = (0.9 + entry.flash * 3.5) * flicker;
        entry.body.scale.setScalar(1.4 * (1 + entry.flash * 0.8));
        if (entry.moon && entry.moonMaterial) {
          entry.moon.visible = entry.pivot.visible;
          entry.moon.scale.setScalar((1 + entry.flash * 1.4) * (failing ? flicker : 1));
        }
        if (entry.beam && entry.beamMaterial && entry.moon) {
          // The run's beam: from the satellite on the clock to its moon at the machine, fading.
          entry.beam.visible = entry.pivot.visible && entry.flash > 0.02;
          if (entry.beam.visible) {
            const positions = entry.beam.geometry.attributes.position as Float32BufferAttribute;
            positions.setXYZ(0, entry.body.position.x, entry.body.position.y, entry.body.position.z);
            positions.setXYZ(1, entry.moon.position.x, entry.moon.position.y, entry.moon.position.z);
            positions.needsUpdate = true;
            entry.beamMaterial.opacity = Math.min(1, entry.flash * 1.4);
          }
        }
      }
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
      return { count: live.size, byResult, status: viewStatus, revealed: reveal, late, moons, flashing };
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
      group.removeFromParent();
    },
  };
}
