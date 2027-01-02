import type { AgentWorldDayNight, AgentWorldEntityDefinition } from "./agent-world-runtime";

// Clock.h and Clock.cpp use virtual milliseconds per real millisecond.
const cycleSeconds = 86_400_000 / 2000 / 1000;

/** Offset a preview against the existing world clock without advancing the cube or emitters. */
export function atmelAtmosphere(phase = 0, elapsed = 0): AgentWorldDayNight {
  const phaseOffset = ((phase - elapsed / cycleSeconds) % 1 + 1) % 1;
  const lighting = { source: "sky" as const, yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 };
  return {
    cycleSeconds, phaseOffset,
    day: { sky: "lostvalley", background: "#a3b8c6", lighting: { ...lighting, intensity: 1 } },
    night: { sky: "clearnight", background: "#1d2a38", lighting: { ...lighting, intensity: .6 } },
  };
}

/** CLWater::AddFloor covers the entire 4096-unit landscape in CUBX_MODE. */
export function atmelWater(scale: number): AgentWorldEntityDefinition {
  return {
    id: "atmel-water", type: "water", parentId: "atmel-main", label: "CubX · eau et reflets",
    transform: { position: [0, 85 * scale, 0] },
    water: {
      profile: "tv3d-selector", size: 4096 * scale, rippleScale: 16, flowSpeed: .5,
      color: "#164e65", distortionScale: .75, opacity: 1, reflectance: .16, tintStrength: .18,
      tintDistance: 1100 * scale, reflectionResolution: 256,
    },
    tags: ["source-water-plane", "tv3d-water-optics-adapter", "environment-backdrop"],
  };
}
