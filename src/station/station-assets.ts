/**
 * Same-origin textures of the station's sky. Listed here as literals because the release build
 * copies only the assets that sources name (scripts/product-assets.mjs reads this file).
 *
 * Earth maps: the recovered SBQC set (2500x1250 day, night lights and ocean mask; 2048x1024
 * clouds with alpha). The clouds are a fixed image until the live map arrives through Core
 * (lots NVR-B3 and NVR-B2).
 */
export const STATION_TEXTURES = {
  earthDay: "/assets/sbqc/orbital/earth-day.jpg",
  earthNight: "/assets/sbqc/orbital/earth-night.jpg",
  earthOcean: "/assets/sbqc/orbital/earth-mask.jpg",
  /** 4096x2048 greyscale (brightness is cloud cover), downsampled from the archived 8K map. */
  earthClouds: "/assets/station/earth-clouds-4k.jpg",
  /** The previous 2048x1024 map, kept as a fallback: Core relays it, not yet the 4K one. */
  earthCloudsFallback: "/assets/sbqc/orbital/earth-clouds.png",
  /** The SBQC observatory's ISS picture. */
  iss: "/assets/sbqc/orbital/iss.png",
  /** The Moon seen from away (640x320, the archived Milky Way set). */
  moon: "/assets/archives/milky-way/moon.jpg",
} as const;

/** Québec City, the home light on the globe. */
export const HOME = { latDeg: 46.81, lonDeg: -71.21 } as const;
