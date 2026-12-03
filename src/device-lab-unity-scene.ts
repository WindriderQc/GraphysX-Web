import { Euler, Quaternion, Vector3 } from "three";
import type { AgentWorldDefinition, AgentWorldEntityDefinition } from "./agent-world-runtime";

export type UnityDeviceKey = "serialcomm" | "arduinoctrl";
type Vec3 = [number, number, number];
type RGBA = [number, number, number, number];
export type UnityDeviceObject = {
  id: string; name: string; active: boolean; componentTypes: number[];
  transform: { id: string; parentId: string | null; rect: boolean; position: Vec3; quaternion: [number, number, number, number]; scale: Vec3 };
  mesh?: { fileId: string; guid: string };
  renderer?: { enabled: boolean; materials: Array<{ fileId: string; guid: string }> };
  camera?: { fov: number; near: number; far: number; orthographic: boolean; background: RGBA };
  light?: { kind: number; color: RGBA; intensity: number };
  scripts: Array<{ name: string; guid: string; fields: Record<string, string> }>;
};
export type UnityDeviceScene = { key: UnityDeviceKey; label: string; objects: UnityDeviceObject[]; environment: { ambientSky: RGBA; ambientIntensity: number } };
export type UnityDeviceSources = { schema: "graphysx.unity-device-scenes/v1"; scenes: UnityDeviceScene[]; materials: Record<string, { color: RGBA; emission: RGBA; metallic: number; smoothness: number }> };
export const unityEntityId = (key: UnityDeviceKey, id: string) => `unity-${key}-${id}`;
export const unityPosition = ([x, y, z]: Vec3): Vec3 => [x, y, -z];
/** Reflect the Unity basis, including orientation, rather than negating Euler angles. */
export const unityQuaternion = ([x, y, z, w]: [number, number, number, number]) => new Quaternion(-x, -y, z, w).normalize();
export const unityColor = (color: RGBA) => "#" + color.slice(0, 3).map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
export function unityCamera(scene: UnityDeviceScene) {
  const object = scene.objects.find(o => o.camera)!;
  const position = new Vector3(...unityPosition(object.transform.position));
  const forward = new Vector3(0, 0, -1).applyQuaternion(unityQuaternion(object.transform.quaternion));
  return { ...object.camera!, position, forward };
}
export function buildUnityDeviceScene(source: UnityDeviceSources, key: UnityDeviceKey): AgentWorldDefinition {
  const scene = source.scenes.find(s => s.key === key);
  if (source.schema !== "graphysx.unity-device-scenes/v1" || !scene || scene.objects.length !== (key === "serialcomm" ? 6 : 16)) throw Error("Composition Unity invalide");
  const entities: AgentWorldEntityDefinition[] = scene.objects.map(o => {
    const rotation = new Euler().setFromQuaternion(unityQuaternion(o.transform.quaternion), "XYZ");
    const id = unityEntityId(key, o.id), button = o.scripts.find(s => s.name === "ManetteLink" && s.fields.isButton === "1");
    const tags = ["unity-device", `unity-source-${o.id}`, o.mesh ? "unity-mesh" : "unity-reference", ...(o.transform.rect ? ["unity-ui-adapter"] : [])];
    const mat = source.materials[o.renderer?.materials[0]?.guid ?? ""];
    return { id, label: o.name, type: o.mesh ? o.mesh.fileId === "10202" ? "box" : "sphere" : "group",
      ...(o.transform.parentId ? { parentId: unityEntityId(key, o.transform.parentId) } : {}),
      transform: { position: unityPosition(o.transform.position), rotationDegrees: [rotation.x, rotation.y, rotation.z].map(v => v * 180 / Math.PI) as Vec3,
        // Screen-space Canvas scale is populated by Unity at runtime, not a 3D size.
        scale: o.transform.rect && o.transform.scale.every(v => v === 0) ? [1, 1, 1] : o.transform.scale },
      ...(o.mesh ? { geometry: o.mesh.fileId === "10202" ? { width: 1, height: 1, depth: 1 } : { radius: .5, radialSegments: 32 },
        material: mat ? { color: unityColor(mat.color), emissive: unityColor(mat.emission), emissiveIntensity: 1, metalness: mat.metallic, roughness: 1 - mat.smoothness } : { color: "#ffffff", emissive: "#000000", emissiveIntensity: 0, roughness: .5, metalness: 0 },
        visible: o.active && !!o.renderer?.enabled && !button } : { visible: o.active }), tags };
  });
  entities.push({ id: `unity-${key}-ambient`, label: "Unity ambient sky · lighting adapter", type: "ambient-light", intensity: scene.environment.ambientIntensity, material: { color: unityColor(scene.environment.ambientSky) }, tags: ["unity-device", "unity-light-adapter"] });
  for (const o of scene.objects.filter(o => o.light)) {
    // v2 directional lights point at the world origin; place an adapter opposite the
    // reflected source forward vector. The original light transform stays above.
    const direction = new Vector3(0, 0, -1).applyQuaternion(unityQuaternion(o.transform.quaternion));
    entities.push({ id: `unity-${key}-light-${o.id}`, label: o.name + " · direction adapter", type: "directional-light", transform: { position: direction.multiplyScalar(-20).toArray() as Vec3 }, intensity: o.light!.intensity, material: { color: unityColor(o.light!.color) }, tags: ["unity-device", "unity-light-adapter"] });
  }
  return { schema: "graphysx.agent-world/v2", id: `archive-unity-${key}`, label: `${scene.label} · Unity retrouvée (simulation)`, environment: { background: unityColor(unityCamera(scene).background), sky: null, ground: { visible: false, grid: false, size: 100, color: "#313d52", gridColor: "#313d52" } }, entities };
}
