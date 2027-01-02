import type { AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldCommand } from "./agent-world-runtime";
import type { DeviceLabState } from "./input-device-lab";
import atmelIo from "./content/atmel-io-controls-source.json";
export const DEVICE_WORLD = "archive-device-lab";
export const DEVICE_SOURCE = "/assets/ports/device-lab-v2.json";
/** The first published provenance stays available at its original immutable URL. */
export const DEVICE_SOURCE_PREVIOUS = "/assets/ports/device-lab.json";
export const UNITY_DEVICE_SOURCE = "/assets/ports/unity-device-scenes.json";
export const DEVICE_IMAGES = { ring: "/assets/device-lab/Circle-Thick-Purple-300x300.png", target: "/assets/device-lab/CenterTarget.png", opened: "/assets/device-lab/OpenedIcon.bmp", closed: "/assets/device-lab/ClosedIc.bmp" };
export const ATMEL_IO_STRIP = "lab-atmel-io-strip";
const ATMEL_IO_SCALE = .01;
const BENCH_BODY = "lab-bench-body";
export const atmelIoImageId = (index: number, open: boolean) => `lab-atmel-io-${index}-${open ? "open" : "closed"}`;

function atmelIoStrip(): AgentWorldEntityDefinition[] {
  const { count, firstX, spacing, y, z, colorKey } = atmelIo.billboard;
  const scale = ATMEL_IO_SCALE;
  const entities: AgentWorldEntityDefinition[] = [{
    id: ATMEL_IO_STRIP, label: "Atmel 2003 · huit commandes d’origine", type: "group", visible: false,
    transform: { position: [0, y * scale, -z * scale] }, tags: ["device-indicator", "atmel-source-layout"],
  }];
  for (let index = 0; index < count; index++) {
    const id = `lab-atmel-switch-${index}`;
    entities.push({
      id, label: `Commande IO ${index}`, type: "group", parentId: ATMEL_IO_STRIP,
      transform: { position: [(firstX + index * spacing) * scale, 0, 0], scale: [scale, scale, scale] },
      tags: ["atmel-source-switch"],
    });
    for (const open of [false, true]) {
      entities.push({
        id: atmelIoImageId(index, open), type: "model", parentId: id,
        label: `IO ${index} · ${open ? "ouverte" : "fermée"}`, visible: !open, castShadow: false,
        asset: { url: (open ? atmelIo.open : atmelIo.closed).modelUrl, format: "graphysx-mesh-json", colorKey, colorKeyTolerance: 0, alphaTest: .5 },
        tags: ["atmel-source-image", "device-indicator"],
      });
    }
  }
  return entities;
}

/** Current simulation bench with a source-derived Atmel view. */
export function buildDeviceBench(): AgentWorldDefinition {
  const entities: AgentWorldEntityDefinition[] = [
    { id: "lab-fill", type: "ambient-light", intensity: 1.3, material: { color: "#d5ebff" } },
    { id: "lab-key", type: "directional-light", intensity: 2.5, transform: { position: [4, 10, 6] }, material: { color: "#fff1da" } },
    { id: BENCH_BODY, type: "group", label: "Banc de simulation", tags: ["device-indicator"] },
    { id: "lab-deck", parentId: BENCH_BODY, label: "Banc de simulation · adaptation actuelle", type: "box", geometry: { width: 9, height: .35, depth: 6 }, transform: { position: [0, -.2, 0] }, material: { color: "#263d58" } },
    { id: "lab-robot", parentId: BENCH_BODY, label: "Indicateur robot · simulation", type: "group", transform: { position: [0, .1, 1.2] }, tags: ["device-indicator"] },
    { id: "lab-chassis", parentId: "lab-robot", type: "box", geometry: { width: 1.6, height: .5, depth: 1.5 }, transform: { position: [0, .3, 0] }, material: { color: "#58dcc4" } },
    { id: "lab-front", parentId: "lab-robot", type: "cone", geometry: { radius: .3, height: .7 }, transform: { position: [0, .65, -.7], rotationDegrees: [-90, 0, 0] }, material: { color: "#ffd179" } },
    { id: "lab-pin", parentId: BENCH_BODY, label: "Sortie de test", type: "sphere", geometry: { radius: .22 }, transform: { position: [0, .8, 1.2] }, material: { color: "#46556c" }, tags: ["device-indicator"] },
    { id: "lab-sonar", parentId: "lab-robot", label: "Sonar · servo A2", type: "group", transform: { position: [0, .7, .25] }, tags: ["device-indicator"] },
    { id: "lab-sonar-arm", parentId: "lab-sonar", label: "Direction du sonar", type: "box", geometry: { width: .15, height: .14, depth: 1.25 }, transform: { position: [0, .12, -.6] }, material: { color: "#7ae6ef" } },
  ];
  for (let i = 0; i < 8; i++) entities.push({ id: `lab-io-${i}`, parentId: BENCH_BODY, label: `Sortie Atmel ${i}`, type: "cylinder", geometry: { radius: .24, height: .18 }, transform: { position: [-3.5 + i, .12, -2.2] }, material: { color: "#46556c" }, tags: ["device-indicator"] });
  for (const [i, id] of ["middle", "left", "right", "claw"].entries()) entities.push(
    { id: `lab-servo-${id}`, parentId: BENCH_BODY, label: `Servo ${id} · angle simulé`, type: "group", transform: { position: [-3 + i * 2, .3, -.3], rotationDegrees: [0, 90, 0] }, tags: ["device-indicator"] },
    { id: `lab-servo-base-${id}`, parentId: `lab-servo-${id}`, type: "cylinder", geometry: { radius: .37, height: .55 }, material: { color: "#7b8fe6" } },
    { id: `lab-servo-arm-${id}`, parentId: `lab-servo-${id}`, type: "box", geometry: { width: .17, height: .14, depth: 1.1 }, transform: { position: [0, .4, -.45] }, material: { color: "#f7d48a" } },
  );
  const bench = entities.map(entity => ({
    ...entity,
    tags: [...(entity.tags ?? []), "device-bench", "current-presentation-adapter"],
  }));
  return { schema: "graphysx.agent-world/v2", id: DEVICE_WORLD, label: "Laboratoire · instantané de simulation", environment: { background: "#101f32", sky: null, ground: { visible: false, grid: false, size: 100, color: "#182a42", gridColor: "#315570" } }, entities: [...bench, ...atmelIoStrip()] };
}
/** Patch indicator fields only; never replace a document or the user's authored geometry. */
export function deviceBenchCommands(state: DeviceLabState): AgentWorldCommand[] {
  const color = (id: string, on: boolean): AgentWorldCommand => ({ op: "update", id, patch: { material: { color: on ? "#58f1bb" : "#46556c" } } });
  const visibility = (id: string, visible: boolean): AgentWorldCommand => ({ op: "update", id, patch: { visible } });
  const atmel = state.profile === "atmel-cubx";
  const physx = state.profile === "physx-robot";
  const heading = { 2: 0, 4: 90, 6: physx ? 90 : -90, 8: 180 }[state.robotCommand];
  const commands: AgentWorldCommand[] = [
    ...state.io.map((on, i) => color(`lab-io-${i}`, on)),
    color("lab-pin", state.pinOn),
    { op: "update", id: "lab-robot", patch: { transform: { rotationDegrees: [0, heading, 0] } } },
    { op: "update", id: "lab-sonar", patch: { visible: physx, transform: { rotationDegrees: [0, state.sonarAngle - 90, 0] } } },
    ...(["middle", "left", "right", "claw"] as const).map(id => ({
      op: "update" as const, id: `lab-servo-${id}`, patch: { transform: { rotationDegrees: [0, state.meArm[id], 0] as [number, number, number] } },
    })),
    visibility(BENCH_BODY, !atmel),
    visibility(ATMEL_IO_STRIP, atmel),
  ];
  if (atmel) for (const [index, open] of state.io.entries()) {
    commands.push(visibility(atmelIoImageId(index, true), open), visibility(atmelIoImageId(index, false), !open));
  }
  return commands;
}
