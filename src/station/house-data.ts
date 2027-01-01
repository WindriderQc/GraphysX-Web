/**
 * The house on the Earth (lot V3D-F1): what it knows, read and said plainly. Pure, no three.js.
 *
 * Privacy, from the design: at a glance only numbers and lanterns. A title is spoken on an opened
 * card and nowhere else (not on a label, not in the page's text). No mail content, ever.
 * `parseHouse` reads Core's projection (`GET /owner/work/data/house`, same origin as `/station`).
 */
import type { ScreenCard } from "./satellite-screen";

export type HouseBox = { position: [number, number, number]; size: [number, number, number]; color: string };
export type HouseRoom = { id: string; label: string; position: [number, number, number] };
export type HouseDevice = { id: string; label: string; roomId: string | null; kind: "light" | "switch" | "sensor"; state: "on" | "off" | "unknown"; reading: string | null; reportedAt: string | null; position: [number, number, number] };
export type HouseAction = { id: string; category: string; title: string; dueAt: string | null; source: string | null;
  /** Core's own judgement: the date is old or passed, ask again whether it still matters. Never an emergency. */
  recheck?: boolean };
export type HouseEvent = { startAt: string; endAt: string; title: string; allDay?: boolean };
export type House = {
  observedAt: string;
  /** The plan is a sketch, not a survey. */
  approximate: boolean;
  boxes: HouseBox[];
  rooms: HouseRoom[];
  devices: HouseDevice[];
  /** Accepted personal actions; null when Core could not read them. */
  actions: HouseAction[] | null;
  /** Core had more actions than it sent. */
  moreActions?: boolean;
  /** What waits to be sorted, as a single number; null when not read. */
  mailbox: number | null;
  /** Today's events; null when the calendar could not be read. */
  day: HouseEvent[] | null;
  demo: boolean;
};
export type HouseStatus = "waiting" | "available" | "stale" | "unavailable";
/** A reading older than this is shown grey. */
export const HOUSE_STALE_MS = 90_000;
/** A device that has not spoken for this long is not shown as on or off. */
export const DEVICE_SILENT_MS = 24 * 3_600_000;
const LANTERN_SOON_MS = 24 * 3_600_000;
const ZONE = "America/Toronto";

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null);
const text = (value: unknown, max = 160): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const date = (value: unknown): string | null => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null);
const triple = (value: unknown): [number, number, number] | null =>
  (Array.isArray(value) && value.length === 3 && value.every((part) => typeof part === "number" && Number.isFinite(part) && Math.abs(part) <= 25) ? value as [number, number, number] : null);
/** Every row or nothing: a list with a broken row is not a shorter list. */
function rows<T>(value: unknown, max: number, read: (row: Record<string, unknown>) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const out: T[] = [];
  for (const entry of value) {
    const row = record(entry);
    const parsed = row && read(row);
    if (!parsed) return null;
    out.push(parsed);
  }
  return out;
}

export function parseHouse(value: unknown): House | null {
  const source = record(value);
  const observedAt = source && date(source.observedAt);
  if (!source || !observedAt) return null;
  const boxes = rows(source.boxes, 120, (row) => {
    const position = triple(row.position);
    const size = triple(row.size);
    const color = text(row.color, 7);
    return position && size && size.every((part) => part > 0) && color && /^#[0-9a-f]{6}$/i.test(color) ? { position, size, color } : null;
  });
  const rooms = rows(source.rooms, 12, (row) => {
    const position = triple(row.position);
    const label = text(row.label, 48);
    const id = text(row.id, 48) ?? label;
    return position && label && id ? { id, label, position } : null;
  });
  const devices = rows(source.devices, 60, (row): HouseDevice | null => {
    const id = text(row.id, 60);
    const label = text(row.label, 60);
    const position = triple(row.position);
    const kind = row.kind === "light" || row.kind === "switch" || row.kind === "sensor" ? row.kind : null;
    if (!id || !label || !position || !kind) return null;
    return { id, label, position, kind, roomId: text(row.roomId, 48), state: row.state === "on" || row.state === "off" ? row.state : "unknown", reading: text(row.reading, 40), reportedAt: date(row.reportedAt) };
  });
  if (!boxes?.length || !rooms || !devices) return null;
  const actions = rows(source.actions, 60, (row): HouseAction | null => {
    const id = text(row.id, 80);
    const title = text(row.title);
    return id && title ? { id, title, category: text(row.category, 40) ?? "Action", dueAt: date(row.dueAt), source: text(row.source, 60), recheck: row.recheck === true } : null;
  });
  const day = rows(source.day, 40, (row): HouseEvent | null => {
    const startAt = date(row.startAt);
    const endAt = date(row.endAt);
    const title = text(row.title);
    return startAt && endAt && title && Date.parse(endAt) >= Date.parse(startAt) ? { startAt, endAt, title, allDay: row.allDay === true } : null;
  });
  const mailbox = typeof source.mailbox === "number" && Number.isInteger(source.mailbox) && source.mailbox >= 0 ? source.mailbox : null;
  return { observedAt, approximate: source.approximate === true, boxes, rooms, devices, actions, moreActions: source.moreActions === true, mailbox, day, demo: source.demo === true };
}

export function createHouseLiveState(clock: () => number = Date.now) {
  let house: House | null = null;
  let answered = false;
  return {
    set(value: unknown): boolean {
      answered = true;
      if (value === null) return true; // Silence: the last reading ages and turns grey.
      const parsed = parseHouse(value);
      if (!parsed) return false;
      house = parsed;
      return true;
    },
    view(): { house: House | null; status: HouseStatus } {
      if (!house) return { house: null, status: answered ? "unavailable" : "waiting" };
      return { house, status: clock() - Date.parse(house.observedAt) > HOUSE_STALE_MS ? "stale" : "available" };
    },
  };
}

// ---------------------------------------------------------------- what is shown, and in what words
export type Lantern = "late" | "soon" | "recheck" | "calm" | "undated";
/** Lit when the due time nears; late once past; calm before; no due time, no urgency invented. */
export function lanternOf(action: HouseAction, nowMs: number): Lantern {
  if (action.recheck) return "recheck";
  if (!action.dueAt) return "undated";
  const left = Date.parse(action.dueAt) - nowMs;
  return left < 0 ? "late" : left <= LANTERN_SOON_MS ? "soon" : "calm";
}
const LANTERN_RANK: Record<Lantern, number> = { late: 0, soon: 1, recheck: 2, calm: 3, undated: 4 };
export function lanternsInOrder(actions: HouseAction[], nowMs: number): { action: HouseAction; lantern: Lantern }[] {
  return actions.map((action) => ({ action, lantern: lanternOf(action, nowMs) }))
    .sort((a, b) => LANTERN_RANK[a.lantern] - LANTERN_RANK[b.lantern] || (Date.parse(a.action.dueAt ?? "") || Infinity) - (Date.parse(b.action.dueAt ?? "") || Infinity) || a.action.id.localeCompare(b.action.id));
}
/** On, off, or unknown when it says nothing or has been silent for a day. */
export function deviceState(device: HouseDevice, nowMs: number): "on" | "off" | "unknown" {
  if (!device.reportedAt || nowMs - Date.parse(device.reportedAt) > DEVICE_SILENT_MS) return "unknown";
  return device.state;
}

/**
 * A reading no house can give: the sensor is broken or unplugged. 1 January 2027, in the headset: "179
 * degrees Celsius. We have a problem". It is said as such, never shown as a measure.
 */
const PLAUSIBLE: [RegExp, number, number][] = [[/°\s*C/i, -50, 84], [/hPa/i, 850, 1090], [/%/, 0, 100]];
export function sensorSuspect(device: HouseDevice): boolean {
  if (device.kind !== "sensor" || !device.reading) return false;
  const value = Number.parseFloat(device.reading.replace(/\u2212/g, "-").replace(/\s(?=\d)/g, "").replace(",", "."));
  const range = PLAUSIBLE.find(([unit]) => unit.test(device.reading as string));
  return !!range && Number.isFinite(value) && (value < range[1] || value > range[2]);
}
/** The sign at the door: how many tasks, and how many of them want an answer. */
export function doorWords(house: House, nowMs: number): string[] {
  if (!house.actions) return ["Tâches non lues"];
  if (!house.actions.length) return ["Aucune tâche"];
  const count = (kind: Lantern) => (house.actions ?? []).filter((action) => lanternOf(action, nowMs) === kind).length;
  const late = count("late"), soon = count("soon"), recheck = count("recheck");
  const said = [late ? `${late} en retard` : "", soon ? `${soon} bientôt` : "", recheck ? `${recheck} à revoir` : ""].filter(Boolean);
  return [`${house.moreActions ? "Plus de " : ""}${plural(house.actions.length, "tâche")}`, ...(said.length ? [said.join(" · ")] : [])];
}

const dayAt = new Intl.DateTimeFormat("fr-CA", { weekday: "short", day: "numeric", month: "short", timeZone: ZONE });
const isoDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: ZONE });
const hourParts = new Intl.DateTimeFormat("en-CA", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONE });
/** « 14 h 05 », at home. */
export function hourWords(ms: number): string {
  const parts = hourParts.formatToParts(ms);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${Number(get("hour"))} h ${get("minute")}`;
}
/** The hour at home as a turn of the day's ring, from 0 (midnight, top) to 1. */
export function dayTurn(ms: number): number {
  const parts = hourParts.formatToParts(ms);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return (get("hour") * 60 + get("minute")) / 1440;
}
/** An event's arc on today's ring, cut at midnight on both sides; null when it is not today. */
export function eventArc(event: HouseEvent, nowMs: number): { from: number; to: number } | null {
  if (event.allDay) return null; // It has no hour: the day's card says it.
  const today = isoDay.format(nowMs);
  const start = Date.parse(event.startAt);
  const end = Date.parse(event.endAt);
  const startDay = isoDay.format(start);
  const endDay = isoDay.format(Math.max(start, end - 1));
  if (startDay > today || endDay < today) return null;
  const from = startDay < today ? 0 : dayTurn(start);
  const to = endDay > today ? 1 : isoDay.format(end) > today ? 1 : dayTurn(end);
  return { from, to: Math.max(from, to) };
}
export function nextEvent(house: House, nowMs: number): HouseEvent | null {
  return (house.day ?? []).filter((event) => !event.allDay && Date.parse(event.endAt) > nowMs).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0] ?? null;
}
function dueWords({ dueAt, recheck }: HouseAction, nowMs: number): string {
  if (!dueAt) return recheck ? "La date de l'activité est passée : encore utile ?" : "Sans échéance";
  const at = Date.parse(dueAt);
  const when = isoDay.format(at) === isoDay.format(nowMs) ? `aujourd'hui, ${hourWords(at)}` : `${dayAt.format(at)}, ${hourWords(at)}`;
  if (recheck) return `C'était ${when} : encore utile ?`;
  return at < nowMs ? `En retard : c'était ${when}` : `Pour ${when}`;
}
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count > 1 ? many : one}`;

/** The one line read at a glance: counts only, never a title. */
export function houseSummary(house: House | null, status: HouseStatus, nowMs: number): string {
  if (!house) return status === "waiting" ? "La maison se lit…" : "La maison ne répond pas.";
  const said: string[] = [];
  if (house.actions) {
    const late = house.actions.filter((action) => lanternOf(action, nowMs) === "late").length;
    said.push(house.actions.length ? `${house.moreActions ? "plus de " : ""}${plural(house.actions.length, "action")}${late ? `, dont ${late} en retard` : ""}` : "aucune action");
  } else said.push("actions non lues");
  said.push(house.mailbox === null ? "boîte aux lettres non lue" : `${house.mailbox} à trier`);
  const lit = house.devices.filter((device) => device.kind !== "sensor" && deviceState(device, nowMs) === "on").length;
  said.push(plural(lit, "appareil allumé", "appareils allumés"));
  const broken = house.devices.filter((device) => sensorSuspect(device) && deviceState(device, nowMs) !== "unknown").length;
  if (broken) said.push(`${plural(broken, "capteur")} à vérifier`);
  return `${status === "stale" ? "Lecture ancienne : " : ""}${said.join(" · ")}`;
}

const GREY = "#8e98ad";
const LANTERN_WORDS: Record<Lantern, [string, string]> = {
  late: ["En retard", "#ff6b6b"], soon: ["Bientôt", "#ffb545"], recheck: ["À revoir", "#b9a5e8"], calm: ["À venir", "#7fd6c2"], undated: ["Sans échéance", GREY],
};
/** The card of what was pinched: `house`, `house:action:<id>`, `house:device:<id>`, `house:mailbox`, `house:day`. */
export function houseItemCard(id: string, house: House | null, status: HouseStatus, nowMs: number): ScreenCard | null {
  const read = house ? `${house.demo ? "DÉMO · données fictives" : `Lu à ${hourWords(Date.parse(house.observedAt))}`}` : "";
  if (id === "house") {
    if (!house) return { title: "La maison", status: status === "waiting" ? "Lecture en cours" : "Core muet", colour: GREY, lines: ["Rien n'est affiché sans lecture."] };
    const next = nextEvent(house, nowMs);
    return {
      title: "La maison", status: status === "stale" ? "Lecture ancienne" : "En direct", colour: status === "stale" ? GREY : "#7fd6c2",
      lines: [
        house.actions ? `${house.moreActions ? "Plus de " : ""}${plural(house.actions.length, "action acceptée", "actions acceptées")}` : "Actions : non lues",
        house.mailbox === null ? "Boîte aux lettres : non lue" : `Boîte aux lettres : ${house.mailbox} à trier`,
        house.day === null ? "Agenda : non lu" : next ? `Prochain événement : ${hourWords(Date.parse(next.startAt))}` : "Plus rien à l'agenda aujourd'hui",
        ...(house.approximate ? ["Plan approximatif"] : []), read,
      ],
    };
  }
  if (!house) return null;
  if (id.startsWith("house:action:")) {
    const action = house.actions?.find((row) => row.id === id.slice(13));
    if (!action) return null;
    const [word, colour] = LANTERN_WORDS[lanternOf(action, nowMs)];
    return { title: action.title, status: `${word} · ${action.category}`, colour: status === "stale" ? GREY : colour, lines: [dueWords(action, nowMs), ...(action.source ? [`Source : ${action.source}`] : []), read] };
  }
  if (id.startsWith("house:device:")) {
    const device = house.devices.find((row) => row.id === id.slice(13));
    if (!device) return null;
    const state = deviceState(device, nowMs);
    const room = house.rooms.find((row) => row.id === device.roomId)?.label;
    const seen = device.reportedAt ? `Dernier signe : ${dayAt.format(Date.parse(device.reportedAt))}, ${hourWords(Date.parse(device.reportedAt))}` : "Jamais observé";
    if (state !== "unknown" && sensorSuspect(device)) return { title: device.label, status: "Capteur à vérifier", colour: "#ffb545", lines: [...(room ? [room] : []), `Il dit ${device.reading} : valeur impossible.`, "Débranché ou brisé, probablement.", seen, read] };
    const words = state === "unknown" ? "État inconnu" : device.kind === "sensor" ? device.reading ?? "Aucune valeur" : state === "on" ? "Allumé" : "Éteint";
    return { title: device.label, status: words, colour: state === "on" ? "#ffd27a" : GREY, lines: [...(room ? [room] : []), ...(device.kind !== "sensor" && device.reading && state !== "unknown" ? [device.reading] : []), seen, read] };
  }
  if (id === "house:mailbox") {
    return { title: "La boîte aux lettres", status: house.mailbox === null ? "Non lue" : `${house.mailbox} à trier`, colour: house.mailbox ? "#ffb545" : GREY, lines: ["Ce que Nestor a relevé et que tu n'as pas trié.", "Un seul nombre : aucun courriel ne s'ouvre ici.", read] };
  }
  if (id === "house:day") {
    if (!house.day) return { title: "La journée", status: "Agenda non lu", colour: GREY, lines: [read] };
    const left = house.day.filter((event) => Date.parse(event.endAt) > nowMs).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
    return { title: "La journée", status: left.length ? plural(left.length, "événement à venir", "événements à venir") : "Plus rien aujourd'hui", colour: "#8fb8ff",
      lines: [...left.slice(0, 4).map((event) => `${event.allDay ? "Toute la journée" : hourWords(Date.parse(event.startAt))} · ${event.title}`), ...(left.length > 4 ? [`et ${left.length - 4} de plus`] : []), read] };
  }
  return null;
}
