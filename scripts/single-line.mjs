export function lineCount(rects) {
  const bands = [];
  for (const rect of rects) {
    if (!rect || rect.width <= 0.5 || rect.height <= 0.5) continue;
    if (!bands.some((top) => Math.abs(top - rect.top) <= 2)) bands.push(rect.top);
  }
  return bands.length;
}
