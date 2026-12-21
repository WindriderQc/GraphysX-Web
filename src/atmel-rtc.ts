import source from "./content/atmel-rtc-source.json";

const clockPattern = /^([01]\d|2[0-3])[0-5]\d$/;
const minuteOfDay = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(2));
const formatClock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}${String(minute % 60).padStart(2, "0")}`;

export type AtmelRtcAlarm = { start: string; stop: string; enabled: boolean };

export function rtcAgenda(clock: string, alarms: AtmelRtcAlarm[]) {
  const events = new Map<number, string[]>();
  for (const [slot, alarm] of alarms.entries()) {
    if (!alarm.enabled) continue;
    for (const [time, action] of [[alarm.start, "ON"], [alarm.stop, "OFF"]]) {
      const delta = (minuteOfDay(time) - minuteOfDay(clock) + 1440) % 1440 || 1440;
      const group = events.get(delta) ?? [];
      group.push("P1." + slot + " " + action);
      events.set(delta, group);
    }
  }
  return [...events].sort(([a], [b]) => a - b).map(([minutes, actions]) => {
    const time = formatClock((minuteOfDay(clock) + minutes) % 1440);
    return { minutes, label: time.slice(0, 2) + ":" + time.slice(2) + " · " + actions.join(", ") };
  });
}

export class AtmelRtc {
  private minute = minuteOfDay(source.rtc.bootClock);
  private portP1 = source.rtc.bootPortP1;
  private readonly alarms: AtmelRtcAlarm[] = Array.from({ length: source.rtc.alarmCount }, (_, index) =>
    index === 0 ? { ...source.rtc.initialAlarm } : { start: "0000", stop: "0000", enabled: false },
  );

  getState() {
    return {
      clock: formatClock(this.minute),
      portP1: this.portP1,
      outputs: this.alarms.map((_, bit) => (this.portP1 & (1 << bit)) === 0),
      alarms: this.alarms.map(alarm => ({ ...alarm })),
    };
  }

  // The archived host sends a raw low-valued IO index after D or E. The RTC
  // firmware consumes it for D; after E it is its own unrecognized command.
  receive(frame: string): { reply?: string } | undefined {
    if (frame === "P") return { reply: "T" };
    if (/^[DE][\x00-\x07]$/.test(frame) || frame === "E") return {};
    if (frame.startsWith("S") && clockPattern.test(frame.slice(1))) {
      this.minute = minuteOfDay(frame.slice(1));
    } else if (frame[0] === "A" && frame.length === 3 && frame.charCodeAt(1) < 24 && frame.charCodeAt(2) < 60) {
      this.minute = frame.charCodeAt(1) * 60 + frame.charCodeAt(2);
    } else if (/^C[0-7]\d{8}[01]$/.test(frame)) {
      const start = frame.slice(2, 6), stop = frame.slice(6, 10);
      if (!clockPattern.test(start) || !clockPattern.test(stop)) return undefined;
      this.alarms[Number(frame[1])] = { start, stop, enabled: frame[10] === "1" };
    } else {
      return undefined;
    }
    this.applyAlarms();
    return {};
  }

  advance(minutes: number): boolean {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return false;
    for (let elapsed = 0; elapsed < minutes; elapsed++) {
      this.minute = (this.minute + 1) % 1440;
      this.applyAlarms();
    }
    return true;
  }

  private applyAlarms(): void {
    for (const [bit, alarm] of this.alarms.entries()) {
      if (!alarm.enabled) continue;
      if (this.minute === minuteOfDay(alarm.start)) this.portP1 &= ~(1 << bit);
      if (this.minute === minuteOfDay(alarm.stop)) this.portP1 |= 1 << bit;
    }
  }
}
