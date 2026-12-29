import reads from "@/data/first-reads.json";
import { parseBillNumber } from "@/lib/bill-text/parse";
import { forecastBill, forecastTitle } from "@/lib/nevada-policy";
import type { Evaluation } from "@/lib/recommend";
import { readTitle, type Read } from "@/lib/title-read";
import { stakesOf } from "@/lib/title-stakes";

const BILLS = reads.bills as Record<string, Read>;

export type ReadableBill = { bill_number: string | null; title: string | null; session?: string | number | null; requester?: string | null };

const OUTSIDE = "This is outside what business and Nevada Policy usually weigh in on, so there is nothing to do for now. It gets another look when the text posts.";
const BLANK = "The title is a placeholder that could hold almost anything, so there is nothing to judge yet. It gets a real position when the text posts.";

const BROAD = "This is a business subject, but the title does not say what the bill would do, so there is nothing to judge yet. It gets a real position when the text posts.";
const RECORD = "Nevada Policy has a record on this subject, but the title does not say which way the bill goes. It gets a real position when the text posts.";
const CHARGED = "This is a charged subject outside Nevada Policy's record, so the app does not guess a side. The call is yours when the text posts.";

/** Watch is for titles worth reading. The rest either sit outside the lane or say nothing yet. */
function sortWatch(title: string | null, hasRecord: boolean): Pick<Read, "position" | "confidence" | "why"> | null {
  const stakes = stakesOf(title);
  if (stakes === "outside" && hasRecord) return { position: "Too early", confidence: "Low", why: RECORD };
  if (stakes === "outside") return { position: "Neutral", confidence: "Low", why: OUTSIDE };
  if (stakes === "charged") return { position: "Watch", confidence: "Low", why: CHARGED };
  if (stakes === "broad") return { position: "Too early", confidence: "Low", why: BROAD };
  if (stakes === "blank") return { position: "Too early", confidence: "Low", why: BLANK };
  return null;
}

/** Whether this bill's digest was read when the reads were built in. */
export function hasDigestRead(bill: ReadableBill): boolean {
  const number = parseBillNumber(bill.bill_number || "")?.compact ?? "";
  return Boolean(BILLS[number]) && (bill.session == null || String(bill.session).startsWith(reads.session));
}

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
  const early = !digest && sameSession ? forecastTitle(bill.title, bill.requester) : null;
  const read = digest ?? readTitle(bill.title);
  // A read from the digest stands. Only a bare Watch from a title is sorted further.
  const plain: Read = !digest && read.position === "Watch" ? { ...read, ...sortWatch(bill.title, Boolean(early)) } : read;
  const none = { npriPosition: null, npriUrl: null, npriNote: null };
  if (digest) {
    return { aiPosition: digest.position, confidence: digest.confidence, basedOn: "digest", why: digest.why, pointsFor: points(digest.for), pointsAgainst: points(digest.against), ...none, forecast: forecastBill(number), evaluatedAt: reads.asOf };
  }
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
 * A saved read of the bill wins over the first read. One that saw only the title does not count,
 * because titles are all read here, by one set of rules. Nevada Policy's position is always kept.
 */
export function withFirstRead(first: Evaluation, saved: Evaluation | null): Evaluation {
  if (!saved) return first;
  if (saved.aiPosition && saved.basedOn !== "title") return { ...saved, forecast: saved.forecast ?? first.forecast };
  return { ...first, npriPosition: saved.npriPosition, npriUrl: saved.npriUrl, npriNote: saved.npriNote };
}
