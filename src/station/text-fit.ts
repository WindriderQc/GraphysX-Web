/**
 * A name on at most `max` lines of a given width, whole when it can be and cut with « … » when it
 * cannot. 24 December, review with the real queue: canvas `fillText` squeezes a long title into its
 * room until nobody can read it (46 % of its width for one convoy). Letters are never squeezed here.
 */
export function fitLines(measure: (text: string) => number, text: string, room: number, max = 2): string[] {
  const lines: string[] = [];
  let line = "";
  let words = text.trim().split(/\s+/);
  const cut = (value: string) => {
    let kept = value;
    while (kept.length > 1 && measure(`${kept}…`) > room) kept = kept.slice(0, -1);
    return `${kept.trimEnd()}…`;
  };
  while (words.length) {
    const next = line ? `${line} ${words[0]}` : words[0];
    if (measure(next) <= room) { line = next; words = words.slice(1); continue; }
    if (lines.length === max - 1) return [...lines, cut(next)];
    if (!line) { line = cut(next); words = words.slice(1); }
    lines.push(line);
    line = "";
  }
  return line ? [...lines, line] : lines;
}
