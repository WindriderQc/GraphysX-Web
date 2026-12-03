import type { AgentWorldCommand, AgentWorldEntityDefinition } from "./agent-world-runtime";
import type { LabInput } from "./device-lab-input";
import { unityEntityId, unityPosition, type UnityDeviceScene } from "./device-lab-unity-scene";

type Binding = { id: string; field: "color" | "visible" | "position"; kind: string; button?: string; start?: [number, number, number]; expected: string; parentId?: string; released: boolean };
type Snapshot = Pick<AgentWorldEntityDefinition, "id" | "material" | "transform" | "tags" | "visible"> & { parentId?: string | null };
const value = (e: Snapshot, field: Binding["field"]) => field === "color" ? [e.material?.color, e.material?.emissive, e.material?.emissiveIntensity] : field === "position" ? e.transform?.position : e.visible;
/** Session bindings are intentionally absent from the portable visual document. */
export class UnityDeviceBindings {
  private bindings: Binding[] = [];
  constructor(scene: UnityDeviceScene, entities: Snapshot[]) {
    for (const o of scene.objects) {
      const id = unityEntityId(scene.key, o.id), e = entities.find(e => e.id === id); if (!e) continue;
      const link = o.scripts.find(s => s.name === "ManetteLink");
      const add = (field: Binding["field"], kind: string, extra: Partial<Binding> = {}) => this.bindings.push({ id, field, kind, expected: JSON.stringify(value(e, field)), parentId: e.parentId ?? undefined, released: false, ...extra });
      if (link?.fields.isButton === "1") add("visible", "button", { button: link.fields.ButtonName });
      else if (link?.fields.isLeftJoystick === "1") add("position", "joystick", { start: unityPosition(o.transform.position) });
      if (o.scripts.some(s => s.name === "linkWithTrigger")) add("color", "connection");
      else if (o.scripts.some(s => s.name === "changeColorOnClick")) add("color", "click");
    }
  }
  commands(entities: Snapshot[], input: LabInput, connected: boolean, clickedId: string | null, clickHistory: ReadonlySet<string>): AgentWorldCommand[] {
    const commands: AgentWorldCommand[] = [];
    for (const b of this.bindings) {
      if (b.released) continue;
      const e = entities.find(e => e.id === b.id);
      // A user edit owns the controlled field from now on; other bindings can continue.
      if (!e || (e.parentId ?? undefined) !== b.parentId || !e.tags?.includes("unity-device") || JSON.stringify(value(e, b.field)) !== b.expected) { b.released = true; continue; }
      let next: unknown;
      if (b.kind === "button") next = b.button === "Jump" ? input.jump : input.fire[Number(b.button!.slice(-1)) - 1];
      else if (b.kind === "joystick") next = [b.start![0] + input.horizontal, b.start![1] + input.vertical, b.start![2]];
      else if (b.kind === "connection") { const c = connected ? "#00ff00" : "#ff0000"; next = [c, c, 1]; }
      else { if (!clickHistory.has(b.id)) continue; const c = clickedId === b.id ? "#0000ff" : "#ff0000"; next = [c, c, 1]; }
      if (JSON.stringify(next) === b.expected) continue;
      commands.push({ op: "update", id: b.id, patch: b.field === "position" ? { transform: { position: next as [number, number, number] } } : b.field === "visible" ? { visible: next as boolean } : { material: { color: (next as string[])[0], emissive: (next as string[])[1], emissiveIntensity: 1 } } });
      b.expected = JSON.stringify(next);
    }
    return commands;
  }
  state() { return this.bindings.map(({ id, field, kind, released }) => ({ id, field, kind, released })); }
}
