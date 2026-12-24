import { normalizeLongitude } from "./sun-position";

/**
 * Where the Moon really is, and the Sun in the same frame. Pure math, no DOM.
 *
 * Moon: the Astronomical Almanac's low-precision series, about 0.3 degrees and 0.2 % of the
 * distance: invisible at the scale the station draws it.
 */
const RAD = Math.PI / 180;
const AU_KM = 149_597_870.7;
const EARTH_RADIUS_KM = 6378.137;
export const EARTH_MOON_MEAN_KM = 384_400;

const days = (date: Date) => date.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545;

/** The Sun from the Earth's centre, in kilometres, in the inertial frame of the satellites. */
export function sunEciKm(date: Date): { x: number; y: number; z: number } {
  const n = days(date);
  const longitude = (280.46 + 0.9856474 * n) * RAD, anomaly = (357.528 + 0.9856003 * n) * RAD;
  const lambda = longitude + (1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD;
  const tilt = (23.439 - 0.0000004 * n) * RAD;
  const r = (1.00014 - 0.01671 * Math.cos(anomaly) - 0.00014 * Math.cos(2 * anomaly)) * AU_KM;
  return { x: r * Math.cos(lambda), y: r * Math.cos(tilt) * Math.sin(lambda), z: r * Math.sin(tilt) * Math.sin(lambda) };
}

/** The point of the Earth the Moon stands over, and its distance from the Earth's centre. */
export function sublunarPoint(date: Date): { latDeg: number; lonDeg: number; distanceKm: number } {
  const n = days(date), t = n / 36_525;
  const sin = (degrees: number) => Math.sin(degrees * RAD), cos = (degrees: number) => Math.cos(degrees * RAD);
  const lambda = 218.32 + 481_267.881 * t + 6.29 * sin(135 + 477_198.87 * t) - 1.27 * sin(259.3 - 413_335.36 * t)
    + 0.66 * sin(235.7 + 890_534.22 * t) + 0.21 * sin(269.9 + 954_397.74 * t) - 0.19 * sin(357.5 + 35_999.05 * t) - 0.11 * sin(186.5 + 966_404.03 * t);
  const beta = 5.13 * sin(93.3 + 483_202.02 * t) + 0.28 * sin(228.2 + 960_400.89 * t) - 0.28 * sin(318.3 + 6_003.15 * t) - 0.17 * sin(217.6 - 407_332.21 * t);
  const parallax = 0.9508 + 0.0518 * cos(135 + 477_198.87 * t) + 0.0095 * cos(259.3 - 413_335.36 * t) + 0.0078 * cos(235.7 + 890_534.22 * t) + 0.0028 * cos(269.9 + 954_397.74 * t);
  const tilt = 23.439 - 0.0000004 * n;
  const x = cos(beta) * cos(lambda);
  const y = cos(tilt) * cos(beta) * sin(lambda) - sin(tilt) * sin(beta);
  const z = sin(tilt) * cos(beta) * sin(lambda) + cos(tilt) * sin(beta);
  const sidereal = 280.46061837 + 360.98564736629 * n;
  return { latDeg: Math.asin(z) / RAD, lonDeg: normalizeLongitude(Math.atan2(y, x) / RAD - sidereal), distanceKm: EARTH_RADIUS_KM / Math.sin(parallax * RAD) };
}
