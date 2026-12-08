import { LinearFilter, Sprite, SpriteMaterial, SRGBColorSpace, Texture, TextureLoader } from "three";
import { headlessTexture, isHeadless } from "./headless";
import archive from "./content/arduino-native.json";

const { atlas, columns, rows, size, fps, frames } = archive.flame;
let sharedAtlas: Texture | undefined;

export class ArchiveBillboardCycle extends Sprite {
  private frame = -1;

  constructor() {
    sharedAtlas ??= isHeadless() ? headlessTexture() : new TextureLoader().load(import.meta.env.BASE_URL + atlas.url.slice(1));
    const map = sharedAtlas.clone();
    map.colorSpace = SRGBColorSpace;
    map.minFilter = LinearFilter;
    map.generateMipmaps = false;
    map.repeat.set((size - 1) / (columns * size), (size - 1) / (rows * size));
    super(new SpriteMaterial({ map, alphaTest: .015, transparent: true, depthWrite: false, toneMapped: false }));
    this.name = "TV3D flame · 50 frames";
    // Keep the bright base inside the actor so the flame rises above its opaque sphere.
    this.center.set(.5, .18);
    this.sample(0);
  }

  sample(seconds: number): void {
    const frame = Math.floor(seconds * fps + 1e-7) % frames.length;
    if (frame === this.frame) return;
    this.frame = frame;
    this.material.map!.offset.set(
      (frame % columns + .5 / size) / columns,
      (rows - 1 - Math.floor(frame / columns) + .5 / size) / rows,
    );
  }

  dispose(): void {
    this.material.map?.dispose();
    this.material.dispose();
  }
}
