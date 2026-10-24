/**
 * Categorical colours for the allocation donut.
 *
 * The 8 hues are the validated reference categorical palette (dataviz skill, light mode);
 * GREY is reserved for the folded "Other" slice. SAFE_NEIGHBOUR[i][j] is 1 when hues i and j
 * pass both the colour-blind (CVD ΔE ≥ 8) and normal-vision (ΔE ≥ 15) checks as neighbours.
 * It was computed with validate_palette.js; re-run it if a hue changes.
 */
export const HUES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
export const GREY = '#9ca3af';
const GREY_INDEX = HUES.length;

const SAFE_NEIGHBOUR = [
  [0, 1, 1, 1, 1, 1, 0, 1, 1],
  [1, 0, 1, 0, 0, 0, 1, 0, 1],
  [1, 1, 0, 1, 0, 1, 1, 0, 0],
  [1, 0, 1, 0, 1, 1, 1, 1, 1],
  [1, 0, 0, 1, 0, 1, 1, 0, 0],
  [1, 0, 1, 1, 1, 0, 1, 0, 1],
  [0, 1, 1, 1, 1, 1, 0, 1, 1],
  [1, 0, 0, 1, 0, 0, 1, 0, 1],
  [1, 1, 0, 1, 0, 1, 1, 1, 0],
];

export const OTHER = '__other__';

/**
 * Assign one hue per asset type so that, in every ring given (each is the clockwise order of
 * slices in one view, possibly ending in OTHER), all neighbouring slices are safe to tell apart.
 * An asset type keeps the same hue in every view, so toggling a filter never repaints it.
 * Returns null when no assignment exists (caller shows fewer coloured slices).
 */
export function assignColors(rings: string[][]): Map<string, string> | null {
  const entities = [...new Set(rings.flat().filter((e) => e !== OTHER))];
  if (entities.length > HUES.length) return null;

  const neighbours = new Map<string, Set<string>>();
  for (const ring of rings) {
    if (ring.length < 2) continue;
    ring.forEach((e, i) => {
      const next = ring[(i + 1) % ring.length];
      if (e === next) return;
      if (!neighbours.has(e)) neighbours.set(e, new Set());
      if (!neighbours.has(next)) neighbours.set(next, new Set());
      neighbours.get(e)!.add(next);
      neighbours.get(next)!.add(e);
    });
  }

  const slot = new Map<string, number>([[OTHER, GREY_INDEX]]);
  const used = new Set<number>();
  const fits = (e: string, h: number) =>
    [...(neighbours.get(e) ?? [])].every((n) => !slot.has(n) || SAFE_NEIGHBOUR[h][slot.get(n)!] === 1);

  const search = (k: number): boolean => {
    if (k === entities.length) return true;
    for (let h = 0; h < HUES.length; h++) {
      if (used.has(h) || !fits(entities[k], h)) continue;
      slot.set(entities[k], h);
      used.add(h);
      if (search(k + 1)) return true;
      slot.delete(entities[k]);
      used.delete(h);
    }
    return false;
  };
  if (!search(0)) return null;
  return new Map(entities.map((e) => [e, HUES[slot.get(e)!]]));
}
