import { parseBillNumber } from "@/lib/bill-text/parse";

export type FeedVersion = {
  version: string;
  pdfUrl: string;
  postedDate: string | null;
  httpStatus: number | null;
  pdfOk: boolean | null;
};

export type FeedEntry = {
  bill: string;
  billRaw: string;
  bdr: string;
  billKey: string;
  nelisUrl: string;
  pdfUrl: string;
  version: string;
  versions: FeedVersion[];
  textPosted: boolean;
  checkedAt: string;
  airtableRecordId: string;
  onPrefiledList: boolean;
  notes: string[];
};

export type FeedVersionPlan = {
  version: string;
  url: string;
  postedDate: string | null;
  skip: string | null;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function versionRow(value: unknown): FeedVersion | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const version = text(row.version);
  const pdfUrl = text(row.pdf_url);
  if (!version && !pdfUrl) return null;
  return {
    version,
    pdfUrl,
    postedDate: row.posted_date == null ? null : text(row.posted_date) || null,
    httpStatus: typeof row.http_status === "number" ? row.http_status : null,
    pdfOk: typeof row.pdf_ok === "boolean" ? row.pdf_ok : null,
  };
}

export function parseFeedEntry(value: unknown): { entry: FeedEntry } | { error: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { error: "each entry must be an object" };
  const row = value as Record<string, unknown>;
  const bill = text(row.bill);
  const billRaw = text(row.bill_raw) || bill.replace(/\s+/g, "");
  if (!billRaw) return { error: "bill_raw is required" };
  if (!parseBillNumber(billRaw)) return { error: `bill_raw ${billRaw} is not a bill number` };
  const versions = Array.isArray(row.versions) ? row.versions.map(versionRow).filter((item): item is FeedVersion => item != null) : [];
  return {
    entry: {
      bill: bill || billRaw,
      billRaw,
      bdr: text(row.bdr),
      billKey: text(row.bill_key),
      nelisUrl: text(row.nelis_url),
      pdfUrl: text(row.pdf_url),
      version: text(row.version),
      versions,
      textPosted: row.text_posted === true,
      checkedAt: text(row.checked_at),
      airtableRecordId: text(row.airtable_record_id),
      onPrefiledList: row.on_prefiled_list === true,
      notes: Array.isArray(row.notes) ? row.notes.filter((note): note is string => typeof note === "string") : [],
    },
  };
}

export function feedVersionPlan(entry: FeedEntry): FeedVersionPlan[] {
  const rows: FeedVersionPlan[] = [];
  const seen = new Set<string>();
  const add = (version: string, url: string, postedDate: string | null, httpStatus: number | null, pdfOk: boolean | null) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    let skip: string | null = null;
    if (pdfOk === false) skip = "feed marked the PDF as not available";
    else if (httpStatus != null && httpStatus !== 200) skip = `feed reported HTTP ${httpStatus}`;
    rows.push({ version: version || entry.version, url, postedDate, skip });
  };
  for (const version of entry.versions) add(version.version, version.pdfUrl, version.postedDate, version.httpStatus, version.pdfOk);
  if (!rows.length && entry.pdfUrl) add(entry.version, entry.pdfUrl, null, null, null);
  return rows;
}
