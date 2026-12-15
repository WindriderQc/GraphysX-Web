import type { ImprezaSource, ImprezaVector } from "./impreza-source";
export const SELECTORS_SOURCE_URL = "/assets/ports/archive-selectors-v2.json";
export const SELECTOR_TV3D_TERRAIN_URL = "/assets/ports/impreza/models/garage-tv3d-terrain.json";
export const SELECTOR_TV3D_TERRAIN = { origin: -50, step: 256, samples: 101 } as const;
export const SELECTOR_SKY_IDS = ["clearblue", "skyx", "clearnight", "lostvalley", "winter"] as const;
export type SelectorSkyId = typeof SELECTOR_SKY_IDS[number];
export type SelectorKind = "sky-selector" | "car-selector";
type Camera = { position: ImprezaVector; target: ImprezaVector; fov: number; near: number; far: number };
export type ArchiveSelectorsSource = {
  schema: "graphysx.archive-selectors/v1";
  skies: { id: SelectorSkyId; name: string; label: string; icon: { id: string; url: string }; sourcePosition: ImprezaVector; faces: string[] }[];
  sky: { iconSize: number; rotationDegreesPerSecond: number; camera: Camera; panorama: { position: ImprezaVector; target: ImprezaVector; aim: ImprezaVector; radius: number; adaptedDegreesPerSecond: number } };
  car: {
    models: Pick<ImprezaSource["models"], "chassis" | "leftWheel" | "rightWheel">; vehicle: ImprezaSource["vehicle"];
    spawn: ImprezaVector; quantity: number; selectionCallback: "empty"; camera: Camera;
    /** Populated only for the separate TV3D terrain visit. */
    tv3dHeights?: number[];
    terrain: { heightmap: string; texture: string; size: number; heightScale: number; width: number; height: number; samples: number; encodedHeights: string };
    water: { height: number; extent: [number, number, number, number]; distortionTexture: string; repeat: [number, number]; amplitude?: number; clipOffset?: number; bumpSpeed?: [number, number] };
  };
};
export const isSelectorSky = (value: unknown): value is SelectorSkyId => typeof value === "string" && SELECTOR_SKY_IDS.some(id => id === value);
export function selectorHeights(source: ArchiveSelectorsSource): number[] {
  const bytes = atob(source.car.terrain.encodedHeights);
  if (bytes.length !== source.car.terrain.samples ** 2) throw Error("Relief du sélecteur invalide");
  return Array.from(bytes, value => value.charCodeAt(0) / 255);
}
export function selectorTv3dHeights(payload: unknown): number[] {
  const vertices = (payload as { meshes?: Array<{ positions?: unknown[] }> } | null)?.meshes?.[0]?.positions;
  const { samples } = SELECTOR_TV3D_TERRAIN;
  if (!Array.isArray(vertices) || vertices.length !== samples ** 2 * 3) throw Error("Relief TV3D incomplet");
  const heights: number[] = [];
  for (let i = 1; i < vertices.length; i += 3) {
    const height = vertices[i];
    if (typeof height !== "number" || !Number.isFinite(height)) throw Error("Hauteur TV3D invalide");
    heights.push(height);
  }
  return heights;
}
export function validateSelectorsSource(source: ArchiveSelectorsSource): void {
  if (source.schema !== "graphysx.archive-selectors/v1" || source.skies?.length !== 5 || source.skies.some((s, i) => s.id !== SELECTOR_SKY_IDS[i])
    || source.car?.quantity !== 1 || source.car.selectionCallback !== "empty" || source.car.vehicle?.wheels?.length !== 4
    || source.sky?.iconSize !== 50 || source.car.terrain?.samples !== 129) throw Error("Sources des sélecteurs invalides");
  selectorHeights(source);
}
