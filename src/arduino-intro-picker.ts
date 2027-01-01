import arenas from "./content/arduino-arenas.json";
import arduinoEvidence from "./content/arduino-native.json";
import { ARDUINO_PROFILES } from "./arduino-profiles";

export const ARDUINO_INTRO = "arduino-intro";

/** FormLevels wraps the preview index. IntroScreen switches the destination on Z. */
export function mountArduinoPicker(panel: HTMLElement, launch: (id: string) => void) {
  panel.innerHTML = `
    <h1>ArduinoGUI</h1>
    <div class="gx-ng-level">
      <button data-prev aria-label="Niveau précédent">‹</button>
      <strong aria-live="polite" data-level></strong>
      <button data-next aria-label="Niveau suivant">›</button>
    </div>
    <button data-capture><img alt=""></button>
    <p data-stats></p>
    <button class="gx-ng-primary" data-launch></button>
    <button data-switch aria-keyshortcuts="Z"></button>
    <p data-status role="status"></p>`;
  const button = (name: string) => panel.querySelector<HTMLButtonElement>(`[data-${name}]`)!;
  const capture = button("capture");
  const heading = panel.querySelector<HTMLElement>("[data-level]")!;
  let index = 0, math = false;
  const update = () => {
    const { sky, laps, screenshot } = arenas.levels[index];
    const { humanCount, archivedBest } = arduinoEvidence.levels[index];
    heading.textContent = `Niveau ${index + 1} · ${sky}`;
    capture.querySelector("img")!.src = screenshot.url;
    panel.querySelector("[data-stats]")!.textContent = `${laps} tours · ${humanCount} humain${humanCount > 1 ? "s" : ""} · Record d’origine ${archivedBest}`;
    const action = math ? "Ouvrir Math · C#" : `Jouer à BallZ · Niveau ${index + 1}`;
    capture.setAttribute("aria-label", action);
    button("launch").textContent = action;
    button("switch").textContent = math ? "Revenir à BallZ · Z" : "Passer à Math · Z";
  };
  const move = (step: number) => {
    index = (index + step + ARDUINO_PROFILES.length) % ARDUINO_PROFILES.length;
    update();
  };
  button("prev").onclick = () => move(-1);
  button("next").onclick = () => move(1);
  button("switch").onclick = () => { math = !math; update(); };
  capture.onclick = button("launch").onclick = () => launch(math ? "math-csharp" : ARDUINO_PROFILES[index]);
  update();
  return {
    toggle: () => button("switch").click(),
    render(enabled: boolean, status: string) {
      for (const control of panel.querySelectorAll("button")) control.disabled = !enabled;
      panel.querySelector("[data-status]")!.textContent = status;
    },
  };
}
