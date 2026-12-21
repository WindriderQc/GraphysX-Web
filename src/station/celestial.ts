import {
  AdditiveBlending, CanvasTexture, Group, Mesh, MeshStandardMaterial, RepeatWrapping, RingGeometry, SphereGeometry, Sprite,
  SpriteMaterial, SRGBColorSpace, type Vector3,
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
function regolithTexture(seed = 1969): CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const random = seededRandom(seed);
  if (context) {
    context.fillStyle = "#7c7b77";
    context.fillRect(0, 0, size, size);
    // Soft craters first, wrapped at the edges so the tile repeats without seams.
    for (let index = 0; index < 46; index += 1) {
      const x = random() * size, y = random() * size, r = 6 + random() ** 2 * 46;
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        const g = context.createRadialGradient(x + dx, y + dy, r * 0.2, x + dx, y + dy, r);
        g.addColorStop(0, "rgba(40,40,38,0.32)");
        g.addColorStop(0.75, "rgba(70,70,66,0.12)");
        g.addColorStop(0.9, "rgba(190,188,180,0.22)");
        g.addColorStop(1, "rgba(124,123,119,0)");
        context.fillStyle = g;
        context.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
      }
    }
    // Fine grain.
    for (let index = 0; index < 9000; index += 1) {
      const shade = Math.floor(70 + random() * 110);
      context.fillStyle = `rgba(${shade},${shade},${shade - 4},${0.15 + random() * 0.35})`;
      const s = random() < 0.92 ? 1 : 2;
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
  texture.repeat.set(extent / 2.5, extent / 2.5);
  const material = new MeshStandardMaterial({ map: texture, color: "#c9c7c0", roughness: 1, metalness: 0 });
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
export function createMoonBall(radius: number): { mesh: Mesh; setOpacity(value: number): void; dispose(): void } {
  const texture = regolithTexture();
  texture.repeat.set(6, 3);
  const material = new MeshStandardMaterial({ map: texture, color: "#c9c7c0", roughness: 1, metalness: 0, transparent: true });
  const geometry = new SphereGeometry(radius, 64, 40);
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
      texture.dispose();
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
