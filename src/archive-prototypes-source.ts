export const PROTOTYPES_SOURCE_URL = "/assets/ports/archive-prototypes-v2.json";
export const PROTOTYPES_SOURCE_LEGACY_URL = "/assets/ports/archive-prototypes.json";
export type PrototypeKind = "blender-level1" | "spline-flight";
export type PrototypeVector = [number, number, number];
export interface ArchivePrototypesSource {
  schema: "graphysx.archive-prototypes/v2";
  models: Record<"level1" | "plane", { id: string; url: string }>;
  level1: {
    sourceSha256: string; authoredVertices: number; authoredPolygons: number; evaluatedVertices: number; evaluatedTriangles: number;
    bounds: { min: PrototypeVector; max: PrototypeVector };
    camera: { position: PrototypeVector; forward: PrototypeVector; up: PrototypeVector; lens: number; fov: number; near: number; far: number };
    lamp: { position: PrototypeVector; color: PrototypeVector; distance: number; energy: number }; hostSceneRecovered: boolean;
  };
  spline: { sourcePoints: PrototypeVector[]; points: PrototypeVector[]; speed: number; loop: boolean; orientToPath: boolean; constantSpeed: boolean; planeBinding: string; activation: string; sourcePolyline: string; lookAheadNodes: number; tension: number; planeFitSize: number; planeOffset: PrototypeVector };
  adapted: string[]; remaining: string[];
}
export function validatePrototypesSource(value: ArchivePrototypesSource): void {
  const vector = (p: unknown): p is PrototypeVector => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
  if (value?.schema !== "graphysx.archive-prototypes/v2" || value.level1?.evaluatedTriangles !== 11328 || value.spline?.points?.length !== 7 || value.spline.speed !== 4 || value.spline.lookAheadNodes !== .1 || value.spline.tension !== .5 || !value.spline.points.every(vector)) throw Error("Sources des prototypes invalides");
  if (!vector(value.spline.planeOffset) || !Number.isFinite(value.spline.planeFitSize) || value.spline.planeFitSize <= 0) throw Error("Pivot de l’avion invalide");
  for (const m of Object.values(value.models)) if (!m.id || !/^\/assets\/ports\/[\w-]+\.json$/.test(m.url)) throw Error("Modèle des prototypes invalide");
  const c = value.level1.camera; if (![c.position, c.forward, c.up].every(vector) || !Number.isFinite(c.fov) || c.fov <= 0 || c.fov >= 180) throw Error("Caméra source invalide");
}
