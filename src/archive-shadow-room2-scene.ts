import type { AgentWorldEntityDefinition, AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";
import type { PlatformHost } from "./platform-host";
import type { ArchiveMeshlightSettings } from "./archive-meshlight-material";
import { ROOM2_SHADOW_KERNEL, ROOM2_SHADOW_LIGHT_TAG } from "./archive-room2-shadow";
import evidence from "./content/shadow-room2.json";
import "./archive-shadow-room2.css";

const vector = (tuple: number[]): AgentWorldVector3 => [tuple[0], tuple[1], tuple[2]];
const scaled = (value: number): AgentWorldVector3 => [value, value, value];

export const SHADOW_ROOM2_ID = "archive-shadow-room2";

export function composeShadowRoom2(api: GraphysXAgentWorldApi) {
  const source = evidence.native;
  const lightPosition = vector(source.light.position);
  const shader: ArchiveMeshlightSettings = {
    id: "archive-meshlight", lightPosition, lightColor: source.light.color, parallaxStrength: .04,
    specularMultiplier: 5, specularTexture: null, shadowKernel: ROOM2_SHADOW_KERNEL,
  };
  const entities: AgentWorldEntityDefinition[] = [
    {
      id: "room2-shell", type: "mesh", label: "Salle · room2.tvm", mesh: evidence.room,
      transform: { position: vector(source.room.position), scale: scaled(source.room.scale) },
      material: {
        color: "#ffffff", texture: { id: "common-tv3dlogo-diffuse" },
        normalTexture: { id: "common-tv3dlogo-normal" }, normalScale: 1,
        shader: { ...shader, specularTexture: { id: "common-tv3dlogo-diffuse" } },
      },
      castShadow: true, receiveShadow: true, tags: ["archive", "room2-source-shell", "environment-backdrop"],
    },
    {
      id: "room2-teapot", type: "mesh", label: "Théière · CreateTeapot", mesh: evidence.teapot,
      transform: { position: vector(source.teapot.position), scale: scaled(source.teapot.scale) },
      material: { color: "#dedad2", roughness: .42, metalness: .06, shader },
      castShadow: true, receiveShadow: true, tags: ["archive", "room2-source-teapot"],
    },
    {
      id: "room2-light", type: "point-light", label: "Point lumineux · Room2", transform: { position: lightPosition },
      material: { color: source.light.color }, intensity: 380, distance: 0, marker: false, castShadow: true,
      tags: ["archive", ROOM2_SHADOW_LIGHT_TAG],
    },
    {
      id: "room2-light-sphere", type: "sphere", label: "Repère du point lumineux",
      transform: { position: lightPosition }, geometry: { radius: source.light.radius, radialSegments: 4 },
      material: { color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 1 }, castShadow: false, receiveShadow: false,
      tags: ["archive", "room2-light-marker"],
    },
    { id: "room2-inspection-fill", type: "ambient-light", label: "Éclairage d’inspection", intensity: .15, material: { color: "#ffffff" } },
  ];
  return api.create({
    schema: "graphysx.agent-world/v2", id: SHADOW_ROOM2_ID, label: "Salle d’ombres Room2",
    environment: {
      background: "#17202d", ground: { visible: false, color: "#384752", grid: false, gridColor: "#4b5964", size: 50 },
      lighting: { source: "studio", intensity: .13, yawDegrees: 0, backgroundIntensity: 0, backgroundBlur: 0 },
      envelope: { cameraFar: 1500, fogNear: 1000, fogFar: 1500 },
    }, entities,
  });
}

export function frameShadowRoom2(host: PlatformHost) {
  const [x, y, z] = evidence.native.camera.position;
  host.frameView([x, y, -z], vector(evidence.native.camera.target), 0);
}

/** Studio view controls for the original UpdateScene orbit. */
export function mountShadowRoom2Camera(container: HTMLElement, host: PlatformHost): () => void {
  const source = evidence.native.camera;
  const target = vector(source.target);
  const keys = new Set<string>();
  const listeners = new AbortController();
  const { signal } = listeners;
  let yaw = source.yawStartDegrees;

  const controls = document.createElement("div");
  controls.className = "gx-room2-camera";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Caméra Room2");

  const showOrbit = (): void => {
    const radians = yaw * Math.PI / 180;
    host.frameView([Math.sin(radians) * source.orbitRadius, source.position[1], -Math.cos(radians) * source.orbitRadius], target, 0);
    host.requestRender();
  };
  const turn = (degrees: number): void => {
    yaw = (yaw + degrees) % 360;
    showOrbit();
  };
  const button = (label: string, action: () => void): HTMLButtonElement => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", action, { signal });
    controls.append(element);
    return element;
  };
  const left = button("← A", () => turn(15));
  left.setAttribute("aria-label", "Orbite Room2 à gauche");
  left.setAttribute("aria-keyshortcuts", "A");
  button("Vue de départ", () => {
    keys.clear();
    yaw = source.yawStartDegrees;
    frameShadowRoom2(host);
    host.requestRender();
  });
  const right = button("D →", () => turn(-15));
  right.setAttribute("aria-label", "Orbite Room2 à droite");
  right.setAttribute("aria-keyshortcuts", "D");

  const clear = (): void => keys.clear();
  const inStudio = (): boolean => host.mode === "editor" && host.world.getClock().worldId === SHADOW_ROOM2_ID;
  window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();
    if ((key !== "a" && key !== "d") || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
        || !inStudio() || !controls.getClientRects().length || host.editor?.isTransforming()
        || (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], [aria-modal=true]"))) return;
    event.preventDefault();
    if (event.repeat || keys.has(key)) return;
    keys.add(key);
    showOrbit();
  }, { signal });
  window.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()), { signal });
  window.addEventListener("blur", clear, { signal });
  container.addEventListener("focusin", event => {
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], [aria-modal=true]")) clear();
  }, { signal });
  document.addEventListener("visibilitychange", clear, { signal });
  const unsubscribe = host.subscribeFrame(delta => {
    if (!keys.size) return;
    if (!inStudio() || host.editor?.isTransforming()) { clear(); return; }
    if (keys.has("a") !== keys.has("d")) turn(delta * 1000 * source.yawDegreesPerMillisecond * (keys.has("a") ? 1 : -1));
  });
  container.append(controls);

  return () => {
    listeners.abort();
    unsubscribe();
    controls.remove();
  };
}
