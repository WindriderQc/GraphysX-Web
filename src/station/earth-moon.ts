import {
  CanvasTexture, Group, InstancedMesh, Matrix4, MeshBasicMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, type Quaternion,
} from "three";
import { createMoonBall } from "./celestial";
import { EARTH_MOON_MEAN_KM, sublunarPoint } from "./moon-position";
import { earthFixedVector } from "./sun-position";

/**
 * The Earth and the Moon at their true proportion (24 Dec: "step back far enough to see both").
 *
 * Everywhere else the Moon stands close by, for the composition. Here a second Moon takes the real
 * one's place: its real size next to the station's Earth, its real distance right now, in its real
 * direction (so it shows its real phase). Between them, one dot per Earth: how many Earths fit in
 * the gap. The near Moon and the fleet fade as the eye backs off, and return on the way in.
 */
const KM_PER_EARTH_RADIUS = 6371;
/** How far from the Earth (in Earth radii) the crossfade between the two Moons starts and ends. */
const FADE = { from: 14, to: 24 };

export interface EarthMoon {
  group: Group;
  /** Put the Moon where it is at this instant, for this orientation of the Earth. */
  update(date: Date, orientation: Quaternion): void;
  /** The point half way, the way the pair is best seen from, and the gap between them (metres). */
  view(sun: Vector3): { centre: Vector3; side: Vector3; gap: number };
  /** 0 near the Earth, 1 once far away: how much this view has replaced the near one. */
  share(eye: Vector3): number;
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
  const dotGeometry = new SphereGeometry(earthRadius * 0.06, 8, 6);
  const dotMaterial = new MeshBasicMaterial({ color: "#8fb4ff", transparent: true, opacity: 0 });
  const dots = new InstancedMesh(dotGeometry, dotMaterial, 40);
  dots.frustumCulled = false;
  const earthName = name("Terre"), moonName = name("Lune");
  for (const label of [earthName, moonName]) label.scale.set(earthRadius * 6, earthRadius * 1.125, 1);
  group.add(moon.mesh, dots, earthName, moonName);
  const direction = new Vector3(1, 0, 0);
  let distanceKm = EARTH_MOON_MEAN_KM;
  const matrix = new Matrix4();
  const spot = new Vector3();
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
      dots.count = Math.min(40, earths());
      for (let index = 0; index < dots.count; index += 1) {
        spot.copy(earthCentre).addScaledVector(direction, earthRadius * (2 + index * 2));
        dots.setMatrixAt(index, matrix.makeTranslation(spot.x, spot.y, spot.z));
      }
      dots.instanceMatrix.needsUpdate = true;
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
      dotMaterial.opacity = share * 0.8;
      for (const label of [earthName, moonName]) label.material.opacity = share;
    },
    reading: () => ({ distanceKm: Math.round(distanceKm), earths: earths(), moon: moon.mesh.position.toArray() }),
    dispose() {
      moon.dispose();
      dotGeometry.dispose();
      dotMaterial.dispose();
      for (const label of [earthName, moonName]) { label.material.map?.dispose(); label.material.dispose(); }
    },
  };
}
