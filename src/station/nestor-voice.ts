/**
 * Nestor in the station. His voice belongs to AgentX: the station opens his own page out of sight, on
 * Core's origin, and presses its button. No second voice loop, no sound handled here: only where he
 * stands, and what he is doing, in one shape and three or four words.
 *
 * Contract (AgentX docs/ECOSYSTEM_LIVE.md): `/dad?view=station` exposes `AgentXStationVoice`, version 1.
 * What he shows and what he asks come through the same bridge, and are drawn by nestor-board.ts.
 */
import {
  CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from "three";
import { fitLines } from "./text-fit";

export const NESTOR_PAGE = "/dad?view=station";
/** Past this, his page is not coming. */
export const NESTOR_LOAD_SECONDS = 30;
/** « Micro fermé » stays this long, then the view is clear again. */
const GOODBYE_SECONDS = 4;

export type VoiceReading = { ready: boolean; state: string; active: boolean; asleep: boolean; input: number; speech: number; words: string };
/** A command that waits for a yes, as his page shows it. */
export type VoiceApproval = { id: string; title: string; reason: string; command: string; where: string; truncated: boolean; warning: string;
  answered: boolean; status: string; notice: string; choices: { choice: string; label: string; ready: boolean }[] };
/** The picture on his board: its address on this origin once it can be seen, or the words that stand for it. */
export type VoicePicture = { key: string; title: string; url: string; words: string };
export type VoiceBridge = { version: number; read(): VoiceReading; start(): boolean; pause(): boolean;
  /** Missing on a Core that does not offer them yet. */
  approval?(): VoiceApproval | null; answer?(id: string, choice: string): boolean; picture?(): VoicePicture | null;
  steer?(guide: StationGuide | null): void; canUseHermes?(): boolean; useHermes?(): boolean };
/** What the station lends him: where the visitor is, and how to take them elsewhere, by name or by a whole spoken order. */
export type StationGuide = { here(): { here: string; places: string[] }; go(name: string): boolean; hear(words: string): boolean };

export type NestorMood = "off" | "coming" | "asleep" | "listening" | "hearing" | "thinking" | "speaking" | "failed";
export type NestorView = { mood: NestorMood; words: string; detail: string; level: number };

const THINKING = ["transcribing", "waiting", "thinking", "preparing"];
/** What the conversation is doing, in the words of someone across the table. */
export function nestorView(reading: VoiceReading, asking = false): NestorView {
  const say = (mood: NestorMood, words: string, level = 0, detail = ""): NestorView => ({ mood, words, detail, level: Math.min(1, Math.max(0, level)) });
  if (reading.state === "error") return say("failed", "Nestor ne peut pas répondre", 0, reading.words);
  if (reading.state === "speaking") return say("speaking", "Nestor parle", reading.speech);
  if (reading.state === "hearing") return say("hearing", "Je t'entends", reading.input);
  if (reading.state === "listening") return reading.asleep ? say("asleep", "Dis « Hey Nestor »") : say("listening", "Je t'écoute", reading.input);
  if (asking) return say("thinking", "J'attends ton accord", 0, "Ta réponse se donne avec le doigt.");
  if (THINKING.includes(reading.state)) return say("thinking", "Je réfléchis…");
  return reading.active ? say("coming", "Nestor arrive…") : say("off", "Micro fermé");
}

export const NESTOR_COLOURS: Record<NestorMood, string> = {
  off: "#8e98ad", coming: "#8fb4ff", asleep: "#6f7fb0", listening: "#6dffa8", hearing: "#6dffa8", thinking: "#ffc45c", speaking: "#7fe3ff", failed: "#ff6b7d",
};

/** Opens his page in a hidden frame; resolves to its bridge, or null when it never comes. */
export function openNestorPage(doc: Document, page = NESTOR_PAGE, seconds = NESTOR_LOAD_SECONDS): { bridge: Promise<VoiceBridge | null>; remove(): void } {
  const frame = doc.createElement("iframe");
  frame.title = "Conversation avec Nestor";
  frame.allow = "microphone; autoplay";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  // Laid out as a page, out of the window: display none would leave its own measures at zero.
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0;visibility:hidden;pointer-events:none";
  let gone = false;
  const bridge = new Promise<VoiceBridge | null>((resolve) => {
    const until = performance.now() + seconds * 1000;
    const look = () => {
      let found: VoiceBridge | undefined;
      try { found = (frame.contentWindow as unknown as { AgentXStationVoice?: VoiceBridge } | null)?.AgentXStationVoice; } catch { /* Refused, or sent to another origin. */ }
      if (!gone && found?.version === 1 && found.read().ready) resolve(found);
      else if (gone || performance.now() > until) resolve(null);
      else window.setTimeout(look, 150);
    };
    look();
  });
  frame.src = page;
  doc.body.append(frame);
  return { bridge, remove() { gone = true; frame.remove(); } };
}

export type Nestor = {
  group: Group;
  /** Speak to him, or close the microphone. The first time, his page comes first. */
  toggle(): void;
  /** Close the microphone: the headset came off, or the visit is over. */
  pause(): void;
  view(): NestorView;
  /** His page's bridge, once it is there. */
  voice(): VoiceBridge | null;
  /** A few words in place of his own for a moment: what an order just did. */
  note(words: string): void;
  /** His conversation is with another engine, and Hermes is there: speaking to CloudX needs it. */
  canUseHermes(): boolean;
  /** A new conversation with Hermes; if he was listening, or had failed, he listens again. */
  useHermes(): boolean;
  /** Before the eyes, whichever way the chair faces (rig frame). */
  face(heading: number, head: { x: number; z: number }): void;
  tick(seconds: number): void;
};

/** What went wrong is read whole in the headset: there is no other screen there to read it on. */
const DETAIL_LINES = 8, DETAIL_FONT = "400 28px system-ui, sans-serif", PLATE_HEIGHT = 352;

/** How long the words of an order stay, in seconds. */
const NOTE_SECONDS = 3;

export function createNestor(open: () => ReturnType<typeof openNestorPage> = () => openNestorPage(document), guide: StationGuide | null = null): Nestor {
  const group = new Group();
  group.name = "Station.Nestor";
  group.visible = false;
  // Over whatever stands behind him: he is with the observer, not in the scene.
  const look = { transparent: true, depthTest: false, depthWrite: false } as const;
  const body = new MeshBasicMaterial({ ...look });
  const ball = new Mesh(new SphereGeometry(0.026, 24, 16), body);
  const halo = new Mesh(new RingGeometry(0.034, 0.038, 48), new MeshBasicMaterial({ ...look }));
  // A piece of ring that runs round while he thinks: moving, so it reads without its colour.
  const runner = new Mesh(new TorusGeometry(0.044, 0.003, 8, 24, Math.PI / 2), new MeshBasicMaterial({ ...look }));
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = PLATE_HEIGHT;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const plate = new Mesh(new PlaneGeometry(0.24, 0.24 * PLATE_HEIGHT / 640), new MeshBasicMaterial({ map: texture, ...look }));
  plate.position.set(0, -0.055 - 0.12 * PLATE_HEIGHT / 640, 0); // Hung from its top: a long message grows downward.
  [halo, ball, runner, plate].forEach((mesh, index) => { mesh.renderOrder = 30 + index; group.add(mesh); });

  let bridge: VoiceBridge | null = null;
  let page: ReturnType<typeof openNestorPage> | null = null;
  let now: NestorView = { mood: "off", words: "Micro fermé", detail: "", level: 0 };
  let painted = "", closedFor = GOODBYE_SECONDS, turned = 0, level = 0;
  let noted = { words: "", left: 0 };
  /** What was asked while his page was still coming. */
  let wanted = false;

  function paint(view: NestorView): void {
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, 640, PLATE_HEIGHT);
    context.font = DETAIL_FONT;
    const lines = view.detail ? fitLines((text) => context.measureText(text).width, view.detail, 600, DETAIL_LINES) : [];
    context.fillStyle = "rgba(6, 12, 26, 0.86)";
    context.beginPath();
    context.roundRect(4, 4, 632, lines.length ? 88 + lines.length * 32 : 92, 36);
    context.fill();
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#f2f6ff";
    context.font = "600 46px system-ui, sans-serif";
    context.fillText(view.words, 320, 52, 600);
    if (lines.length) {
      context.fillStyle = "#c9d3ee";
      context.font = DETAIL_FONT;
      lines.forEach((line, index) => context.fillText(line, 320, 98 + index * 32));
    }
    texture.needsUpdate = true;
  }
  function show(view: NestorView): void {
    const key = `${view.mood}|${view.words}|${view.detail}`;
    now = view;
    if (key === painted) return;
    painted = key;
    paint(view);
    for (const material of [body, halo.material, runner.material]) (material as MeshBasicMaterial).color.set(NESTOR_COLOURS[view.mood]);
  }
  function load(): void {
    const opening = page = open();
    void opening.bridge.then((found) => {
      if (page !== opening) return;
      bridge = found;
      if (guide) found?.steer?.(guide);
      if (!found) { page = null; opening.remove(); }
      if (!wanted) return;
      wanted = false;
      if (!found?.start()) show({ mood: "failed", words: "Nestor ne répond pas", detail: "Sa page n'a pas pu s'ouvrir.", level: 0 });
    });
  }
  return {
    group,
    toggle() {
      closedFor = 0;
      if (wanted) { wanted = false; show({ mood: "off", words: "Micro fermé", detail: "", level: 0 }); return; }
      if (bridge) { if (bridge.read().active) bridge.pause(); else bridge.start(); return; }
      wanted = true;
      show({ mood: "coming", words: "Nestor arrive…", detail: "", level: 0 });
      if (!page) load();
    },
    pause() { wanted = false; if (bridge?.read().active) bridge.pause(); },
    view: () => now,
    voice: () => bridge,
    note(words) { noted = { words, left: NOTE_SECONDS }; },
    canUseHermes: () => bridge?.canUseHermes?.() === true,
    useHermes() {
      const reading = bridge?.read();
      if (!bridge?.useHermes?.()) return false;
      if (reading?.active || reading?.state === "error") bridge.start();
      return true;
    },
    face(heading, head) {
      // A little left of straight ahead, just over the horizon: the table and the panel keep their places.
      const x = -0.38, z = -0.86;
      group.position.set(head.x + x * Math.cos(heading) + z * Math.sin(heading), 0.07, head.z - x * Math.sin(heading) + z * Math.cos(heading));
      group.rotation.set(0, Math.atan2(head.x - group.position.x, head.z - group.position.z), 0);
    },
    tick(seconds) {
      noted.left = Math.max(0, noted.left - seconds);
      if (bridge && !wanted) {
        const view = nestorView(bridge.read(), bridge.approval?.()?.answered === false);
        show(noted.left && view.mood !== "failed" && view.mood !== "off" ? { ...view, words: noted.words } : view);
      }
      closedFor = now.mood === "off" ? closedFor + seconds : 0;
      group.visible = closedFor < GOODBYE_SECONDS;
      if (!group.visible) return;
      level += (now.level - level) * Math.min(1, seconds * 12);
      turned += seconds;
      const loud = Math.min(1, level * 4);
      ball.scale.setScalar(1 + (now.mood === "speaking" ? 0.5 * loud : 0));
      halo.scale.setScalar(now.mood === "listening" || now.mood === "hearing" ? 1.05 + 0.6 * loud : 1);
      halo.visible = now.mood !== "off";
      runner.visible = now.mood === "thinking" || now.mood === "coming";
      runner.rotation.z = -turned * 3;
      body.opacity = now.mood === "off" || now.mood === "asleep" ? 0.45 : 1;
    },
  };
}
