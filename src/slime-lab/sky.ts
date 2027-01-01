/**
 * Slime lab: the sky as a clock. The moon crosses the sky during each round, from the left ridge
 * to the right one: where it is says how much of the round is left, and the banner keeps the
 * figures. Between two rounds it waits where it rises; when the night is over it goes down, the
 * sky warms and everything that is lit on the hill pulses.
 *
 * Pure and import-free, like round.ts and night.ts (Node tests load it directly). It says where the
 * moon is, how far the dawn has come and how strongly the hill's lights pulse; world.ts and
 * glow.ts draw it.
 */
export interface SkyTuning {
  /** The moon's way during a round, degrees: where it rises and sets (0 is straight ahead, + to the right), and how high it is at both ends and at the top. */
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  /** How far past either end of its way it goes to be out of sight, in shares of the way. */
  readonly under: number;
  /** Seconds the moon takes to go down behind the ridge, or to come up from behind it. */
  readonly hide: number;
  /** Seconds the dawn takes to come, and to leave when a new night begins. */
  readonly warm: number;
  readonly cool: number;
  /** How strongly what is lit pulses, 0 to 1: during a round, while the gong is awaited, at dawn. */
  readonly pulse: readonly [number, number, number];
  /** Seconds a change of pulse takes. */
  readonly ease: number;
}

/**
 * Proposals to settle in the headset. The way is high enough to pass above the banner for a child
 * as for an adult, and narrow enough to stay in a headset's view from one ridge to the other.
 */
export const SKY: SkyTuning = { from: -46, to: 46, low: 7, high: 36, under: 0.12, hide: 0.8, warm: 6, cool: 2, pulse: [0, 0.55, 1], ease: 0.9 };

/**
 * Toward the moon for a clock from 0 (rising, on the left ridge) to 1 (setting, on the right one).
 * A unit vector, +y up and -z straight ahead. Below 0 and above 1 it is behind the ridges.
 */
export function moonDirection(clock: number, tuning: SkyTuning = SKY): [number, number, number] {
  const turn = ((tuning.from + (tuning.to - tuning.from) * clock) * Math.PI) / 180;
  const rise = ((tuning.low + (tuning.high - tuning.low) * Math.sin(Math.PI * clock)) * Math.PI) / 180;
  return [Math.sin(turn) * Math.cos(rise), Math.sin(rise), -Math.cos(turn) * Math.cos(rise)];
}

export class Sky {
  /** Where the moon is on its way: 0 where it rises, 1 where it sets, beyond either when it is out of sight. */
  clock = 0;
  /** How far the dawn has come, 0 to 1. */
  dawn = 0;
  /** How strongly what is lit on the hill pulses, 0 to 1. */
  pulse: number;
  readonly tuning: SkyTuning;

  constructor(tuning: SkyTuning = SKY) {
    this.tuning = tuning;
    this.pulse = tuning.pulse[1];
  }

  /**
   * Time passing. `night` is the night's phase (night.ts); `round` says whether a round is being
   * played and how much of it is gone (round.ts). While a round is played the moon is its clock.
   * Otherwise it goes on to where it sets, comes back up where it rises, and waits there for the
   * next round; at dawn it goes down by the nearer ridge and stays down.
   */
  update(dt: number, night: string, round: { readonly phase: string; readonly progress: number }): void {
    if (dt <= 0) return;
    const { under, hide, warm, cool, pulse, ease } = this.tuning;
    const playing = round.phase === "playing";
    const dawn = night === "dawn";
    const pace = (under / hide) * dt;
    if (playing) this.clock = Math.min(1, Math.max(0, round.progress));
    else if (dawn) this.clock = this.clock < 0.5 ? Math.max(-under, this.clock - pace) : Math.min(1 + under, this.clock + pace);
    else if (this.clock < 0) this.clock = Math.min(0, this.clock + pace);
    else if (this.clock > 0) {
      // On to where it sets, out of sight, and round to where it rises.
      this.clock += pace;
      if (this.clock >= 1 + under) this.clock = Math.min(0, this.clock - 1 - 2 * under);
    }
    this.dawn = dawn ? Math.min(1, this.dawn + dt / warm) : Math.max(0, this.dawn - dt / cool);
    const wanted = dawn ? pulse[2] : playing || round.phase === "countdown" ? pulse[0] : pulse[1];
    this.pulse += (wanted - this.pulse) * (1 - Math.exp(-dt / ease));
  }
}
