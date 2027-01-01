/**
 * The microphone trial (`?mic=1`), to throw away once it has answered: does the Quest's microphone open
 * in VR, how does it ask, what does it hear of its own speaker, and does the picture stay smooth?
 *
 * Seated, and the view never moves: while it runs, a pinch anywhere only means "next". The sound stays
 * in the headset: nothing is sent, and the clip is forgotten with the page. It opens the microphone with
 * the settings AgentX's voice loop uses, through an audio worklet as it does; it is not a second loop.
 */
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";

/** AgentX's own capture settings (browser-conversation.js, openAudio). */
export const MIC_SETTINGS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } as const;

export type MicStep = "ready" | "closed" | "opening" | "quiet" | "speak" | "listen" | "done" | "failed";
/** How long each timed step lasts, in seconds. */
export const MIC_SECONDS = { closed: 10, quiet: 10, speak: 5 } as const;

export type Frames = { count: number; seconds: number; late: number; worstMs: number };
export type MicResult = {
  /** Whether the permission was already there, and how long opening took in VR. */
  granted: boolean; openMs: number | null; error: string | null;
  /** What the browser really applied. */
  echoCancellation: boolean | null;
  /** Loudness (root mean square, 0 to 1) in silence, while speaking, and while the headset plays the clip. */
  quiet: number | null; speech: number | null; echo: number | null;
  /** Frames with the microphone closed, then open. */
  before: Frames | null; during: Frames | null;
};
export const emptyResult = (): MicResult => ({ granted: false, openMs: null, error: null, echoCancellation: null, quiet: null, speech: null, echo: null, before: null, during: null });

export function loudness(samples: Float32Array): number {
  let energy = 0;
  for (const value of samples) energy += value * value;
  return samples.length ? Math.sqrt(energy / samples.length) : 0;
}
/** How much louder than the room, in decibels. */
export function above(level: number | null, room: number | null): number | null {
  if (level === null || room === null) return null;
  return Math.round(20 * Math.log10(Math.max(level, 1e-5) / Math.max(room, 1e-5)));
}
/** One frame more; late is half as long again as the headset's own pace. */
export function addFrame(frames: Frames, ms: number, targetHz: number): void {
  frames.count += 1;
  frames.seconds += ms / 1000;
  frames.worstMs = Math.max(frames.worstMs, ms);
  if (ms > 1500 / targetHz) frames.late += 1;
}
const fps = (frames: Frames): number => frames.seconds > 0 ? Math.round(frames.count / frames.seconds) : 0;

export type Verdict = { ok: boolean | null; words: string };
/** The four questions, answered in words. Null: it could not be measured. */
export function verdicts(result: MicResult): Verdict[] {
  const open: Verdict = result.error
    ? { ok: false, words: `Micro refusé : ${result.error}` }
    : result.openMs === null ? { ok: null, words: "Micro : pas ouvert" }
      : { ok: true, words: `Micro ouvert en VR en ${(result.openMs / 1000).toFixed(1).replace(".", ",")} s` };
  const voice = above(result.speech, result.quiet);
  const heard: Verdict = voice === null ? { ok: null, words: "Ta voix : pas mesurée" }
    : voice >= 10 ? { ok: true, words: `Ta voix : ${voice} dB au-dessus du silence` }
      : { ok: false, words: `Ta voix se perd : ${voice} dB au-dessus du silence` };
  const back = above(result.echo, result.quiet);
  const echo: Verdict = back === null || voice === null ? { ok: null, words: "Écho : pas mesuré" }
    : voice - back >= 10 ? { ok: true, words: `Écho faible : ${voice - back} dB sous ta voix` }
      : { ok: false, words: `Écho fort : ${Math.max(0, voice - back)} dB sous ta voix` };
  const before = result.before, during = result.during;
  const smooth: Verdict = !before?.count || !during?.count ? { ok: null, words: "Fluidité : pas mesurée" }
    : { ok: fps(during) >= fps(before) - 2, words: `Images/s : ${fps(before)} micro fermé, ${fps(during)} micro ouvert` };
  return [open, heard, echo, smooth];
}
/** The same, with the raw numbers, for the page once the headset is off. */
export function resultText(result: MicResult): string {
  const frames = (label: string, value: Frames | null) => value ? `${label} : ${fps(value)} images/s, ${value.late} en retard sur ${value.count}, pire ${Math.round(value.worstMs)} ms` : `${label} : pas mesuré`;
  return [
    ...verdicts(result).map(({ ok, words }) => `${ok === null ? "?" : ok ? "OUI" : "NON"} · ${words}`),
    `Permission donnée avant d'entrer : ${result.granted ? "oui" : "non"} · annulation d'écho : ${result.echoCancellation === null ? "inconnue" : result.echoCancellation ? "oui" : "non"}`,
    frames("Micro fermé", result.before), frames("Micro ouvert", result.during),
  ].join("\n");
}

function micError(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") return "permission refusée";
  if (name === "NotFoundError") return "aucun micro trouvé";
  if (name === "NotReadableError") return "micro déjà pris";
  return name || "raison inconnue";
}

const CAPTURE = `registerProcessor("mic-trial", class extends AudioWorkletProcessor {
  process(inputs) { const samples = inputs[0] && inputs[0][0]; if (samples) this.port.postMessage(samples.slice()); return true; }
});`;

type Ear = { context: AudioContext; stream: MediaStream; close(): void };

export interface MicTrial {
  group: Group;
  step(): MicStep;
  result(): MicResult;
  /** On the page, before entering: asks for the permission, then closes the microphone again. */
  allow(): Promise<string>;
  /** A pinch anywhere. */
  press(): void;
  tick(frameMs: number, targetHz: number): void;
  /** In front of the eyes, at the seat (rig frame). */
  face(heading: number, head: { x: number; y: number; z: number }): void;
  /** Out of VR: the microphone closes. */
  stop(): void;
}

export function createMicTrial(onResult: (text: string) => void): MicTrial {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 640;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const board = new Mesh(new PlaneGeometry(1.12, 0.7), new MeshBasicMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  board.name = "Station.MicTrial";
  board.renderOrder = 40;
  const group = new Group();
  group.add(board);

  let step: MicStep = "ready";
  let result = emptyResult();
  let allowed = false;
  let left = 0;
  let ear: Ear | null = null;
  let level = 0;
  let sum = { energy: 0, count: 0 };
  let clip: Float32Array[] = [];
  let paintIn = 0;
  /** A stop or a new start makes what was still opening or playing stale. */
  let run = 0;

  const startSum = () => { sum = { energy: 0, count: 0 }; };
  const sumLevel = () => sum.count ? Math.sqrt(sum.energy / sum.count) : null;
  const noFrames = (): Frames => ({ count: 0, seconds: 0, late: 0, worstMs: 0 });

  function hear(samples: Float32Array): void {
    level = Math.max(loudness(samples), level * 0.9);
    for (const value of samples) sum.energy += value * value;
    sum.count += samples.length;
    if (step === "speak") clip.push(samples);
  }
  async function open(): Promise<Ear> {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no microphone here"), { name: "NotFoundError" });
    const context = new AudioContext();
    let stream: MediaStream | null = null;
    const close = () => { stream?.getTracks().forEach((track) => track.stop()); void context.close().catch(() => {}); };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { ...MIC_SETTINGS } });
      await context.resume();
      const code = URL.createObjectURL(new Blob([CAPTURE], { type: "text/javascript" }));
      try { await context.audioWorklet.addModule(code); } finally { URL.revokeObjectURL(code); }
      const node = new AudioWorkletNode(context, "mic-trial");
      node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => hear(data);
      context.createMediaStreamSource(stream).connect(node).connect(context.destination);
      return { context, stream, close };
    } catch (error) { close(); throw error; }
  }
  function closeEar(): void { ear?.close(); ear = null; level = 0; }
  function finish(next: "done" | "failed"): void {
    closeEar();
    clip = [];
    step = next;
    onResult(resultText(result));
  }
  function enter(next: MicStep): void {
    step = next;
    left = next in MIC_SECONDS ? MIC_SECONDS[next as keyof typeof MIC_SECONDS] : 0;
    startSum();
    paintIn = 0;
  }
  async function openInVr(): Promise<void> {
    const mine = run;
    enter("opening");
    const from = performance.now();
    try {
      const opened = await open();
      if (mine !== run) { opened.close(); return; }
      ear = opened;
      result.openMs = performance.now() - from;
      result.echoCancellation = opened.stream.getAudioTracks()[0]?.getSettings().echoCancellation ?? null;
      result.during = noFrames();
      enter("quiet");
    } catch (error) {
      if (mine !== run) return;
      result.error = micError(error);
      finish("failed");
    }
  }
  async function playBack(): Promise<void> {
    const mine = run, mouth = ear;
    enter("listen");
    const length = clip.reduce((total, part) => total + part.length, 0);
    if (!mouth || !length) { finish("done"); return; }
    const buffer = mouth.context.createBuffer(1, length, mouth.context.sampleRate);
    let at = 0;
    for (const part of clip) { buffer.getChannelData(0).set(part, at); at += part.length; }
    const player = mouth.context.createBufferSource();
    player.buffer = buffer;
    player.connect(mouth.context.destination);
    player.onended = () => { if (mine === run) { result.echo = sumLevel(); finish("done"); } };
    player.start();
  }

  const WORDS: Record<MicStep, [string, string]> = {
    ready: ["Essai du micro", "Reste assis, rien ne bouge. Pince pour commencer."],
    closed: ["1 de 4 · Ne dis rien", "Je mesure l'image, micro fermé."],
    opening: ["2 de 4 · J'ouvre le micro", "Si le casque demande la permission, accepte."],
    quiet: ["2 de 4 · Ne dis rien", "Micro ouvert : j'écoute le silence."],
    speak: ["3 de 4 · Parle !", "Dis : « Bonjour Nestor, est-ce que tu m'entends ? »"],
    listen: ["4 de 4 · Écoute", "Tu devrais entendre ta voix. Ne dis rien."],
    done: ["Terminé", "Pince pour recommencer."],
    failed: ["Le micro n'a pas ouvert", "Pince pour réessayer."],
  };
  function paint(): void {
    const context = canvas.getContext("2d");
    if (!context) return;
    const [title, words] = WORDS[step];
    const over = step === "done" || step === "failed";
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(6, 12, 26, 0.92)";
    context.strokeStyle = step === "speak" ? "#7ff0b8" : "rgba(127, 166, 255, 0.7)";
    context.lineWidth = step === "speak" ? 10 : 4;
    context.beginPath();
    context.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 36);
    context.fill();
    context.stroke();
    context.fillStyle = "#ffffff";
    context.font = "700 64px system-ui, sans-serif";
    context.fillText(title, 56, 110, 912);
    context.fillStyle = "#c9d3ee";
    context.font = "500 38px system-ui, sans-serif";
    context.fillText(words, 56, 180, 912);
    if (over) {
      verdicts(result).forEach(({ ok, words: line }, index) => {
        const y = 280 + index * 82;
        context.font = "700 48px system-ui, sans-serif";
        context.fillStyle = ok === null ? "#9aa6c4" : ok ? "#7ff0b8" : "#ff8a7a";
        context.fillText(ok === null ? "?" : ok ? "✓" : "✗", 56, y);
        context.fillStyle = "#e8eeff";
        context.font = "500 40px system-ui, sans-serif";
        context.fillText(line, 120, y, 848);
      });
    } else {
      if (left > 0) {
        context.font = "700 120px system-ui, sans-serif";
        context.fillStyle = "#9fb4ff";
        context.fillText(String(Math.ceil(left)), 56, 360);
      }
      // What the microphone hears, live.
      context.fillStyle = "rgba(127, 166, 255, 0.18)";
      context.fillRect(56, 450, 912, 64);
      const share = ear ? Math.min(1, Math.max(0, (20 * Math.log10(Math.max(level, 1e-4)) + 70) / 60)) : 0;
      context.fillStyle = "#7ff0b8";
      context.fillRect(56, 450, 912 * share, 64);
      context.fillStyle = "#9aa6c4";
      context.font = "500 32px system-ui, sans-serif";
      context.fillText(ear ? "Micro ouvert : la barre suit le son" : "Micro fermé", 56, 570, 912);
    }
    texture.needsUpdate = true;
  }
  paint();

  return {
    group,
    step: () => step,
    result: () => structuredClone(result),
    async allow() {
      try {
        (await open()).close();
        level = 0;
        allowed = true;
        return "Micro permis. Entre dans la station.";
      } catch (error) { return `Micro pas ouvert : ${micError(error)}. Tu peux entrer quand même : l'essai réessaiera.`; }
    },
    press() {
      if (step !== "ready" && step !== "done" && step !== "failed") return;
      run += 1;
      closeEar();
      clip = [];
      result = emptyResult();
      result.granted = allowed;
      result.before = noFrames();
      enter("closed");
    },
    tick(frameMs, targetHz) {
      const seconds = Math.min(1, frameMs / 1000); // Real time, however slow the picture.
      if (step === "closed" && result.before) addFrame(result.before, frameMs, targetHz);
      if (step === "quiet" && result.during) addFrame(result.during, frameMs, targetHz);
      if (left > 0) {
        left -= seconds;
        if (left <= 0) {
          if (step === "closed") void openInVr();
          else if (step === "quiet") { result.quiet = sumLevel(); enter("speak"); }
          else if (step === "speak") { result.speech = sumLevel(); void playBack(); }
        }
      }
      paintIn -= seconds;
      if (paintIn <= 0) { paintIn = 0.1; paint(); }
    },
    face(heading, head) {
      // A metre and a half ahead, just under the eyes, facing them.
      group.position.set(head.x - Math.sin(heading) * 1.5, head.y - 0.08, head.z - Math.cos(heading) * 1.5);
      group.rotation.set(0, heading, 0);
    },
    stop() {
      run += 1;
      closeEar();
      clip = [];
      if (step === "ready" || step === "done" || step === "failed") return;
      step = "ready";
      left = 0;
      onResult(`Essai arrêté avant la fin.\n${resultText(result)}`);
    },
  };
}
