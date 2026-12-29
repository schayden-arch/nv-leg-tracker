import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { pullBillVersions, type SyncOptions } from "@/lib/bill-text/sync";
import { extractPdf } from "@/lib/bill-text/extract";
import type { BillRow } from "@/lib/bill-text/store";

/**
 * Keeps bill PDFs current without anyone uploading them. Opening a bill checks that bill, and an
 * open desk works through the rest a few at a time. Every check is written down, so the
 * Legislature's site is asked about each bill only once in a while.
 */
export type TextStatus = "stored" | "current" | "none" | "unreachable" | "waiting" | "not-numbered";

const HOUR = 3600_000;
const RECHECK = { stored: 24 * HOUR, current: 24 * HOUR, none: 6 * HOUR, unreachable: HOUR } as const;
const LEASE = 5 * 60_000;
const BATCH_MS = 20_000;
/** Text posted longer ago than this is not news, so it does not fill the change log or the inbox. */
const NEWS_MS = 3 * 24 * HOUR;

type Options = Pick<SyncOptions, "fetchImpl" | "sleep" | "pauseMs">;

const key = (billId: string) => `bill_text_check:${billId}`;

const DUE = `(s.key is null or (s.value->>'next')::timestamptz <= now())`;

/** Claims the bill in one statement, so two open pages never fetch the same bill together. */
async function claim(billId: string, force: boolean): Promise<boolean> {
  const result = await getPool().query(
    `insert into app_state as s (key, value, updated_at)
     values ($1, jsonb_build_object('status', 'waiting', 'next', now() + $2 * interval '1 millisecond'), now())
     on conflict (key) do update set value = excluded.value, updated_at = now()
     where (s.value->>'next')::timestamptz <= now() or ($3 and s.value->>'status' <> 'waiting')
     returning key`,
    [key(billId), LEASE, force],
  );
  return result.rowCount === 1;
}

async function settle(billId: string, status: keyof typeof RECHECK) {
  await getPool().query(
    `update app_state set value = jsonb_build_object('status', $2::text, 'next', now() + $3 * interval '1 millisecond'), updated_at = now() where key = $1`,
    [key(billId), status, RECHECK[status]],
  );
}

/** A PDF can be stored while its words could not be read. Try those again from the stored copy. */
async function readStoredWords(billId: string): Promise<boolean> {
  const blank = await getPool().query<{ id: string; pdf: Buffer }>("select id, pdf from bill_texts where bill_id = $1 and jsonb_array_length(lines) = 0 limit 3", [billId]);
  let fixed = false;
  for (const row of blank.rows) {
    try {
      const read = await extractPdf(new Uint8Array(row.pdf));
      if (!read.lines.length) continue;
      await getPool().query("update bill_texts set body = $2, lines = $3::jsonb, page_count = $4 where id = $1", [row.id, read.text, JSON.stringify(read.lines), read.pageCount]);
      fixed = true;
    } catch {
      /* the PDF view still shows this bill */
    }
  }
  return fixed;
}

async function fetchBill(bill: BillRow, options: Options): Promise<TextStatus> {
  let status: keyof typeof RECHECK = "unreachable";
  try {
    const results = await pullBillVersions(bill, { pauseMs: 250, ...options, quietBefore: new Date(Date.now() - NEWS_MS) });
    if (results.some((item) => item.action === "stored")) status = "stored";
    else if (results.some((item) => item.action === "unchanged")) status = "current";
    else if (results[0]?.action === "missing") status = "none";
  } catch {
    status = "unreachable";
  }
  if (await readStoredWords(bill.id)) status = "stored";
  await settle(bill.id, status);
  return status;
}

/** Whether this bill is due for a look, and how the last look went. */
export async function textCheck(billId: string): Promise<{ due: boolean; last: TextStatus | null }> {
  await requirePerson();
  const result = await getPool().query<{ due: boolean; last: TextStatus | null }>(
    `select nullif(btrim(b.bill_number), '') is not null and ${DUE} as due, s.value->>'status' as last
     from bills b left join app_state s on s.key = 'bill_text_check:' || b.id where b.id = $1`,
    [billId],
  );
  return result.rows[0] ?? { due: false, last: null };
}

export async function fetchBillText(billId: string, options: Options & { force?: boolean } = {}): Promise<TextStatus | null> {
  await requirePerson();
  const result = await getPool().query<BillRow>("select id, bill_number, bdr_number from bills where id = $1", [billId]);
  const bill = result.rows[0];
  if (!bill) return null;
  if (!bill.bill_number?.trim()) return "not-numbered";
  if (!(await claim(bill.id, Boolean(options.force)))) return "waiting";
  return fetchBill(bill, options);
}

type Round = { stored: number; left: number; unreachable: boolean };

export async function fillBillTexts(options: Options & { batchMs?: number } = {}): Promise<Round> {
  await requirePerson();
  return fillRound(options);
}

/** The same round for the daily review, which signs in with the scan token instead of a person. */
export const fillTextsForReview = (options: Options & { batchMs?: number } = {}): Promise<Round> => fillRound(options);

/** One short round over the bills that are due, the ones with no text first. */
async function fillRound(options: Options & { batchMs?: number }): Promise<Round> {
  const due = await getPool().query<BillRow>(
    `select b.id, b.bill_number, b.bdr_number
     from bills b left join app_state s on s.key = 'bill_text_check:' || b.id
     where nullif(btrim(b.bill_number), '') is not null and ${DUE}
     order by exists (select 1 from bill_texts t where t.bill_id = b.id), b.text_posted desc nulls last, b.bill_number`,
  );
  const until = Date.now() + (options.batchMs ?? BATCH_MS);
  let stored = 0;
  let done = 0;
  for (const bill of due.rows) {
    if (done > 0 && Date.now() >= until) break;
    done += 1;
    if (!(await claim(bill.id, false))) continue;
    const status = await fetchBill(bill, options);
    if (status === "stored") stored += 1;
    // The site is down or blocked. Asking for the other bills now would only add to the trouble.
    if (status === "unreachable") return { stored, left: due.rows.length - done, unreachable: true };
  }
  return { stored, left: due.rows.length - done, unreachable: false };
}
