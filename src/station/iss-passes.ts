import * as sat from "satellite.js";
import { sunEciKm } from "./moon-position";

/**
 * When the ISS passes over home, from the same elements the station already draws it with.
 *
 * The rules are AgentX's own (`core/src/services/iss/issPasses.js`, behind Nestor's `iss_passes`
 * tool), so the station and Nestor give the same times: a pass is the time spent above the horizon;
 * it is visible to the naked eye while the ISS is at least 10 degrees high, lit by the Sun, and the
 * Sun at home is 6 degrees or more below the horizon. Clouds, obstacles and brightness are not known.
 *
 * Written as a generator: three days of sky are thousands of positions, too many for one headset
 * frame, so the page takes a few steps of it per frame.
 */
export interface PassPoint { atMs: number; azDeg: number; elDeg: number }
export interface IssPass {
  rise: PassPoint;
  top: PassPoint;
  set: PassPoint;
  /** The naked-eye part, or null when there is none. */
  visible: { start: PassPoint; end: PassPoint; top: PassPoint } | null;
}
export interface NextPasses { fromMs: number; untilMs: number; next: IssPass | null; nextVisible: IssPass | null }

const RAD = Math.PI / 180;
const EARTH_RADIUS_KM = 6378.137;
const STEP_MS = 20_000;
export const PASS_WINDOW_HOURS = 72;

const DIRECTIONS = ["nord", "nord-nord-est", "nord-est", "est-nord-est", "est", "est-sud-est", "sud-est", "sud-sud-est",
  "sud", "sud-sud-ouest", "sud-ouest", "ouest-sud-ouest", "ouest", "ouest-nord-ouest", "nord-ouest", "nord-nord-ouest"];
export function directionWords(azDeg: number): string {
  return DIRECTIONS[Math.round((((azDeg % 360) + 360) % 360) / 22.5) % 16];
}

type Sample = PassPoint & { eci: { x: number; y: number; z: number }; gmst: number };

/** Cylindrical Earth shadow; the penumbra is ignored. */
function sunlit(eci: { x: number; y: number; z: number }, atMs: number): boolean {
  const sun = sunEciKm(new Date(atMs));
  const length = Math.hypot(sun.x, sun.y, sun.z);
  const along = (eci.x * sun.x + eci.y * sun.y + eci.z * sun.z) / length;
  if (along > 0) return true;
  return Math.hypot(eci.x - (along * sun.x) / length, eci.y - (along * sun.y) / length, eci.z - (along * sun.z) / length) > EARTH_RADIUS_KM;
}

/** Yields after each position computed; returns the next pass and the next one visible to the eye. */
export function* searchPasses(record: sat.SatRec, home: { latDeg: number; lonDeg: number }, fromMs: number, hours = PASS_WINDOW_HOURS): Generator<void, NextPasses | null> {
  const observer = { latitude: home.latDeg * RAD, longitude: home.lonDeg * RAD, height: 0 };
  const untilMs = fromMs + hours * 3_600_000;
  const at = (atMs: number): Sample | null => {
    const date = new Date(atMs);
    const result = sat.propagate(record, date);
    const eci = result && typeof result.position === "object" ? result.position : null;
    if (!eci || !Number.isFinite(eci.x)) return null;
    const gmst = sat.gstime(date);
    const look = sat.ecfToLookAngles(observer, sat.eciToEcf(eci, gmst));
    return { atMs, eci, gmst, elDeg: look.elevation / RAD, azDeg: (((look.azimuth / RAD) % 360) + 360) % 360 };
  };
  const point = ({ atMs, azDeg, elDeg }: Sample): PassPoint => ({ atMs, azDeg, elDeg });
  /** The horizon between a position below it and one above, to the second. */
  function* crossing(below: Sample, above: Sample): Generator<void, Sample> {
    while (Math.abs(above.atMs - below.atMs) > 1000) {
      const middle = at((above.atMs + below.atMs) / 2);
      yield;
      if (!middle) break;
      if (middle.elDeg >= 0) above = middle; else below = middle;
    }
    return above;
  }
  function* highest(around: Sample): Generator<void, Sample> {
    let from = around.atMs - STEP_MS, to = around.atMs + STEP_MS, best = around;
    while (to - from > 500) {
      const first = at(from + (to - from) / 3), second = at(to - (to - from) / 3);
      yield;
      if (!first || !second) break;
      if (first.elDeg < second.elDeg) from = first.atMs; else to = second.atMs;
      for (const candidate of [first, second]) if (candidate.elDeg > best.elDeg) best = candidate;
    }
    return best;
  }
  function* nakedEye(rise: Sample, set: Sample): Generator<void, IssPass["visible"]> {
    let start: Sample | null = null, end: Sample | null = null, top: Sample | null = null;
    for (let t = rise.atMs; t <= set.atMs; t += 10_000) {
      const now = at(t);
      yield;
      if (!now || now.elDeg < 10) continue;
      const sunHeight = sat.ecfToLookAngles(observer, sat.eciToEcf(sunEciKm(new Date(t)), now.gmst)).elevation / RAD;
      if (sunHeight > -6 || !sunlit(now.eci, t)) continue;
      start ??= now;
      end = now;
      if (!top || now.elDeg > top.elDeg) top = now;
    }
    return start && end && top ? { start: point(start), end: point(end), top: point(top) } : null;
  }

  const found: NextPasses = { fromMs, untilMs, next: null, nextVisible: null };
  let previous = at(fromMs);
  if (!previous) return null;
  let rise: Sample | null = previous.elDeg >= 0 ? previous : null;
  let top = rise;
  for (let t = fromMs + STEP_MS; t <= untilMs && !found.nextVisible; t += STEP_MS) {
    const now = at(t);
    yield;
    if (!now) return null;
    if (!rise && now.elDeg >= 0) {
      rise = yield* crossing(previous, now);
      top = now;
    } else if (rise && now.elDeg >= 0) {
      if (!top || now.elDeg > top.elDeg) top = now;
    } else if (rise) {
      const set: Sample = yield* crossing(now, previous);
      const pass: IssPass = { rise: point(rise), top: point(yield* highest(top ?? previous)), set: point(set), visible: yield* nakedEye(rise, set) };
      found.next ??= pass;
      if (pass.visible) found.nextVisible = pass;
      rise = top = null;
    }
    previous = now;
  }
  return found;
}

/** Great-circle distance over the ground, in kilometres. */
export function groundDistanceKm(a: { latDeg: number; lonDeg: number }, b: { latDeg: number; lonDeg: number }): number {
  const half = (degrees: number) => Math.sin((degrees * RAD) / 2) ** 2;
  const h = half(b.latDeg - a.latDeg) + Math.cos(a.latDeg * RAD) * Math.cos(b.latDeg * RAD) * half(b.lonDeg - a.lonDeg);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const clock = (atMs: number) => new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(atMs));
const day = (atMs: number) => new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto", weekday: "short", day: "numeric" }).format(new Date(atMs));

/** The name of a pass where the station draws it: when the ISS is highest over home. */
export function passLabel(pass: IssPass): string {
  return `Chez toi : ${day(pass.top.atMs)}, ${clock(pass.top.atMs)}`;
}

/** The card's two lines about the passes, short enough for its width. */
export function passLines(passes: NextPasses | null, nowMs: number): string[] {
  if (!passes) return ["Au-dessus de la maison : calcul en cours"];
  const { next, nextVisible } = passes;
  const hours = Math.round((passes.untilMs - passes.fromMs) / 3_600_000);
  const lines: string[] = [];
  if (!next) lines.push(`Au-dessus de la maison : rien d'ici ${hours} h`);
  else {
    const when = next.rise.atMs <= nowMs && next.set.atMs >= nowMs ? "en ce moment" : `${day(next.rise.atMs)}, ${clock(next.rise.atMs)}`;
    lines.push(`Au-dessus de la maison : ${when} à ${Math.round(next.top.elDeg)}°`);
  }
  if (!nextVisible?.visible) lines.push(`À l'œil nu : aucun d'ici ${hours} h`);
  else {
    const { start, end, top } = nextVisible.visible;
    const [begins, ends] = [clock(start.atMs), clock(end.atMs)];
    lines.push(`À l'œil nu : ${day(start.atMs)}, ${begins}${begins === ends ? "" : ` à ${ends}`}`);
    const from = directionWords(start.azDeg), to = directionWords(end.azDeg);
    const elided = (word: string) => /^[eo]/.test(word);
    // A sighting of a few seconds starts and ends in the same direction.
    if (from === to) lines.push(`${elided(from) ? "à l'" : "au "}${from}, à ${Math.round(top.elDeg)}°`);
    else lines.push(`${elided(from) ? "de l'" : "du "}${from} vers ${elided(to) ? "l'" : "le "}${to}, à ${Math.round(top.elDeg)}°`);
  }
  return lines;
}
