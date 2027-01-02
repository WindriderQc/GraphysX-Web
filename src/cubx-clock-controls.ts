import type { AgentWorldCommand, AgentWorldDefinition, AgentWorldEntityDefinition, AgentWorldVector3 } from "./agent-world-runtime";
import type { AtmelClockId } from "./cubx-atmel-scene";
import { modelMaterialSlotId } from "./agent-world-model-materials";

export type ScheduleClock = Exclude<AtmelClockId, "main">;
export type ClockAction = "left" | "right" | "plus" | "minus" | "accept";
export const digitOffsets = [0, 55, 165, 220];
export const clockActions: ClockAction[] = ["left", "right", "plus", "minus", "accept"];
export const dialId = (clock: ScheduleClock) => `atmel-time-${clock}-controls`;

// ClockDisplay.cpp positions the controls relative to the first hour digit.
export function clockControls(clock: ScheduleClock, origin: AgentWorldVector3, scale: number): AgentWorldEntityDefinition[] {
  const id = dialId(clock);
  const position = (x: number, y: number): AgentWorldVector3 => [x * scale, y * scale, 0];
  const model = (key: string, asset: string, label: string, x: number, y: number, size: number, rotation = 0): AgentWorldEntityDefinition => ({
    id: id + "-" + key, parentId: id, type: "model", label, asset: { id: "archive-cubx-clock-" + asset },
    transform: { position: position(x, y), rotationDegrees: [0, 0, rotation], scale: [size * scale, size * scale, size * scale] },
    tags: ["atmel-clock-control"],
  });
  const cursor = model("cursor", "selector", "Curseur · NumSelect.tvm", 0, 25, 1.25);
  cursor.transform!.scale![2] = 1.75 * scale;
  cursor.tags!.push("atmel-digit-index-0");
  const arrowSlot = modelMaterialSlotId("fleche.TVM", 0, "ClockDisplay · SetColor", 0);
  const arrowFinish = { [arrowSlot]: { emissive: "#338aff", emissiveIntensity: .8 } };
  return [
    { id, parentId: `atmel-time-${clock}`, type: "group", label: "Réglage de l’heure", visible: false, transform: { position: origin } },
    // The source box is transparent. Only the panel's picking code tests it.
    { id: id + "-select", parentId: `atmel-time-${clock}`, type: "box", label: "Sélection de l’afficheur", visible: false,
      geometry: { width: 300 * scale, height: 125 * scale, depth: 10 * scale },
      transform: { position: [origin[0] + 125 * scale, origin[1] + 35 * scale, origin[2] + 25 * scale] },
      tags: ["atmel-clock-hit-volume"] },
    { ...model("left", "arrow", "Chiffre précédent", 25, 150, .6, 90), modelMaterialOverrides: arrowFinish },
    { ...model("right", "arrow", "Chiffre suivant", 175, 150, .6, 270), modelMaterialOverrides: arrowFinish },
    model("plus", "plus", "Augmenter", 350, 75, 5),
    { id: id + "-minus", type: "box", parentId: id, label: "Diminuer", transform: { position: position(350, -25) },
      geometry: { width: 80 * scale, height: 15 * scale, depth: 10 * scale },
      material: { color: "#0000ff", emissive: "#0000ff", emissiveIntensity: .18 }, tags: ["atmel-clock-control"] },
    cursor,
    model("accept", "accept", "Valider", 500, 25, .8),
  ];
}

/** The 150-unit button offset overlaps the next display. Isolate only the visible panel siblings. */
export function focusClock(scene: AgentWorldDefinition, clock: ScheduleClock, editing: boolean): AgentWorldCommand[] {
  const commands: AgentWorldCommand[] = [{ op: "update", id: dialId(clock), patch: { visible: editing } }];
  const hidden = "atmel-clock-hidden-during-edit";
  for (const entity of scene.entities) {
    if (entity.parentId !== "atmel-controls" || entity.id === `atmel-time-${clock}` || !entity.id) continue;
    const tags = entity.tags ?? [];
    if (editing && entity.visible !== false) {
      commands.push({ op: "update", id: entity.id, patch: { visible: false, tags: [...tags, hidden] } });
    } else if (!editing && tags.includes(hidden)) {
      commands.push({ op: "update", id: entity.id, patch: { visible: true, tags: tags.filter(tag => tag !== hidden) } });
    }
  }
  return commands;
}

export function clockDigit(scene: AgentWorldDefinition, clock: ScheduleClock): number {
  const cursor = scene.entities.find(e => e.id === dialId(clock) + "-cursor");
  const tag = cursor?.tags?.find(t => /^atmel-digit-index-[0-3]$/.test(t));
  return tag ? Number(tag.slice(-1)) : 0;
}

export function moveClockDigit(scene: AgentWorldDefinition, clock: ScheduleClock, direction: number, scale: number): AgentWorldCommand[] {
  const id = dialId(clock) + "-cursor";
  const cursor = scene.entities.find(e => e.id === id);
  if (!cursor) return [];
  const index = clockDigit(scene, clock);
  const next = Math.max(0, Math.min(3, index + direction));
  if (next === index) return [];
  const tags = (cursor.tags ?? []).filter(tag => !tag.startsWith("atmel-digit-index-"));
  return [{ op: "update", id, patch: { tags: [...tags, "atmel-digit-index-" + next],
    transform: { position: [digitOffsets[next] * scale, 25 * scale, 0] } } }];
}

/** Wrap the selected digit alone, retaining valid HH:MM values for the Web scheduler. */
export function stepClockDigit(value: string, index: number, direction: 1 | -1): string {
  const digits = value.replace(":", "").split("");
  const limits = [Number(digits[1]) > 3 ? 1 : 2, digits[0] === "2" ? 3 : 9, 5, 9];
  const count = limits[index] + 1;
  digits[index] = String((Number(digits[index]) + direction + count) % count);
  return digits.join("").replace(/^(\d\d)/, "$1:");
}
