import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGFormat } from "three";
import { isHeadless } from "./headless";

export const SELECTOR_WATER_CLIP_OFFSET = 0.75;
const SOURCE_DUDV = "/assets/selectors/car/tv3d-water-dudv-150.dds";
const SIZE = 256;
const MIP_LEVELS = 9;
const DDS_HEADER_BYTES = 128;
const V8U8 = 0x00080000;

function mipmaps(source?: ArrayBuffer) {
  const levels = [];
  let offset = DDS_HEADER_BYTES;
  for (let size = SIZE; size >= 1; size >>= 1) {
    const length = size * size * 2;
    // GL_RG8 stores the two signed Direct3D channels with an unsigned bias. Decode the
    // zero point after hardware filtering; each mip is supplied by TV3D's own conversion.
    const data = source
      ? Uint8Array.from(new Int8Array(source, offset, length), value => value + 128)
      : new Uint8Array(length).fill(128);
    levels.push({ width: size, height: size, data });
    offset += length;
  }
  if (source && source.byteLength !== offset) throw new Error("Unexpected TV3D water mip payload length");
  return levels;
}

function readDudv(source: ArrayBuffer) {
  const header = new DataView(source, 0, DDS_HEADER_BYTES);
  if (
    header.getUint32(0, true) !== 0x20534444 || header.getUint32(4, true) !== 124
    || header.getUint32(12, true) !== SIZE || header.getUint32(16, true) !== SIZE
    || header.getUint32(28, true) !== MIP_LEVELS || header.getUint32(76, true) !== 32
    || header.getUint32(80, true) !== V8U8 || header.getUint32(88, true) !== 16
    || header.getUint32(92, true) !== 0xff || header.getUint32(96, true) !== 0xff00
  ) throw new Error("Invalid TV3D water V8U8 texture");
  return mipmaps(source);
}

// All surfaces share one data texture, including across a Studio load or rebuild.
let normals: DataTexture | undefined;
let loading = false;

export function selectorWaterNormalsTexture(): DataTexture {
  if (!normals) {
    // The placeholder and upload must have identical GL dimensions, formats and mip counts.
    const levels = isHeadless() ? [{ width: 1, height: 1, data: new Uint8Array([128, 128]) }] : mipmaps();
    const base = levels[0]!;
    normals = new DataTexture(base.data, base.width, base.height, RGFormat);
    normals.mipmaps = levels;
    normals.name = "TV3D signed water slopes";
    normals.wrapS = normals.wrapT = RepeatWrapping;
    normals.magFilter = LinearFilter;
    normals.minFilter = LinearMipmapLinearFilter;
    normals.needsUpdate = true;
  }
  const texture = normals;
  if (!isHeadless() && !loading && !texture.userData.sourceUrl) {
    loading = true;
    void fetch(SOURCE_DUDV)
      .then((response) => {
        if (!response.ok) throw new Error("TV3D water DUDV request failed: " + response.status);
        return response.arrayBuffer();
      })
      .then((source) => {
        const levels = readDudv(source);
        texture.mipmaps = levels;
        texture.image = levels[0]!;
        texture.userData.sourceUrl = SOURCE_DUDV;
        texture.needsUpdate = true;
      })
      .catch((error: unknown) => console.warn("Couldn't load the TV3D water DUDV", error))
      .finally(() => { loading = false; });
  }
  return texture;
}
