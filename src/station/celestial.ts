import {
  AdditiveBlending, CanvasTexture, Group, Mesh, MeshStandardMaterial, RepeatWrapping, RingGeometry, SphereGeometry, Sprite,
  SpriteMaterial, SRGBColorSpace, TextureLoader, type Texture, type Vector3,
} from "three";
import { seededRandom } from "./star-field";

/**
 * The Sun as seen from the Moon (a bright disc with a soft corona, no atmosphere to blur it)
 * and the lunar ground the observer sits on. Both procedural: no texture download.
 */
function radialTexture(stops: Array<[number, string]>, size = 256): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createSun(direction: Vector3, distance = 700): { group: Group; dispose(): void } {
  const group = new Group();
  group.name = "Station.Sun";
  const discTexture = radialTexture([[0, "rgba(255,255,255,1)"], [0.22, "rgba(255,250,235,1)"], [0.3, "rgba(255,236,190,0.55)"], [1, "rgba(255,210,150,0)"]]);
  const coronaTexture = radialTexture([[0, "rgba(255,230,180,0.35)"], [0.4, "rgba(255,200,140,0.08)"], [1, "rgba(255,180,120,0)"]]);
  const disc = new Sprite(new SpriteMaterial({ map: discTexture, blending: AdditiveBlending, depthWrite: false, fog: false }));
  disc.scale.setScalar(70);
  const corona = new Sprite(new SpriteMaterial({ map: coronaTexture, blending: AdditiveBlending, depthWrite: false, fog: false }));
  corona.scale.setScalar(320);
  group.add(corona, disc);
  group.position.copy(direction).normalize().multiplyScalar(distance);
  return {
    group,
    dispose() {
      for (const sprite of [disc, corona]) { sprite.material.map?.dispose(); sprite.material.dispose(); }
      group.removeFromParent();
    },
  };
}

/** Grey regolith with specks and soft crater rims, tiled over a large sphere. */
/**
 * The lunar ground, close up (second headset test: "the Moon's texture is ugly"). A 1024 px tile
 * repeated every 4 m: grey albedo patches, craters of every size lit from one side (bright rim
 * toward the light, shadowed floor), and fine pebbles. The same canvas also serves as a bump
 * map, so the craters catch the real Sun.
 */
function regolithTexture(seed = 1969): CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const random = seededRandom(seed);
  const wrapped = (x: number, y: number, r: number, paint: (cx: number, cy: number) => void) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx + r < 0 || x + dx - r > size || y + dy + r < 0 || y + dy - r > size) continue;
      paint(x + dx, y + dy);
    }
  };
  if (context) {
    context.fillStyle = "#86847f";
    context.fillRect(0, 0, size, size);
    // Broad albedo patches: maria-like darker and highland-like lighter areas.
    for (let index = 0; index < 28; index += 1) {
      const x = random() * size, y = random() * size, r = 80 + random() * 220;
      const light = random() < 0.5;
      wrapped(x, y, r, (cx, cy) => {
        const g = context.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, light ? "rgba(180,178,170,0.16)" : "rgba(60,59,56,0.16)");
        g.addColorStop(1, "rgba(134,132,127,0)");
        context.fillStyle = g;
        context.fillRect(cx - r, cy - r, r * 2, r * 2);
      });
    }
    // Craters, many small and a few large, lit from the upper left.
    for (let index = 0; index < 260; index += 1) {
      const r = 3 + random() ** 3 * 70;
      const x = random() * size, y = random() * size;
      wrapped(x, y, r * 1.3, (cx, cy) => {
        const floor = context.createRadialGradient(cx + r * 0.25, cy + r * 0.25, 0, cx, cy, r);
        floor.addColorStop(0, "rgba(52,51,48,0.55)");
        floor.addColorStop(0.7, "rgba(72,71,67,0.35)");
        floor.addColorStop(1, "rgba(90,89,85,0)");
        context.fillStyle = floor;
        context.beginPath();
        context.arc(cx, cy, r, 0, Math.PI * 2);
        context.fill();
        context.lineWidth = Math.max(1, r * 0.18);
        context.strokeStyle = "rgba(214,211,202,0.32)";
        context.beginPath();
        context.arc(cx, cy, r, Math.PI * 0.95, Math.PI * 1.75);
        context.stroke();
        context.strokeStyle = "rgba(40,39,37,0.24)";
        context.beginPath();
        context.arc(cx, cy, r, Math.PI * 1.95, Math.PI * 0.75);
        context.stroke();
        if (r > 30) {
          // Ejecta: a faint bright halo around the big ones.
          const halo = context.createRadialGradient(cx, cy, r, cx, cy, r * 1.3);
          halo.addColorStop(0, "rgba(190,188,180,0.12)");
          halo.addColorStop(1, "rgba(190,188,180,0)");
          context.fillStyle = halo;
          context.fillRect(cx - r * 1.3, cy - r * 1.3, r * 2.6, r * 2.6);
        }
      });
    }
    // Pebbles and grain.
    for (let index = 0; index < 26000; index += 1) {
      const shade = Math.floor(70 + random() * 120);
      context.fillStyle = `rgba(${shade},${shade},${shade - 5},${0.12 + random() * 0.4})`;
      const s = random() < 0.9 ? 1 : random() < 0.8 ? 2 : 3;
      context.fillRect(random() * size, random() * size, s, s);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/**
 * The lunar surface: a wide disc whose height drops with the square of the distance, like a
 * sphere of radius `curvature`, so the horizon curves. Planar texture coordinates keep the
 * regolith grain even all the way out (a sphere cap would pinch it toward the pole).
 */
export function createMoonGround(depth = 1.25, extent = 170, curvature = 120): { mesh: Mesh; dispose(): void } {
  const texture = regolithTexture();
  texture.repeat.set(extent / 4, extent / 4);
  const material = new MeshStandardMaterial({ map: texture, bumpMap: texture, bumpScale: 2.2, color: "#d2d0c8", roughness: 1, metalness: 0 });
  const geometry = new RingGeometry(0, extent, 128, 72);
  const position = geometry.getAttribute("position");
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index), y = position.getY(index);
    position.setZ(index, -(x * x + y * y) / (2 * curvature));
  }
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.name = "Station.MoonGround";
  mesh.position.set(0, -depth, 0);
  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      mesh.removeFromParent();
    },
  };
}

/**
 * The Moon seen from away (after the first headset test): a real ball in true proportion to the
 * Earth (0.273 of its radius), lit by the Sun, so it shrinks as the observer leaves the seat.
 * Close to the seat the flat ground takes over (see `fadeGround`).
 */
export function createMoonBall(radius: number, mapUrl?: string, fallbackUrl?: string): { mesh: Mesh; setOpacity(value: number): void; dispose(): void } {
  // The real Moon map (same origin). Until it loads, or if it cannot, a plain grey: never a
  // generated texture in its place (third headset test).
  let texture: Texture | null = null;
  const material = new MeshStandardMaterial({ color: "#9b9a96", roughness: 1, metalness: 0, transparent: true });
  const loader = new TextureLoader();
  const apply = (loaded: Texture) => {
    loaded.colorSpace = SRGBColorSpace;
    loaded.anisotropy = 8;
    texture?.dispose();
    texture = loaded;
    material.map = loaded;
    material.color.set("#ffffff");
    // Earthshine: the night side keeps a faint glow, as the real one does, so its seas show.
    material.emissiveMap = loaded;
    material.emissive.set("#aab4c8");
    material.emissiveIntensity = 0.12;
    material.needsUpdate = true;
  };
  if (mapUrl) {
    loader.loadAsync(mapUrl)
      .catch(() => (fallbackUrl ? loader.loadAsync(fallbackUrl) : Promise.reject(new Error("no Moon map"))))
      .then(apply, () => { /* Plain grey stays. */ });
  }
  const geometry = new SphereGeometry(radius, 96, 64);
  const mesh = new Mesh(geometry, material);
  mesh.name = "Station.MoonBall";
  return {
    mesh,
    setOpacity(value) {
      material.opacity = value;
      material.depthWrite = value > 0.98;
      mesh.visible = value > 0.01;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture?.dispose();
      mesh.removeFromParent();
    },
  };
}

/** Fade the seat's ground (opaque at the seat, gone a few metres away). */
export function fadeGround(mesh: Mesh, value: number): void {
  const material = mesh.material as MeshStandardMaterial;
  material.transparent = value < 0.999;
  material.opacity = value;
  material.depthWrite = value > 0.98;
  mesh.visible = value > 0.01;
}
