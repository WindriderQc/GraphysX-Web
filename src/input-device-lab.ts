import { AtmelRtc } from "./atmel-rtc";

export type DeviceProfileId = "physx-robot" | "ballz18-comok" | "scene3d" | "mearm" | "atmel-cubx" | "atmel-rtc";
export type RobotCommand = 2 | 4 | 6 | 8;
export type ServoId = "middle" | "left" | "right" | "claw";

export type DeviceLogEntry = {
  at: string;
  direction: "TX" | "RX" | "INFO" | "BLOCKED";
  text: string;
  hex: string;
};

export type DeviceLabState = {
  transport: "simulation";
  hardwareAvailable: boolean;
  profile: DeviceProfileId;
  baud: 9600;
  armed: boolean;
  robotCommand: RobotCommand;
  pin: number;
  pinOn: boolean;
  sonarAngle: number;
  sonarDistanceCm: number;
  radar: Array<{ angle: number; radius: number; pass: "forward" | "reverse" }>;
  io: boolean[];
  schedules: Array<{ label: string; start: string; stop: string; enabled: boolean }>;
  meArm: { middle: number; left: number; right: number; claw: number; started: boolean };
  log: DeviceLogEntry[];
};

export const DEVICE_PROFILES: ReadonlyArray<{ id: DeviceProfileId; label: string; wire: string }> = [
  { id: "physx-robot", label: "PhysX Robot", wire: "4-byte hex [10 cmd pin value]" },
  { id: "ballz18-comok", label: "BallZ18 COMOK", wire: "4-byte + -COMOK-- / CSV" },
  { id: "scene3d", label: "Scene3D", wire: "5-byte hex [10 cmd pin value 04]" },
  { id: "mearm", label: "MeArm", wire: "H/A/a/z/x/c/v text" },
  { id: "atmel-cubx", label: "AtmelCubx · prototype Web", wire: "D/E/S/C ASCII + raw IO" },
  { id: "atmel-rtc", label: "Atmel · carte RTC retrouvée", wire: "P → T · S + HHMM · C + adresse ASCII + deux heures + état" },
];

const clampByte = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));
// PhysXRobot.ino names A5. The simulated Uno maps A5 to digital pin 19.
const UNO_A5 = 19;
const hex = (bytes: number[]): string => bytes.map((value) => clampByte(value).toString(16).padStart(2, "0").toUpperCase()).join(" ");
const asciiHex = (value: string): string => hex(Array.from(value, (character) => character.charCodeAt(0)));

export class InputDeviceLab {
  private rtc = new AtmelRtc();
  private state: DeviceLabState = {
    transport: "simulation",
    hardwareAvailable: false,
    profile: "physx-robot",
    baud: 9600,
    armed: false,
    robotCommand: 2,
    pin: UNO_A5,
    pinOn: false,
    sonarAngle: 90,
    sonarDistanceCm: 64,
    radar: [],
    io: Array.from({ length: 8 }, () => false),
    schedules: [
      { label: "Light On", start: "0700", stop: "0730", enabled: false },
      { label: "Light Off", start: "1900", stop: "1930", enabled: false },
      { label: "Fan On", start: "0800", stop: "0830", enabled: false },
      { label: "Fan Off", start: "1800", stop: "1830", enabled: false }
    ],
    meArm: { middle: 90, left: 90, right: 90, claw: 25, started: false },
    log: []
  };

  constructor() {
    this.info("Simulation ready · no port opened or scanned");
  }

  getState(): DeviceLabState & { rtc: ReturnType<AtmelRtc["getState"]> } {
    const rtc = this.rtc.getState();
    return {
      ...this.state,
      radar: this.state.radar.map((point) => ({ ...point })),
      io: this.state.profile === "atmel-rtc" ? rtc.outputs : [...this.state.io],
      rtc,
      schedules: this.state.schedules.map((schedule) => ({ ...schedule })),
      meArm: { ...this.state.meArm },
      log: this.state.log.map((entry) => ({ ...entry }))
    };
  }

  setProfile(profile: DeviceProfileId): void {
    if (!DEVICE_PROFILES.some((candidate) => candidate.id === profile)) return;
    this.setArmed(false);
    this.state.meArm.started = false;
    if (profile !== this.state.profile) {
      this.state.pinOn = false;
      this.state.sonarAngle = 90;
      this.state.radar = [];
    }
    this.state.pin = profile === "physx-robot" ? UNO_A5 : 8;
    this.state.profile = profile;
    this.info(`${DEVICE_PROFILES.find((candidate) => candidate.id === profile)?.label ?? profile} selected · 9600 baud simulation`);
  }

  setArmed(armed: boolean): void {
    this.state.armed = armed;
    if (!armed) this.state.robotCommand = 2;
    this.info(armed ? "Actuator simulation armed" : "STOP · actuator simulation disarmed");
  }

  sendRobot(command: RobotCommand): boolean {
    if (!this.robotProfile() || ![2, 4, 6, 8].includes(command)) return this.block("Robot command unavailable for this profile");
    if (command !== 2 && !this.state.armed) {
      this.addLog("BLOCKED", `command ${command} requires ARM`, []);
      return false;
    }
    this.state.robotCommand = command;
    const response = this.state.profile === "physx-robot" ? "-Ok" : command === 2 ? "STOP-Ok" : `${command}-Ok`;
    this.transact(this.robotFrame(command, 0, 0), `robot command ${command}`, response);
    return true;
  }

  setPin(on: boolean): void {
    if (!this.robotProfile()) { this.block("Pin command unavailable for this profile"); return; }
    this.state.pinOn = on;
    const physx = this.state.profile === "physx-robot";
    const value = on ? (physx ? 255 : 1) : 0;
    this.transact(this.robotFrame(127, this.state.pin, value), `pin ${this.state.pin} ${on ? "ON" : "OFF"}`, physx && on ? "TEST pin Set-Ok" : "-Ok");
  }

  setSonarAngle(angle: number): boolean {
    if (this.state.profile !== "physx-robot" || !Number.isInteger(angle) || angle < 0 || angle > 180) return false;
    if (!this.state.armed) return this.block("Sonar servo requires ARM");
    this.state.sonarAngle = angle;
    this.transact(this.robotFrame(127, 11, angle), `sonar ${angle}°`, "Sonic Sensor Servo Set-Ok");
    return true;
  }

  identify(): void {
    if (this.state.profile === "atmel-rtc") { this.sendRtcFrame("P", "Atmel RTC · ping"); return; }
    if (this.state.profile === "atmel-cubx") { this.info("Identification disponible dans le profil de la carte RTC"); return; }
    const response = this.state.profile === "ballz18-comok"
      ? "-COMOK--"
      : this.state.profile === "scene3d"
        ? "HELLO FROM ARDUINO"
        : this.state.profile === "mearm"
          ? "Hello"
          : "HELLO FROM ARDUINO-Ok";
    const frame = this.state.profile === "mearm" ? "H" : this.robotFrame(128, 0, 0);
    this.transact(frame, "identify", response);
  }

  readSonar(): void {
    if (!this.robotProfile()) { this.block("Sonar unavailable for this profile"); return; }
    this.state.sonarDistanceCm = 42 + ((this.state.sonarDistanceCm * 7) % 71);
    this.transact(this.robotFrame(129, 0, 0), "single sonar", `${this.state.sonarDistanceCm}-Ok`);
  }

  sweepSonar(): void {
    if (!this.robotProfile()) { this.block("Sonar unavailable for this profile"); return; }
    const forward = Array.from({ length: 91 }, (_, index) => {
      const angle = index * 2;
      return { angle, radius: this.radarRadius(angle, 0), pass: "forward" as const };
    });
    const reverse = Array.from({ length: 91 }, (_, index) => {
      const angle = 180 - index * 2;
      return { angle, radius: this.radarRadius(angle, 1), pass: "reverse" as const };
    });
    this.state.radar = [...forward, ...reverse];
    this.state.sonarAngle = 90;
    const response = `${this.state.radar.map((point) => `${point.angle}:${point.radius};`).join("")}-Ok`;
    this.transact(this.robotFrame(130, 0, 0), "sonar sweep · 182 source points", response);
  }

  toggleIo(index: number): void {
    if (this.state.profile !== "atmel-cubx" || !Number.isInteger(index) || index < 0 || index >= 8) return;
    this.state.io[index] = !this.state.io[index];
    const prefix = this.state.io[index] ? "D" : "E";
    this.transact([prefix.charCodeAt(0), index], `IO ${index} ${this.state.io[index] ? "ON" : "OFF"}`, "-Ok");
  }

  toggleSchedule(index: number): void {
    if (this.state.profile !== "atmel-cubx" || !Number.isInteger(index)) return;
    const schedule = this.state.schedules[index];
    if (!schedule) return;
    schedule.enabled = !schedule.enabled;
    const alarmId = String(index * 2);
    const frame = `C${alarmId}${schedule.start}${schedule.stop}${schedule.enabled ? "1" : "0"}`;
    this.transact(frame, `${schedule.label} schedule ${schedule.enabled ? "ON" : "OFF"}`, "-Ok");
  }

  setServo(id: ServoId, value: number): void {
    if (this.state.profile !== "mearm" || !["middle", "left", "right", "claw"].includes(id) || !Number.isFinite(value)) return;
    const clamped = Math.max(0, Math.min(180, Math.round(value)));
    this.state.meArm[id] = clamped;
    const prefix: Record<ServoId, string> = { middle: "z", left: "x", right: "c", claw: "v" };
    this.transact(`${prefix[id]}${String(clamped).padStart(3, "0")}`, `${id} servo ${clamped}°`, "-Ok");
  }

  setMeArmStarted(started: boolean): boolean {
    if (this.state.profile !== "mearm") return this.block("MeArm command unavailable for this profile");
    if (started && !this.state.armed) {
      this.addLog("BLOCKED", "MeArm start requires ARM", []);
      return false;
    }
    this.state.meArm.started = started;
    this.transact(started ? "A" : "a", `MeArm LED ${started ? "ON" : "OFF"}`, started ? "LED high" : "LED low");
    return true;
  }

  private robotFrame(command: number, pin: number, value: number): number[] | string {
    const bytes = [0x10, command, pin, value];
    return this.state.profile === "scene3d" ? [...bytes, 0x04] : bytes;
  }

  setSchedule(index: number, start: string, stop: string): boolean {
    if (this.state.profile !== "atmel-cubx" || !Number.isInteger(index) || !this.state.schedules[index] || !/^([01]\d|2[0-3])[0-5]\d$/.test(start) || !/^([01]\d|2[0-3])[0-5]\d$/.test(stop)) return this.block("Valid HHMM times required");
    Object.assign(this.state.schedules[index], { start, stop });
    return true;
  }

  setTime(hours: number, minutes: number): boolean {
    if (!["atmel-cubx", "atmel-rtc"].includes(this.state.profile) || !Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return this.block("Valid clock time required");
    const frame = `S${String(hours).padStart(2, "0")}${String(minutes).padStart(2, "0")}`;
    if (this.state.profile === "atmel-rtc") return this.sendRtcFrame(frame, "Atmel RTC · horloge");
    this.transact(frame, "Atmel clock", "-Ok"); return true;
  }

  programRtcAlarm(index: number, start: string, stop: string, enabled: boolean): boolean {
    return this.sendRtcFrame(`C${index}${start}${stop}${Number(enabled)}`, `Atmel RTC · alarme ${index}`);
  }

  testRtcOutput(index: number, on: boolean): boolean {
    if (!Number.isInteger(index) || index < 0 || index > 7) return this.block("Invalid Atmel IO index");
    return this.sendRtcFrame((on ? "D" : "E") + String.fromCharCode(index), `Atmel RTC · essai IO ${index}`);
  }

  loadReplay(board?: AtmelRtc, lamp?: boolean): void {
    if (board && this.state.profile === "atmel-rtc") this.rtc = board;
    if (this.state.profile === "mearm") this.state.meArm.started = lamp ?? false;
    this.state.armed = false;
    this.state.log = [];
    this.info("Offline replay · see exchange history");
  }

  advanceRtc(minutes: number): boolean {
    if (this.state.profile !== "atmel-rtc" || !this.rtc.advance(minutes)) return this.block("Invalid Atmel RTC step");
    this.info(`Atmel RTC · +${minutes} min`);
    return true;
  }

  private sendRtcFrame(frame: string, label: string): boolean {
    if (this.state.profile !== "atmel-rtc") return this.block("Atmel RTC profile required");
    const receipt = this.rtc.receive(frame);
    if (!receipt) return this.block("Invalid Atmel RTC frame");
    this.addLog("TX", label, frame);
    if (receipt.reply) this.addLog("RX", receipt.reply, receipt.reply);
    return true;
  }

  private robotProfile(): boolean { return ["physx-robot", "ballz18-comok", "scene3d"].includes(this.state.profile); }
  private block(text: string): false { this.addLog("BLOCKED", text, []); return false; }

  private transact(frame: number[] | string, label: string, response: string): void {
    this.addLog("TX", label, frame);
    this.addLog("RX", response, response);
  }

  private info(text: string): void {
    this.addLog("INFO", text, []);
  }

  private addLog(direction: DeviceLogEntry["direction"], text: string, frame: number[] | string): void {
    const frameHex = typeof frame === "string" ? asciiHex(frame) : hex(frame);
    this.state.log.unshift({ at: new Date().toISOString().slice(11, 19), direction, text, hex: frameHex || "—" });
    this.state.log = this.state.log.slice(0, 20);
  }

  private radarRadius(angle: number, reverse: number): number {
    return Math.round(28 + Math.abs(Math.sin((angle + reverse * 7) * Math.PI / 37)) * 82);
  }
}
