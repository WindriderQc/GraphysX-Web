import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial,
  Points, PointsMaterial, Quaternion, SRGBColorSpace, Sprite, SpriteMaterial, TextureLoader, Vector3,
} from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { earthFixedVector } from "./sun-position";

/**
 * The real sky (Nestor VR, requested after the first headset test): the brightest stars where
 * they truly are, five well-known figures, and the bright planets where they are today.
 *
 * Provenance: adapted from AgentX ArtX (`core/src/services/sky/nightSky.js`), the same star list,
 * figures and low-precision planet formulas (JPL approximate Keplerian elements, Standish,
 * valid 1800–2050, a few arcminutes; stars at J2000, precession ignored). Good for drawing and
 * naming, not for pointing a telescope.
 *
 * Directions are set in the Earth-fixed frame (longitude = right ascension − sidereal time) and
 * turned by the Earth's own orientation, so the stars, the planets and the lit side of the Earth
 * always agree.
 */

const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
const norm = (deg: number) => ((deg % 360) + 360) % 360;
const atan2 = (y: number, x: number) => Math.atan2(y, x) / RAD;
const asin = (value: number) => Math.asin(Math.max(-1, Math.min(1, value))) / RAD;

export const daysSinceJ2000 = (date: Date) => date.getTime() / 86400000 + 2440587.5 - 2451545.0;
/** Greenwich mean sidereal time, degrees. */
export const siderealDegrees = (date: Date) => norm(280.46061837 + 360.98564736629 * daysSinceJ2000(date));

function eclipticToEquatorial(lambda: number, beta: number, d: number): { raDeg: number; decDeg: number } {
  const e = 23.439 - 0.0000004 * d;
  const ra = atan2(sin(lambda) * cos(e) - Math.tan(beta * RAD) * sin(e), cos(lambda));
  return { raDeg: norm(ra), decDeg: asin(sin(beta) * cos(e) + cos(beta) * sin(e) * sin(lambda)) };
}

// a (AU), e, I, L, long. perihelion, long. node (degrees), each with its rate per century.
type Element = [number, number];
const ELEMENTS: Record<string, Element[]> = {
  earth: [[1.00000261, 0.00000562], [0.01671123, -0.00004392], [-0.00001531, -0.01294668], [100.46457166, 35999.37244981], [102.93768193, 0.32327364], [0, 0]],
  mercury: [[0.38709927, 0.00000037], [0.20563593, 0.00001906], [7.00497902, -0.00594749], [252.25032350, 149472.67411175], [77.45779628, 0.16047689], [48.33076593, -0.12534081]],
  venus: [[0.72333566, 0.00000390], [0.00677672, -0.00004107], [3.39467605, -0.00078890], [181.97909950, 58517.81538729], [131.60246718, 0.00268329], [76.67984255, -0.27769418]],
  mars: [[1.52371034, 0.00001847], [0.09339410, 0.00007882], [1.84969142, -0.00813131], [-4.55343205, 19140.30268499], [-23.94362959, 0.44441088], [49.55953891, -0.29257343]],
  jupiter: [[5.20288700, -0.00011607], [0.04838624, -0.00013253], [1.30439695, -0.00183714], [34.39644051, 3034.74612775], [14.72847983, 0.21252668], [100.47390909, 0.20469106]],
  saturn: [[9.53667594, -0.00125060], [0.05386179, -0.00050991], [2.48599187, 0.00193609], [49.95424423, 1222.49362201], [92.59887831, -0.41897216], [113.66242448, -0.28867794]],
};

export const PLANETS = [
  // 24 Dec, at the seat: "between Antares and the Sun, a big bright one with no label": Mercury.
  { id: "mercury", name: "Mercure", base: -0.4, colour: "#e8ddd0" },
  { id: "venus", name: "Vénus", base: -4.4, colour: "#fff4d6" },
  { id: "mars", name: "Mars", base: -1.5, colour: "#ff9a6b" },
  { id: "jupiter", name: "Jupiter", base: -9.4, colour: "#ffe2b8" },
  { id: "saturn", name: "Saturne", base: -8.9, colour: "#f3dca0" },
] as const;

function heliocentric(id: string, T: number): { x: number; y: number; z: number } {
  const [a, e, I, L, peri, node] = ELEMENTS[id].map(([value, rate]) => value + rate * T);
  const M = norm(L - peri) * RAD, w = peri - node;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i += 1) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return {
    x: (cos(w) * cos(node) - sin(w) * sin(node) * cos(I)) * xp + (-sin(w) * cos(node) - cos(w) * sin(node) * cos(I)) * yp,
    y: (cos(w) * sin(node) + sin(w) * cos(node) * cos(I)) * xp + (-sin(w) * sin(node) + cos(w) * cos(node) * cos(I)) * yp,
    z: sin(w) * sin(I) * xp + cos(w) * sin(I) * yp,
  };
}

/** Geocentric right ascension and declination (degrees) and magnitude of a planet. */
export function planetPosition(id: string, date: Date): { raDeg: number; decDeg: number; mag: number } {
  const d = daysSinceJ2000(date), T = d / 36525;
  const planet = heliocentric(id, T), earth = heliocentric("earth", T);
  const x = planet.x - earth.x, y = planet.y - earth.y, z = planet.z - earth.z;
  const distanceAu = Math.hypot(x, y, z), sunAu = Math.hypot(planet.x, planet.y, planet.z);
  const base = PLANETS.find((entry) => entry.id === id)?.base ?? 0;
  return { ...eclipticToEquatorial(norm(atan2(y, x)), atan2(z, Math.hypot(x, y)), d), mag: base + 5 * Math.log10(sunAu * distanceAu) };
}

// Name, right ascension (hours), declination (degrees), magnitude.
export const STARS: [string, number, number, number][] = [
  ["Sirius", 6.7525, -16.716, -1.46], ["Arcturus", 14.2611, 19.182, -0.05], ["Véga", 18.6156, 38.784, 0.03],
  ["Capella", 5.2781, 45.998, 0.08], ["Rigel", 5.2422, -8.202, 0.13], ["Procyon", 7.6550, 5.225, 0.34],
  ["Bételgeuse", 5.9195, 7.407, 0.5], ["Altaïr", 19.8464, 8.868, 0.77], ["Aldébaran", 4.5987, 16.509, 0.85],
  ["Antarès", 16.4901, -26.432, 0.96], ["Spica", 13.4199, -11.161, 0.97], ["Pollux", 7.7553, 28.026, 1.14],
  ["Fomalhaut", 22.9608, -29.622, 1.16], ["Deneb", 20.6905, 45.280, 1.25], ["Régulus", 10.1395, 11.967, 1.35],
  ["Adhara", 6.9771, -28.972, 1.5], ["Castor", 7.5767, 31.888, 1.58], ["Shaula", 17.5601, -37.104, 1.63],
  ["Bellatrix", 5.4189, 6.350, 1.64], ["Elnath", 5.4382, 28.608, 1.65], ["Alnilam", 5.6036, -1.202, 1.69],
  ["Alnitak", 5.6793, -1.943, 1.77], ["Alioth", 12.9005, 55.960, 1.77], ["Dubhe", 11.0621, 61.751, 1.79],
  ["Mirfak", 3.4054, 49.861, 1.79], ["Wezen", 7.1399, -26.393, 1.83], ["Alkaid", 13.7923, 49.313, 1.86],
  ["Menkalinan", 5.9921, 44.948, 1.9], ["Alhena", 6.6285, 16.399, 1.93], ["Polaris", 2.5302, 89.264, 1.98],
  ["Mirzam", 6.3783, -17.956, 1.98], ["Alphard", 9.4598, -8.659, 1.98], ["Hamal", 2.1196, 23.462, 2.0],
  ["Mirach", 1.1622, 35.621, 2.05], ["Saiph", 5.7959, -9.670, 2.06], ["Alphératz", 0.1398, 29.091, 2.06],
  ["Rasalhague", 17.5822, 12.560, 2.08], ["Kochab", 14.8451, 74.156, 2.08], ["Algol", 3.1361, 40.956, 2.1],
  ["Almach", 2.0650, 42.330, 2.1], ["Dénébola", 11.8177, 14.572, 2.14], ["Sadr", 20.3705, 40.257, 2.23],
  ["Alphecca", 15.5781, 26.715, 2.23], ["Mintaka", 5.5334, -0.299, 2.23], ["Schédar", 0.6751, 56.537, 2.24],
  ["Eltanin", 17.9434, 51.489, 2.24], ["Caph", 0.1530, 59.150, 2.28], ["Merak", 11.0307, 56.382, 2.37],
  ["Enif", 21.7364, 9.875, 2.39], ["Scheat", 23.0629, 28.083, 2.42], ["Phecda", 11.8972, 53.695, 2.44],
  ["Navi", 0.9451, 60.717, 2.47], ["Gienah", 20.7702, 33.970, 2.48], ["Markab", 23.0794, 15.205, 2.49],
  ["Ruchbah", 1.4303, 60.235, 2.68], ["Algénib", 0.2206, 15.184, 2.83], ["Fawaris", 19.7496, 45.131, 2.87],
  ["Albiréo", 19.5120, 27.960, 3.08], ["Megrez", 12.2571, 57.033, 3.31], ["Segin", 1.9066, 63.670, 3.37],
  ["Mizar", 13.3988, 54.925, 2.27],
];

export const FIGURES: { name: string; lines: [string, string][] }[] = [
  { name: "Grande Ourse", lines: [["Dubhe", "Merak"], ["Merak", "Phecda"], ["Phecda", "Megrez"], ["Megrez", "Dubhe"], ["Megrez", "Alioth"], ["Alioth", "Mizar"], ["Mizar", "Alkaid"]] },
  { name: "Orion", lines: [["Bételgeuse", "Bellatrix"], ["Bellatrix", "Mintaka"], ["Bételgeuse", "Alnitak"], ["Mintaka", "Alnilam"], ["Alnilam", "Alnitak"], ["Mintaka", "Rigel"], ["Alnitak", "Saiph"], ["Saiph", "Rigel"]] },
  { name: "Cassiopée", lines: [["Caph", "Schédar"], ["Schédar", "Navi"], ["Navi", "Ruchbah"], ["Ruchbah", "Segin"]] },
  { name: "Cygne", lines: [["Deneb", "Sadr"], ["Sadr", "Albiréo"], ["Gienah", "Sadr"], ["Sadr", "Fawaris"]] },
  { name: "Pégase", lines: [["Alphératz", "Scheat"], ["Scheat", "Markab"], ["Markab", "Algénib"], ["Algénib", "Alphératz"]] },
];

/** The world direction of a sky position, given the sidereal time and the Earth's orientation. */
export function skyDirection(raDeg: number, decDeg: number, sidereal: number, earthRotation: Quaternion, out = new Vector3()): Vector3 {
  return earthFixedVector(decDeg, norm(raDeg - sidereal), out).applyQuaternion(earthRotation);
}

/** A direction in the celestial frame the Milky Way sphere is built in (sidereal 0, no Earth turn). */
export function celestialPoint(raDeg: number, decDeg: number, out = new Vector3()): Vector3 {
  return earthFixedVector(decDeg, raDeg, out);
}

/**
 * Where (RA, Dec) falls on the NASA SVS celestial map: RA 0h at the centre, rising to the left.
 * RA is taken in -180..180 so the map's seam stays a seam (u 0 and u 1 both at RA 12h).
 */
export function milkyWayUv(raDeg: number, decDeg: number): [number, number] {
  const ra = ((((raDeg + 180) % 360) + 360) % 360) - 180;
  const u = raDeg === 180 ? 0 : 0.5 - ra / 360;
  return [u, (decDeg + 90) / 180];
}

const CELESTIAL_BASIS = new Matrix4().makeBasis(celestialPoint(0, 0), celestialPoint(90, 0), celestialPoint(0, 90)).invert();
const turnScratch = { m: new Matrix4(), a: new Vector3(), b: new Vector3(), c: new Vector3() };

/** The turn that carries the celestial frame onto the sky as the stars are placed now. */
export function celestialTurn(sidereal: number, earthRotation: Quaternion, out = new Quaternion()): Quaternion {
  const { m, a, b, c } = turnScratch;
  m.makeBasis(skyDirection(0, 0, sidereal, earthRotation, a), skyDirection(90, 0, sidereal, earthRotation, b), skyDirection(0, 90, sidereal, earthRotation, c));
  return out.setFromRotationMatrix(m.multiply(CELESTIAL_BASIS));
}

function textSprite(text: string, colour: string, height: number): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "500 30px Inter, system-ui, sans-serif";
    context.fillStyle = colour;
    context.textBaseline = "middle";
    context.shadowColor = "rgba(0,0,0,0.9)";
    context.shadowBlur = 6;
    context.fillText(text, 8, 32);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.75 }));
  sprite.scale.set(height * 4, height, 1);
  sprite.center.set(0, 0.5);
  return sprite;
}

function glowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.25, "rgba(255,255,255,0.55)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

export interface RealSky {
  group: Group;
  /** Place everything for this instant and this Earth orientation. */
  update(date: Date, earthRotation: Quaternion): void;
  summary(): { stars: number; figures: number; milkyWay: "absent" | "loading" | "shown" | "failed"; planets: { id: string; name: string; mag: number }[] };
  dispose(): void;
}

/** Names drawn for the brightest stars only, so the sky stays a sky. */
const NAMED_MAGNITUDE = 1.0;

export function createRealSky(radius = 1500, milkyWayUrl?: string): RealSky {
  const group = new Group();
  group.name = "Station.RealSky";
  const glow = glowTexture();
  const disposables: { dispose(): void }[] = [glow];

  // The real Milky Way (ninth headset test: "a real Milky Way, well placed, instead of the fake
  // stars"): an equatorial all-sky map on a sphere just inside the stars, built in the celestial
  // frame (right ascension, declination) and turned each update by the same maths as the stars.
  // The map has RA 0h at its centre, increasing to the left, declination +90° at the top.
  const milky = new Group();
  milky.name = "Station.MilkyWay";
  milky.visible = false;
  group.add(milky);
  let milkyWay: "absent" | "loading" | "shown" | "failed" = milkyWayUrl ? "loading" : "absent";
  if (milkyWayUrl) {
    const rows = 48, columns = 96, shell = radius * 0.992;
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    const point = new Vector3();
    for (let row = 0; row <= rows; row += 1) {
      const dec = -90 + (row / rows) * 180;
      for (let column = 0; column <= columns; column += 1) {
        const ra = -180 + (column / columns) * 360;
        celestialPoint(ra, dec, point).multiplyScalar(shell);
        positions.push(point.x, point.y, point.z);
        uvs.push(0.5 - ra / 360, milkyWayUv(ra, dec)[1]); // Unwrapped: column 0 is u 1, the last u 0.
      }
    }
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const a = row * (columns + 1) + column, b = a + columns + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const material = new MeshBasicMaterial({ color: "#9aa1b0", side: DoubleSide, depthWrite: false, transparent: true, opacity: 0.6 }) // A backdrop: under the named stars, never brighter than them (eighth test);
    const sphere = new Mesh(geometry, material);
    sphere.renderOrder = -1; // Behind everything.
    sphere.frustumCulled = false;
    milky.add(sphere);
    disposables.push(geometry, material);
    new TextureLoader().load(milkyWayUrl, (map) => {
      map.colorSpace = SRGBColorSpace;
      material.map = map;
      material.needsUpdate = true;
      milky.visible = true;
      milkyWay = "shown";
      disposables.push(map);
    }, undefined, () => { milkyWay = "failed"; /* Without the map, no Milky Way: never an invented one. */ });
  }


  const starGeometry = new BufferGeometry();
  const starColours = new Float32Array(STARS.length * 3);
  STARS.forEach(([, , , mag], index) => {
    const level = Math.max(0.35, Math.min(1, 1.15 - mag * 0.28));
    starColours.set([level, level, level * 1.04], index * 3);
  });
  // Float32BufferAttribute copies the array it is given: the positions are written into the
  // attribute's own array (until 22 Dec they went to a copy, and the named stars' points all sat
  // at the centre, unseen; only their labels and figures showed).
  starGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(STARS.length * 3), 3));
  const starPositions = starGeometry.attributes.position.array as Float32Array;
  starGeometry.setAttribute("color", new Float32BufferAttribute(starColours, 3));
  const starMaterial = new PointsMaterial({ size: 9, sizeAttenuation: false, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const starPoints = new Points(starGeometry, starMaterial);
  starPoints.frustumCulled = false;
  group.add(starPoints);
  disposables.push(starGeometry, starMaterial);

  const index = new Map(STARS.map(([name], position) => [name, position]));
  const segments = FIGURES.flatMap((figure) => figure.lines);
  const lineGeometry = new LineSegmentsGeometry();
  const linePositions = new Float32Array(segments.length * 6);
  // Fifth and sixth headset tests: one-pixel lines vanish in the headset. The figures are drawn
  // as lines with a real width on the sky (about a tenth of a degree), soft blue, faint.
  // Seventh headset test: the figures were "very visible"; they are backdrop, half as bright.
  const lineMaterial = new LineMaterial({ color: new Color("#8fb0f2").getHex(), linewidth: radius * 0.0018, worldUnits: true, transparent: true, opacity: 0.28, depthWrite: false });
  const lines = new LineSegments2(lineGeometry, lineMaterial);
  lines.frustumCulled = false;
  group.add(lines);
  disposables.push(lineGeometry, lineMaterial);

  const starLabels = STARS.filter(([, , , mag]) => mag <= NAMED_MAGNITUDE).map(([name]) => {
    const sprite = textSprite(name, "#b9c6e6", radius * 0.02);
    group.add(sprite);
    disposables.push(sprite.material.map!, sprite.material);
    return { name, sprite };
  });
  const figureLabels = FIGURES.map((figure) => {
    const sprite = textSprite(figure.name, "#7f98cf", radius * 0.024);
    group.add(sprite);
    disposables.push(sprite.material.map!, sprite.material);
    return { figure, sprite };
  });
  const planets = PLANETS.map((planet) => {
    const body = new Sprite(new SpriteMaterial({ map: glow, color: planet.colour, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    const label = textSprite(planet.name, planet.colour, radius * 0.022);
    group.add(body, label);
    disposables.push(body.material, label.material.map!, label.material);
    return { planet, body, label, mag: 0 };
  });

  const direction = new Vector3();
  const other = new Vector3();
  const centre = new Vector3();
  const LABEL_OFFSET = 0.008;

  return {
    group,
    update(date, earthRotation) {
      const sidereal = siderealDegrees(date);
      celestialTurn(sidereal, earthRotation, milky.quaternion);
      STARS.forEach(([, ra, dec], position) => {
        skyDirection(ra * 15, dec, sidereal, earthRotation, direction).multiplyScalar(radius);
        starPositions.set([direction.x, direction.y, direction.z], position * 3);
      });
      starGeometry.attributes.position.needsUpdate = true;
      segments.forEach(([a, b], position) => {
        const pa = index.get(a)!, pb = index.get(b)!;
        linePositions.set(starPositions.subarray(pa * 3, pa * 3 + 3), position * 6);
        linePositions.set(starPositions.subarray(pb * 3, pb * 3 + 3), position * 6 + 3);
      });
      lineGeometry.setPositions(linePositions);
      for (const label of starLabels) {
        const position = index.get(label.name)!;
        direction.fromArray(starPositions, position * 3);
        label.sprite.position.copy(direction).multiplyScalar(1 + LABEL_OFFSET);
      }
      for (const label of figureLabels) {
        centre.set(0, 0, 0);
        const names = new Set(label.figure.lines.flat());
        for (const name of names) centre.add(other.fromArray(starPositions, index.get(name)! * 3));
        label.sprite.position.copy(centre.normalize().multiplyScalar(radius * 0.98));
      }
      for (const entry of planets) {
        const position = planetPosition(entry.planet.id, date);
        entry.mag = position.mag;
        skyDirection(position.raDeg, position.decDeg, sidereal, earthRotation, direction);
        entry.body.position.copy(direction).multiplyScalar(radius * 0.97);
        const size = radius * Math.max(0.006, Math.min(0.02, 0.012 - position.mag * 0.0025));
        entry.body.scale.set(size, size, 1);
        entry.label.position.copy(direction).multiplyScalar(radius * 0.965);
      }
    },
    summary: () => ({
      stars: STARS.length,
      figures: FIGURES.length,
      milkyWay,
      planets: planets.map((entry) => ({ id: entry.planet.id, name: entry.planet.name, mag: Math.round(entry.mag * 10) / 10 })),
    }),
    dispose() {
      for (const item of disposables) item.dispose();
      group.removeFromParent();
    },
  };
}
