import data from "./content/stockroom-scenes.json";
import type { AgentWorldVector3 } from "./agent-world-runtime";
import type { KeyframeTrackBehavior } from "./agent-world-motion";

export const STOCKROOM_DOCUMENTS = data.documents;
export type StockroomDocument = typeof STOCKROOM_DOCUMENTS[number];

export function stockroomXmlBytes(document: StockroomDocument): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(document.xmlBase64), character => character.charCodeAt(0));
}

export function stockroomXml(document: StockroomDocument): string {
  return new TextDecoder().decode(stockroomXmlBytes(document));
}

export function matchStockroomDocument(xml: string): StockroomDocument | undefined {
  const normalize = (source: string) => source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  const source = normalize(xml);
  return STOCKROOM_DOCUMENTS.find(document => normalize(stockroomXml(document)) === source);
}

export function stockroomModel(path: string) {
  const normalized = path.toLowerCase().replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  return data.models.find(model => model.aliases.some(alias => normalized === alias || normalized.endsWith("/" + alias)));
}

/** The authored X-file Armature translates along native Z; its Root maps that to Y. */
export function bonedGateTrack(origin: AgentWorldVector3, scale: AgentWorldVector3): KeyframeTrackBehavior {
  const animation = data.gateAnimation;
  return {
    id: "stockroom-boned-gate-global",
    type: "keyframes",
    durationSeconds: animation.lastTick / animation.ticksPerSecond,
    loop: true,
    carryContacts: true,
    positions: animation.offsets.map(([tick, offset]) => [
      tick / animation.ticksPerSecond, origin[0], origin[1] + offset * scale[1], origin[2],
    ]),
  };
}
