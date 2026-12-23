export const FILTER_DEBOUNCE_MS = 150;

/**
 * Which rows to draw. `sizeOf` gives a row's real height once it is known, so the space held
 * above the list matches what was there and nothing shifts while you scroll.
 */
export function visibleWindow(count: number, scrollTop: number, listTop: number, viewHeight: number, rowHeight: number, overscan = 6, sizeOf?: (index: number) => number | undefined): { start: number; end: number } {
  if (count <= 0 || rowHeight <= 0) return { start: 0, end: 0 };
  const top = scrollTop - listTop;
  let first = 0;
  let at = 0;
  while (first < count && at + (sizeOf?.(first) ?? rowHeight) <= top) { at += sizeOf?.(first) ?? rowHeight; first += 1; }
  let last = first;
  while (last < count && at < top + viewHeight) { at += sizeOf?.(last) ?? rowHeight; last += 1; }
  const start = Math.max(0, Math.min(first, count - 1) - overscan);
  return { start, end: Math.max(start, Math.min(count, last + overscan)) };
}
