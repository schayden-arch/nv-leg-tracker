export type PdfTextItem = { str?: string; transform?: number[]; width?: number; hasEOL?: boolean };

export type BillLine = { page: number; line: number | null; text: string };

type Part = { x: number; end: number; str: string };
type Row = { y: number; parts: Part[] };

function itemRows(items: readonly PdfTextItem[]): Row[] {
  const rows: Row[] = [];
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
  return rows;
}

function joinParts(parts: Part[]): string {
  let text = "";
  let end = Number.NEGATIVE_INFINITY;
  const ordered = [...parts].sort((a, b) => a.x - b.x || a.end - b.end);
  for (const part of ordered) {
    if (text && !text.endsWith(" ") && !text.endsWith("-") && !part.str.startsWith(" ") && part.x - end > 2) text += " ";
    text += part.str;
    end = Math.max(end, part.end);
  }
  return text.replace(/[ \t]+$/g, "").replace(/[ \t]{2,}/g, " ").trim();
}

function sequentialDigits(digits: Array<number | null>): boolean[] {
  const drop = digits.map((digit, index) => {
    if (digit == null) return false;
    const previous = [...digits.slice(0, index)].reverse().find((value) => value != null);
    const next = digits.slice(index + 1).find((value) => value != null);
    return (previous != null && digit === previous + 1) || (next != null && next === digit + 1);
  });
  if (drop.filter(Boolean).length < 5) return digits.map(() => false);
  return drop;
}

function gluedLineNumber(text: string): { text: string; digit: number | null } {
  const match = /^(.*[^\d])(\d{1,3})$/.exec(text);
  if (!match) return { text, digit: null };
  return { text: match[1].replace(/[ \t]+$/g, ""), digit: Number(match[2]) };
}

function rowText(parts: Part[]): { digit: number | null; text: string; full: string } {
  const ordered = [...parts].sort((a, b) => a.x - b.x || a.end - b.end).filter((part) => part.str.trim() !== "");
  const full = joinParts(parts);
  const first = ordered[0];
  const second = ordered[1];
  if (first && second && /^\d{1,3}$/.test(first.str.trim()) && second.x - first.x >= 8) {
    return { digit: Number(first.str.trim()), text: joinParts(ordered.slice(1)), full };
  }
  const last = ordered[ordered.length - 1];
  const prev = ordered[ordered.length - 2];
  if (last && prev && /^\d{1,3}$/.test(last.str.trim()) && last.x - prev.x >= 8) {
    return { digit: Number(last.str.trim()), text: joinParts(ordered.slice(0, -1)), full };
  }
  const glued = gluedLineNumber(full);
  return { digit: glued.digit, text: glued.text, full };
}

export function linesFromItems(items: readonly PdfTextItem[], page: number): BillLine[] {
  const prepared = itemRows(items).map((row) => {
    const split = rowText(row.parts);
    return { digit: split.digit, textWithout: split.text, full: split.full };
  });
  const drop = sequentialDigits(prepared.map((row) => row.digit));
  const footer = prepared.map((row) => /^[-–—]\s*(\d+)\s*[-–—]$/.exec(row.full)?.[1]).find(Boolean);
  const printed = footer ? Number(footer) : page;
  const lines: BillLine[] = [];
  prepared.forEach((row, index) => {
    if (/^[-–—]\s*\d+\s*[-–—]$/.test(row.full)) return;
    if (drop[index]) {
      if (row.textWithout) lines.push({ page: printed, line: row.digit, text: row.textWithout });
      return;
    }
    if (row.full) lines.push({ page: printed, line: null, text: row.full });
  });
  return lines;
}

export function itemsToText(items: readonly PdfTextItem[]): string {
  return itemRows(items).map((row) => joinParts(row.parts)).filter(Boolean).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const SECTION_HEADING = /^(?:Section|Sec\.)\s+(\d+)\.(?=\s+\S)/i;

export function sectionHeading(text: string): string | null {
  const match = SECTION_HEADING.exec(text.trim());
  return match ? `Sec. ${match[1]}` : null;
}

export function sectionLabel(lines: readonly BillLine[], index: number): string | null {
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    const heading = sectionHeading(lines[cursor]?.text ?? "");
    if (heading) return heading;
  }
  return null;
}

export function bodyFromLines(lines: readonly BillLine[]): string {
  return lines.map((line) => line.text).join("\n").replace(/\n{3,}/g, "\n\n").trim();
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
