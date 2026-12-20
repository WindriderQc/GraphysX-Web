import { Matrix4, Quaternion, Vector3 } from "three";

/**
 * Where the Sun really is, for the station's sky. Pure math, no DOM.
 *
 * The station keeps the Sun at a fixed direction in the scene (so the light composition stays
 * the same) and turns the Earth instead, so that the point where the Sun is overhead right now
 * faces that light. The result is the real day and night on the globe, at the real time.
 *
 * Formulas: NOAA's general solar position approximation (Spencer series), good to about a
 * quarter of a degree — far finer than anything visible on a globe in the headset.
 */
export interface SubsolarPoint {
  /** Latitude where the Sun is at the zenith, in degrees (the solar declination). */
  latDeg: number;
  /** Longitude where the Sun is at the zenith, in degrees east, in [-180, 180). */
  lonDeg: number;
  declinationDeg: number;
  /** Equation of time, in minutes. */
  equationOfTimeMin: number;
}

const DEG = 180 / Math.PI;

function dayOfYear(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.floor((date.getTime() - start) / 86_400_000) + 1;
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function normalizeLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function subsolarPoint(date: Date): SubsolarPoint {
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const days = isLeap(date.getUTCFullYear()) ? 366 : 365;
  const gamma = ((2 * Math.PI) / days) * (dayOfYear(date) - 1 + (hours - 12) / 24);
  const equationOfTimeMin = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const declinationDeg = declination * DEG;
  return {
    latDeg: declinationDeg,
    lonDeg: normalizeLongitude(-15 * (hours - 12 + equationOfTimeMin / 60)),
    declinationDeg,
    equationOfTimeMin,
  };
}

/**
 * The Earth-fixed unit vector for a latitude and longitude, in the frame of three.js's
 * SphereGeometry with an equirectangular texture: longitude 0 on +X, +90° east on -Z, north on +Y.
 */
export function earthFixedVector(latDeg: number, lonDeg: number, out = new Vector3()): Vector3 {
  const lat = latDeg / DEG;
  const lon = lonDeg / DEG;
  return out.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
}

const NORTH = new Vector3(0, 1, 0);
const scratch = {
  s: new Vector3(), n: new Vector3(), e: new Vector3(),
  d: new Vector3(), u: new Vector3(), w: new Vector3(),
  earth: new Matrix4(), world: new Matrix4(),
};

/**
 * The rotation that puts the subsolar point under `sunDirection` (a world-space unit vector
 * pointing from the Earth toward the Sun), with the north pole kept as close to `up` as that
 * allows. Exact: it maps one orthonormal frame onto another.
 */
export function earthOrientation(point: Pick<SubsolarPoint, "latDeg" | "lonDeg">, sunDirection: Vector3,
  up = NORTH, out = new Quaternion()): Quaternion {
  const { s, n, e, d, u, w, earth, world } = scratch;
  earthFixedVector(point.latDeg, point.lonDeg, s);
  // Earth frame: the subsolar direction, then north made perpendicular to it.
  n.copy(NORTH).addScaledVector(s, -NORTH.dot(s)).normalize();
  e.crossVectors(s, n);
  // World frame: the Sun's direction, then "up" made perpendicular to it.
  d.copy(sunDirection).normalize();
  u.copy(up).addScaledVector(d, -up.dot(d));
  if (u.lengthSq() < 1e-8) u.set(0, 0, 1).addScaledVector(d, -d.z);
  u.normalize();
  w.crossVectors(d, u);
  earth.makeBasis(s, n, e);
  world.makeBasis(d, u, w);
  // R = World * Earth^T  (Earth basis is orthonormal, so its inverse is its transpose).
  world.multiply(earth.transpose());
  return out.setFromRotationMatrix(world);
}
