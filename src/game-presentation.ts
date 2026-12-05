import type { AgentWorldRulesDefinition, AgentWorldRunStatus } from "./agent-world-rules";
import type { GraphysXAgentWorldApi } from "./agent-world-runtime";

export type GamePresentation = NonNullable<AgentWorldRulesDefinition["presentation"]>;

/** HUD reads the authoritative run; it never counts an event or changes a rule. */
export function presentationHud(presentation: GamePresentation, run: AgentWorldRunStatus, speed?: number): string[] {
  const hud = presentation.hud;
  const seconds = (value: number) => value.toFixed(2).replace(".", ",") + " s";
  return (hud?.fields ?? []).map(field => {
    switch (field) {
      case "time": return "Time : " + seconds(hud?.clock === "lap" ? Math.max(0, run.elapsedSeconds - (run.lastLap?.elapsedSeconds ?? 0)) : run.elapsedSeconds);
      case "lap": return "Lap : " + run.lap;
      case "score": return hud?.score === "lap-score" ? `Score adapté : ${run.lastLap?.score?.toFixed(2) ?? "—"} · Meilleur : ${run.bestLapScore?.toFixed(2) ?? "—"}` : "Score : " + run.collected.length;
      case "speed": return "Speed : " + (hud?.speed === "velocity" && speed !== undefined && Number.isFinite(speed) ? speed.toFixed(2) + " u/s" : "—");
      case "last-lap": return "Dernier tour : " + (run.lastLap ? seconds(run.lastLap.seconds) : "—");
    }
  });
}

/** Freeze real bodies, without replacing geometry, hidden entities or authored properties. */
export function keepPresentationPoses(api: GraphysXAgentWorldApi): void {
  api.pause(true);
  const bodies = api.query({}).filter(e => e.physics?.mode === "dynamic");
  for (let i = 0; i < bodies.length; i += 64) {
    const result = api.transaction(bodies.slice(i, i + 64).map(e => ({ op: "update" as const, id: e.id, patch: { transform: { position: e.position, rotationDegrees: e.rotationDegrees } } })));
    if (!result.ok) throw Error(result.error ?? "Cannot freeze the current bodies");
  }
}

/** A formula demonstration has controls and a return path, without inventing a player. */
export function mountPresentationViewer(api: GraphysXAgentWorldApi, container: HTMLElement, onExit: (() => void) | undefined, options: { onStudio?: () => void; onCameraToggle?: () => void; exitLabel?: string }): () => void {
  const hud = document.createElement("div"); hud.className = "gx-bz-hud gx-bz-source-hud";
  const title = document.createElement("strong"); title.textContent = api.state()?.world.label ?? "Étude retrouvée";
  const actions = document.createElement("div"); actions.className = "gx-bz-hud-actions";
  const button = (label: string, action: () => void) => { const b = document.createElement("button"); b.className = "gx-bz-action"; b.textContent = label; b.onclick = action; actions.append(b); return b; };
  const pause = button("Pause", () => { api.pause(!api.state()?.paused); refresh(); });
  button("Caméra · C", () => options.onCameraToggle?.());
  if (options.onStudio) button("Studio", options.onStudio).dataset.gxSourceStudio = "";
  if (onExit) button(options.exitLabel ?? "Retour", onExit);
  hud.append(title, actions); container.append(hud);
  const refresh = () => { pause.textContent = api.state()?.paused ? "Simuler" : "Pause"; };
  const key = (e: KeyboardEvent) => { if (e.repeat || e.target instanceof HTMLElement && e.target.closest("input,select,textarea,[contenteditable=true]")) return; if (e.code === "KeyC") { e.preventDefault(); options.onCameraToggle?.(); } else if (e.code === "Escape") { e.preventDefault(); onExit?.(); } };
  window.addEventListener("keydown", key); const timer = window.setInterval(refresh, 200); refresh();
  return () => { window.clearInterval(timer); window.removeEventListener("keydown", key); hud.remove(); };
}
