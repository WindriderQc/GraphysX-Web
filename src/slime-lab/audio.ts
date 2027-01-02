/**
 * Slime lab: sound made on the spot, no files. Bare hands give no vibration, so the wet sounds
 * carry half of the feel. Everything is placed in space around the listener.
 */
import type { Vector3 } from "three";

export class SlimeAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  /** Browsers only start audio from a click or a tap: call this from one. */
  unlock(): void {
    if (this.context) {
      void this.context.resume();
      return;
    }
    const Context = window.AudioContext;
    if (!Context) return;
    this.context = new Context();
    this.master = this.context.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.context.destination);
    this.noise = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  }

  listener(position: Vector3, forward: Vector3): void {
    const listener = this.context?.listener;
    if (!listener) return;
    if (listener.positionX) {
      listener.positionX.value = position.x;
      listener.positionY.value = position.y;
      listener.positionZ.value = position.z;
      listener.forwardX.value = forward.x;
      listener.forwardY.value = forward.y;
      listener.forwardZ.value = forward.z;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }
  }

  private at(point: Vector3): { context: AudioContext; out: AudioNode; now: number; noise: AudioBuffer } | null {
    if (!this.context || !this.master || !this.noise || this.context.state !== "running") return null;
    const panner = new PannerNode(this.context, {
      panningModel: "equalpower",
      distanceModel: "inverse",
      refDistance: 1.5,
      rolloffFactor: 0.7,
      positionX: point.x,
      positionY: point.y,
      positionZ: point.z,
    });
    panner.connect(this.master);
    return { context: this.context, out: panner, now: this.context.currentTime, noise: this.noise };
  }

  private burst(voice: NonNullable<ReturnType<SlimeAudio["at"]>>, type: BiquadFilterType, from: number, to: number, seconds: number, level: number, q = 1): void {
    const { context, out, now, noise } = voice;
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loopStart = Math.random() * 0.5;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(level, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter).connect(gain).connect(out);
    source.start(now, Math.random() * 0.4, seconds + 0.05);
  }

  private tone(voice: NonNullable<ReturnType<SlimeAudio["at"]>>, type: OscillatorType, from: number, to: number, seconds: number, level: number, delay = 0): void {
    const { context, out } = voice;
    const now = voice.now + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(level, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(gain).connect(out);
    oscillator.start(now);
    oscillator.stop(now + seconds + 0.05);
  }

  /** A fat wet landing. Bigger blobs sound lower and longer. */
  splat(point: Vector3, size: number): void {
    const voice = this.at(point);
    if (!voice) return;
    const weight = Math.min(1, size / 0.07);
    this.burst(voice, "lowpass", 2600 - 900 * weight, 180, 0.16 + 0.16 * weight, 0.9);
    this.tone(voice, "sine", 230 - 80 * weight, 62, 0.13 + 0.08 * weight, 0.75);
  }

  /** A small drop landing. */
  plip(point: Vector3): void {
    const voice = this.at(point);
    if (voice) this.tone(voice, "sine", 900 + Math.random() * 500, 320, 0.06, 0.12);
  }

  /** A hand going into the pot. */
  scoop(point: Vector3): void {
    const voice = this.at(point);
    if (!voice) return;
    this.burst(voice, "bandpass", 380, 950, 0.22, 0.35, 3);
    this.tone(voice, "sine", 140, 210, 0.16, 0.25);
  }

  /** The blob leaving the hand. Faster throws hiss higher. */
  fling(point: Vector3, speed: number): void {
    const voice = this.at(point);
    if (voice) this.burst(voice, "bandpass", 500, 1500 + 220 * Math.min(speed, 12), 0.16, 0.3, 1.5);
  }

  /** The slingshot letting go. */
  twang(point: Vector3, power: number): void {
    const voice = this.at(point);
    if (!voice) return;
    this.tone(voice, "triangle", 150 + 160 * power, 70, 0.28, 0.5);
    this.burst(voice, "highpass", 1200, 4000, 0.07, 0.2);
  }

  /** The gong: a dull strike, then three partials that ring on. */
  gong(point: Vector3): void {
    const voice = this.at(point);
    if (!voice) return;
    this.burst(voice, "lowpass", 900, 160, 0.09, 0.6);
    this.tone(voice, "sine", 147, 144, 1.5, 0.6);
    this.tone(voice, "sine", 221, 218, 1.1, 0.3);
    this.tone(voice, "triangle", 392, 380, 0.6, 0.12);
  }

  /** A moon stone that answers: two clear notes, the second held, higher than the gong they stand in for. */
  chime(point: Vector3): void {
    const voice = this.at(point);
    if (!voice) return;
    this.burst(voice, "lowpass", 1200, 300, 0.06, 0.35);
    this.tone(voice, "sine", 784, 780, 0.5, 0.32);
    this.tone(voice, "sine", 1175, 1170, 1.1, 0.26, 0.12);
    this.tone(voice, "triangle", 2350, 2340, 0.5, 0.06, 0.12);
  }

  /** A marmot coming out: a short rising bloop, with a sparkle for a golden one. */
  pop(point: Vector3, golden: boolean): void {
    const voice = this.at(point);
    if (!voice) return;
    this.tone(voice, "sine", 250, 640, 0.1, 0.45);
    if (golden) for (const [note, delay] of [[1320, 0.05], [1760, 0.12], [2640, 0.19]]) this.tone(voice, "sine", note, note, 0.14, 0.16, delay);
  }

  /** A marmot taking a blob: a squeak that falls. */
  squeak(point: Vector3): void {
    const voice = this.at(point);
    if (!voice) return;
    this.tone(voice, "triangle", 1500, 480, 0.17, 0.32);
    this.tone(voice, "sine", 820, 300, 0.22, 0.16, 0.03);
  }

  /** One beat of the countdown or of the last seconds; the start of the round is higher and longer. */
  beat(point: Vector3, go: boolean): void {
    const voice = this.at(point);
    if (voice) this.tone(voice, "sine", go ? 990 : 660, go ? 990 : 660, go ? 0.4 : 0.11, 0.3);
  }

  /** The round is over: three notes up, the last one held. */
  fanfare(point: Vector3): void {
    const voice = this.at(point);
    if (!voice) return;
    for (const [note, delay, seconds] of [[523, 0, 0.16], [659, 0.15, 0.16], [784, 0.3, 0.7]]) {
      this.tone(voice, "triangle", note, note, seconds, 0.3, delay);
      this.tone(voice, "sine", note * 2, note * 2, seconds, 0.1, delay);
    }
  }
}
