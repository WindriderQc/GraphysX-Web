import library from "./content/object-library-placements.json";
import recovery from "./content/object-library-recovered.json";
import { DOMINUS_WORLD_ID, sourceRecordTags, xmlPrimitive, type XmlPositionDocument } from "./archive-xml-worlds-scene";
import { modelMaterialSlotId } from "./agent-world-model-materials";
export const libraryEntries = library.entries;
import { GRAPHYSX_AGENT_WORLD_ASSET_CATALOG } from "./agent-world-asset-catalog";
import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";

export const DOMINUS_SOURCE_URL = "/assets/ports/archive-dominus.json";
export { DOMINUS_WORLD_ID };
export const objectLibraryDocument: XmlPositionDocument = {
  id: "object-library", label: "ObjectLibrary", sourceXmlBase64: library.sourceXmlBase64, objects: library.entries,
};
export type DominusModel = { id: string; name: string; family: string; url: string; source: string; sourceSha256: string; recovery: string; colorKey: boolean; bounds: { min: number[]; max: number[]; size: number[] }; vertices: number; triangles: number };
export type DominusSource = { schema: string; models: DominusModel[]; textures: { url: string; runtimeColorKey: string | null }[]; portPlacements: { name: string; position: number[]; rotation: number[]; scale: number[] }[]; evidence: { faithful: string[]; adapted: string[]; unestablished: string[] } };
export type DominusView = "source" | "models" | "library" | "variants";
export const dominusRoot = (view: DominusView) => `dominus-${view === "variants" ? "library" : view}`;
const tuple = (values: number[]) => values as AgentWorldVector3;
type SupplementalModel = {
  relation: "same-model" | "alternate-format" | "alternate-draft" | "alternate-dominus";
  source: string; modelId?: string; assetId?: string; url?: string;
  format?: "gltf";
  bounds?: { min: number[]; max: number[]; size: number[] };
  license?: { credit: string; id: string; url: string };
  opacities?: {meshName: string; materialName: string; materialIndex: number; opacity: number}[];
};
const recovered = recovery.entries as Record<string, SupplementalModel>;
export const isLibraryView = (view: DominusView) => view === "library" || view === "variants";
export function libraryReference(entry: typeof libraryEntries[number]) {
  const record = entry.record;
  if (record.action !== "DUPLICATE") return record;
  const target = libraryEntries.find(item => item.record.name === record.pathToMesh);
  if (!target) throw Error("Cible de duplication absente pour " + record.name);
  return target.record;
}

export function libraryFile(entry: typeof libraryEntries[number]) {
  return libraryReference(entry).pathToMesh.replace(/\\+/g, "\\");
}
export function libraryAvailability(entry: typeof libraryEntries[number], view: DominusView): "source" | "variant" | "missing" {
  const supplement = recovered[entry.record.name];
  if (entry.kind !== "missing" || supplement?.relation === "same-model") return "source";
  return view === "variants" && supplement ? "variant" : "missing";
}
export const libraryCounts = (view: DominusView) => ({
  source: libraryEntries.filter(entry => libraryAvailability(entry, view) === "source").length,
  variants: libraryEntries.filter(entry => libraryAvailability(entry, view) === "variant").length,
  missing: libraryEntries.filter(entry => libraryAvailability(entry, view) === "missing").length,
});

function modelEntity(model: DominusModel, parentId: string, id: string, fitSize: number, sourcePivot: boolean, xMesh = false): AgentWorldEntityDefinition {
  const asset = GRAPHYSX_AGENT_WORLD_ASSET_CATALOG.find(a => a.url === model.url);
  if (!asset) throw new Error(`Dominus model is not registered: ${model.id}`);
  const center = model.bounds.min.map((n, axis) => (n + model.bounds.max[axis]) / 2), span = Math.max(...model.bounds.size);
  const alphaTest = xMesh ? recovery.xMesh.alphaReference / 255 : model.colorKey ? .04 : undefined;
  return { id, parentId, type: "model", label: model.name, asset: { id: asset.id, fitSize, ...(alphaTest && { alphaTest }), ...(model.colorKey ? { colorKey: "#ff00ff", colorKeyTolerance: .04 } : {}) },
    transform: { position: sourcePivot ? tuple([center[0], center[1], -center[2]]) : [0, fitSize * model.bounds.size[1] / span / 2, 0] },
    tags: ["archive", `source:${model.source}`, `dominus-model:${model.id}`, `dominus-family:${model.family}`, model.recovery] };
}

export function buildDominus(source: DominusSource, view: DominusView = "source"): AgentWorldDefinition {
  if (source.schema !== "graphysx.archive-dominus/v1" || source.models.length !== 65) throw new Error("Unknown Dominus source record");
  const entities: AgentWorldEntityDefinition[] = [
    { id: "dominus-fill", type: "ambient-light", label: "Lumière de visite", material: { color: "#ffffff" }, intensity: 1.35, tags: ["adapted-lighting"] },
    { id: "dominus-key", type: "directional-light", label: "Lumière d’inspection", material: { color: "#ffffff" }, intensity: 2.5, transform: { position: [20, 50, 30] }, tags: ["adapted-lighting"] },
    { id: "dominus-source", type: "group", label: "ObjectLibrary · 28 placements d’origine", visible: view !== "models", tags: ["archive", "source:ObjectLibrary.xml"] },
    { id: "dominus-library", type: "group", label: "ObjectLibrary · complément de la grille", visible: isLibraryView(view), tags: ["archive", "source:ObjectLibrary.xml"] },
    { id: "dominus-models", type: "group", label: "65 modèles · galerie d’inspection actuelle", visible: view === "models", tags: ["archive", "adapted:inspection-layout"] },
    { id: "dominus-gallery-floor", parentId: "dominus-models", type: "plane", label: "Fond de galerie adapté", geometry: { width: 65, height: 59 }, transform: { position: [0, -.05, 3.5], rotationDegrees: [-90, 0, 0] }, material: { color: "#d8d9c7", roughness: .95 }, tags: ["adapted:inspection-stage"] },
  ];
  // The port and the full library share the same editable source pivots.
  for (const placement of libraryEntries) {
    const { record, kind, port, family } = placement;
    const target = libraryReference(placement);
    const duplicate = target !== record;
    const xMesh = target.action === "XMESH";
    const key = record.name.toLowerCase(), parentId = "dominus-source-" + key, id = parentId + "-model";
    const supplement = recovered[record.name], sameModel = supplement?.relation === "same-model";
    const [x,y,z] = record.position, [rx,ry,rz] = record.rotation;
    entities.push({ id: parentId, parentId: port ? "dominus-source" : "dominus-library", type: "group",
      label: record.name + (kind === "missing" && !sameModel ? " · référence source" : " · placement source"),
      transform: { position: [x,y,-z], rotationDegrees: [rx,-ry,-rz], scale: kind === "primitive" ? [1,1,1] : tuple(target.scale) },
      tags: ["archive", "source:ObjectLibrary.xml", "library:" + (sameModel ? "recovered" : kind), "family:" + family,
        ...(duplicate ? ["xml-duplicate-of:dominus-source-" + target.name.toLowerCase()] : []), ...sourceRecordTags(record)] });
    if (kind === "missing") {
      if (!supplement) continue;
      let entry: AgentWorldEntityDefinition;
      if (supplement.modelId) {
        const model = source.models.find(m => m.id === supplement.modelId)!;
        entry = modelEntity(model, parentId, id, Math.max(...model.bounds.size), true, xMesh);
      } else {
        const bounds = supplement.format === "gltf" ? supplement.bounds : undefined;
        entry = { id, parentId, type: "model", asset: { id: supplement.assetId, url: supplement.url, format: supplement.format ?? "graphysx-mesh-json",
          ...(bounds ? { fitSize: Math.max(...bounds.size) } : {}) },
          ...(bounds ? { transform: { position: tuple(bounds.min.map((value, axis) => (value + bounds.max[axis]) / 2)) } } : {}),
          modelMaterialOverrides: Object.fromEntries((supplement.opacities ?? []).map(m => [modelMaterialSlotId(m.meshName,0,m.materialName,m.materialIndex), {opacity:m.opacity}])) };
      }
      entry.label = record.name + (sameModel ? " · TVM retrouvé" : " · variante archivée");
      entry.visible = sameModel || view === "variants";
      entry.tags = [...new Set([...(entry.tags ?? []), "archive", "source:" + supplement.source, sameModel ? "library-recovered" : "library-variant", supplement.relation])];
      if (supplement.license) entry.tags.push("credit:" + supplement.license.credit, "license:" + supplement.license.id, "license-url:" + supplement.license.url);
      entities.push(entry);
      continue;
    }
    if (kind === "primitive") entities.push(xmlPrimitive(record,id,parentId,record.textureName === "Damier" ? "checker" : "two-way"));
    else if (kind === "dominus") {
      const model = source.models.find(m => m.id === key);
      if (!model) throw new Error("Unknown source placement " + record.name);
      entities.push(modelEntity(model, parentId, id, Math.max(...model.bounds.size), true, xMesh));
    } else if (key === "prisme") {
      entities.push({ id, parentId, label: record.name, type: "mesh", mesh: structuredClone(library.prism), material: { color: "#c8c8c8" } });
    } else if (key === "airplane") {
      entities.push({ id, parentId, label: record.name, type: "model", asset: { url: library.airplane, format: "graphysx-mesh-json" } });
    } else throw Error("Unsupported library entry " + record.name);
  }
  const sourceMin = [Infinity, Infinity, Infinity], sourceMax = [-Infinity, -Infinity, -Infinity];
  for (const p of source.portPlacements) {
    const model = source.models.find(m => m.id === p.name.toLowerCase())!;
    for (let axis = 0; axis < 3; axis++) {
      const sign = axis === 2 ? -1 : 1, values = [model.bounds.min[axis], model.bounds.max[axis]].map(n => (p.position[axis] + p.scale[axis] * n) * sign);
      sourceMin[axis] = Math.min(sourceMin[axis], ...values); sourceMax[axis] = Math.max(sourceMax[axis], ...values);
    }
  }
  entities.push({ id: "dominus-source-floor", visible: view === "source", parentId: "dominus-source", type: "plane", label: "Fond de visite adapté", geometry: { width: sourceMax[0] - sourceMin[0] + 3, height: sourceMax[2] - sourceMin[2] + 3 }, transform: { position: [(sourceMin[0] + sourceMax[0]) / 2, sourceMin[1] - .08, (sourceMin[2] + sourceMax[2]) / 2], rotationDegrees: [-90, 0, 0] }, material: { color: "#d8d9c7", roughness: .95 }, tags: ["adapted:inspection-stage"] });
  source.models.forEach((model, index) => {
    const parentId = `dominus-gallery-${model.id}`;
    entities.push({ id: parentId, parentId: "dominus-models", type: "group", label: model.name, transform: { position: [index % 9 * 7 - 28, 0, Math.floor(index / 9) * 7 - 21] }, tags: ["archive", "adapted:inspection-layout", `dominus-family:${model.family}`] },
      modelEntity(model, parentId, parentId + "-model", 4.5, false));
  });
  return { schema: "graphysx.agent-world/v2", id: DOMINUS_WORLD_ID, label: "Dominus · modèles et placements retrouvés", environment: { background: "#d4dee0", sky: "clearblue", envelope: { fogNear: 300, fogFar: 800, cameraFar: 1200 }, ground: { visible: false, size: 145, color: "#d8d9c7", grid: false, gridColor: "#a9b1a4" } }, entities };
}

export function dominusViewCommands(view: DominusView) {
  const visibility = {
    "dominus-source": view !== "models",
    "dominus-models": view === "models",
    "dominus-library": isLibraryView(view),
    "dominus-source-floor": view === "source",
    ...Object.fromEntries(Object.entries(recovered).filter(([,item]) => item.relation !== "same-model").map(([name]) => ["dominus-source-"+name.toLowerCase()+"-model",view === "variants"])),
  };
  return Object.entries(visibility).map(([id, visible]) => ({ op: "update" as const, id, patch: { visible } }));
}
