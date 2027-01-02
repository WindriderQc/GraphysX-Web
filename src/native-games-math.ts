import { Vector3 } from "three";
import type { PlatformHost } from "./platform-host";

// FormMath supplies integers. MathScreen scales A and B before updating the field.
const sliders = [
  ["a", "A", 100], ["b", "B", 10], ["c", "C", 1], ["xOffset", "X · sans effet", 1],
] as const;

function mountSliders(host: PlatformHost, container: HTMLElement) {
  const read = () => host.api.query({ ids: ["native-molecules"] })[0]?.formula;
  const formula = read();
  if (!formula) return;
  const panel = document.createElement("details");
  panel.className = "gx-ng-math-live";
  panel.open = innerWidth >= 740;
  const summary = document.createElement("summary");
  summary.textContent = formula.kind === "slope" ? "y = mx + b" : "y = ax² + bx + c";
  panel.append(summary);
  for (const [key, name, divisor] of sliders) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    const output = document.createElement("output");
    input.type = "range";
    input.min = "-10";
    input.max = "10";
    input.step = "1";
    input.setAttribute("aria-label", name);
    input.value = String(formula[key] * divisor);
    output.value = String(formula[key]);
    input.oninput = () => {
      const current = read();
      if (!current) return;
      const value = input.valueAsNumber / divisor;
      const result = host.api.update("native-molecules", { formula: { ...current, [key]: value } });
      output.value = String(result.ok ? value : current[key]);
      if (!result.ok) input.value = String(current[key] * divisor);
      host.requestRender();
    };
    label.append(name, input, output);
    panel.append(label);
  }
  container.append(panel);
  return panel;
}

/** Keyboard and mouse mode of CLCamera, using the authored view as the starting pose. */
export function mountArduinoMath(host: PlatformHost, container: HTMLElement, button: HTMLButtonElement, isFree?: () => boolean) {
  const panel = mountSliders(host, container);
  const canvas = host.renderer.domElement;
  const previousOrbit = host.orbitEnabled;
  host.setOrbitEnabled(false);
  const abort = new AbortController();
  const { signal } = abort;
  const held = new Set<string>();
  const velocity = new Vector3();
  const direction = new Vector3();
  const position = new Vector3();
  const target = new Vector3();
  let yaw = 0, pitch = 0, pointer: number | null = null;
  const clear = () => {
    held.clear();
    velocity.set(0, 0, 0);
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
  };
  const updateMode = () => {
    clear();
    const free = Boolean(isFree?.());
    // A keyboard toggle from a slider must give the arrows back to the camera.
    if (free && panel?.contains(document.activeElement)) button.focus({ preventScroll: true });
    button.setAttribute("aria-pressed", String(free));
    button.textContent = free ? "Vue fixe · C" : "Caméra libre · C";
    button.title = free ? "Flèches pour se déplacer, Maj et Ctrl droits pour monter et descendre, glisser pour regarder" : "Explorer la grille";
    position.copy(host.camera.position);
    host.camera.getWorldDirection(direction);
    yaw = Math.atan2(direction.z, direction.x);
    pitch = Math.asin(direction.y);
    host.requestRender();
  };
  updateMode();
  button.addEventListener("click", updateMode, { signal });
  window.addEventListener("keydown", event => {
    if (!isFree?.() || event.altKey || event.metaKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftRight", "ControlRight"].includes(event.code)) return;
    if (event.target instanceof HTMLElement && event.target.closest("input,select,textarea,[contenteditable]")) return;
    event.preventDefault();
    held.add(event.code);
  }, { signal });
  window.addEventListener("keyup", event => held.delete(event.code), { signal });
  window.addEventListener("blur", clear, { signal });
  canvas.addEventListener("pointerdown", event => {
    if (!isFree?.() || !event.isPrimary || event.button !== 0) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
  }, { signal });
  canvas.addEventListener("lostpointercapture", () => { pointer = null; }, { signal });
  const applyView = () => {
    target.copy(position).add(direction.set(Math.cos(yaw), Math.tan(pitch), Math.sin(yaw)));
    host.frameView(position.toArray(), target.toArray(), 0);
    host.requestRender();
  };
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer || !isFree?.()) return;
    yaw -= event.movementX / 100;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - event.movementY / 100));
    applyView();
  }, { signal });
  const axis = (previous: number, positive: string, negative: string, decay: number) => {
    if (held.has(positive)) return 30;
    if (held.has(negative)) return -30;
    return Math.sign(previous) * Math.max(0, Math.abs(previous) - decay);
  };
  const unsubscribe = host.subscribeFrame(delta => {
    if (!isFree?.() || (!held.size && !velocity.lengthSq())) return;
    // 0.04 minus 0.01 per millisecond, with a tenth of that speed on Y.
    const dt = Math.min(delta, .05);
    const decay = 10 * 60 * dt;
    velocity.x = axis(velocity.x, "ArrowUp", "ArrowDown", decay);
    velocity.z = axis(velocity.z, "ArrowLeft", "ArrowRight", decay);
    velocity.y = axis(velocity.y, "ShiftRight", "ControlRight", decay);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    position.x += dt * (cos * velocity.x - sin * velocity.z);
    position.z += dt * (sin * velocity.x + cos * velocity.z);
    position.y += dt * velocity.y / 10;
    applyView();
  });
  return () => {
    clear();
    abort.abort();
    unsubscribe();
    panel?.remove();
    host.setOrbitEnabled(previousOrbit);
  };
}
