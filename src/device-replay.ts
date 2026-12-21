import { AtmelRtc } from "./atmel-rtc";

export type ReplayTarget = "serialcomm" | "arduinoctrl" | "atmel-rtc";
export const examples: Record<ReplayTarget, string> = {
  serialcomm: 'RX "-COM"\nRX "OK--12,30,"\nRX "18\\r\\n"\nSONAR\nRX "042cm-Ok"\nRX "13,29,20\\n"',
  arduinoctrl: 'RX "Hel"\nRX "lo\\r\\n"\nLED ON\nRX "Nano loop\\r\\n"\nRX "LED high\\r\\n"\nLED OFF\nTIMEOUT\nRX "LED low\\r\\n"',
  "atmel-rtc": "TX P\nTX S1759\nTX C0180018301\n+1\n+30",
};

// CubXScene.cpp names slots 0/1 in commented-out code. This bridge is
// explicitly opt-in. Disable the boot alarm before changing the clock.
export function cubxProgram(fragment: string): string | undefined {
  const times = new URLSearchParams(fragment.slice(1)).get("cubx")?.split(",");
  if (times?.length !== 5 || times.some(time => !/^([01]\d|2[0-3])[0-5]\d$/.test(time))) return;
  const [now, lightOn, lightOff, fanOn, fanOff] = times;
  const alarm = (slot: number, start: string, stop: string) => "TX C" + slot + start + stop + Number(start !== stop);
  return ["TX P", alarm(0, "0000", "0000"), "TX S" + now, alarm(0, lightOn, lightOff), alarm(1, fanOn, fanOff)].join("\n");
}

export const replayLimit = 16384;
export function replayLines(text: string) {
  if (text.length > replayLimit) throw Error("Maximum 16 384 caractères.");
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("#"));
  if (!lines.length || lines.length > 256) throw Error("Prévoir de 1 à 256 étapes.");
  return lines;
}

function chunk(line: string) {
  if (/^HEX (?:[0-9a-f]{2} )*[0-9a-f]{2}$/i.test(line)) {
    return String.fromCharCode(...line.slice(4).split(" ").map(byte => parseInt(byte, 16)));
  }
  if (line.startsWith('RX "')) {
    let value: unknown;
    try { value = JSON.parse(line.slice(3)); } catch { throw Error("Chaîne RX invalide."); }
    if (typeof value === "string" && /^[\x00-\xff]+$/.test(value)) return value;
  }
  throw Error("Bloc RX ou HEX invalide.");
}

// Rebuild each prefix from boot. A malformed step never partially updates
// the active lab and stepping backwards needs no device or scene history.
export function replay(target: ReplayTarget, text: string, limit = Infinity) {
  const lines = replayLines(text);
  const events: string[] = [];
  const serial = target === "serialcomm", board = target === "atmel-rtc";
  const rtc = new AtmelRtc();
  let pending = "", phase: "identify" | "stream" | "sonar" = "identify";
  let connected = false, started = false, lastLoop: number[] = [], rejected = 0;
  let lastLine = "", sonar = "", lamp: boolean | undefined;
  if (!board) events.push(serial ? "TX 10 80 00 00 · attente 1 s" : "TX H · attente 2 s");

  const streaming = () => phase === "stream";
  function drain() {
    while (pending) {
      if (serial && !streaming()) {
        if (pending.length < 8) return;
        const reply = pending.slice(0, 8);
        pending = pending.slice(8);
        if (phase === "identify") {
          connected = reply.includes("COMOK");
          events.push(connected ? "COMOK reçu" : "COMOK absent");
        } else {
          sonar = reply;
          events.push("Sonar · " + JSON.stringify(sonar));
        }
        phase = "stream";
        continue;
      }
      const lf = pending.indexOf("\n");
      if (lf < 0) return;
      const line = pending.slice(0, lf).replace(/\r$/, "");
      pending = pending.slice(lf + 1);
      if (serial) {
        const fields = line.split(",").slice(0, 3).map(v => v.trim());
        const values = fields.map(v => Math.fround(Number(v)));
        if (fields.length === 3 && fields.every(v => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)) && values.every(Number.isFinite)) {
          lastLoop = values;
          events.push("CSV · " + values.join(", "));
        } else {
          rejected++;
          events.push("CSV ignoré");
        }
      } else if (phase === "identify") {
        connected = line.includes("Hello");
        phase = "stream";
        events.push(connected ? "Hello reçu" : "Hello absent");
      } else {
        if (line) lastLine = line;
        // CommCheck.Update writes only after ReadLine succeeds. All four
        // serialized servo fields are -1 in ArduinoCtrl.unity.
        lamp = started;
        events.push(lamp ? "TX A" : "TX a");
      }
    }
  }

  const steps = lines.slice(0, limit);
  for (const [i, line] of steps.entries()) {
    try {
      events.push(line);
      if (board) {
        if (/^\+\d+$/.test(line) && rtc.advance(Number(line.slice(1)))) continue;
        const receipt = line.startsWith("TX ") && rtc.receive(line.slice(3));
        if (!receipt) throw Error("Trame RTC ou durée invalide.");
        if (receipt.reply) events.push("RX " + receipt.reply);
      } else if (serial && line === "SONAR") {
        if (!streaming() || pending) throw Error("Terminer la lecture en cours avant le sonar.");
        phase = "sonar";
        events.push("TX 10 81 00 00 · attente 1 s");
      } else if (!serial && /^LED (ON|OFF)$/.test(line)) {
        started = line === "LED ON";
      } else if (!serial && line === "TIMEOUT" && streaming()) {
        events.push("Error Catch · 20 ms · aucune émission");
      } else {
        pending += chunk(line);
        drain();
      }
    } catch (cause) {
      throw Error("Étape " + (i + 1) + " · " + (cause as Error).message);
    }
  }
  return { total: lines.length, step: steps.length, events, rtc, connected, lamp, lastLoop, lastLine, rejected, sonar,
    waiting: serial && !streaming() ? (8 - pending.length) + " octet(s) attendu(s)" : pending ? "Ligne incomplète" : "" };
}
