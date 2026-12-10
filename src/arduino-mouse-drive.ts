import type { AgentWorldVector3, GraphysXAgentWorldApi } from "./agent-world-runtime";

export const ARDUINO_MAX_TORQUE = .5;
export const ARDUINO_CONTROLS_SOURCE = "/assets/ports/arduino-native/controls-v1.json";
const TORQUE_PER_UPDATE = .05;
const REFERENCE_HZ = 60;

export function advanceArduinoThrottle(throttle: number, held: boolean, deltaSeconds: number): number {
  // The original applied +/-0.05 torque per update. Use a 60 Hz reference
  // and the same frame duration limit as the simulation.
  const change = Math.min(deltaSeconds, .05) * REFERENCE_HZ * TORQUE_PER_UPDATE / ARDUINO_MAX_TORQUE;
  return Math.max(0, Math.min(1, throttle + (held ? change : -change)));
}

export function mountArduinoMouseDrive(
  api: GraphysXAgentWorldApi,
  ballId: string,
  container: HTMLElement,
  controls: {
    groundAt: (x: number, y: number) => AgentWorldVector3 | null;
    headingToward: (point: AgentWorldVector3) => number | null;
    axes: () => { thrust: number; turn: number };
    blocked: () => boolean;
    subscribeFrame: (frame: (delta: number, paused: boolean) => void) => () => void;
  },
) {
  const events = new AbortController();
  const { signal } = events;
  let pointerId: number | null = null;
  let point: [number, number] | null = null;
  let ground: AgentWorldVector3 | null = null;
  let throttle = 0;

  const active = () => pointerId !== null || throttle > 0;
  const reset = () => {
    if (active()) api.steerLive(ballId, { thrust: 0, turn: 0 });
    pointerId = null;
    point = null;
    ground = null;
    throttle = 0;
  };
  const onCanvas = (event: PointerEvent): event is PointerEvent & { target: HTMLCanvasElement } =>
    event.pointerType === "mouse" && event.target instanceof HTMLCanvasElement;
  const heading = () => {
    // TV3D keeps the last successful landscape pick while the cursor ray misses.
    if (point) ground = controls.groundAt(...point) ?? ground;
    return ground ? controls.headingToward(ground) : null;
  };

  container.addEventListener("pointermove", event => {
    if (!onCanvas(event) || controls.blocked()) return;
    point = [event.clientX, event.clientY];
    if (!active()) {
      const direction = heading();
      if (direction !== null) api.steerLive(ballId, { headingDegrees: direction });
    }
  }, { signal });
  container.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !onCanvas(event) || controls.blocked()) return;
    point = [event.clientX, event.clientY];
    const direction = heading();
    if (direction === null) return;
    // Reserve the left drag for driving while the follow camera is active.
    event.stopPropagation();
    pointerId = event.pointerId;
    if (event.isTrusted) event.target.setPointerCapture(pointerId);
    api.steerLive(ballId, { headingDegrees: direction, thrust: throttle, turn: 0 });
  }, { signal, capture: true });
  window.addEventListener("pointerup", event => {
    if (pointerId !== event.pointerId || event.button !== 0) return;
    pointerId = null;
    if (throttle === 0) api.steerLive(ballId, controls.axes());
  }, { signal, capture: true });
  const onCaptureLost = (event: PointerEvent) => {
    if (pointerId === event.pointerId) reset();
  };
  window.addEventListener("pointercancel", onCaptureLost, { signal });
  container.addEventListener("lostpointercapture", onCaptureLost, { signal });
  window.addEventListener("blur", reset, { signal });
  window.addEventListener("pagehide", reset, { signal });
  document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); }, { signal });

  const stopFrame = controls.subscribeFrame((delta, paused) => {
    if (paused || controls.blocked()) { reset(); return; }
    if (!active()) return;
    throttle = advanceArduinoThrottle(throttle, pointerId !== null, delta);
    if (!active()) {
      api.steerLive(ballId, controls.axes());
      return;
    }
    const direction = heading();
    api.steerLive(ballId, direction === null ? { thrust: 0, turn: 0 } : { headingDegrees: direction, thrust: throttle, turn: 0 });
  });

  return { active, reset, dispose: () => { events.abort(); stopFrame(); reset(); } };
}
