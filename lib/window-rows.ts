export const FILTER_DEBOUNCE_MS = 150;

export function visibleWindow(count: number, scrollTop: number, listTop: number, viewHeight: number, rowHeight: number, overscan = 6): { start: number; end: number } {
  if (count <= 0 || rowHeight <= 0) return { start: 0, end: 0 };
  const start = Math.max(0, Math.floor((scrollTop - listTop) / rowHeight) - overscan);
  const end = Math.min(count, Math.ceil((scrollTop + viewHeight - listTop) / rowHeight) + overscan);
  return { start, end: Math.max(start, end) };
}
