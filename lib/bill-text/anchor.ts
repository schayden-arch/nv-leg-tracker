import { sectionLabel, type BillLine } from "@/lib/bill-text/lines";

export type PassageAnchor = {
  quote: string;
  prefix: string;
  suffix: string;
  pageStart: number | null;
  lineStart: number | null;
  pageEnd: number | null;
  lineEnd: number | null;
  charStart: number | null;
  charEnd: number | null;
  sectionLabel: string | null;
};

export type ReanchorResult = {
  status: "anchored" | "changed" | "orphaned";
  anchor: PassageAnchor;
  newQuote: string | null;
};

type Span = { start: number; end: number; index: number; page: number; line: number | null };

export function flattenLines(lines: readonly BillLine[]): { text: string; spans: Span[] } {
  let text = "";
  const spans: Span[] = [];
  lines.forEach((line, index) => {
    const start = text.length;
    text += line.text;
    spans.push({ start, end: text.length, index, page: line.page, line: line.line });
    text += "\n";
  });
  return { text, spans };
}

function spanAt(spans: readonly Span[], offset: number): Span | null {
  return spans.find((span) => offset >= span.start && offset < span.end) ?? spans.find((span) => offset === span.end) ?? null;
}

export function anchorSelection(lines: readonly BillLine[], charStart: number, charEnd: number, context = 48): PassageAnchor {
  const { text, spans } = flattenLines(lines);
  const start = Math.max(0, Math.min(charStart, text.length));
  const end = Math.max(start, Math.min(charEnd, text.length));
  const quote = text.slice(start, end).replace(/\s+/g, " ").trim();
  const rawQuote = text.slice(start, end);
  const prefix = text.slice(Math.max(0, start - context), start);
  const suffix = text.slice(end, end + context);
  const open = spanAt(spans, start);
  const close = spanAt(spans, Math.max(start, end - 1));
  return {
    quote: rawQuote.trim() ? rawQuote : quote,
    prefix,
    suffix,
    pageStart: open?.page ?? null,
    lineStart: open?.line ?? null,
    pageEnd: close?.page ?? null,
    lineEnd: close?.line ?? null,
    charStart: start,
    charEnd: end,
    sectionLabel: open ? sectionLabel(lines, open.index) : null,
  };
}

function place(lines: readonly BillLine[], charStart: number, charEnd: number, quote: string, prefix: string, suffix: string): PassageAnchor {
  const located = anchorSelection(lines, charStart, charEnd);
  return { ...located, quote, prefix, suffix };
}

export function reanchor(lines: readonly BillLine[], anchor: Pick<PassageAnchor, "quote" | "prefix" | "suffix">): ReanchorResult {
  const quote = anchor.quote;
  const prefix = anchor.prefix;
  const suffix = anchor.suffix;
  if (!quote.trim()) {
    return { status: "orphaned", anchor: emptyAnchor(anchor), newQuote: null };
  }
  const { text } = flattenLines(lines);
  const exact = text.indexOf(`${prefix}${quote}${suffix}`);
  if (exact >= 0) {
    const charStart = exact + prefix.length;
    return { status: "anchored", anchor: place(lines, charStart, charStart + quote.length, quote, prefix, suffix), newQuote: null };
  }
  const quoteAt = text.indexOf(quote);
  if (quoteAt >= 0) {
    const around = text.slice(Math.max(0, quoteAt - prefix.length), quoteAt + quote.length + suffix.length);
    const contextMatches = around.includes(prefix.trim()) && (suffix.trim() === "" || around.includes(suffix.trim()));
    return {
      status: contextMatches ? "anchored" : "changed",
      anchor: place(lines, quoteAt, quoteAt + quote.length, quote, prefix, suffix),
      newQuote: contextMatches ? null : text.slice(quoteAt, quoteAt + quote.length),
    };
  }
  const marker = prefix;
  if (marker.trim().length >= 12 && text.includes(marker)) {
    const prefixAt = text.indexOf(marker);
    const charStart = prefixAt + marker.length;
    const next = text.slice(charStart, charStart + quote.length);
    return {
      status: "changed",
      anchor: place(lines, charStart, charStart + next.length, quote, prefix, suffix),
      newQuote: next,
    };
  }
  return { status: "orphaned", anchor: { ...emptyAnchor(anchor), quote, prefix, suffix }, newQuote: null };
}

function emptyAnchor(anchor: Pick<PassageAnchor, "quote" | "prefix" | "suffix">): PassageAnchor {
  return {
    quote: anchor.quote,
    prefix: anchor.prefix,
    suffix: anchor.suffix,
    pageStart: null,
    lineStart: null,
    pageEnd: null,
    lineEnd: null,
    charStart: null,
    charEnd: null,
    sectionLabel: null,
  };
}

export function referenceLabel(anchor: Pick<PassageAnchor, "sectionLabel" | "pageStart" | "lineStart" | "pageEnd" | "lineEnd">): string {
  const pages = anchor.pageStart == null ? "" : anchor.pageEnd != null && anchor.pageEnd !== anchor.pageStart ? `pages ${anchor.pageStart} to ${anchor.pageEnd}` : `page ${anchor.pageStart}`;
  const lines = anchor.lineStart == null ? "" : anchor.lineEnd != null && anchor.lineEnd !== anchor.lineStart ? `lines ${anchor.lineStart} to ${anchor.lineEnd}` : `line ${anchor.lineStart}`;
  return [anchor.sectionLabel, pages, lines].filter(Boolean).join(", ");
}
