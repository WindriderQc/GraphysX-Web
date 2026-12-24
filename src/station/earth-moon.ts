import {
  CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, type Quaternion,
} from "three";
import { createMoonBall } from "./celestial";
import { EARTH_MOON_MEAN_KM, sublunarPoint } from "./moon-position";
import { earthFixedVector } from "./sun-position";

/**
 * The Earth and the Moon at their true proportion (24 Dec: "step back far enough to see both").
 *
 * Everywhere else the Moon stands close by, for the composition. Here a second Moon takes the real
 * one's place: its real size next to the station's Earth, its real distance right now, in its real
 * direction (so it shows its real phase).
 *
 * Live test, same day: "I can see both Moons at once; it doesn't work, rethink it" (and the dotted
 * line between the Earth and the far one read as nonsense). There is one Moon, always: the two never
 * show together, however far the eye backs off. The near one goes out, then the true one comes in,
 * during the jump to this view; and the other way round on leaving it. No dots: the card says it.
 */
const KM_PER_EARTH_RADIUS = 6371;
/** How far from the Earth (in Earth radii) the Sun starts to keep its direction from the eye, and does. */
const FADE = { from: 14, to: 24 };
/** Seconds the change of Moon takes, within the jump's two. */
export const MOON_CHANGE_SECONDS = 1.2;

/** How much of each Moon shows, `change` going from 0 (the near one) to 1 (the true one): never both. */
export function moonShares(change: number): { near: number; far: number } {
  return { near: Math.max(0, 1 - change * 2), far: Math.max(0, change * 2 - 1) };
}

export interface EarthMoon {
  group: Group;
  /** Put the Moon where it is at this instant, for this orientation of the Earth. */
  update(date: Date, orientation: Quaternion): void;
  /** The point half way, the way the pair is best seen from, and the gap between them (metres). */
  view(sun: Vector3): { centre: Vector3; side: Vector3; gap: number };
  /** 0 near the Earth, 1 once far away. */
  share(eye: Vector3): number;
  /** How much the true Moon and the names show. */
  setShare(share: number): void;
  reading(): { distanceKm: number; earths: number; moon: [number, number, number] };
  dispose(): void;
}

function name(text: string): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "600 52px Inter, system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#dfe8ff";
    context.fillText(text, 256, 50, 500);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false }));
}

export function createEarthMoon(options: { earthCentre: Vector3; earthRadius: number; moonMap?: string; moonFallback?: string }): EarthMoon {
  const { earthRadius } = options;
  const earthCentre = options.earthCentre.clone();
  const group = new Group();
  group.name = "Station.EarthMoon";
  group.visible = false;
  const moon = createMoonBall(earthRadius * 0.2727, options.moonMap, options.moonFallback);
  moon.mesh.name = "Station.TrueMoon";
  const earthName = name("Terre"), moonName = name("Lune");
  for (const label of [earthName, moonName]) label.scale.set(earthRadius * 6, earthRadius * 1.125, 1);
  group.add(moon.mesh, earthName, moonName);
  const direction = new Vector3(1, 0, 0);
  let distanceKm = EARTH_MOON_MEAN_KM;
  const gap = () => (distanceKm / KM_PER_EARTH_RADIUS) * earthRadius;
  /** How many Earths, side by side, fit between the two surfaces. */
  const earths = () => Math.floor((gap() - earthRadius * 1.2727) / (earthRadius * 2));
  return {
    group,
    update(date, orientation) {
      const under = sublunarPoint(date);
      distanceKm = under.distanceKm;
      earthFixedVector(under.latDeg, under.lonDeg, direction).applyQuaternion(orientation);
      moon.mesh.position.copy(earthCentre).addScaledVector(direction, gap());
      moon.mesh.rotation.y = Math.atan2(direction.z, -direction.x); // Its near side (the map's centre, +X) toward the Earth.
      earthName.position.copy(earthCentre).y -= earthRadius * 2;
      moonName.position.copy(moon.mesh.position).y -= earthRadius * 1.3;
    },
    view(sun) {
      // Square to the line between them, level, on the side the Sun lights.
      const side = new Vector3(-direction.z, 0, direction.x);
      if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
      side.normalize();
      if (side.dot(sun) < 0) side.negate();
      return { centre: earthCentre.clone().addScaledVector(direction, gap() / 2), side, gap: gap() };
    },
    share(eye) {
      const t = Math.min(1, Math.max(0, (eye.distanceTo(earthCentre) / earthRadius - FADE.from) / (FADE.to - FADE.from)));
      return t * t * (3 - 2 * t);
    },
    setShare(share) {
      group.visible = share > 0.01;
      moon.setOpacity(share);
      for (const label of [earthName, moonName]) label.material.opacity = share;
    },
    reading: () => ({ distanceKm: Math.round(distanceKm), earths: earths(), moon: moon.mesh.position.toArray() }),
    dispose() {
      moon.dispose();
      for (const label of [earthName, moonName]) { label.material.map?.dispose(); label.material.dispose(); }
    },
  };
}
