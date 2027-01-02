/**
 * What Nestor shows and what he asks, in the headset. Both are read from his own page (nestor-voice.ts):
 * the picture on its board, and the card of a command that waits for a yes. The answer presses the card's
 * own button: AgentX keeps the request, its deadline and its one-use token.
 *
 * 2 January 2027: « Refuser » and « Autoriser une fois » only, the finger kept there two seconds, and the
 * whole command read before it can be allowed. « Toujours autoriser » stays on Nestor's page.
 */
import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, SRGBColorSpace, Vector3 } from "three";
import { createFingerHold, type Finger, type HoldButton } from "./finger-hold";
import type { VoiceApproval, VoiceBridge, VoicePicture } from "./nestor-voice";
import { fitLines } from "./text-fit";

export const ANSWER_SECONDS = 2;
/** How long the last word stays once a request is over. */
const LAST_WORD_SECONDS = 4;

/** Characters that draw nothing, or reorder what is drawn: a command must not hide behind them. */
const UNSEEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u00a0\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u2000-\u200f\u2028-\u202f\u205f-\u206f\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0]|[\u{e0000}-\u{e0fff}]/gu;
export function plainly(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(UNSEEN, (sign) => (sign === "\t" ? "⇥ " : `\\u{${(sign.codePointAt(0) ?? 0).toString(16)}}`));
}

/** Every character, over as many lines as it takes: nothing is cut, a long word is broken. */
export function allLines(measure: (text: string) => number, text: string, room: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const piece of paragraph.match(/\S+|\s+/gu) ?? []) {
      if (measure(line + piece) <= room) { line += piece; continue; }
      if (line.trim()) { lines.push(line); line = ""; }
      for (const sign of piece) {
        if (line && measure(line + sign) > room) { lines.push(line); line = ""; }
        line += sign;
      }
    }
    lines.push(line);
  }
  return lines;
}

// The board, in metres, and its canvas: 2.5 pixels a millimetre, so a line of text is about 1.5 degrees high.
const BOARD = { width: 0.42, height: 0.32, pixels: 2500 };
const LINE = 38, LINES = 12, TOP = 96;
const BUTTON_Y = -0.125, BUTTON_HEIGHT = 0.05;
const AWAY = 0.45;

type Body = { text: string; code: boolean };
type Paint = { asked: VoiceApproval; page: number; pages: Body[][]; status: string; buttons: HoldButton[] };

const LOOK = { deny: { at: -0.135, width: 0.12, colour: "#ff9aa8" }, more: { at: 0, width: 0.12, colour: "#9fc2ff" }, once: { at: 0.135, width: 0.12, colour: "#6dffa8" } } as const;
type ButtonId = keyof typeof LOOK;

export type NestorBoard = {
  group: Group;
  tick(seconds: number, voice: VoiceBridge | null, head: { position: Vector3; forward: Vector3 } | null, fingers: { hand: string; tip: Vector3 | null }[]): void;
  /** A ray that meets the request's board goes no farther. */
  blocks(origin: Vector3, direction: Vector3): boolean;
  /** The picture on show, as something to pinch; null when there is none. */
  picture(): { position: Vector3 } | null;
  closePicture(): void;
  /** Before the eyes, whichever way the chair faces (rig frame). */
  face(heading: number, head: { x: number; z: number }): void;
  state(): { asked: string | null; page: number; pages: number; holding: string | null; share: number; status: string; picture: { key: string; words: string; drawn: boolean } | null };
  /** The middle of a button (world), for the checks. */
  buttonAt(id: string): Vector3 | null;
};

function plane(width: number, height: number, pixels: number): { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; canvas: HTMLCanvasElement; texture: CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * pixels);
  canvas.height = Math.round(height * pixels);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // Tested against depth, so that the hand in front of it is seen; drawn after everything he covers.
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  return { mesh, canvas, texture };
}

export function createNestorBoard(): NestorBoard {
  const group = new Group();
  group.name = "Station.NestorBoard";
  const sheet = plane(BOARD.width, BOARD.height, BOARD.pixels);
  sheet.mesh.name = "Station.NestorRequest";
  sheet.mesh.renderOrder = 40;
  sheet.mesh.visible = false;
  const fill = new Mesh(new PlaneGeometry(1, BUTTON_HEIGHT), new MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }));
  fill.renderOrder = 41;
  const rings = ["left", "right"].map((hand) => {
    const ring = new Mesh(new RingGeometry(0.007, 0.01, 32), new MeshBasicMaterial({ color: "#7fe3ff", transparent: true, depthWrite: false }));
    ring.renderOrder = 42;
    sheet.mesh.add(ring);
    return { hand, ring };
  });
  sheet.mesh.add(fill);
  const frame = plane(0.56, 0.48, 1900);
  frame.mesh.name = "Station.NestorPicture";
  frame.mesh.renderOrder = 29;
  frame.mesh.visible = false;
  group.add(sheet.mesh, frame.mesh);

  const hold = createFingerHold();
  let asked: VoiceApproval | null = null, over = 0, page = 0, seen = 0, status = "", sending = "", painted = "", sent = false;
  let pages: Body[][] = [];
  const dismissed = new Set<string>();
  let holding: { id: string | null; share: number } = { id: null, share: 0 };

  function write(request: VoiceApproval): Body[][] {
    const context = sheet.canvas.getContext("2d");
    const lines: Body[] = [];
    const add = (text: string, code: boolean) => {
      if (context) context.font = font(code);
      const room = sheet.canvas.width - 100;
      for (const line of allLines((value) => context?.measureText(value).width ?? value.length * 18, plainly(text), room)) lines.push({ text: line, code });
    };
    if (request.reason) add(`Pourquoi : ${request.reason}`, false);
    if (request.where) add(`Machine : ${request.where}`, false);
    add("Commande exacte :", false);
    add(request.command, true);
    if (request.warning) add(request.warning, false);
    return Array.from({ length: Math.ceil(lines.length / LINES) }, (_, index) => lines.slice(index * LINES, (index + 1) * LINES));
  }
  const font = (code: boolean) => (code ? "500 29px ui-monospace, monospace" : "400 29px system-ui, sans-serif");

  function buttons(): HoldButton[] {
    if (!asked) return [];
    const open = !asked.answered && !sent;
    const ready = (choice: string) => open && !!asked?.choices.some((row) => row.choice === choice && row.ready);
    const place = (id: ButtonId, can: boolean, seconds: number): HoldButton => ({ id, x: LOOK[id].at, y: BUTTON_Y, width: LOOK[id].width, height: BUTTON_HEIGHT, ready: can, seconds });
    return [
      place("deny", ready("deny"), ANSWER_SECONDS),
      ...(pages.length > 1 ? [place("more", open, 0)] : []),
      // Read to its last line first.
      ...(asked.choices.some((row) => row.choice === "once") ? [place("once", ready("once") && seen >= pages.length - 1, ANSWER_SECONDS)] : []),
    ];
  }

  function paint(view: Paint): void {
    const key = JSON.stringify([view.asked.id, view.page, view.status, view.asked.notice, view.buttons.map((row) => [row.id, row.ready])]);
    const context = sheet.canvas.getContext("2d");
    if (key === painted || !context) return;
    painted = key;
    const { width, height } = sheet.canvas;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "rgba(8, 14, 30, 0.97)";
    context.beginPath();
    context.roundRect(4, 4, width - 8, height - 8, 34);
    context.fill();
    context.strokeStyle = "#ffc45c";
    context.lineWidth = 5;
    context.stroke();
    context.textBaseline = "middle";
    context.textAlign = "left";
    context.fillStyle = "#ffd98f";
    context.font = "600 40px system-ui, sans-serif";
    context.fillText(view.asked.title, 50, 52, width - 100);
    (view.pages[view.page] ?? []).forEach((line, index) => {
      context.font = font(line.code);
      context.fillStyle = line.code ? "#ffffff" : "#c9d3ee";
      context.fillText(line.text, 50, TOP + LINE * (index + 0.5));
    });
    context.textAlign = "center";
    context.font = "400 27px system-ui, sans-serif";
    context.fillStyle = "#ffd98f";
    const open = view.buttons.some((row) => row.ready);
    const unread = open && seen < view.pages.length - 1;
    const words = view.status || (unread ? "Lis la demande jusqu'au bout pour pouvoir l'autoriser." : `${view.asked.notice} Garde le doigt deux secondes sur ta réponse.`);
    fitLines((text) => context.measureText(text).width, words, width - 100, 2).forEach((line, index) => context.fillText(line, width / 2, TOP + LINE * LINES + 26 + index * 32));
    for (const button of view.buttons) {
      const look = LOOK[button.id as ButtonId];
      const x = (button.x - button.width / 2 + BOARD.width / 2) * BOARD.pixels, y = (BOARD.height / 2 - button.y - button.height / 2) * BOARD.pixels;
      context.globalAlpha = button.ready ? 1 : 0.35;
      context.fillStyle = "rgba(24, 38, 72, 0.96)";
      context.beginPath();
      context.roundRect(x, y, button.width * BOARD.pixels, button.height * BOARD.pixels, 24);
      context.fill();
      context.strokeStyle = look.colour;
      context.lineWidth = 4;
      context.stroke();
      context.fillStyle = look.colour;
      context.font = "600 31px system-ui, sans-serif";
      const label = button.id === "more" ? `Suite ${view.page + 1}/${view.pages.length}` : view.asked.choices.find((row) => row.choice === button.id)?.label ?? "";
      context.fillText(label, x + button.width * BOARD.pixels / 2, y + button.height * BOARD.pixels / 2, button.width * BOARD.pixels - 24);
      context.globalAlpha = 1;
    }
    sheet.texture.needsUpdate = true;
  }

  function finish(words: string): void { status = words; if (!over) over = LAST_WORD_SECONDS; }
  function follow(next: VoiceApproval | null, head: { position: Vector3; forward: Vector3 }): void {
    if (next && next.id !== asked?.id && !dismissed.has(next.id)) {
      if (asked) dismissed.add(asked.id);
      asked = next; over = 0; page = 0; seen = 0; status = ""; sending = ""; painted = ""; sent = false;
      pages = write(next);
      hold.reset();
      // Within the finger's reach, a little low, square to the eyes, where they look as it comes.
      const flat = Math.hypot(head.forward.x, head.forward.z) || 1;
      sheet.mesh.position.set(head.position.x + head.forward.x / flat * AWAY, head.position.y - 0.1, head.position.z + head.forward.z / flat * AWAY);
      sheet.mesh.rotation.set(-Math.atan2(0.1, AWAY), Math.atan2(-head.forward.x, -head.forward.z), 0, "YXZ");
    } else if (asked && next?.id === asked.id) {
      asked = next;
      if (next.answered && !over) { finish(next.status); sending = sent ? next.status : ""; }
      else if (next.answered && next.status && next.status !== status) { status = next.status; over = LAST_WORD_SECONDS; }
    } else if (asked && sent && status === sending) {
      // Gone before his page said more: the answer left, and the turn goes on.
      sending = ""; status = "Ta réponse est partie."; over = LAST_WORD_SECONDS;
    } else if (asked && !over) {
      // His page took the card away: answered elsewhere, or withdrawn because the turn stopped.
      finish("Cette demande n'attend plus. Rien n'est parti d'ici.");
      asked = { ...asked, answered: true };
    }
  }

  // ---- what he shows
  let shown: { key: string; url: string; words: string; drawn: boolean } | null = null;
  let closed: string | null = null;
  let met: VoiceBridge | null = null;
  function paintPicture(picture: VoicePicture, image: HTMLImageElement | null, words: string): void {
    const context = frame.canvas.getContext("2d");
    if (!context) return;
    const { width, height } = frame.canvas, foot = 76;
    context.clearRect(0, 0, width, height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    let bottom = height - foot;
    if (image) {
      const scale = Math.min(width / image.naturalWidth, (height - foot) / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      context.drawImage(image, (width - w) / 2, height - foot - h, w, h);
    } else {
      bottom = height - foot - 130;
      context.fillStyle = "rgba(8, 14, 30, 0.9)";
      context.beginPath();
      context.roundRect(60, bottom, width - 120, 120, 24);
      context.fill();
      context.fillStyle = "#f2f6ff";
      context.font = "500 36px system-ui, sans-serif";
      fitLines((text) => context.measureText(text).width, words || "L'image arrive…", width - 200, 2).forEach((line, index, all) => context.fillText(line, width / 2, bottom + 60 + (index - (all.length - 1) / 2) * 44));
    }
    context.fillStyle = "rgba(8, 14, 30, 0.9)";
    context.beginPath();
    context.roundRect(60, height - foot + 8, width - 120, foot - 12, 22);
    context.fill();
    context.fillStyle = "#c9d3ee";
    context.font = "500 30px system-ui, sans-serif";
    context.fillText(fitLines((text) => context.measureText(text).width, picture.title || "Image", width - 200, 1)[0] ?? "", width / 2, height - foot / 2 + 2);
    frame.texture.needsUpdate = true;
  }
  function showPicture(next: VoicePicture | null): void {
    if (!next || next.key === closed) { shown = null; return; }
    if (shown && shown.key === next.key && shown.url === next.url && (shown.drawn || shown.url || shown.words === next.words)) return;
    const mine: NonNullable<typeof shown> = { key: next.key, url: next.url, words: next.words, drawn: false };
    shown = mine;
    paintPicture(next, null, next.url ? "" : next.words);
    if (!next.url) return;
    const image = new Image();
    image.onload = () => { if (shown === mine) { mine.drawn = true; paintPicture(next, image, ""); } };
    image.onerror = () => { if (shown === mine) { mine.words = "Cette image ne peut pas s'afficher ici. Elle est sur la page de Nestor."; paintPicture(next, null, mine.words); } };
    image.src = next.url;
  }

  const local = new Vector3(), crossing = new Vector3(), way = new Vector3();
  return {
    group,
    tick(seconds, voice, head, tips) {
      if (voice && met !== voice) { met = voice; closed = voice.picture?.()?.key ?? null; } // What his page showed before is not news.
      showPicture(voice?.picture?.() ?? null);
      frame.mesh.visible = !!shown && !!head;
      if (!head) { hold.reset(); holding = { id: null, share: 0 }; sheet.mesh.visible = false; return; }
      follow(voice?.approval?.() ?? null, head);
      if (over && (over -= seconds) <= 0) { if (asked) dismissed.add(asked.id); asked = null; over = 0; }
      sheet.mesh.visible = !!asked;
      if (!asked) { holding = { id: null, share: 0 }; return; }
      sheet.mesh.updateWorldMatrix(true, false);
      const fingers: Finger[] = [];
      for (const { ring } of rings) ring.visible = false;
      for (const { hand, tip } of tips) {
        if (tip) sheet.mesh.worldToLocal(local.copy(tip));
        fingers.push({ hand, sure: !!tip, x: tip ? local.x : 0, y: tip ? local.y : 0, z: tip ? local.z : 0 });
        const ring = rings.find((entry) => entry.hand === hand)?.ring;
        if (tip && ring && Math.abs(local.x) < BOARD.width / 2 && Math.abs(local.y) < BOARD.height / 2 && local.z < 0.1 && local.z > -0.04) {
          ring.visible = true;
          ring.position.set(local.x, local.y, 0.002);
          ring.scale.setScalar(0.8 + 10 * Math.max(0, local.z));
        }
      }
      const step = hold.step(fingers, buttons(), seconds);
      holding = { id: step.id, share: step.share };
      if (step.done === "more") { page = (page + 1) % pages.length; seen = Math.max(seen, page); }
      else if (step.done) {
        sent = !!voice?.answer?.(asked.id, step.done);
        if (!sent) { finish("Rien n'est parti : cette demande n'attend plus de réponse."); asked = { ...asked, answered: true }; }
      }
      const look = step.id && step.id !== "more" ? LOOK[step.id as ButtonId] : null;
      fill.visible = !!look && step.share > 0;
      if (look) {
        fill.scale.x = Math.max(0.001, look.width * step.share);
        fill.position.set(look.at - look.width * (1 - step.share) / 2, BUTTON_Y, 0.001);
        fill.material.color.set(look.colour);
      }
      paint({ asked, page, pages, status: status || (sent ? "Envoi de ta réponse…" : ""), buttons: buttons() });
    },
    blocks(origin, direction) {
      if (!sheet.mesh.visible) return false;
      sheet.mesh.worldToLocal(crossing.copy(origin));
      sheet.mesh.worldToLocal(way.copy(origin).add(direction)).sub(crossing);
      if (crossing.z <= 0 || way.z >= 0) return false;
      crossing.addScaledVector(way, -crossing.z / way.z);
      return Math.abs(crossing.x) < BOARD.width / 2 && Math.abs(crossing.y) < BOARD.height / 2;
    },
    picture: () => (frame.mesh.visible ? { position: frame.mesh.getWorldPosition(new Vector3()) } : null),
    closePicture() { closed = shown?.key ?? closed; shown = null; frame.mesh.visible = false; },
    face(heading, head) {
      // Over Nestor, whose place is a little left: clear of the table and of the panel.
      const x = -0.4, z = -0.92;
      frame.mesh.position.set(head.x + x * Math.cos(heading) + z * Math.sin(heading), 0.38, head.z - x * Math.sin(heading) + z * Math.cos(heading));
      frame.mesh.rotation.set(Math.atan2(0.38, 1), Math.atan2(head.x - frame.mesh.position.x, head.z - frame.mesh.position.z), 0, "YXZ");
    },
    state: () => ({ asked: asked && !over ? asked.id : null, page, pages: asked ? pages.length : 0, holding: holding.id, share: holding.share, status,
      picture: shown && { key: shown.key, words: shown.words, drawn: shown.drawn } }),
    buttonAt(id) {
      const button = asked && buttons().find((entry) => entry.id === id);
      return button ? sheet.mesh.localToWorld(new Vector3(button.x, button.y, 0)) : null;
    },
  };
}
