import type { Matrix4 } from "three";
import { IMPREZA_PRESENTATION_LIFT } from "./impreza-scene";

// TCPComm.cpp sends strlen bytes. The receiver appends its own terminator.
export function racinxGreeting(): Uint8Array {
  return new TextEncoder().encode("Alouette");
}

// Three stores column vectors in column-major order. TV3D stores row vectors
// in row-major order, so the byte order is the same after reflecting Z.
export function racinxMatrix(chassis: Matrix4): Uint8Array {
  const packet = new Uint8Array(64);
  const view = new DataView(packet.buffer);
  const signs = [1, 1, -1, 1];
  for (let i = 0; i < 16; i++) {
    const component = chassis.elements[i] * signs[i % 4] * signs[Math.floor(i / 4)];
    view.setFloat32(i * 4, i === 13 ? component - IMPREZA_PRESENTATION_LIFT : component, true);
  }
  return packet;
}

export function mountRacinxLink(panel: HTMLElement, chassis: () => Matrix4 | undefined) {
  const text = panel.querySelector<HTMLButtonElement>("[data-racinx-text]")!;
  const matrix = panel.querySelector<HTMLButtonElement>("[data-racinx-matrix]")!;
  const output = panel.querySelector<HTMLOutputElement>("output")!;
  let channel: MessageChannel | undefined;
  const close = () => {
    channel?.port1.close();
    channel?.port2.close();
    channel = undefined;
  };
  const send = (packet: Uint8Array, receive: (packet: Uint8Array) => string) => {
    close();
    const pair = new MessageChannel();
    channel = pair;
    pair.port2.onmessage = ({ data }: MessageEvent<Uint8Array>) => {
      if (channel !== pair) return;
      output.textContent = receive(data);
      close();
    };
    pair.port1.postMessage(packet, [packet.buffer]);
  };
  text.onclick = () => send(racinxGreeting(), bytes =>
    `Serveur · ${bytes.length} octets reçus · ${new TextDecoder().decode(bytes)}`);
  matrix.onclick = () => {
    const pose = chassis();
    if (!pose) return;
    send(racinxMatrix(pose), bytes => {
      const view = new DataView(bytes.buffer);
      const rows = Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 4 }, (_, col) => view.getFloat32((row * 4 + col) * 4, true).toFixed(3)).join("  "));
      return `${bytes.length} octets · Matrice TV3D\n${rows.join("\n")}`;
    });
  };
  return {
    reset() { close(); output.textContent = ""; },
    dispose: close,
  };
}
