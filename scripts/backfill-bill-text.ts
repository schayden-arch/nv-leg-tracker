import { readFileSync } from "node:fs";
import { getPool } from "../lib/db";
import { syncBillTexts } from "../lib/bill-text/sync";

const file = process.argv[2] || "data/bill-pdf-backfill-2026-12-15.json";
const feed = JSON.parse(readFileSync(file, "utf8")) as unknown[];
if (!Array.isArray(feed)) throw new Error("seed file must be a JSON array");

const started = Date.now();
const report = await syncBillTexts({
  scan: false,
  feed,
  pauseMs: 200,
  onProgress: ({ bill, done, total }) => {
    if (done === 1 || done === total || done % 25 === 0) console.log(`check ${done}/${total} ${bill}`);
  },
});
const size = await getPool().query<{ bills: number; versions: number; bytes: string; empty_text: number }>(
  `select count(distinct bill_id)::int as bills,
          count(*)::int as versions,
          coalesce(sum(byte_size), 0)::bigint as bytes,
          count(*) filter (where btrim(body) = '')::int as empty_text
   from bill_texts`,
);
const row = size.rows[0];
console.log(JSON.stringify({
  seconds: Math.round((Date.now() - started) / 1000),
  feed: feed.length,
  fetched: report.fetched,
  unchanged: report.unchanged,
  missing: report.missing,
  extractFailed: report.extractFailed,
  failed: report.failed.length,
  failures: report.failed.slice(0, 30),
  created: report.created,
  bills: row?.bills ?? 0,
  versions: row?.versions ?? 0,
  bytes: Number(row?.bytes ?? 0),
  emptyText: row?.empty_text ?? 0,
}));
await getPool().end();
