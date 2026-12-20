import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, Points, PointsMaterial } from "three";

/**
 * The station's sky: a deterministic star field on a distant sphere, denser along one great
 * circle so a faint Milky Way band reads without any texture. Two point sizes (ordinary and
 * bright stars) keep it to two draw calls. Same seed, same sky, on every load.
 */
export interface StarFieldOptions {
  radius?: number;
  stars?: number;
  bandStars?: number;
  brightStars?: number;
  seed?: number;
}

export interface StarField {
  group: Group;
  counts: { stars: number; band: number; bright: number };
  dispose(): void;
}

/** Small, fast, deterministic PRNG (mulberry32). Exported for the Node tests. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = [new Color("#ffffff"), new Color("#cfe0ff"), new Color("#aac4ff"), new Color("#fff1d6"), new Color("#ffd9a8")];

function onSphere(random: () => number, radius: number, out: number[]): void {
  const z = random() * 2 - 1;
  const angle = random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  out.push(Math.cos(angle) * r * radius, z * radius, Math.sin(angle) * r * radius);
}

/** A point near a tilted great circle: the band of the galaxy. */
function inBand(random: () => number, radius: number, out: number[]): void {
  const angle = random() * Math.PI * 2;
  // Gaussian-ish spread across the band, narrower than it is long.
  const spread = (random() + random() + random() - 1.5) * 0.18;
  const x = Math.cos(angle);
  const y = spread;
  const z = Math.sin(angle);
  const length = Math.hypot(x, y, z);
  // Tilt the band about 60 degrees so it crosses the sky diagonally.
  const tilt = Math.PI / 3;
  const ty = (y * Math.cos(tilt) - z * Math.sin(tilt)) / length;
  const tz = (y * Math.sin(tilt) + z * Math.cos(tilt)) / length;
  out.push((x / length) * radius, ty * radius, tz * radius);
}

function cloud(positions: number[], colors: number[], size: number, opacity: number): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const material = new PointsMaterial({
    size,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: AdditiveBlending,
    fog: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function createStarField(options: StarFieldOptions = {}): StarField {
  const radius = options.radius ?? 400;
  const stars = options.stars ?? 4200;
  const band = options.bandStars ?? 2600;
  const bright = options.brightStars ?? 180;
  const random = seededRandom(options.seed ?? 20261220);

  const fill = (count: number, place: (out: number[]) => void, dim: [number, number]) => {
    const positions: number[] = [];
    const colors: number[] = [];
    for (let index = 0; index < count; index += 1) {
      place(positions);
      const color = PALETTE[Math.floor(random() * PALETTE.length)];
      const intensity = dim[0] + random() * (dim[1] - dim[0]);
      colors.push(color.r * intensity, color.g * intensity, color.b * intensity);
    }
    return { positions, colors };
  };

  const field = fill(stars, (out) => onSphere(random, radius, out), [0.35, 1]);
  const galaxy = fill(band, (out) => inBand(random, radius, out), [0.2, 0.7]);
  const shine = fill(bright, (out) => onSphere(random, radius, out), [0.85, 1]);

  const group = new Group();
  group.name = "Station.StarField";
  const ordinary = cloud([...field.positions, ...galaxy.positions], [...field.colors, ...galaxy.colors], 1.6, 0.95);
  ordinary.name = "Station.Stars";
  const brightest = cloud(shine.positions, shine.colors, 3.2, 1);
  brightest.name = "Station.BrightStars";
  group.add(ordinary, brightest);

  return {
    group,
    counts: { stars, band, bright },
    dispose() {
      for (const points of [ordinary, brightest]) {
        points.geometry.dispose();
        (points.material as PointsMaterial).dispose();
      }
      group.removeFromParent();
    },
  };
}
