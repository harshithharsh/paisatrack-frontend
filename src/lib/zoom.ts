/** Index range [start, end] (inclusive) over a series of `length` points. */
export interface Range {
  start: number;
  end: number;
}

export const fullRange = (length: number): Range => ({ start: 0, end: Math.max(0, length - 1) });

/** Smallest window that still shows a line. */
export const MIN_POINTS = 2;

/** Halve the window around its centre (never below MIN_POINTS). */
export function zoomIn(r: Range, length: number): Range {
  const size = r.end - r.start + 1;
  if (size <= MIN_POINTS || length < MIN_POINTS) return r;
  const next = Math.max(MIN_POINTS, Math.ceil(size / 2));
  const centre = (r.start + r.end) / 2;
  let start = Math.round(centre - (next - 1) / 2);
  start = Math.min(Math.max(0, start), length - next);
  return { start, end: start + next - 1 };
}

/** Double the window around its centre, clamped to the data. */
export function zoomOut(r: Range, length: number): Range {
  const size = r.end - r.start + 1;
  const next = Math.min(length, size * 2);
  const centre = (r.start + r.end) / 2;
  let start = Math.round(centre - (next - 1) / 2);
  start = Math.min(Math.max(0, start), length - next);
  return { start, end: start + next - 1 };
}

/** Normalise a dragged selection (either direction); null when it is too small to zoom into. */
export function selection(a: number, b: number): Range | null {
  const start = Math.min(a, b);
  const end = Math.max(a, b);
  return end - start + 1 >= MIN_POINTS ? { start, end } : null;
}

/**
 * Y-axis bounds that fit the visible values with a little headroom, so small moves on a large
 * portfolio are visible. Returns null when there is nothing to fit.
 */
export function fitDomain(values: (number | null | undefined)[], padRatio = 0.08): [number, number] | null {
  const xs = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (!xs.length) return null;
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  const span = max - min || Math.abs(max) * 0.01 || 1;
  return [Math.max(0, min - span * padRatio), max + span * padRatio];
}
