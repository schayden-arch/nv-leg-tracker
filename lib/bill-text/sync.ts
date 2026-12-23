import { getPool } from "@/lib/db";
import { ensureBill } from "@/lib/bill-text/bills";
import { extractPdf } from "@/lib/bill-text/extract";
import { feedVersionPlan, parseFeedEntry, type FeedEntry } from "@/lib/bill-text/feed";
import { contentHash, sameContent } from "@/lib/bill-text/hash";
import { fetchNelisPdf, httpDate } from "@/lib/bill-text/nelis";
import { allowedNelisPdf, parseBillNumber, parseVersion, plannedVersions, type ParsedVersion } from "@/lib/bill-text/parse";
import { reanchorBill } from "@/lib/bill-text/reanchor";
import { alignLabel, knownHashes, storeVersion, type BillRow } from "@/lib/bill-text/store";

export type SyncItem = { bill: string; version_label: string; url: string };

export type ItemResult = {
  ok: boolean;
  bill: string;
  version_label?: string;
  url?: string;
  action?: "stored" | "unchanged" | "missing";
  error?: string;
  extracted?: boolean;
};

export type SyncReport = {
  ok: true;
  scanned: number;
  fetched: number;
  unchanged: number;
  missing: number;
  extractFailed: number;
  failed: Array<{ bill: string; url: string; error: string }>;
  created: Array<{ bill: string; bdr: string; id: string }>;
  results: ItemResult[];
};

export type SyncOptions = {
  scan?: boolean;
  items?: SyncItem[];
  feed?: unknown[];
  pauseMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  maxReprints?: number;
  /** Text last changed before this is stored without a change log line or an alert. */
  quietBefore?: Date;
  onProgress?: (info: { bill: string; done: number; total: number }) => void;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function findBill(bill: string): Promise<BillRow | null> {
  const parsed = parseBillNumber(bill);
  if (!parsed) return null;
  const result = await getPool().query<BillRow>(
    `select id, bill_number, bdr_number
     from bills
     where upper(regexp_replace(coalesce(bill_number, ''), '[^A-Za-z0-9]', '', 'g')) = $1
     limit 1`,
    [parsed.compact],
  );
  return result.rows[0] ?? null;
}

async function pull(bill: BillRow, version: ParsedVersion, url: string, options: SyncOptions, postedDate?: string | null): Promise<ItemResult> {
  const sourceUrl = allowedNelisPdf(url);
  if (!sourceUrl) {
    return { ok: false, bill: bill.bill_number, version_label: version.label, url, error: "url must be an https PDF on leg.state.nv.us" };
  }
  const rows = await knownHashes(getPool(), bill.id, sourceUrl);
  const fetched = await fetchNelisPdf(sourceUrl, {
    etag: rows[0]?.etag ?? null,
    lastModified: rows[0]?.last_modified ?? null,
    fetchImpl: options.fetchImpl,
    sleep: options.sleep,
  });
  if (fetched.status === "missing") {
    return { ok: true, bill: bill.bill_number, version_label: version.label, url: sourceUrl, action: "missing" };
  }
  if (fetched.status === "not-modified") {
    await alignLabel(getPool(), bill.id, sourceUrl, version.label, version.kind, version.versionN, httpDate(postedDate || null));
    return { ok: true, bill: bill.bill_number, version_label: version.label, url: sourceUrl, action: "unchanged" };
  }
  if (fetched.status === "error") {
    return { ok: false, bill: bill.bill_number, version_label: version.label, url: sourceUrl, error: fetched.message };
  }
  const hash = contentHash(fetched.bytes);
  const hashes = rows.map((row) => row.content_hash);
  let text = "";
  let pageCount: number | null = null;
  let lines: import("@/lib/bill-text/text").BillLine[] = [];
  let extracted = true;
  if (!sameContent(hashes, hash)) {
    try {
      const parsed = await extractPdf(fetched.bytes);
      text = parsed.text;
      pageCount = parsed.pageCount;
      lines = parsed.lines;
    } catch {
      extracted = false;
    }
  }
  const action = await storeVersion({
    bill,
    label: version.label,
    kind: version.kind,
    versionN: version.versionN,
    sourceUrl,
    bytes: fetched.bytes,
    etag: fetched.etag,
    lastModified: fetched.lastModified,
    sourceModified: httpDate(postedDate || null) || httpDate(fetched.lastModified),
    text,
    pageCount,
    lines,
    quietBefore: options.quietBefore,
  });
  if (action === "stored" && lines.length) {
    const stored = await getPool().query<{ id: string }>(
      "select id from bill_texts where bill_id = $1 and content_hash = $2",
      [bill.id, contentHash(fetched.bytes)],
    );
    if (stored.rows[0]) await reanchorBill(bill.id, bill.bill_number, stored.rows[0].id, lines);
  }
  return { ok: true, bill: bill.bill_number, version_label: version.label, url: sourceUrl, action, extracted: action === "stored" ? extracted : undefined };
}

function tally(report: SyncReport, result: ItemResult) {
  if (!result.ok) {
    report.failed.push({ bill: result.bill, url: result.url || "", error: result.error || "failed" });
    return;
  }
  if (result.action === "stored") report.fetched += 1;
  if (result.action === "unchanged") report.unchanged += 1;
  if (result.action === "missing") report.missing += 1;
  if (result.extracted === false) report.extractFailed += 1;
}

async function applyFeed(entry: FeedEntry, options: SyncOptions, report: SyncReport, sleep: (ms: number) => Promise<void>, pause: number) {
  const ensured = await ensureBill(getPool(), entry);
  if ("error" in ensured) {
    const result = { ok: false, bill: entry.billRaw, error: ensured.error };
    report.results.push(result);
    tally(report, result);
    return;
  }
  if (ensured.created) report.created.push({ bill: ensured.bill.bill_number, bdr: ensured.bill.bdr_number, id: ensured.bill.id });
  const plan = feedVersionPlan(entry);
  if (!plan.length) {
    const result = { ok: false, bill: ensured.bill.bill_number, error: "feed entry has no pdf_url" };
    report.results.push(result);
    tally(report, result);
    return;
  }
  for (const version of plan) {
    if (version.skip) {
      const result = { ok: true, bill: ensured.bill.bill_number, version_label: version.version, url: version.url, action: "missing" as const, error: version.skip };
      report.results.push(result);
      tally(report, result);
      continue;
    }
    const parsed = parseVersion(version.version) || parseVersion(version.url);
    if (!parsed) {
      const result = { ok: false, bill: ensured.bill.bill_number, version_label: version.version, url: version.url, error: "version label was not recognized" };
      report.results.push(result);
      tally(report, result);
      continue;
    }
    const result = await pull(ensured.bill, parsed, version.url, options, version.postedDate);
    report.results.push(result);
    tally(report, result);
    if (pause > 0) await sleep(pause);
  }
}

/** Asks for every version a bill can have: as introduced, each reprint until one is missing, and enrolled. */
export async function pullBillVersions(bill: BillRow, options: SyncOptions = {}): Promise<ItemResult[]> {
  const pause = options.pauseMs ?? 250;
  const sleep = options.sleep ?? defaultSleep;
  const results: ItemResult[] = [];
  let reprintMissed = false;
  for (const version of plannedVersions(bill.bill_number, options.maxReprints ?? 6)) {
    if (version.kind === "reprint" && reprintMissed) continue;
    const result = await pull(bill, version, version.url, options);
    results.push(result);
    if (pause > 0) await sleep(pause);
    if (version.kind === "introduced" && (result.action === "missing" || !result.ok)) break;
    if (version.kind === "reprint" && result.action === "missing") reprintMissed = true;
  }
  return results;
}

export async function syncBillTexts(options: SyncOptions = {}): Promise<SyncReport> {
  const report: SyncReport = { ok: true, scanned: 0, fetched: 0, unchanged: 0, missing: 0, extractFailed: 0, failed: [], created: [], results: [] };
  const pause = options.pauseMs ?? 250;
  const sleep = options.sleep ?? defaultSleep;
  let feedDone = 0;
  for (const raw of options.feed ?? []) {
    feedDone += 1;
    const parsed = parseFeedEntry(raw);
    if ("error" in parsed) {
      const result = { ok: false, bill: "", error: parsed.error };
      report.results.push(result);
      tally(report, result);
      continue;
    }
    options.onProgress?.({ bill: parsed.entry.billRaw, done: feedDone, total: options.feed?.length ?? feedDone });
    await applyFeed(parsed.entry, options, report, sleep, pause);
  }
  for (const item of options.items ?? []) {
    const version = parseVersion(item.version_label) || parseVersion(item.url);
    if (!item.bill.trim() || !version) {
      const result = { ok: false, bill: item.bill, version_label: item.version_label, url: item.url, error: "bill and a version label such as Reprint 1 are required" };
      report.results.push(result);
      tally(report, result);
      continue;
    }
    if (!allowedNelisPdf(item.url)) {
      const result = { ok: false, bill: item.bill, version_label: version.label, url: item.url, error: "url must be an https PDF on leg.state.nv.us" };
      report.results.push(result);
      tally(report, result);
      continue;
    }
    const bill = await findBill(item.bill);
    if (!bill) {
      const result = { ok: false, bill: item.bill, version_label: version.label, url: item.url, error: "bill not found" };
      report.results.push(result);
      tally(report, result);
      continue;
    }
    const result = await pull(bill, version, item.url, options);
    report.results.push(result);
    tally(report, result);
    if (pause > 0) await sleep(pause);
  }
  if (!options.scan) return report;
  const bills = await getPool().query<BillRow>(
    `select id, bill_number, bdr_number
     from bills
     where bill_number is not null and btrim(bill_number) <> ''
     order by bill_number`,
  );
  let done = 0;
  for (const bill of bills.rows) {
    done += 1;
    report.scanned += 1;
    options.onProgress?.({ bill: bill.bill_number, done, total: bills.rows.length });
    for (const result of await pullBillVersions(bill, options)) tally(report, result);
  }
  return report;
}
