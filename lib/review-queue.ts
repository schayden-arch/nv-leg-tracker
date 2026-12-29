import { requirePerson } from "@/lib/auth";
import { fillTextsForReview } from "@/lib/bill-text/auto";
import { plannedVersions } from "@/lib/bill-text/parse";
import { getPool } from "@/lib/db";
import { firstRead, hasDigestRead } from "@/lib/first-read";
import { ISSUES, PRINCIPLES } from "@/lib/nevada-policy";
import { earlierVersions } from "@/lib/past-bills";
import { REVIEW_RULES } from "@/lib/review-rules";

/**
 * The bills that still need a read of their digest. A bill is on it when it has a number and nobody
 * has read it, or when a newer version of its text is out than the one that was read. The daily job
 * takes this list, reads each one by the same rules and posts back, until the list is empty.
 */
export type Waiting = { id: string; bill: string; title: string | null; requester: string | null; session: string | null; label: string | null; version: string | null; body: string | null; reason: "new" | "changed" };

const BATCH = 8;

export async function waitingBills(withText = true): Promise<Waiting[]> {
  const result = await getPool().query<Omit<Waiting, "reason"> & { kind: string | null; read: boolean; readVersion: string | null; newer: boolean }>(
    `select b.id, b.bill_number as bill, b.title, b.requester, b.session, t.label, t.kind, t.content_hash as version, case when $1 then left(t.body, 60000) end as body,
            (e.ai_position is not null and e.based_on <> 'title') as read, e.read_version as "readVersion",
            coalesce(t.fetched_at > e.evaluated_at, false) as newer
     from bills b
     left join bill_evaluations e on e.bill_id = b.id
     left join lateral (
       select x.label, x.kind, x.content_hash, x.body, x.fetched_at from bill_texts x
       where x.bill_id = b.id and x.kind <> 'amendment'
       order by case x.kind when 'enrolled' then 3 when 'reprint' then 2 else 1 end desc, x.version_n desc nulls last, x.fetched_at desc limit 1
     ) t on true
     where nullif(btrim(b.bill_number), '') is not null
     order by b.bill_number`,
    [withText],
  );
  const out: Waiting[] = [];
  for (const { kind, read, readVersion, newer, ...bill } of result.rows) {
    const built = hasDigestRead({ bill_number: bill.bill, title: bill.title, session: bill.session });
    // The built in reads covered each bill as filed, so only a reprint or the final bill reopens one.
    const current = read ? (readVersion ? !bill.version || readVersion === bill.version : !newer) : built && (kind === null || kind === "introduced");
    if (!current) out.push({ ...bill, reason: read || built ? "changed" : "new" });
  }
  return out;
}

/** For the playbook page: how many filed bills are read, which are waiting and when the last read came in. */
export async function reviewStatus(): Promise<{ filed: number; waiting: string[]; last: string | null }> {
  await requirePerson();
  const [waiting, counts] = await Promise.all([
    waitingBills(false),
    getPool().query<{ filed: number; last: string | null }>(
      `select (select count(*)::int from bills where nullif(btrim(bill_number), '') is not null) as filed,
              (select to_char(max(evaluated_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from bill_evaluations where ai_position is not null and based_on <> 'title') as last`,
    ),
  ]);
  return { ...counts.rows[0], waiting: waiting.map((item) => item.bill) };
}

/** The Legislative Counsel's digest, cut out of the bill. The start of the bill when it has none. */
export function digestOf(body: string | null): string | null {
  const text = (body || "").trim();
  if (!text) return null;
  const from = text.search(/LEGISLATIVE\s+COUNSEL.{0,2}S\s+DIGEST/i);
  if (from < 0) return text.slice(0, 9000);
  const rest = text.slice(from);
  const end = rest.search(/THE\s+PEOPLE\s+OF\s+THE\s+STATE\s+OF\s+NEVADA/i);
  return rest.slice(0, end > 200 ? Math.min(end, 14000) : 14000).trim();
}

/** Finished reads that show the length, tone and judgment expected, one for each side. */
const EXAMPLES = ["SB84", "SB31", "AB13", "SB78"];

export async function reviewQueue() {
  const texts = await fillTextsForReview();
  const waiting = await waitingBills();
  // Bills with their text on hand go first, so a missing PDF never holds up the rest.
  const batch = [...waiting].sort((a, b) => Number(!a.body) - Number(!b.body)).slice(0, BATCH);
  return {
    done: waiting.length === 0 && (texts.left === 0 || texts.unreachable),
    waiting: waiting.length,
    textsLeft: texts.left,
    textSiteDown: texts.unreachable,
    rules: REVIEW_RULES,
    bills: batch.map((bill) => {
      const first = firstRead({ bill_number: null, title: bill.title, session: bill.session, requester: bill.requester });
      const earlier = earlierVersions({ bill_number: bill.bill, title: bill.title, session: bill.session });
      return {
        bill: bill.bill,
        reason: bill.reason,
        title: bill.title,
        requestedBy: bill.requester,
        readVersion: bill.version,
        versionLabel: bill.label,
        digest: digestOf(bill.body),
        pdf: plannedVersions(bill.bill, 0)[0]?.url ?? null,
        likelySubject: first.forecast?.issue ?? null,
        earlierVersions: earlier?.past.map((past) => ({ bill: past.bill, year: past.year, title: past.title, outcome: past.outcome })) ?? [],
      };
    }),
    principles: PRINCIPLES.map((item) => item.text),
    subjects: Object.entries(ISSUES).map(([id, issue]) => ({ id, name: issue.name, view: issue.view, backs: issue.supports, fights: issue.opposes, past: issue.past.map((past) => ({ key: `${past.bill} ${past.year}`, side: past.side, about: past.about })) })),
    examples: EXAMPLES.map((bill) => {
      const read = firstRead({ bill_number: bill, title: null, session: "84" });
      return { bill, ai_position: read.aiPosition, confidence: read.confidence, why: read.why, points_for: read.pointsFor, points_against: read.pointsAgainst, subject: read.forecast?.issue ?? "none" };
    }),
  };
}
