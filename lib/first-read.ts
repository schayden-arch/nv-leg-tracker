import reads from "@/data/first-reads.json";
import { parseBillNumber } from "@/lib/bill-text/parse";
import type { Evaluation } from "@/lib/recommend";
import { readTitle, type Read } from "@/lib/title-read";

const BILLS = reads.bills as Record<string, Read>;
const ARTICLE = "https://nevadapolicy.org/what-the-2027-legislature-will-bring-back/";

/** From Nevada Policy's own article of December 14, 2026 on the 2027 session. It names no 2027 bill. */
const ISSUES: { bills?: string[]; title?: RegExp; text: string }[] = [
  { bills: ["SB31"], title: /surveillance-based price/i, text: "It argues that government price fixing leads to empty shelves." },
  { bills: ["SB40"], title: /prevailing wage/i, text: "It warns about extending union wage rules to private construction jobs." },
  { title: /purchases of residential real property/i, text: "It argues that limits on corporate home buying deter the investment that new housing needs." },
  { title: /collective bargaining/i, text: "It warns about extending mandatory bargaining to new groups of public workers." },
  { title: /commerce tax/i, text: "It warns that lawmakers may try to expand the commerce tax." },
];

export type ReadableBill = { bill_number: string | null; title: string | null; session?: string | number | null };

/**
 * A recommendation for any bill, with nothing to run first. Filed bills were each read from the
 * Legislative Counsel's digest. Everything else is read from its title.
 */
export function firstRead(bill: ReadableBill): Evaluation {
  const number = parseBillNumber(bill.bill_number || "")?.compact ?? "";
  // Bill numbers start over each session, so a read counts only for the session it was made in.
  const sameSession = bill.session == null || String(bill.session).startsWith(reads.session);
  const digest = sameSession ? BILLS[number] : undefined;
  const read = digest ?? readTitle(bill.title);
  const issue = sameSession ? ISSUES.find((item) => (digest ? item.bills?.includes(number) : item.title?.test(bill.title || ""))) : undefined;
  return {
    aiPosition: read.position,
    confidence: read.confidence,
    basedOn: digest ? "digest" : "title",
    why: read.why,
    pointsFor: read.for ? [read.for] : [],
    pointsAgainst: read.against ? [read.against] : [],
    npriPosition: null,
    npriUrl: null,
    npriNote: null,
    issue: issue ? { text: issue.text, url: ARTICLE } : null,
    evaluatedAt: digest ? reads.asOf : null,
  };
}

/**
 * What the daily review saved wins over the first read, with one exception: a review that saw only
 * the title does not replace a read of the digest. Nevada Policy's position is always kept.
 */
export function withFirstRead(first: Evaluation, saved: Evaluation | null): Evaluation {
  if (!saved) return first;
  const weaker = saved.basedOn === "title" && first.basedOn === "digest";
  if (saved.aiPosition && !weaker) return { ...saved, issue: first.issue };
  return { ...first, npriPosition: saved.npriPosition, npriUrl: saved.npriUrl, npriNote: saved.npriNote };
}
