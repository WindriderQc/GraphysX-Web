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
  earthClouds: "/assets/sbqc/orbital/earth-clouds.png",
} as const;

/** Québec City, the home light on the globe. */
export const HOME = { latDeg: 46.81, lonDeg: -71.21 } as const;
