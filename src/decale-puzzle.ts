// Each square corresponds to one pair of triangles in the common/room.tvm floor.
// The layouts and rules are original Web puzzles. Rows go from -Z to +Z.
export const puzzles = [
  { title: "Premier pas", plan: "..o../...../..$../..@../....." },
  { title: "Le détour", plan: "...../....#/.#.../..$../@.o.." },
  { title: "Double jeu", plan: ".#.../...$./##o../.@$.o/....." },
  { title: "La chicane", plan: "...../..o.#/.$#@./..o$./....#" },
  { title: "Le pilier", plan: ".o#../..@../.$$../..#../.o#.#" },
  { title: "Côte à côte", plan: "..@oo/#..../.$.$./...../#...." },
  { title: "Trois quais", plan: "...o./...#./#.$$./@.o$./...o." },
  { title: "L’entrepôt", plan: "#..@#/.oo../.$..o/..$$./#..#." },
  { title: "La diagonale", plan: "....#/..#$./..$../.$..@/#oo.o" },
  { title: "Le dernier quart", plan: ".#..o/.$$../.@$o#/..$../.o.o." },
];
export type Board = { walls: number[]; targets: number[] };
export type Position = { player: number; crates: number[] };
export const directions = { U: -5, D: 5, L: -1, R: 1 } as const;
export type Direction = keyof typeof directions;
export function decode(plan: string): Board & Position {
  const cells = [...plan.replaceAll("/", "")];
  const find = (token: string) => cells.flatMap((c, i) => (c === token ? [i] : []));
  return { walls: find("#"), targets: find("o"), crates: find("$"), player: cells.indexOf("@") };
}
export function advance(board: Board, state: Position, dir: Direction): Position | null {
  const delta = directions[dir];
  const free = (a: number, b: number) =>
    b >= 0 && b < 25 && Math.abs((a % 5) - (b % 5)) <= 1 && !board.walls.includes(b);
  const player = state.player + delta;
  if (!free(state.player, player)) return null;
  const index = state.crates.indexOf(player);
  if (index < 0) return { player, crates: state.crates };
  const beyond = player + delta;
  if (!free(player, beyond) || state.crates.includes(beyond)) return null;
  const crates = state.crates.slice();
  crates[index] = beyond;
  return { player, crates };
}
export const filled = (board: Board, state: Position) =>
  state.crates.filter((c) => board.targets.includes(c)).length;

// On an outside row or column, a crate can never leave that edge.
// Pruning overfull edges also bounds the search on edited boards.
function stranded({ targets }: Board, { crates }: Position) {
  for (const edge of [
    (n: number) => n < 5,
    (n: number) => n >= 20,
    (n: number) => n % 5 === 0,
    (n: number) => n % 5 === 4,
  ]) {
    if (crates.filter(edge).length > targets.filter(edge).length) return true;
  }
  return false;
}
// A 25-bit crate mask ignores permutation of identical pieces.
// Return the first step of a shortest path. Keep custom Studio scenes bounded.
export function hint(board: Board, start: Position) {
  const key = (p: Position) => 32 * p.crates.reduce((n, c) => n | (1 << c), 0) + p.player;
  const seen = new Set([key(start)]);
  const queue: { state: Position; first?: Direction; steps: number }[] = [{ state: start, steps: 0 }];
  for (let i = 0; i < queue.length; i++) {
    const { state, first, steps } = queue[i];
    if (filled(board, state) === board.targets.length) return { first, steps };
    if (i >= 65000) return "limit";
    for (const dir of Object.keys(directions) as Direction[]) {
      const next = advance(board, state, dir);
      if (!next || seen.has(key(next))) continue;
      seen.add(key(next));
      if (next.crates !== state.crates && stranded(board, next)) continue;
      queue.push({ state: next, first: first ?? dir, steps: steps + 1 });
    }
  }
  return "stuck";
}
