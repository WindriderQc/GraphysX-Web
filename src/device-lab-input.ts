export type LabInput = { horizontal: number; vertical: number; fire: boolean[]; jump: boolean; gamepad: string | null };
/** Native InputController: .19 dead zone, Y inverted, first connected pad. Keyboard axes are a current convenience. */
export function labInput(keys: ReadonlySet<string>, mouse: ReadonlySet<number>, pads: ArrayLike<Gamepad | null>): LabInput {
  const pad = Array.from(pads).find(p => p?.connected);
  const axis = (v: number) => Number.isFinite(v) && Math.abs(v) >= .19 ? Math.round(Math.max(-1, Math.min(1, v)) * 1000) / 1000 : 0;
  const key = (...codes: string[]) => codes.some(c => keys.has(c));
  const pressed = (i: number) => pad?.buttons[i]?.pressed ?? false;
  return { horizontal: axis(pad?.axes[0] ?? 0) || Number(key("ArrowRight", "KeyD")) - Number(key("ArrowLeft", "KeyA")), vertical: axis(-(pad?.axes[1] ?? 0)) || Number(key("ArrowUp", "KeyW")) - Number(key("ArrowDown", "KeyS")), fire: [pressed(0) || key("ControlLeft", "ControlRight") || mouse.has(0), pressed(1) || key("AltLeft", "AltRight") || mouse.has(1), pressed(2) || key("ShiftLeft", "ShiftRight") || mouse.has(2)], jump: pressed(3) || key("Space"), gamepad: pad?.id ?? null };
}
