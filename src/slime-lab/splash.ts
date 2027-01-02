/**
 * Slime lab: what a blob leaves where it lands, in numbers. The crown of drops it throws up, the
 * marks those drops leave where they fall, and the gob that stays on a marmot's fur.
 *
 * Settled in the headset on 2027-01-02. A drop's mark was almost three times as wide as the drop
 * and six marks in ten drops stayed: the ground filled with colour. A marmot's gob was two and a
 * half times the blob and was there at once, as if a much bigger ball had been thrown. Now a mark
 * is hardly wider than its drop, one drop in two leaves one, and the gob is the blob itself,
 * flattened on the fur.
 *
 * Pure and import-free, like flow.ts and round.ts (Node tests load it directly): effects.ts,
 * marmots.ts and main.ts draw what it says, and shaders.ts reads the shape of a mark here.
 */

/** Drops in the crown of a splash: so many, and so many more for each metre a second the blob came at. */
export const CROWN = {
  /** Off the slab, the ground, a disc, a stone, a lantern. */
  world: { least: 6, perSpeed: 0.7 },
  /** Off a marmot, or one of the class's two mushrooms: the fur keeps little of it. */
  marmot: { least: 9, perSpeed: 0.8 },
  /** One drop in this many leaves a mark where it falls. The others only fly. */
  marks: 2,
} as const;

/** How many drops a blob that lands at this speed (metres a second) throws up. */
export function crownDrops(speed: number, on: keyof Omit<typeof CROWN, "marks">): number {
  const { least, perSpeed } = CROWN[on];
  return Math.round(least + Math.max(0, speed) * perSpeed);
}

/** Whether the drop of this rank in its crown leaves a mark: the first, the third, and so on. No chance in it. */
export function leavesMark(rank: number): boolean {
  return rank % CROWN.marks === 0;
}

/**
 * The mark of a drop. `spread`: how wide its body is, in widths of the drop. `least`: a drop
 * thinner than this (its radius, metres) leaves nothing. `body`: the radius of a mark's body in
 * its shader's field, where the half-width of its quad is 2 (`SPLAT_BODY` of a splat without arms
 * in shaders.ts, which reads it here). `creep`: how much wider it is once it has stopped spreading
 * (`splatGrow` in flow.ts).
 */
export const MARK = { spread: 1.15, least: 0.007, body: 0.8, creep: 1.05 } as const;

/** Share of its quad's half-width that a mark's body fills, once it has spread. */
export const MARK_SHARE = (MARK.body / 2) * MARK.creep;
/** The same for a splat with arms (`SPLAT_BODY` of flow.ts, and the creep): what `stick` in main.ts counts with. */
export const SPLAT_SHARE = 0.3;
/** How much longer than wide slime lies where it came skimming: a splat, and the mark of a drop (`stick` in main.ts). */
export const SKIM = 0.45;

/** Width of the mark a drop of this radius leaves, across the way it was going, metres. */
export function markWidth(drop: number): number {
  return 2 * drop * MARK.spread;
}

/**
 * The gob a blob leaves on a marmot's fur, in radii of that blob. It lands as the ball it was and,
 * in `spread` seconds, it is a patch: wider than the ball and much thinner, half of it in the fur.
 * `swell`: how much wider it gets for a moment on the way.
 */
export const GOB = { lands: 0.9, wide: 1.45, thick: 0.5, spread: 0.16, swell: 0.12 } as const;

/** Half-widths of the gob `age` seconds after a blob of this radius landed: across the fur, and out of it. Metres. */
export function gobShape(radius: number, age: number): { wide: number; thick: number } {
  const share = Math.min(1, Math.max(0, age / GOB.spread));
  const eased = 1 - (1 - share) ** 3;
  return {
    wide: radius * (GOB.lands + (GOB.wide - GOB.lands) * eased) * (1 + GOB.swell * Math.sin(share * Math.PI)),
    thick: radius * (GOB.lands + (GOB.thick - GOB.lands) * eased),
  };
}
