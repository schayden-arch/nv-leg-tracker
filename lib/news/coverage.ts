import type { BillRef } from "@/lib/news/match";
import { queryTerms } from "@/lib/news/sources";

export type BillSearchMeta = {
  watched: boolean;
  /** Oldest feed cursor for this bill's terms. Null means a term has never been fetched. */
  fetchedAt: string | null;
};

export function jobDelayMinutes(
  query: string,
  focused: boolean,
  sourceMinMinutes: number,
  settings: { numberedRefreshHours: number; bdrRefreshHours: number },
): number {
  if (!focused) return sourceMinMinutes;
  const hours = query.startsWith("BDR ") ? settings.bdrRefreshHours : settings.numberedRefreshHours;
  return Math.max(sourceMinMinutes, hours * 60);
}

export function oldestCursor(bill: BillRef, fetchedAtByQuery: Map<string, string | null>): string | null {
  const terms = queryTerms(bill);
  if (terms.length === 0) return null;
  let oldest: string | null = null;
  for (const term of terms) {
    if (!fetchedAtByQuery.has(term)) return null;
    const at = fetchedAtByQuery.get(term);
    if (!at) return null;
    if (!oldest || at < oldest) oldest = at;
  }
  return oldest;
}

function due(bill: BillRef, fetchedAt: string | null, now: Date, numberedHours: number, bdrHours: number): boolean {
  if (!fetchedAt) return true;
  const hours = bill.bill_number ? numberedHours : bdrHours;
  const age = now.getTime() - new Date(fetchedAt).getTime();
  return age >= hours * 3600000;
}

/** Watched bills first, then the oldest cursor. Bills fetched inside the refresh window stay out. */
export function pickBillBatch<T extends BillRef>(
  bills: T[],
  meta: Map<string, BillSearchMeta>,
  batch: number,
  now: Date,
  numberedHours: number,
  bdrHours: number,
): T[] {
  const ready = bills.filter((bill) => {
    const info = meta.get(bill.id);
    return due(bill, info?.fetchedAt ?? null, now, numberedHours, bdrHours);
  });
  ready.sort((a, b) => {
    const aw = meta.get(a.id)?.watched ? 0 : 1;
    const bw = meta.get(b.id)?.watched ? 0 : 1;
    if (aw !== bw) return aw - bw;
    const af = meta.get(a.id)?.fetchedAt || "";
    const bf = meta.get(b.id)?.fetchedAt || "";
    if (!af && bf) return -1;
    if (af && !bf) return 1;
    return af.localeCompare(bf) || a.id.localeCompare(b.id);
  });
  return ready.slice(0, Math.max(0, batch));
}
