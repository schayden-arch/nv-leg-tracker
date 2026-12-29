import reads from "@/data/first-reads.json";
import { parseBillNumber } from "@/lib/bill-text/parse";
import { forecastBill, forecastTitle } from "@/lib/nevada-policy";
import type { Evaluation } from "@/lib/recommend";
import { readTitle, type Read } from "@/lib/title-read";

const BILLS = reads.bills as Record<string, Read>;

export type ReadableBill = { bill_number: string | null; title: string | null; session?: string | number | null; requester?: string | null };

const points = (text: string | undefined) => (text ? [text] : []);

/**
 * A recommendation for any bill, with nothing to run first. Filed bills were each read from the
 * Legislative Counsel's digest and weighed against Nevada Policy's record. Everything else is read
 * from its title: first the plain titles, then the record on that subject and who asked for it.
 */
export function firstRead(bill: ReadableBill): Evaluation {
  const number = parseBillNumber(bill.bill_number || "")?.compact ?? "";
  // Bill numbers start over each session, so a read counts only for the session it was made in.
  const sameSession = bill.session == null || String(bill.session).startsWith(reads.session);
  const digest = sameSession ? BILLS[number] : undefined;
  const plain = digest ?? readTitle(bill.title);
  const none = { npriPosition: null, npriUrl: null, npriNote: null };
  if (digest) {
    return { aiPosition: digest.position, confidence: digest.confidence, basedOn: "digest", why: digest.why, pointsFor: points(digest.for), pointsAgainst: points(digest.against), ...none, forecast: forecastBill(number), evaluatedAt: reads.asOf };
  }
  const early = sameSession ? forecastTitle(bill.title, bill.requester) : null;
  const sided = plain.position === "Support" || plain.position === "Oppose";
  // A title that says what the bill does beats a guess from the subject.
  const useEarly = !sided && early?.lean != null;
  const forecast = early ? { ...early, lean: sided ? (plain.position as "Support" | "Oppose") : early.lean, ...(sided ? { sponsor: undefined } : {}) } : null;
  return {
    aiPosition: useEarly ? early!.lean : plain.position,
    confidence: useEarly ? early!.confidence : plain.confidence,
    basedOn: "title",
    why: useEarly ? early!.why : plain.why,
    pointsFor: useEarly ? [] : points(plain.for),
    pointsAgainst: useEarly ? [] : points(plain.against),
    ...none,
    forecast,
    evaluatedAt: null,
  };
}

/**
 * What the daily review saved wins over the first read, with one exception: a review that saw only
 * the title does not replace a read of the digest. Nevada Policy's position is always kept.
 */
export function withFirstRead(first: Evaluation, saved: Evaluation | null): Evaluation {
  if (!saved) return first;
  const weaker = saved.basedOn === "title" && first.basedOn === "digest";
  if (saved.aiPosition && !weaker) return { ...saved, forecast: first.forecast };
  return { ...first, npriPosition: saved.npriPosition, npriUrl: saved.npriUrl, npriNote: saved.npriNote };
}
