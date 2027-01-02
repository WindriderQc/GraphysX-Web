/**
 * Slime lab: the hill as the page holds it. What is lit (hill.ts) is read from this device when the
 * page opens and written back at every touch; glow.ts draws it; the sky above it tells a round's
 * time and brings the dawn (sky.ts, drawn by world.ts). main.ts only says when a marmot was hit and
 * lets time pass.
 */
import type { Scene } from "three";
import * as field from "./field";
import { HillGlow } from "./glow";
import { Hill, hillLayout, hillSite, hillZones } from "./hill";
import { PALETTE, TIME } from "./shaders";
import { Sky, moonDirection } from "./sky";
import type { World } from "./world";

/**
 * One hill per device, whatever the length of the rounds played on it. Its own key, apart from the
 * record's (`graphysx.slime-lab.night.<seconds>` in main.ts). This one is the lab's; the game's page
 * keeps its hill under a key of its own.
 */
const HILL_KEY = "graphysx.slime-lab.hill";
/** A light read back from the device is shown lit at once: as if lit long before the page opened. */
const LONG_AGO = -1000;

export class Hillside {
  readonly hill: Hill;
  readonly sky = new Sky();
  readonly glow: HillGlow;
  /**
   * False for a trial hill: nothing is read from the device nor written to it. `?colline=essai`
   * starts dark, `?colline=pleine` with every light on.
   */
  readonly kept: boolean;
  private readonly world: World;
  private readonly zones = hillZones(field.BURROWS);
  private readonly key: string;

  /**
   * `params` is the page's address. `colline=essai` and `colline=pleine` play on a trial hill.
   * `colline=neuve` puts the device's hill out, once: the setting is then taken off the address and
   * off `params`, so that neither a reload nor one of the page's links does it again. `key` is
   * where this page keeps its hill on the device. `trial` asks for a trial hill whatever `colline`
   * says: nothing read from the device, nothing written to it.
   */
  constructor(scene: Scene, world: World, params: URLSearchParams, key: string = HILL_KEY, trial = false) {
    this.world = world;
    this.key = key;
    const wish = params.get("colline");
    // The game's trial night (`?nuit=`) is played on a trial hill too, dark unless the address fills it.
    this.kept = !trial && wish !== "essai" && wish !== "pleine";
    if (wish === "neuve") {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Nothing was kept, so there is nothing to put out.
      }
      params.delete("colline");
      const rest = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
    }
    let stored: string | null = null;
    if (this.kept) {
      try {
        stored = window.localStorage.getItem(key);
      } catch {
        // A browser that keeps nothing still plays: the hill lasts as long as the page.
      }
    }
    this.hill = Hill.read(stored, field.BURROWS.length, undefined, PALETTE.length);
    if (wish === "pleine") this.fill();
    this.glow = new HillGlow(hillLayout(hillSite(field)));
    this.hill.lit.forEach((around, burrow) => around.forEach((light, unit) => this.glow.light(burrow, unit, PALETTE[light.color], light.elder, LONG_AGO)));
    scene.add(this.glow.group);
    this.show();
  }

  /**
   * Every light on, as many nights would leave it: the two pots' colours for the most part, the
   * slingshot's cyan now and then, and the golden marmot's three here and there. The same each time.
   */
  private fill(): void {
    for (let burrow = 0; burrow < field.BURROWS.length; burrow++) {
      for (let turn = 0; ; turn++) {
        const mix = (burrow * 7 + turn * 5) % 11;
        if (!this.hill.touch(burrow, mix < 5 ? 0 : mix < 10 ? 1 : 2, (burrow + turn) % 9 === 4).length) break;
      }
    }
  }

  /**
   * A marmot was hit at this burrow by slime of this colour (an index in the palette): its lights
   * come on, and the hill is written to the device. Returns how many came on.
   */
  touch(burrow: number, color: number, golden: boolean): number {
    const came = color < PALETTE.length ? this.hill.touch(burrow, color, golden) : [];
    // The golden marmot's lights come on one after the other.
    came.forEach((light, order) => this.glow.light(light.burrow, light.unit, PALETTE[light.color], light.elder, TIME.value + order * 0.18));
    if (came.length && this.kept) {
      try {
        window.localStorage.setItem(this.key, this.hill.write());
      } catch {
        // Not kept: the hill lasts as long as the page.
      }
    }
    return came.length;
  }

  /** Time passing: the moon goes with the round, the dawn comes, what is lit pulses. */
  update(dt: number, night: string, round: { readonly phase: string; readonly progress: number }): void {
    this.sky.update(dt, night, round);
    this.show();
  }

  private show(): void {
    this.world.setSky(moonDirection(this.sky.clock), this.sky.dawn);
    this.glow.pulse(this.sky.pulse);
  }

  /** For tests and for reading a session back. */
  state() {
    return {
      /** Lights on, and how many the hill holds. */
      lit: this.hill.count(),
      room: this.hill.room,
      /** Share of each zone that is lit: the foot, the side, the ridge. */
      zones: this.zones.map((zone) => this.hill.share(zone)),
      /** Each burrow's lights as they are kept: a digit is a colour, a letter the same colour from the golden marmot. */
      lights: (JSON.parse(this.hill.write()) as { lit: string[] }).lit,
      /** Lights the page draws as lit. */
      drawn: this.glow.lit,
      kept: this.kept,
      /** The moon on its way (0 where it rises, 1 where it sets), toward it, the dawn and the pulse, 0 to 1. */
      moon: this.sky.clock,
      toMoon: moonDirection(this.sky.clock),
      dawn: this.sky.dawn,
      pulse: this.sky.pulse,
    };
  }
}
