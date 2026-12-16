import { Box3, LinearFilter, Sprite, SpriteMaterial, SRGBColorSpace, type Texture, TextureLoader, Vector3 } from "three";
import { loadColorKeyedTexture } from "./agent-world-assets";
import { headlessTexture, isHeadless } from "./headless";
import archive from "./content/arduino-native.json";
import ballz2015 from "../server/ballz2015-host.json";

export type ArchiveBillboardCycleId = "tv3d-fire" | "tv3d-ballz2015-fire";

const { atlas, columns, rows, size, fps, frames } = archive.flame;
const ballzFire = ballz2015.fire;
let sharedAtlas: Texture | undefined;
let sharedBallzFrames: Promise<Texture[]> | undefined;

function atlasMap(): Texture {
  sharedAtlas ??= isHeadless() ? headlessTexture() : new TextureLoader().load(import.meta.env.BASE_URL + atlas.url.slice(1));
  const map = sharedAtlas.clone();
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  map.repeat.set((size - 1) / (columns * size), (size - 1) / (rows * size));
  return map;
}

function ballzFrameMaps(): Promise<Texture[]> {
  sharedBallzFrames ??= Promise.all(ballzFire.frames.map(async ({ textureUrl }) => {
    const map = isHeadless() ? headlessTexture() : await loadColorKeyedTexture(
      import.meta.env.BASE_URL + textureUrl.slice(1), "#000000", .07,
    );
    map.name = textureUrl;
    map.colorSpace = SRGBColorSpace;
    return map;
  })).catch(error => {
    sharedBallzFrames = undefined;
    throw error;
  });
  return sharedBallzFrames;
}

export class ArchiveBillboardCycle extends Sprite {
  declare readonly boundingBox?: Box3;
  private readonly atlasMap: Texture | null;
  private readonly framesPerSecond: number;
  private readonly frameCount: number;
  private ballzMaps?: Texture[];
  private frame = -1;
  private disposed = false;

  constructor(cycle: ArchiveBillboardCycleId) {
    const ballz = cycle === "tv3d-ballz2015-fire";
    const map = ballz ? null : atlasMap();
    super(new SpriteMaterial({
      map, alphaTest: ballz ? 128 / 255 : .015, transparent: true,
      opacity: ballz ? 0 : 1, depthWrite: ballz, toneMapped: false,
    }));
    this.atlasMap = map;
    this.framesPerSecond = ballz ? ballzFire.framesPerSecond : fps;
    this.frameCount = ballz ? ballzFire.frames.length : frames.length;
    this.name = ballz ? "BallZ2015 flame" : "TV3D flame · 50 frames";
    const ballzPivot = ballzFire.rotationAtCenter ? .5 : 0;
    // The older atlas sits partly inside the actor so the fire rises above its opaque sphere.
    this.center.set(.5, ballz ? ballzPivot : .18);
    if (ballz) {
      this.boundingBox = new Box3(new Vector3(-.5, 0 - ballzPivot, 0), new Vector3(.5, 1 - ballzPivot, 0));
      void ballzFrameMaps().then(maps => {
        if (this.disposed) return;
        this.ballzMaps = maps;
        this.material.map = maps[this.frame];
        this.material.opacity = 1;
        this.material.needsUpdate = true;
      }, error => {
        if (!this.disposed) console.warn("BallZ2015 flame frames failed to load", error);
      });
    }
    this.sample(0);
  }

  sample(seconds: number): void {
    const frame = Math.floor(seconds * this.framesPerSecond + 1e-7) % this.frameCount;
    if (frame === this.frame) return;
    this.frame = frame;
    if (this.atlasMap) {
      this.atlasMap.offset.set(
        (frame % columns + .5 / size) / columns,
        (rows - 1 - Math.floor(frame / columns) + .5 / size) / rows,
      );
    } else if (this.ballzMaps) {
      this.material.map = this.ballzMaps[frame];
    }
  }

  dispose(): void {
    this.disposed = true;
    this.atlasMap?.dispose();
    this.material.dispose();
  }
}
