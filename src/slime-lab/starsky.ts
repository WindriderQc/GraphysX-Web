/**
 * Slime et Marmottes: the sky of what is known, as the page draws it. Each rule of the night class
 * has its constellation (constellations.ts says where every star stands and which are lit): a star
 * that is lit glows, joined by a fine line to the one it grew from; a rule that has been played
 * shows the stars it has still to light as faint points, so that a constellation under way can be
 * told from the sky behind it. A rule never played shows nothing: the sky shows what is known.
 *
 * Two instanced meshes, the stars and the lines, and neither is drawn while the sky has nothing to
 * show. Unlit and additive, like everything that glows here: no light is added to the scene. They
 * fade with the dawn as the sky's own stars do (world.ts).
 */
import { AdditiveBlending, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from "three";
import { starLayout, type Figure, type SkyFigure } from "./constellations";
import { glowTexture } from "./shaders";

/** How far the stars are drawn, metres: in front of the sky's dome and of its own stars. */
const FAR = 128;
/** The glow of a lit star and of one still to light, degrees across, for a star of size 1; how thick a line is. */
const GLOW = { lit: 1.5, faint: 0.5, line: 0.07 } as const;
/** Seconds a star takes to come on, and how much bigger it flares while it does. */
const FLARE = { seconds: 1.6, size: 2.6 } as const;
/** Warm white for what is lit, the night's blue for what is not yet, a paler blue for the lines. */
const LIT = new Color("#fff1c2");
const FAINT = new Color("#5f6fb8");
const LINE = new Color("#7f92e6");
const RAD = Math.PI / 180;

/** What the sky is told of one rule: the stars that are on, and whether the rule has been played at all. */
export interface Known {
  readonly lit: number;
  readonly begun: boolean;
}

interface Flare {
  readonly figure: number;
  readonly star: number;
  age: number;
}

export class StarSky {
  readonly group = new Group();
  /** Every constellation, where it stands: the figures' order is the sky's, from the left. */
  readonly figures: readonly SkyFigure[];
  private readonly stars: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly lines: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private known: Known[];
  private readonly flares: Flare[] = [];
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly at = new Vector3();
  private readonly to = new Vector3();
  private readonly size = new Vector3();
  private readonly across = new Vector3();
  private readonly up = new Vector3();
  private readonly toward = new Vector3();
  private counts = { lit: 0, faint: 0, lines: 0 };

  constructor(figures: readonly Figure[]) {
    this.group.name = "StarSky";
    this.figures = starLayout(figures);
    this.known = this.figures.map(() => ({ lit: 0, begun: false }));
    const room = Math.max(1, this.figures.reduce((sum, figure) => sum + figure.stars.length, 0));
    const look = { transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false } as const;
    this.stars = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ ...look, map: glowTexture() }), room);
    this.lines = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial(look), room);
    for (const mesh of [this.stars, this.lines]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
    }
    this.stars.name = "StarSky.stars";
    this.lines.name = "StarSky.lines";
    this.group.add(this.lines, this.stars);
  }

  /** What is known now, for each rule: the sky is drawn again from it. */
  show(known: (rule: string) => Known): void {
    this.known = this.figures.map((figure) => {
      const { lit, begun } = known(figure.key);
      const on = Math.max(0, Math.min(figure.stars.length, Math.floor(lit)));
      return { lit: on, begun: begun || on > 0 };
    });
    this.draw();
  }

  /** This star of this rule has just come on: it flares. `show` says that it is lit. */
  light(rule: string, star: number): void {
    const figure = this.figures.findIndex((one) => one.key === rule);
    if (figure >= 0 && star >= 0 && star < this.figures[figure].stars.length) this.flares.push({ figure, star, age: 0 });
  }

  /** A quad at this place in the sky, turned to the middle of the world, `wide` degrees across. */
  private place(mesh: InstancedMesh, index: number, direction: readonly [number, number, number], wide: number, color: Color): void {
    this.at.set(...direction).multiplyScalar(FAR);
    // Its face looks back at the middle of the world, where the player stands.
    this.matrix.lookAt(this.to.set(0, 0, 0), this.at, this.up.set(0, 1, 0));
    this.turn.setFromRotationMatrix(this.matrix);
    const metres = 2 * FAR * Math.tan((wide * RAD) / 2);
    mesh.setMatrixAt(index, this.matrix.compose(this.at, this.turn, this.size.set(metres, metres, 1)));
    mesh.setColorAt(index, color);
  }

  private draw(): void {
    let stars = 0;
    let lines = 0;
    const counts = { lit: 0, faint: 0, lines: 0 };
    this.figures.forEach((figure, which) => {
      const { lit, begun } = this.known[which];
      if (!begun) return;
      figure.stars.forEach((star, index) => {
        const on = index < lit;
        const flare = on ? this.flares.find((one) => one.figure === which && one.star === index) : undefined;
        // It comes on big and settles: a flare, not a switch.
        const swell = flare ? 1 + (FLARE.size - 1) * (1 - flare.age / FLARE.seconds) ** 2 : 1;
        this.place(this.stars, stars++, star.direction, (on ? GLOW.lit : GLOW.faint) * star.size * swell, on ? LIT : FAINT);
        counts[on ? "lit" : "faint"]++;
        if (!on || star.from < 0) return;
        // The line to the star it grew from: both are lit, since stars light in order.
        const from = figure.stars[star.from].direction;
        this.at.set(...star.direction).multiplyScalar(FAR);
        this.to.set(...from).multiplyScalar(FAR);
        this.across.copy(this.to).sub(this.at);
        const long = this.across.length();
        this.toward.copy(this.at).add(this.to).multiplyScalar(-0.5).normalize();
        this.across.addScaledVector(this.toward, -this.across.dot(this.toward)).normalize();
        this.up.crossVectors(this.toward, this.across);
        this.matrix.makeBasis(this.across, this.up, this.toward);
        this.turn.setFromRotationMatrix(this.matrix);
        this.at.add(this.to).multiplyScalar(0.5);
        // Short of both stars, so that a line joins two glows without crossing them.
        this.lines.setMatrixAt(lines, this.matrix.compose(this.at, this.turn, this.size.set(long * 0.72, 2 * FAR * Math.tan((GLOW.line * RAD) / 2), 1)));
        this.lines.setColorAt(lines++, LINE);
        counts.lines++;
      });
    });
    this.counts = counts;
    for (const [mesh, count] of [[this.stars, stars], [this.lines, lines]] as const) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Time passing: stars that have just come on settle, and the whole sky pales with the dawn (0 to 1). */
  update(dt: number, dawn: number): void {
    if (this.flares.length) {
      for (const flare of this.flares) flare.age += dt;
      for (let index = this.flares.length - 1; index >= 0; index--) if (this.flares[index].age >= FLARE.seconds) this.flares.splice(index, 1);
      this.draw();
    }
    const light = 1 - 0.92 * dawn;
    this.stars.material.opacity = light;
    this.lines.material.opacity = 0.55 * light;
  }

  /** For tests and for reading a session back. */
  state() {
    return {
      /** Stars drawn lit, stars drawn faint (still to light, in a rule that was played), lines between lit stars. */
      ...this.counts,
      /** Draw calls the sky of what is known adds now: its stars, its lines. */
      calls: Number(this.stars.visible) + Number(this.lines.visible),
      /** How lit it is drawn, 0 to 1: it pales with the dawn. */
      light: this.stars.material.opacity,
      flaring: this.flares.length,
      /** Each constellation: its rule, where its middle stands (degrees: 0 straight ahead, + to the right; up from the horizon), its stars lit and in all. */
      figures: this.figures.map((figure, which) => ({ rule: figure.key, turn: figure.turn, rise: figure.rise, lit: this.known[which].lit, room: figure.stars.length, begun: this.known[which].begun })),
    };
  }
}
