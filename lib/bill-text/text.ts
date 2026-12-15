export type PdfTextItem = { str?: string; transform?: number[]; width?: number; hasEOL?: boolean };

export function itemsToText(items: readonly PdfTextItem[]): string {
  const rows: Array<{ y: number; parts: Array<{ x: number; end: number; str: string }> }> = [];
  for (const item of items) {
    const str = item.str ?? "";
    if (!str) continue;
    const hasPos = Boolean(item.transform && item.transform.length >= 6);
    const x = hasPos ? item.transform![4] : Number.NaN;
    const y = hasPos ? item.transform![5] : Number.NaN;
    const width = typeof item.width === "number" && item.width > 0 ? item.width : Math.max(str.length, 1) * 4;
    const part = { x: Number.isNaN(x) ? 0 : x, end: (Number.isNaN(x) ? 0 : x) + width, str };
    const last = rows[rows.length - 1];
    if (!last || Number.isNaN(y) || Math.abs(last.y - y) > 2) rows.push({ y: Number.isNaN(y) ? rows.length : y, parts: [part] });
    else last.parts.push(part);
  }
  const lines = rows.map((row) => {
    let text = "";
    let end = Number.NEGATIVE_INFINITY;
    for (const part of row.parts) {
      if (text && !text.endsWith(" ") && !text.endsWith("-") && !part.str.startsWith(" ")) {
        if (part.x - end > 2) text += " ";
      }
      text += part.str;
      end = Math.max(end, part.end);
    }
    return text.replace(/[ \t]+$/g, "").replace(/[ \t]{2,}/g, " ");
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function stripLineNumbers(text: string): string {
  const lines = text.replace(/\u00a0/g, " ").split(/\r?\n/);
  const leading = lines.map((line) => /^(\d{1,3})(?:[ \t]{2,})(.*)$/.exec(line));
  const substantive = lines.filter((line) => line.trim()).length;
  const leadHits = leading.filter(Boolean).length;
  if (substantive > 0 && leadHits >= 3 && leadHits / substantive >= 0.4) {
    return lines.map((line, index) => {
      if (/^\s*\d{1,3}\s*$/.test(line)) return "";
      return (leading[index] ? leading[index][2] : line).replace(/[ \t]+$/g, "");
    }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  const trailing = lines.map((line) => /^(.*[^\d])(\d{1,3})$/.exec(line.trim()));
  const drop = trailing.map((match, index) => {
    if (!match) return false;
    const value = Number(match[2]);
    const previous = trailing.slice(0, index).reverse().find((item) => item);
    const next = trailing.slice(index + 1).find((item) => item);
    return (previous != null && value === Number(previous[2]) + 1) || (next != null && Number(next[2]) === value + 1);
  });
  if (drop.filter(Boolean).length < 5) {
    return lines.map((line) => (/^\s*\d{1,3}\s*$/.test(line) ? "" : line.replace(/[ \t]+$/g, ""))).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return lines.map((line, index) => {
    if (/^\s*\d{1,3}\s*$/.test(line)) return "";
    if (drop[index] && trailing[index]) return trailing[index][1].replace(/[ \t]+$/g, "");
    return line.replace(/[ \t]+$/g, "");
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
