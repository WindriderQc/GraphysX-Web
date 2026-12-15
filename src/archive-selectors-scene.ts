import type { AgentWorldDefinition, AgentWorldEntityDefinition } from "./agent-world-runtime";
import { imprezaVehicle } from "./impreza-scene";
import { imprezaWebPosition, type ImprezaVector } from "./impreza-source";
import {
  SELECTOR_TV3D_TERRAIN, SELECTOR_TV3D_TERRAIN_URL, selectorHeights,
  type ArchiveSelectorsSource, type SelectorKind, type SelectorSkyId,
} from "./archive-selectors-source";
export const SELECTOR_LIFT = 400;
export const SELECTOR_CAR = "selector-impreza";
export const selectorWorldId = (kind: SelectorKind, tv3dTerrain = false): string =>
  `archive-${kind}${tv3dTerrain && kind === "car-selector" ? "-tv3d" : ""}`;
const groundSamples = new WeakMap<ArchiveSelectorsSource, number[]>();
export function selectorGroundHeight(source: ArchiveSelectorsSource, x: number, z: number): number {
  const native = source.car.tv3dHeights;
  if (native) {
    const { origin, step, samples } = SELECTOR_TV3D_TERRAIN;
    const gx = Math.max(0, Math.min(samples - 1, (x - origin) / step));
    const gz = Math.max(0, Math.min(samples - 1, (-z - origin) / step));
    const column = Math.min(samples - 2, Math.floor(gx));
    const row = Math.min(samples - 2, Math.floor(gz));
    const u = gx - column;
    const v = gz - row;
    const i = row * samples + column;
    const a = native[i]!, b = native[i + 1]!, c = native[i + samples]!, d = native[i + samples + 1]!;
    // TV3D GetHeight follows the two triangles, which differ from bilinear interpolation.
    const y = u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
    return SELECTOR_LIFT + y;
  }
  const { size, heightScale, samples } = source.car.terrain;
  let values = groundSamples.get(source); if (!values) { values = selectorHeights(source); groundSamples.set(source, values); }
  const gx = Math.max(0, Math.min(samples - 1, (x / size + .5) * (samples - 1))), gz = Math.max(0, Math.min(samples - 1, (z / size + .5) * (samples - 1)));
  const x0 = Math.floor(gx), z0 = Math.floor(gz), x1 = Math.min(samples - 1, x0 + 1), z1 = Math.min(samples - 1, z0 + 1);
  const a = values[z0 * samples + x0] * (1 - gx + x0) + values[z0 * samples + x1] * (gx - x0);
  const b = values[z1 * samples + x0] * (1 - gx + x0) + values[z1 * samples + x1] * (gx - x0);
  return SELECTOR_LIFT + (a * (1 - gz + z0) + b * (gz - z0)) * heightScale;
}
/** Keep fitted/following views above the recovered terrain, including intervening hills. */
export function selectorClearCamera(source: ArchiveSelectorsSource, camera: ImprezaVector, target: ImprezaVector): ImprezaVector {
  let rise = 0;
  const native = SELECTOR_TV3D_TERRAIN;
  const min = source.car.tv3dHeights ? native.origin : -source.car.terrain.size / 2;
  const max = source.car.tv3dHeights ? native.origin + native.step * (native.samples - 1) : -min;
  for (let i = 1; i <= 32; i++) {
    const t = i / 32, point = target.map((v, axis) => v + (camera[axis] - v) * t);
    if (point[0] < min || point[0] > max || -point[2] < min || -point[2] > max) continue;
    rise = Math.max(rise, (selectorGroundHeight(source, point[0], point[2]) + .4 - point[1]) / t);
  }
  return [camera[0], camera[1] + rise, camera[2]];
}
export function selectorCarPoses(source: ArchiveSelectorsSource, drop: boolean): Record<string, ImprezaVector> {
  const position = imprezaWebPosition(source.car.spawn).map(v => v || 0) as ImprezaVector; position[1] = drop ? position[1] + SELECTOR_LIFT : selectorGroundHeight(source, position[0], position[2]) + .9;
  return Object.fromEntries([[SELECTOR_CAR, position], ...source.car.vehicle.wheels.map(w => [SELECTOR_CAR + "-" + w.id, position.map((v, i) => v + imprezaWebPosition(w.sourcePosition)[i]) as ImprezaVector])]);
}
export function buildSelectorScene(source: ArchiveSelectorsSource, kind: SelectorKind, sky: SelectorSkyId = "clearblue"): AgentWorldDefinition {
  const common: AgentWorldEntityDefinition[] = [
    { id: "selector-ambient", type: "ambient-light", intensity: kind === "sky-selector" ? 1.5 : .9, material: { color: "#ffffff" } },
    { id: "selector-sun", type: "directional-light", intensity: kind === "sky-selector" ? .6 : 2.4, transform: { position: [50, kind === "sky-selector" ? 200 : 460, 90] }, material: { color: "#fff3df" } },
  ];
  if (kind === "sky-selector") return {
    schema: "graphysx.agent-world/v2", id: selectorWorldId(kind), label: "Les cinq ciels · sélecteur C++",
    environment: { background: "#091c29", sky: null, ground: { visible: false, grid: false, size: 400, color: "#17333d", gridColor: "#45616a" }, envelope: { cameraFar: 4000, fogNear: 3000, fogFar: 3900 }, lighting: { source: "sky", intensity: .5, yawDegrees: 0, backgroundIntensity: 1, backgroundBlur: 0 } },
    entities: [...common, ...source.skies.map(s => ({ id: `selector-icon-${s.id}`, label: `${s.label} · cube C++`, type: "model" as const,
      asset: { ...s.icon, format: "graphysx-mesh-json" as const, fitSize: 50 }, transform: { position: imprezaWebPosition(s.sourcePosition) },
      behaviors: [{ id: "source-icon-spin", type: "spin" as const, axis: "y" as const, speedDegrees: -source.sky.rotationDegreesPerSecond }], tags: ["archive-selector", "sky-selector-icon", `selector-sky-${s.id}`] })),
      { id: "selector-camera-aim", label: "CameraAim C++ · masqué", type: "box", visible: false, geometry: { width: 10, height: 10, depth: 10 }, transform: { position: [10, 0, -10] }, tags: ["source-camera-aim"] }],
  };
  const poses = selectorCarPoses(source, false), model = (key: keyof ArchiveSelectorsSource["car"]["models"]) => ({ id: source.car.models[key].id, url: source.car.models[key].url, format: "graphysx-mesh-json" as const });
  const tv3dTerrain = !!source.car.tv3dHeights;
  const terrain: AgentWorldEntityDefinition = tv3dTerrain ? {
    id: "selector-terrain", type: "model", label: "Relief original TV3D · 25 600 × 25 600",
    transform: { position: [0, SELECTOR_LIFT, 0] },
    asset: { url: SELECTOR_TV3D_TERRAIN_URL, format: "graphysx-mesh-json" },
    physics: { mode: "static", collider: "trimesh" },
    tags: ["archive-selector", "source-tv3d-landscape", "environment-backdrop", "presentation-lift-400"],
  } : {
    id: "selector-terrain", label: "height.jpg · terrain du sélecteur", type: "terrain", transform: { position: [0, SELECTOR_LIFT, 0] },
    terrain: { heights: selectorHeights(source), size: source.car.terrain.size, segments: source.car.terrain.samples - 1, heightScale: source.car.terrain.heightScale, heightOffset: 0, flattenRadius: 0, flattenFalloff: 0 },
    material: { color: "#ffffff", roughness: 1, texture: { id: "selector-ground", repeat: [10, 10] } },
    tags: ["archive-selector", "source-height-image", "environment-backdrop", "presentation-lift-400"],
  };
  return {
    schema: "graphysx.agent-world/v2", id: selectorWorldId(kind, tv3dTerrain), label: tv3dTerrain ? "Garage Impreza · Relief TV3D" : "Garage Impreza · sélecteur C++",
    environment: { background: "#b2c9d1", sky, ground: { visible: false, grid: false, size: 100, color: "#788775", gridColor: "#a2b5a1" }, physics: { gravity: [0, -9.81, 0] }, envelope: { cameraFar: 2500, fogNear: 700, fogFar: 2300 },
      lighting: { source: "hdri", hdri: "studio-small-08", intensity: .65, yawDegrees: -25, backgroundIntensity: 1, backgroundBlur: 0 } },
    entities: [...common,
      terrain,
      { id: SELECTOR_CAR, label: "Impreza · châssis d’origine", type: "model", asset: model("chassis"), transform: { position: poses[SELECTOR_CAR] }, physics: { mode: "dynamic", mass: source.car.vehicle.mass, collider: "convex-hull" },
        steering: { vehicle: imprezaVehicle(source.car, SELECTOR_CAR) }, tags: ["archive-selector", "selector-car-part", "native-tvm", "settled-preview-adapter"] },
      ...source.car.vehicle.wheels.map(w => ({ id: `${SELECTOR_CAR}-${w.id}`, label: `Impreza · roue ${w.id.toUpperCase()}`, type: "model" as const, asset: model(w.model), transform: { position: poses[`${SELECTOR_CAR}-${w.id}`] }, tags: ["archive-selector", "selector-car-part", "native-tvm"] })),
      { id: "selector-native-water", label: "Eau du garage · reflets et réfraction", type: "water", transform: { position: [0, SELECTOR_LIFT + source.car.water.height, 0] },
        water: {
          profile: "tv3d-selector", size: source.car.water.extent[2] - source.car.water.extent[0],
          rippleScale: source.car.water.repeat[0], flowSpeed: source.car.water.bumpSpeed?.[0] ?? .5,
          color: "#164e65", distortionScale: .75, opacity: 1, reflectance: .16, tintStrength: .18,
          tintDistance: 1100, reflectionResolution: 384,
        },
        tags: ["archive-selector", "source-water-plane", "tv3d-water-optics-adapter", "environment-backdrop", "presentation-lift-400"] },
      { id: "selector-modern-water", label: "Eau animée · rendu actuel adapté", type: "water", visible: false, transform: { position: [0, SELECTOR_LIFT + source.car.water.height, 0] },
        water: { size: 2000, color: "#1d6d83", distortionScale: 2.6, rippleScale: 10, flowSpeed: .5, opacity: .8, reflectionResolution: 256 }, tags: ["archive-selector", "current-water-adapter", "environment-backdrop", "presentation-lift-400"] },
    ],
  };
}
