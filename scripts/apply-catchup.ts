import { readFileSync } from "node:fs";
import { getPool } from "@/lib/db";
import { ingestBills, ingestSignals } from "@/lib/ingest";
import { ingestCommittees, ingestLegislators } from "@/lib/roster-ingest";
import { syncBillTexts } from "@/lib/bill-text/sync";

const dir = "data/catchup-2026-12-15-to-2026-12-21";

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(`${dir}/${name}`, "utf8"));
}

function failedCount(result: unknown): number {
  if (!result || typeof result !== "object") return 1;
  const row = result as { ok?: boolean; results?: Array<{ ok?: boolean }> };
  if (Array.isArray(row.results)) return row.results.filter((item) => item.ok === false).length;
  return row.ok === false ? 1 : 0;
}

const legislators = await ingestLegislators(readJson("catchup_2026-12-15_to_2026-12-21_legislators.json"));
const committees = await ingestCommittees(readJson("catchup_2026-12-15_to_2026-12-21_committees.json"));
const bills = await ingestBills(readJson("catchup_2026-12-15_to_2026-12-21_bills.json"));
const signals = await ingestSignals(readJson("catchup_2026-12-15_to_2026-12-21_signals.json"));

const feed = readJson("catchup_2026-12-15_to_2026-12-21_bill_text.json");
if (!Array.isArray(feed)) throw new Error("bill text catch-up must be a feed array");
const missing = await getPool().query<{ n: number }>(
  `select count(*)::int as n
   from bills b
   where b.bill_number = any($1::text[])
     and not exists (select 1 from bill_texts t where t.bill_id = b.id)`,
  [feed.map((entry) => (entry as { bill_raw?: string }).bill_raw).filter(Boolean)],
);
let text = { fetched: 0, unchanged: 0, failed: 0, skipped: false };
if ((missing.rows[0]?.n ?? 0) > 0 || process.env.CATCHUP_FORCE_TEXT === "1") {
  const report = await syncBillTexts({ scan: false, feed, pauseMs: 200 });
  text = { fetched: report.fetched, unchanged: report.unchanged, failed: report.failed.length, skipped: false };
} else {
  text.skipped = true;
}

const summary = {
  legislators,
  committees,
  billFailures: failedCount(bills),
  signalFailures: failedCount(signals),
  text,
};
console.log(JSON.stringify(summary));
await getPool().end();
if (failedCount(legislators) || failedCount(committees) || failedCount(bills) || failedCount(signals)) process.exit(1);
// Bill text that did not download is picked up by the bill text job, so it does not fail the seed.
