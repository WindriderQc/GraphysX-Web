import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from "three";
import { decodeDds } from "./dds-decode";
import { isHeadless } from "./headless";

export const SELECTOR_WATER_DDS = "/assets/selectors/car/distortiontexture.dds";
export const SELECTOR_WATER_AMPLITUDE = 150;
export const SELECTOR_WATER_CLIP_OFFSET = 0.75;

/** Reconstruct the wrapped luminance gradients used by TV3D's D3DX normal-map input. */
export function decodeSelectorWaterNormals(buffer: ArrayBuffer) {
  const { width, height, pixels } = decodeDds(buffer);
  const luminance = new Float32Array(width * height);
  for (let i = 0; i < luminance.length; i++) {
    const offset = i * 4;
    luminance[i] = (pixels[offset]! * 0.299 + pixels[offset + 1]! * 0.587 + pixels[offset + 2]! * 0.114) / 255;
  }
  const sample = (x: number, y: number) => luminance[((y + height) % height) * width + (x + width) % width]!;
  const data = new Uint8Array(pixels.length);
  const scale = SELECTOR_WATER_AMPLITUDE / 6;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const du = (sample(x - 1, y - 1) + sample(x - 1, y) + sample(x - 1, y + 1)
        - sample(x + 1, y - 1) - sample(x + 1, y) - sample(x + 1, y + 1)) * scale;
      const dv = (sample(x - 1, y - 1) + sample(x, y - 1) + sample(x + 1, y - 1)
        - sample(x - 1, y + 1) - sample(x, y + 1) - sample(x + 1, y + 1)) * scale;
      const invLength = 1 / Math.hypot(du, dv, 1);
      const i = (y * width + x) * 4;
      data[i] = Math.round((du * invLength + 1) * 127.5);
      data[i + 1] = Math.round((dv * invLength + 1) * 127.5);
      data[i + 2] = Math.round((invLength + 1) * 127.5);
      data[i + 3] = 255;
    }
  }
  return { data, width, height };
}

// All instances share the same immutable data map, including after a Studio load or rebuild.
let normals: DataTexture | undefined;
let loading = false;

export function selectorWaterNormalsTexture(): DataTexture {
  if (!normals) {
    normals = new DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    normals.name = "TV3D selector water normals";
    normals.wrapS = normals.wrapT = RepeatWrapping;
    normals.magFilter = LinearFilter;
    normals.minFilter = LinearMipmapLinearFilter;
    normals.generateMipmaps = true;
    normals.needsUpdate = true;
  }
  const texture = normals;
  if (!isHeadless() && !loading && texture.image.width === 1) {
    loading = true;
    void fetch(SELECTOR_WATER_DDS)
      .then((response) => {
        if (!response.ok) throw new Error("Selector water DDS request failed: " + response.status);
        return response.arrayBuffer();
      })
      .then((bytes) => {
        texture.image = decodeSelectorWaterNormals(bytes);
        texture.needsUpdate = true;
      })
      .catch((error: unknown) => console.warn("Couldn't load the selector water normal map", error))
      .finally(() => { loading = false; });
  }
  return texture;
}
