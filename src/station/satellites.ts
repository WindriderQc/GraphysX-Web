import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, FrontSide, Group, Line, LineBasicMaterial,
  IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry,
  RingGeometry, SRGBColorSpace, TetrahedronGeometry, TorusGeometry, Vector3, type Object3D,
} from "three";
import {
  CLOCK_RINGS, clockRing, clockTarget, FLEET_CLOCK, holdReading, machineShape, RUN_GLOW_MS, ringColour, runGlowMs,
  ringRadius, satelliteLook, skippedPasses, type ClockSize, type OrbitSatellite, type SatelliteLook,
} from "./station-data";

/**
 * The satellites, on one clock around the whole fleet.
 *
 * Tenth headset test (22 Dec): a clock per station copied every ring of time around each machine,
 * "far too many lines". Now there is one set of time marks, the great clock around all the
 * stations: four rings by frequency (1–5 min, 15–30 min, 1–6 h, a day or more) plus "?" for an
 * unknown cadence, and a hand at twelve o'clock. Every job goes on it. A satellite leaves the hand
 * when its job runs and goes once round its ring at the job's real pace, back at the hand when it
 * is due. Jobs that share a ring each take a lane, a little tilted: that lane is the only line a
 * satellite adds, drawn in its machine's colour. A job with no place in time waits in a row under
 * the clock.
 *
 * The satellite's light says its last run: success teal, failure red (with a flicker), missed or
 * late amber, unobserved a grey wireframe. Its body has its machine's shape (the shape built into
 * that station's hull) and its panel its machine's colour.
 *
 * Everything is drawn in the station model's frame: x across, +y toward the observer, +z up.
 */
const COLOURS: Record<SatelliteLook, string> = {
  success: "#35d6b0",
  failure: "#ff667a",
  missed: "#ffb13b",
  fenced: "#ffb13b",
  late: "#ffb13b",
  unknown: "#9aa8be",
  unobserved: "#6f7a90",
  stale: "#7d8698",
};

/** Machines whose jobs the clocks leave out. */
const HIDDEN_HOSTS = new Set(["devx"]);
/** Whether a job has its satellite: what the cards and the table count is what the eye can find. */
export function shownOnClock(satellite: Pick<OrbitSatellite, "scope" | "hostId">): boolean {
  return !(satellite.scope === "host" && !!satellite.hostId && HIDDEN_HOSTS.has(satellite.hostId));
}

/** Two satellites closer than this on their ring (radians) stand side by side instead of one in the other. */
export const SIDE_BY_SIDE = 0.05;
/**
 * How far each of these places on one ring steps aside so that none hides another. 24 December, review:
 * jobs of the same cadence and hour stood exactly on top of one another, 30 jobs in 25 places, the
 * hidden ones out of reach. The order is the angle's, then the id's, so nobody changes sides.
 */
export function sideBySide(places: { id: string; angle: number }[], gap = SIDE_BY_SIDE): Map<string, number> {
  const steps = new Map<string, number>();
  const turn = Math.PI * 2;
  const wrap = (angle: number) => ((angle % turn) + turn) % turn;
  const row = places.map((place) => ({ id: place.id, angle: wrap(place.angle) }))
    .sort((a, b) => Math.round(a.angle / 0.01) - Math.round(b.angle / 0.01) || a.id.localeCompare(b.id));
  if (row.length < 2) { for (const place of row) steps.set(place.id, 0); return steps; }
  // Start after the widest gap, so a group astride noon stays one group.
  let start = 0;
  let widest = -1;
  row.forEach((place, index) => {
    const before = row[(index + row.length - 1) % row.length];
    const empty = wrap(place.angle - before.angle + 1e-9);
    if (empty > widest) { widest = empty; start = index; }
  });
  const line = row.map((_, index) => {
    const place = row[(start + index) % row.length];
    return { id: place.id, angle: row[start].angle + wrap(place.angle - row[start].angle + 0.02) - 0.02 };
  });
  // Groups that touch once spread out become one, centred on their members' mean place.
  let groups = line.map((place) => ({ members: [place], centre: place.angle }));
  for (let merged = true; merged;) {
    merged = false;
    for (let index = 1; index < groups.length; index += 1) {
      const [left, right] = [groups[index - 1], groups[index]];
      if (right.centre - left.centre >= ((left.members.length + right.members.length) / 2) * gap - 1e-9) continue;
      const members = [...left.members, ...right.members];
      groups = [...groups.slice(0, index - 1), { members, centre: members.reduce((sum, place) => sum + place.angle, 0) / members.length }, ...groups.slice(index + 1)];
      merged = true;
      break;
    }
  }
  for (const { members, centre } of groups) {
    members.forEach((place, index) => steps.set(place.id, members.length === 1 ? 0 : centre + (index - (members.length - 1) / 2) * gap - place.angle));
  }
  return steps;
}
/**
 * The fleet's clock centre (model frame). 24 Dec: "the clock should frame, not smother": it hangs
 * behind the whole flotilla, so no ring passes in front of a station.
 */
const FLEET_CENTRE = new Vector3(0, -0.7, -0.1);

type Clock = {
  key: string;
  centre: Vector3;
  size: ClockSize;
  /** The satellites' size on this clock. */
  scale: number;
  face: Group;
  /** Its rings, by band; a station's clock shows only the ones in use (ninth headset test). */
  rings: Line[];
  /** The fleet's clock: shows the time it is now over its hand (the station's real-time clock). */
  setNow?: (nowMs: number) => void;
  dispose: () => void;
};

type Live = {
  satellite: OrbitSatellite;
  clock: string;
  /** At its clock's centre, tilted to its own lane; its orbit and its body live inside. */
  pivot: Group;
  orbit: Line;
  body: Group;
  material: MeshStandardMaterial;
  panelMaterial: MeshStandardMaterial;
  lastRunMs: number | null;
  flash: number;
  late: boolean;
  /** When this job's reading last carried an observation (for holdReading). */
  observedSeenMs: number | null;
  /** When the scene first saw this job's latest run: its minute of light counts from here. */
  litAtMs: number | null;
  /** Where the satellite is drawn, in turns (never decreases; it eases toward its target). */
  /** How far it stands aside of its exact place, so as not to hide another (radians). */
  aside: number | null;
  shownTurns: number | null;
  /** The dashed ring shown while the job has let passes go by without running. */
  skipRing: Group;
};

export interface StationSatellites {
  group: Group;
  update(satellites: OrbitSatellite[], status: "none" | "available" | "stale" | "unavailable"): void;
  tick(seconds: number, nowMs: number): void;
  /** The satellites whose own lane is drawn: the ones aimed at or with their card open. */
  trace(ids: ReadonlySet<string>): void;
  summary(): { count: number; byResult: Record<string, number>; status: string; revealed: number; late: number; flashing: number; skipping: number; clocks: string[] };
  /** The satellites a pinch can reach, with their positions in world space (fresh each call). */
  targets(): { id: string; satellite: OrbitSatellite; position: Vector3 }[];
  /** Entry scene: the share of satellites lit, 0 to 1, in a stable order. */
  setReveal(fraction: number): void;
  /** Flash a satellite as if its job had just run. */
  pulse(id: string): boolean;
  dispose(): void;
}

/** A machine's shape: its station's crown, and the body of every satellite of its jobs. */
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
const panelGeometry = new PlaneGeometry(0.05, 0.015);
// Passes let go by: a dashed ring round the satellite (eight arcs), facing the observer. A gap in
// the schedule, not a failure: pale, whatever the last result's colour.
const SKIP_DASHES = 8;
const skipArc = new RingGeometry(0.032, 0.038, 6, 1, 0, (Math.PI * 2) / SKIP_DASHES * 0.55);
skipArc.rotateX(Math.PI / 2);
const skipMaterial = new MeshBasicMaterial({ color: "#d6deef", transparent: true, opacity: 0.75, side: DoubleSide, depthWrite: false });
const unitCircle = circle(1);

function circle(radius: number): BufferGeometry {
  const points: number[] = [];
  const segments = 96;
  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    points.push(-Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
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

/**
 * A clock's face: its rings, its hand at twelve, and (on the fleet's clock) the bands written
 * along the rings and "maintenant" over the hand. A station's clock is tinted its machine's colour.
 */
const TIME = new Intl.DateTimeFormat("fr-CA", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const DAY = new Intl.DateTimeFormat("fr-CA", { weekday: "short", day: "numeric", month: "short" });
/** The clock's time as written over its hand: "14:42:07" and "maintenant · mer. 23 déc.". */
export function clockWords(nowMs: number): { time: string; day: string } {
  const date = new Date(nowMs);
  const part = (type: string) => TIME.formatToParts(date).find((entry) => entry.type === type)?.value ?? "00";
  return { time: `${part("hour")}:${part("minute")}:${part("second")}`, day: `maintenant · ${DAY.format(date)}` };
}

function buildFace(parent: Group, key: string, centre: Vector3, size: ClockSize, fleet: boolean): { face: Group; rings: Line[]; setNow?: (nowMs: number) => void; dispose: () => void } {
  const face = new Group();
  face.name = `Station.Clock:${key}`;
  face.position.copy(centre);
  parent.add(face);
  const disposers: (() => void)[] = [];
  // 24 Dec: "the orbit lines a little less dominant, less coloured; the clock surrounds the
  // ecosystem too much". A pale steel line, barely there: it frames, the satellites carry the colour.
  const tint = fleet ? "#aab4c8" : ringColour({ scope: "host", hostId: key });
  const ringMaterial = new LineBasicMaterial({ color: tint, transparent: true, opacity: fleet ? 0.16 : 0.4, depthWrite: false });
  disposers.push(() => ringMaterial.dispose());
  const rings = CLOCK_RINGS.map((ring, index) => {
    const geometry = circle(ringRadius(index, size));
    const line = new Line(geometry, ringMaterial);
    line.name = `Station.ClockRing:${key}:${ring.id}`;
    face.add(line);
    disposers.push(() => geometry.dispose());
    return line;
  });
  const inner = ringRadius(0, size);
  const outer = ringRadius(CLOCK_RINGS.length - 1, size);
  const handGeometry = new BoxGeometry(fleet ? 0.008 : 0.005, 0.004, outer - inner + size.step * 2);
  const handMaterial = new MeshBasicMaterial({ color: "#fff4cf", transparent: true, opacity: 0.85, depthWrite: false });
  const hand = new Mesh(handGeometry, handMaterial);
  hand.name = `Station.ClockHand:${key}`;
  hand.position.set(0, 0, (outer + inner) / 2);
  face.add(hand);
  disposers.push(() => { handGeometry.dispose(); handMaterial.dispose(); });
  if (fleet) {
    // Text faces the observer (+y), reads left to right (−x) and upright (+z).
    const facing = new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0));
    const labelGeometry = new PlaneGeometry(0.2, 0.05);
    disposers.push(() => labelGeometry.dispose());
    const label = (text: string, colour: string, x: number, z: number) => {
      const texture = labelTexture(text, colour);
      const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: FrontSide });
      const mesh = new Mesh(labelGeometry, material);
      mesh.quaternion.setFromRotationMatrix(facing);
      mesh.position.set(x, 0.002, z);
      face.add(mesh);
      disposers.push(() => { texture.dispose(); material.dispose(); });
    };
    CLOCK_RINGS.forEach((ring, index) => label(ring.label, "#f6ecc4", -0.115, ringRadius(index, size) + 0.02));
    // Over the hand, the time it is now (ninth headset test: "a clock in the flotilla, the time in
    // real time"): repainted when the second changes, never more.
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 144;
    const context = canvas.getContext("2d");
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: FrontSide });
    const plate = new Mesh(new PlaneGeometry(0.44, 0.124), material);
    plate.name = "Station.ClockTime";
    plate.quaternion.setFromRotationMatrix(facing);
    plate.position.set(0, 0.002, outer + size.step * 2.9);
    face.add(plate);
    disposers.push(() => { texture.dispose(); material.dispose(); plate.geometry.dispose(); });
    let shownSecond = Number.NaN;
    const setNow = (nowMs: number) => {
      const second = Math.floor(nowMs / 1000);
      if (second === shownSecond || !context) return;
      shownSecond = second;
      const words = clockWords(nowMs);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#fff4cf";
      context.font = "700 76px Inter, system-ui, sans-serif";
      context.fillText(words.time, canvas.width / 2, 52, canvas.width - 16);
      context.fillStyle = "#f6ecc4";
      context.font = "600 32px Inter, system-ui, sans-serif";
      context.fillText(words.day, canvas.width / 2, 116, canvas.width - 16);
      texture.needsUpdate = true;
    };
    return { face, rings, setNow, dispose: () => { disposers.forEach((dispose) => dispose()); face.removeFromParent(); } };
  }
  return { face, rings, dispose: () => { disposers.forEach((dispose) => dispose()); face.removeFromParent(); } };
}

export function createSatellites(stationRoot: Object3D): StationSatellites {
  const group = new Group();
  group.name = "Station.Satellites";
  stationRoot.add(group);
  const clocks = new Map<string, Clock>();
  function fleetClock(): Clock {
    let clock = clocks.get("fleet");
    if (!clock) {
      const { face, rings, setNow, dispose } = buildFace(group, "fleet", FLEET_CENTRE, FLEET_CLOCK, true);
      clock = { key: "fleet", centre: FLEET_CENTRE.clone(), size: FLEET_CLOCK, scale: 1.4, face, rings, setNow, dispose };
      clocks.set("fleet", clock);
    }
    return clock;
  }
  fleetClock();
  /** The clock a job goes on: there is one, the fleet's (tenth headset test). */
  function clockFor(_satellite: OrbitSatellite): Clock { return fleetClock(); }

  const live = new Map<string, Live>();
  // The scene's clock (it can be set with ?at=), as of the last frame.
  let clockNow = Date.now();
  let viewStatus: "none" | "available" | "stale" | "unavailable" = "none";
  let reveal = 1;
  const colour = new Color();
  const point = new Vector3();

  function build(satellite: OrbitSatellite): Live {
    const clock = clockFor(satellite);
    const pivot = new Group();
    pivot.name = `Satellite:${satellite.id}`;
    pivot.position.copy(clock.centre);
    group.add(pivot);
    // Its own lane is the only line a satellite adds, in its machine's colour.
    const orbitMaterial = new LineBasicMaterial({ color: ringColour(satellite), transparent: true, opacity: 0.22, depthWrite: false });
    const orbit = new Line(unitCircle, orbitMaterial);
    orbit.name = `Satellite.Orbit:${satellite.id}`;
    pivot.add(orbit);
    const material = new MeshStandardMaterial({ color: "#d9dee8", emissive: COLOURS.unknown, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.5, side: DoubleSide });
    const panelMaterial = new MeshStandardMaterial({ color: ringColour(satellite), emissive: ringColour(satellite), emissiveIntensity: 0.55, roughness: 0.5, metalness: 0.3, side: DoubleSide });
    const body = new Group();
    const panel = new Mesh(panelGeometry, panelMaterial);
    panel.rotation.x = Math.PI / 2; // Flat on the face, so its machine's colour shows.
    body.add(new Mesh(shapeGeometry(machineShape(satellite)), material), panel);
    const skipRing = new Group();
    skipRing.name = `Satellite.Skipped:${satellite.id}`;
    for (let dash = 0; dash < SKIP_DASHES; dash += 1) {
      const arc = new Mesh(skipArc, skipMaterial);
      arc.rotation.y = (dash / SKIP_DASHES) * Math.PI * 2;
      skipRing.add(arc);
    }
    skipRing.visible = false;
    body.add(skipRing);
    pivot.add(body);
    return {
      satellite, clock: clock.key, pivot, orbit, body, material, panelMaterial,
      lastRunMs: satellite.lastRunAt ? Date.parse(satellite.lastRunAt) : null,
      flash: 0, late: false, observedSeenMs: null, litAtMs: null, shownTurns: null, aside: null, skipRing,
    };
  }

  function remove(entry: Live): void {
    entry.pivot.removeFromParent();
    (entry.orbit.material as LineBasicMaterial).dispose();
    entry.material.dispose();
    entry.panelMaterial.dispose();
  }

  function paint(entry: Live): void {
    const { satellite } = entry;
    const key = satelliteLook(satellite, entry.late, viewStatus);
    colour.set(COLOURS[key]);
    entry.material.emissive.copy(colour);
    entry.material.wireframe = key === "unobserved" || key === "stale";
    entry.skipRing.visible = viewStatus === "available" && (skippedPasses(satellite, clockNow) ?? 0) > 0;
  }

  return {
    group,
    update(incoming, status) {
      viewStatus = status;
      // Ninth headset test: devX is the development VM; its jobs rehearse what then runs on the
      // production hosts, so they are not shown (devX itself stays, docked to UGBrutal, no clock).
      const satellites = incoming.filter(shownOnClock);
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
        // A source that comes back tells the same old run again: it is not a new one, and must not flash.
        if (runMs !== null) entry.lastRunMs = runMs;
        entry.satellite = reading;
        paint(entry);
      }
    },
    tick(seconds, nowMs) {
      clockNow = nowMs;
      clocks.get("fleet")?.setNow?.(nowMs);
      const order = [...live.keys()].sort();
      const lit = Math.round(reveal * order.length);
      order.forEach((id, index) => { const entry = live.get(id); if (entry) entry.pivot.visible = index < lit; });
      // Where each satellite stands on its clock, before spacing out the ones that coincide.
      type Place = { entry: Live; clock: Clock; angle: number; ring: number; docked: boolean };
      const places: Place[] = [];
      for (const entry of live.values()) {
        const clock = clocks.get(entry.clock) ?? fleetClock();
        const target = clockTarget(entry.satellite, nowMs);
        const wasLate = entry.late;
        entry.late = !!target?.late;
        if (entry.late !== wasLate) paint(entry);
        // Ninth headset test: satellites never stop, back up or jump. A satellite goes round at its
        // job's pace and eases toward where it should be (a new run, a moved schedule), only ever
        // forward: ahead of its target it slows down, behind it it catches up.
        if (target) {
          const period = (entry.satellite.cadenceSeconds ?? 60) as number;
          if (entry.shownTurns === null) entry.shownTurns = target.turns;
          else {
            const delta = ((((target.turns - entry.shownTurns) % 1) + 1.5) % 1) - 0.5;
            const pull = Math.abs(delta) > 0.2 ? 1.2 : 0.5;
            entry.shownTurns += Math.max(0, seconds / period + delta * pull * seconds);
          }
        } else {
          entry.shownTurns = null;
        }
        // A fenced job does not run until an operator reconciles it: it stops on the hand, amber.
        const fenced = entry.satellite.lastResult === "fenced" && viewStatus === "available";
        if (fenced) entry.shownTurns = null;
        const angle = !fenced && target && entry.shownTurns !== null ? (entry.shownTurns % 1) * Math.PI * 2 : 0;
        places.push({ entry, clock, angle, ring: clockRing(entry.satellite.cadenceSeconds), docked: !target && !fenced });
      }
      // Jobs with no place in time wait in a row under their clock, at six.
      const docks = new Map<string, Place[]>();
      for (const place of places.filter((entry) => entry.docked)) {
        const row = docks.get(place.clock.key) ?? [];
        row.push(place);
        docks.set(place.clock.key, row);
      }
      for (const row of docks.values()) {
        row.sort((a, b) => a.entry.satellite.id.localeCompare(b.entry.satellite.id));
        const spread = row[0].clock.key === "fleet" ? 0.045 : 0.12;
        row.forEach((place, index) => { place.angle = Math.PI + (index - (row.length - 1) / 2) * spread; });
      }
      // Those due at the same minute stand side by side, easing aside so that nobody jumps.
      const rows = new Map<string, Place[]>();
      for (const place of places) {
        if (place.docked || !place.entry.pivot.visible) continue;
        const key = `${place.clock.key}|${place.ring}`;
        rows.set(key, [...(rows.get(key) ?? []), place]);
      }
      for (const row of rows.values()) {
        const steps = sideBySide(row.map((place) => ({ id: place.entry.satellite.id, angle: place.angle })));
        for (const place of row) {
          const goal = steps.get(place.entry.satellite.id) ?? 0;
          const { entry } = place;
          entry.aside = entry.aside === null ? goal : entry.aside + (goal - entry.aside) * Math.min(1, seconds * 1.5);
          place.angle += entry.aside;
        }
      }
      for (const place of places) {
        const { entry, clock } = place;
        const outer = ringRadius(CLOCK_RINGS.length - 1, clock.size);
        // 24 Dec: "most satellites are on no line: we can't see which ring they are on". The tilted
        // lanes are gone: every satellite rides exactly on its band's ring.
        const radius = place.docked ? outer + clock.size.step * 1.4 : ringRadius(place.ring, clock.size);
        entry.pivot.position.copy(clock.centre);
        entry.pivot.quaternion.identity();
        // 22 Dec, "a clean visual": a lane is drawn only for a satellite aimed at or opened; the
        // clock's rings carry the rest. Thirty lanes on four rings made thick sheaves of lines.
        entry.orbit.visible = false; // Its ring is its orbit now.
        entry.orbit.scale.setScalar(radius);
        point.set(-Math.sin(place.angle) * radius, 0, Math.cos(place.angle) * radius);
        entry.body.position.copy(point);
        entry.body.rotation.y = -place.angle;
        // Two lights: the flash is the burst of a newly seen run (summary().flashing counts it); the
        // glow keeps a run lit for its first minute from when the scene saw it.
        const since = entry.litAtMs === null ? Number.POSITIVE_INFINITY : nowMs - entry.litAtMs;
        // A run lights for a minute, or half its cadence for frequent jobs, so they pulse.
        const glowMs = runGlowMs(entry.satellite.cadenceSeconds);
        const glow = since >= 0 && since < glowMs ? 1 - since / glowMs : 0;
        entry.flash = Math.max(0, entry.flash - seconds / 4);
        const light = Math.max(entry.flash, glow * 0.7);
        const failing = viewStatus === "available" && entry.satellite.observed && entry.satellite.lastResult === "failure";
        const flicker = failing ? 0.55 + 0.45 * Math.abs(Math.sin(nowMs / 37) * Math.sin(nowMs / 113)) : 1;
        entry.material.emissiveIntensity = (0.9 + light * 3.5) * flicker;
        entry.body.scale.setScalar(clock.scale * (1 + light * 0.9));
      }
    },
    summary() {
      const byResult: Record<string, number> = {};
      let late = 0;
      for (const entry of live.values()) {
        const key = entry.satellite.lastResult === "missed" || entry.satellite.lastResult === "fenced" || entry.satellite.observed
          ? entry.satellite.lastResult : "unobserved";
        byResult[key] = (byResult[key] ?? 0) + 1;
        if (entry.late) late += 1;
      }
      const flashing = [...live.values()].filter((entry) => entry.flash > 0).length;
      const skipping = [...live.values()].filter((entry) => entry.skipRing.visible).length;
      return { count: live.size, byResult, status: viewStatus, revealed: reveal, late, flashing, skipping, clocks: [...clocks.keys()].sort() };
    },
    trace() { /* Lanes are gone (24 Dec): a satellite's ring is its orbit. */ },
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
      entry.litAtMs = clockNow;
      return true;
    },
    setReveal(fraction) { reveal = Math.min(1, Math.max(0, fraction)); },
    dispose() {
      for (const entry of live.values()) remove(entry);
      live.clear();
      for (const clock of clocks.values()) clock.dispose();
      clocks.clear();
      for (const geometry of shapeCache.values()) geometry.dispose();
      unitCircle.dispose();
      shapeCache.clear();
      group.removeFromParent();
    },
  };
}
