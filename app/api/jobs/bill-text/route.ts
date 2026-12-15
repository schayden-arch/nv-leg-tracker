import { authorized } from "@/lib/ingest";
import { syncBillTexts, type SyncItem } from "@/lib/bill-text/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Body = { scan?: boolean; items: SyncItem[]; single: boolean; error?: string };

function readBody(value: unknown): Body {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { items: [], single: false, error: "body must be an object" };
  const record = value as Record<string, unknown>;
  const scan = typeof record.scan === "boolean" ? record.scan : undefined;
  const wrapped = Array.isArray(record.items);
  const raw: unknown[] = [];
  if (Array.isArray(record.items)) raw.push(...record.items);
  else if (typeof record.bill === "string" || typeof record.url === "string") raw.push(record);
  if (raw.length > 200) return { scan, items: [], single: !wrapped, error: "batch is larger than 200" };
  const items: SyncItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return { scan, items: [], single: !wrapped, error: "each item must be an object" };
    const row = item as Record<string, unknown>;
    items.push({
      bill: typeof row.bill === "string" ? row.bill : "",
      version_label: typeof row.version_label === "string" ? row.version_label : "",
      url: typeof row.url === "string" ? row.url : "",
    });
  }
  return { scan, items, single: !wrapped && items.length === 1 };
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const raw = await request.text();
  if (raw.length > 100_000) return Response.json({ ok: false, error: "body is too large" }, { status: 400 });
  let parsed: unknown = {};
  if (raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return Response.json({ ok: false, error: "invalid json" }, { status: 400 });
    }
  }
  const body = readBody(parsed);
  if (body.error) return Response.json({ ok: false, error: body.error }, { status: 400 });
  const scan = typeof body.scan === "boolean" ? body.scan : body.items.length === 0;
  try {
    const report = await syncBillTexts({ scan, items: body.items });
    if (body.single && report.results[0] && !report.results[0].ok) {
      return Response.json({ ok: false, error: report.results[0].error, result: report.results[0] }, { status: 400 });
    }
    return Response.json(report);
  } catch {
    return Response.json({ ok: false, error: "bill text check failed" }, { status: 500 });
  }
}
