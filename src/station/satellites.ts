import {
  BoxGeometry, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh,
  MeshStandardMaterial, PlaneGeometry, type Object3D, Vector3,
} from "three";
import { cadenceRank, idHash, orbitPeriod, orbitRadius, ringColour, type OrbitResult, type OrbitSatellite } from "./station-data";

/**
 * The satellites: one per recurring job of Core's orbit-live contract. A job that touches only
 * its machine circles that module; a job that touches the fleet circles the whole station.
 * Frequent jobs fly close and fast, rare ones wide and slow. Colour says the last run:
 * success teal, failure red (with a flicker), missed amber (its orbit has a gap: it skipped its
 * turn), unobserved a grey wireframe. A new run flashes the satellite as it arrives.
 */
const COLOURS: Record<OrbitResult | "unobserved" | "stale", string> = {
  success: "#35d6b0",
  failure: "#ff667a",
  missed: "#ffb13b",
  unknown: "#9aa8be",
  unobserved: "#6f7a90",
  stale: "#7d8698",
};

type Live = {
  satellite: OrbitSatellite;
  pivot: Group;
  body: Group;
  material: MeshStandardMaterial;
  path: Line;
  pathMaterial: LineBasicMaterial;
  radius: number;
  period: number;
  phase: number;
  lastRunMs: number | null;
  flash: number;
};

export interface StationSatellites {
  group: Group;
  update(satellites: OrbitSatellite[], status: "none" | "available" | "stale" | "unavailable"): void;
  tick(seconds: number, nowMs: number): void;
  summary(): { count: number; byResult: Record<string, number>; status: string; revealed: number };
  /** The satellites a pinch can reach, with their positions in world space (fresh each call). */
  targets(): { id: string; satellite: OrbitSatellite; position: Vector3 }[];
  /** Entry scene: the share of satellites lit, 0 to 1, in a stable order. */
  setReveal(fraction: number): void;
  dispose(): void;
}

const bodyGeometry = new BoxGeometry(0.03, 0.018, 0.018);
const panelGeometry = new PlaneGeometry(0.05, 0.015);

function circle(radius: number, gap: boolean): BufferGeometry {
  // A missed run leaves a 50-degree gap in the orbit, just behind where the job should have fired.
  const points: number[] = [];
  const segments = 72;
  const start = gap ? (25 / 360) * Math.PI * 2 : 0;
  const end = gap ? Math.PI * 2 - start : Math.PI * 2;
  for (let index = 0; index <= segments; index += 1) {
    const angle = start + ((end - start) * index) / segments;
    points.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return geometry;
}

/**
 * Fifth headset test: leaning rings crossed the station, its wings and the satellites of the
 * neighbouring modules ("a big chaos"). A machine's rings are now bracelets: each one circles its
 * module's long axis, clear of the hull, and the rings of one machine stand side by side along
 * it (frequent jobs toward one end, rare ones toward the other). Fleet rings stay flat and wide.
 */
const MODULE_AXES: Readonly<Record<string, "x" | "z">> = { ugbrutal: "x" };
/** How far along its module a machine's rings spread, in model units. */
export const HOST_RING_SPREAD = 0.32;

export function createSatellites(stationRoot: Object3D, anchorOf: (hostId: string) => Object3D | null): StationSatellites {
  const group = new Group();
  group.name = "Station.Satellites";
  stationRoot.add(group);
  const live = new Map<string, Live>();
  let viewStatus: "none" | "available" | "stale" | "unavailable" = "none";
  let reveal = 1;
  const colour = new Color();

  function centreFor(satellite: OrbitSatellite): Object3D {
    if (satellite.scope === "host" && satellite.hostId) return anchorOf(satellite.hostId) ?? group;
    return group;
  }

  function build(satellite: OrbitSatellite): Live {
    const hash = idHash(satellite.id);
    const pivot = new Group();
    pivot.name = `Station.Satellite:${satellite.id}`;
    // Saturn's rings (second headset test: "a ball of spaghetti"): every ring lies flat in the
    // station's plane, fleet rings around the station, a machine's rings around its module.
    // Only the starting angle differs, so rings of the same cadence do not stack satellites.
    // A machine's rings lean on a diagonal (fourth headset test): they read apart from the flat
    // fleet rings and cut less across the station. All lean the same way, so they stay tidy.
    const radius = orbitRadius(satellite);
    const start = hash * Math.PI * 2;
    if (satellite.scope === "host" && satellite.hostId && anchorOf(satellite.hostId)) {
      const along = (cadenceRank(satellite.cadenceSeconds) - 0.5) * HOST_RING_SPREAD;
      if (MODULE_AXES[satellite.hostId] === "x") {
        pivot.rotation.set(0, start, Math.PI / 2, "ZYX");
        pivot.position.set(along, 0, 0);
      } else {
        pivot.rotation.set(Math.PI / 2, start, 0, "XYZ");
        pivot.position.set(0, 0, along);
      }
    } else {
      pivot.rotation.set(0, start, 0);
    }
    const material = new MeshStandardMaterial({ color: "#d9dee8", emissive: COLOURS.unknown, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.5, side: DoubleSide });
    const body = new Group();
    body.add(new Mesh(bodyGeometry, material), new Mesh(panelGeometry, material));
    const pathMaterial = new LineBasicMaterial({ color: COLOURS.unknown, transparent: true, opacity: 0.28, depthWrite: false });
    const path = new Line(circle(radius, satellite.lastResult === "missed"), pathMaterial);
    pivot.add(path, body);
    centreFor(satellite).add(pivot);
    return {
      satellite, pivot, body, material, path, pathMaterial, radius,
      period: orbitPeriod(satellite),
      phase: idHash(`${satellite.id}#phase`) * Math.PI * 2,
      lastRunMs: satellite.lastRunAt ? Date.parse(satellite.lastRunAt) : null,
      flash: 0,
    };
  }

  function remove(entry: Live): void {
    entry.pivot.removeFromParent();
    entry.path.geometry.dispose();
    entry.pathMaterial.dispose();
    entry.material.dispose();
  }

  function paint(entry: Live): void {
    const { satellite } = entry;
    const key = viewStatus !== "available" ? "stale" : !satellite.observed ? "unobserved" : satellite.lastResult;
    colour.set(COLOURS[key]);
    entry.material.emissive.copy(colour);
    entry.material.wireframe = key === "unobserved" || key === "stale";
    entry.pathMaterial.color.set(ringColour(satellite));
    entry.pathMaterial.opacity = key === "stale" ? 0.12 : key === "unobserved" ? 0.22 : 0.5;
  }

  return {
    group,
    update(satellites, status) {
      viewStatus = status;
      const ids = new Set(satellites.map((satellite) => satellite.id));
      for (const [id, entry] of live) if (!ids.has(id)) { remove(entry); live.delete(id); }
      for (const satellite of satellites) {
        const existing = live.get(satellite.id);
        // Placement, cadence or the gap changed: rebuild; otherwise keep the path and update.
        const rebuild = !existing || existing.satellite.scope !== satellite.scope || existing.satellite.hostId !== satellite.hostId
          || existing.satellite.cadenceSeconds !== satellite.cadenceSeconds
          || (existing.satellite.lastResult === "missed") !== (satellite.lastResult === "missed");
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
      const order = [...live.keys()].sort();
      const lit = Math.round(reveal * order.length);
      order.forEach((id, index) => { const entry = live.get(id); if (entry) entry.pivot.visible = index < lit; });
      for (const entry of live.values()) {
        const angle = entry.phase + ((nowMs / 1000) / entry.period) * Math.PI * 2;
        entry.body.position.set(Math.cos(angle) * entry.radius, 0, Math.sin(angle) * entry.radius);
        entry.body.rotation.y = -angle;
        entry.flash = Math.max(0, entry.flash - seconds / 1.8);
        const failing = viewStatus === "available" && entry.satellite.observed && entry.satellite.lastResult === "failure";
        const flicker = failing ? 0.55 + 0.45 * Math.abs(Math.sin(nowMs / 37) * Math.sin(nowMs / 113)) : 1;
        entry.material.emissiveIntensity = (0.9 + entry.flash * 3.5) * flicker;
        entry.body.scale.setScalar(1 + entry.flash * 0.8);
      }
    },
    summary() {
      const byResult: Record<string, number> = {};
      for (const entry of live.values()) {
        const key = !entry.satellite.observed ? "unobserved" : entry.satellite.lastResult;
        byResult[key] = (byResult[key] ?? 0) + 1;
      }
      return { count: live.size, byResult, status: viewStatus, revealed: reveal };
    },
    targets() {
      return [...live.values()].filter((entry) => entry.pivot.visible).map((entry) => ({
        id: entry.satellite.id,
        satellite: entry.satellite,
        position: entry.body.getWorldPosition(new Vector3()),
      }));
    },
    setReveal(fraction) { reveal = Math.min(1, Math.max(0, fraction)); },
    dispose() {
      for (const entry of live.values()) remove(entry);
      live.clear();
      group.removeFromParent();
    },
  };
}
