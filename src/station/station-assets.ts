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
  /** 4096x2048 greyscale (brightness is cloud cover), downsampled from the archived 8K map
   * (public/assets/archives/milky-way/earth-clouds.jpg) with Lanczos on 20 December 2026. */
  earthClouds: "/assets/station/earth-clouds-4k.jpg",
  /** The previous 2048x1024 map, kept as a fallback: Core relays it, not yet the 4K one. */
  earthCloudsFallback: "/assets/sbqc/orbital/earth-clouds.png",
  /** The SBQC observatory's ISS picture. */
  iss: "/assets/sbqc/orbital/iss.png",
  /**
   * The Moon at 4096x2048: NASA Scientific Visualization Studio, CGI Moon Kit, LRO LROC WAC
   * colour mosaic (lroc_color_poles_4k), public domain, svs.gsfc.nasa.gov/4720. Converted
   * from the TIFF to JPEG (quality 88) on 21 December 2026.
   */
  moon: "/assets/station/moon-4k.jpg",
  /**
   * The Milky Way at 4096x2048, in celestial (J2000 equatorial) coordinates: NASA Goddard
   * Scientific Visualization Studio, Deep Star Maps 2020 (milkyway_2020_4k.exr, svs.gsfc.nasa.gov/4851),
   * built from ESA/Gaia/DPAC Gaia DR2 data; the bright stars are left out (the named ones are drawn
   * on top). Tone-mapped from the half-float EXR to JPEG (quality 86) on 22 December 2026.
   */
  milkyWay: "/assets/station/milky-way-4k.jpg",
  /** The archived 640x320 Moon, kept as a fallback while Core does not relay the 4K one. */
  moonFallback: "/assets/archives/milky-way/moon.jpg",
} as const;

/** Québec City, the home light on the globe. */
export const HOME = { latDeg: 46.81, lonDeg: -71.21 } as const;
