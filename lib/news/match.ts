import { bdrLabel } from "@/lib/news/sources";

const STOP = new Set([
  "about", "after", "again", "also", "among", "assembly", "because", "before", "being", "bill", "bills",
  "could", "draft", "every", "from", "have", "into", "legislature", "nevada", "other", "relating", "senate",
  "shall", "state", "that", "their", "there", "these", "this", "those", "through", "under", "which", "while",
  "with", "would", "year",
]);

export type BillRef = {
  id: string;
  bill_number: string | null;
  bdr_number: string;
  title: string | null;
};

export type MatchHit = { id: string; match: "bill_number" | "bdr_number" | "keyword" };

export function significantTokens(title: string | null | undefined): string[] {
  const words = (title || "").toLowerCase().match(/[a-z][a-z0-9-]{4,}/g) || [];
  return [...new Set(words.filter((word) => !STOP.has(word)))].slice(0, 10);
}

export function billNumberPattern(num: string): RegExp | null {
  const match = num.replace(/\s+/g, "").toUpperCase().match(/^([A-Z]{1,4})(\d{1,4})$/);
  if (!match) return null;
  return new RegExp(`(?:^|[^A-Z0-9])${match[1]}\\s*${match[2]}(?![0-9])`, "i");
}

export function bdrPattern(bdr: string): RegExp | null {
  const label = bdrLabel(bdr);
  const match = label?.match(/^BDR (\d+)-(\d+)$/);
  if (!match) return null;
  return new RegExp(`BDR\\s*${match[1]}\\s*[-–]\\s*${match[2]}(?!\\d)`, "i");
}

function documentFrequency(bills: BillRef[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const bill of bills) {
    for (const token of new Set(significantTokens(bill.title).filter((word) => word.length >= 7))) {
      counts.set(token, (counts.get(token) || 0) + 1);
    }
  }
  return counts;
}

// A keyword link needs two rare words from the bill title. Words that show up on
// many requests ("health", "public", "water") are not enough on their own.
export function matchBills(text: string, bills: BillRef[], published: string | null, since: string, maxDocumentFrequency = 4): MatchHit[] {
  if (!published || published.slice(0, 10) < since) return [];
  const frequency = documentFrequency(bills);
  const hits: MatchHit[] = [];
  const seen = new Set<string>();
  for (const bill of bills) {
    const number = bill.bill_number ? billNumberPattern(bill.bill_number) : null;
    if (number?.test(text)) {
      hits.push({ id: bill.id, match: "bill_number" });
      seen.add(bill.id);
      continue;
    }
    const bdr = bdrPattern(bill.bdr_number);
    if (bdr?.test(text)) {
      hits.push({ id: bill.id, match: "bdr_number" });
      seen.add(bill.id);
    }
  }
  for (const bill of bills) {
    if (seen.has(bill.id)) continue;
    const tokens = significantTokens(bill.title).filter((token) => token.length >= 7 && (frequency.get(token) || 0) <= maxDocumentFrequency);
    if (tokens.length < 2) continue;
    const found = tokens.filter((token) => new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
    if (found.length >= 2) hits.push({ id: bill.id, match: "keyword" });
  }
  return hits;
}
