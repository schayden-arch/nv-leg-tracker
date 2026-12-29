import { requirePerson } from "@/lib/auth";
import { parseBillNumber } from "@/lib/bill-text/parse";
import { getPool } from "@/lib/db";
import { firstRead, withFirstRead, type ReadableBill } from "@/lib/first-read";
import { humanFieldsIn } from "@/lib/human";
import { forecastSubject, isPastBill, ISSUES } from "@/lib/nevada-policy";
import { npriPage, recommend, type Evaluation, type Lean } from "@/lib/recommend";

const LEANS = ["Support", "Oppose", "Watch", "Neutral"];
const SESSION = "84th2027";
const LIMIT = 1500;

type Row = Record<string, unknown>;
/** The app writes without dashes, so a review is cleaned the same way. */
const plain = (value: unknown, max: number) => words(value, max)?.replace(/\s*[\u2013\u2014]\s*|\s+-+\s+/g, ", ").replace(/(\w)-(?=\w)/g, "$1 ") ?? null;

type Outcome = { bill: string; ok: boolean; error?: string };

const words = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) || null : null);
const list = (value: unknown) => (Array.isArray(value) ? value.map((item) => words(item, 240)).filter((item): item is string => Boolean(item)).slice(0, 5) : []);
const pick = (value: unknown, from: string[]) => {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  return from.find((item) => item.toLowerCase() === text) ?? null;
};

async function store(raw: unknown): Promise<Outcome> {
  const item = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Row;
  const number = parseBillNumber(String(item.bill ?? ""))?.compact ?? null;
  const bdr = words(item.bdr, 40);
  const bill = number || bdr || "";
  if (!bill) return { bill, ok: false, error: "bill or bdr is required" };
  const mine = humanFieldsIn(item);
  if (mine.length) return { bill, ok: false, error: `human-only fields cannot be ingested: ${mine.join(", ")}` };
  const ai = item.ai_position == null ? null : pick(item.ai_position, LEANS);
  if (item.ai_position != null && !ai) return { bill, ok: false, error: `ai_position must be one of ${LEANS.join(", ")}` };
  let npri: string | null = null;
  let url: string | null = null;
  if (item.npri_position != null) {
    npri = pick(item.npri_position, ["Support", "Oppose", "Neutral"]);
    url = npriPage(item.npri_url);
    if (!npri) return { bill, ok: false, error: "npri_position must be Support, Oppose or Neutral" };
    if (!url) return { bill, ok: false, error: "npri_position needs npri_url, an https page on nevadapolicy.org" };
    // Bill numbers start over each session, so an old AB13 is a different bill.
    if (item.npri_session !== SESSION) return { bill, ok: false, error: `npri_position needs npri_session "${SESSION}"` };
  }
  const from = item.based_on === "text" ? "text" : item.based_on === "digest" ? "digest" : "title";
  const why = plain(item.why, 900);
  const pro = list(item.points_for).map((point) => plain(point, 240)!);
  const con = list(item.points_against).map((point) => plain(point, 240)!);
  const subject = words(item.subject, 60);
  const past = list(item.past);
  const confidence = pick(item.confidence, ["High", "Medium", "Low"]);
  // One standard for every bill, so a new one is held to what the first reads were.
  if (ai) {
    if (from === "title") return { bill, ok: false, error: "the app reads titles itself. Send ai_position with based_on digest once the bill has text" };
    if (!why || !confidence) return { bill, ok: false, error: "why and confidence are required with ai_position" };
    if (ai !== "Neutral" && !(pro.length && con.length)) return { bill, ok: false, error: "points_for and points_against each need one point" };
    if (!subject || (subject !== "none" && !ISSUES[subject])) return { bill, ok: false, error: "subject must be an id from GET /api/ingest/evaluations, or none" };
    const unknown = past.find((key) => !isPastBill(key));
    if (unknown) return { bill, ok: false, error: `past bill is not in the playbook: ${unknown}` };
  }
  const side = pick(item.record_points_to, ["Support", "Oppose"]);
  if (!ai && !npri) return { bill, ok: false, error: "ai_position or npri_position is required" };
  const found = await getPool().query<{ id: string }>(
    number
      ? "select id from bills where upper(regexp_replace(coalesce(bill_number, ''), '[^A-Za-z0-9]', '', 'g')) = $1 limit 1"
      : "select id from bills where lower(bdr_number) = lower($1) limit 1",
    [bill],
  );
  if (!found.rows[0]) return { bill, ok: false, error: "bill not found" };
  await getPool().query(
    `insert into bill_evaluations (bill_id, ai_position, confidence, based_on, why, points_for, points_against, npri_position, npri_url, npri_note, evaluated_at, subject, record_side, record_past, read_version)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, now(), $11, $12, $13::jsonb,
       coalesce($14, (select x.content_hash from bill_texts x where x.bill_id = $1 and x.kind <> 'amendment'
         order by case x.kind when 'enrolled' then 3 when 'reprint' then 2 else 1 end desc, x.version_n desc nulls last, x.fetched_at desc limit 1)))
     on conflict (bill_id) do update set
       ai_position = coalesce(excluded.ai_position, bill_evaluations.ai_position),
       confidence = case when excluded.ai_position is null then bill_evaluations.confidence else excluded.confidence end,
       based_on = case when excluded.ai_position is null then bill_evaluations.based_on else excluded.based_on end,
       why = case when excluded.ai_position is null then bill_evaluations.why else excluded.why end,
       points_for = case when excluded.ai_position is null then bill_evaluations.points_for else excluded.points_for end,
       points_against = case when excluded.ai_position is null then bill_evaluations.points_against else excluded.points_against end,
       subject = case when excluded.ai_position is null then bill_evaluations.subject else excluded.subject end,
       record_side = case when excluded.ai_position is null then bill_evaluations.record_side else excluded.record_side end,
       record_past = case when excluded.ai_position is null then bill_evaluations.record_past else excluded.record_past end,
       read_version = case when excluded.ai_position is null then bill_evaluations.read_version else excluded.read_version end,
       npri_position = coalesce(excluded.npri_position, bill_evaluations.npri_position),
       npri_url = coalesce(excluded.npri_url, bill_evaluations.npri_url),
       npri_note = case when excluded.npri_position is null then bill_evaluations.npri_note else excluded.npri_note end,
       evaluated_at = case when excluded.ai_position is null then bill_evaluations.evaluated_at else now() end`,
    [found.rows[0].id, ai, confidence, from, why, JSON.stringify(pro), JSON.stringify(con), npri, url, plain(item.npri_note, 400), subject === "none" ? null : subject, side, JSON.stringify(past), ai ? words(item.read_version, 80) : null],
  );
  return { bill, ok: true };
}

export async function ingestEvaluations(body: unknown): Promise<{ ok: boolean; saved: number; results: Outcome[]; error?: string }> {
  const items = Array.isArray(body) ? body : body && typeof body === "object" && Array.isArray((body as Row).evaluations) ? ((body as Row).evaluations as unknown[]) : [body];
  if (items.length > LIMIT) return { ok: false, saved: 0, results: [], error: `batch is larger than ${LIMIT}` };
  const results: Outcome[] = [];
  for (const item of items) results.push(await store(item));
  return { ok: results.every((row) => row.ok), saved: results.filter((row) => row.ok).length, results };
}

/** Saved reviews by bill id. All of them when no id is given. */
async function stored(billId: string | null): Promise<Map<string, Evaluation>> {
  try {
    const result = await getPool().query<Evaluation & { billId: string; subject: string | null; side: "Support" | "Oppose" | null; past: string[] }>(
      `select bill_id as "billId", ai_position as "aiPosition", confidence, based_on as "basedOn", why, points_for as "pointsFor", points_against as "pointsAgainst",
              npri_position as "npriPosition", npri_url as "npriUrl", npri_note as "npriNote",
              subject, record_side as side, record_past as past,
              to_char(evaluated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "evaluatedAt"
       from bill_evaluations where $1::uuid is null or bill_id = $1::uuid`,
      [billId],
    );
    return new Map(result.rows.map(({ billId: id, subject, side, past, ...row }) => [id, { ...row, forecast: forecastSubject(subject, side, past) }]));
  } catch (error) {
    if ((error as { code?: string }).code?.match(/^42(P01|703)$/)) return new Map(); // Not migrated yet.
    throw error;
  }
}

/** Every bill gets one. The daily review and Nevada Policy improve it, and neither has to run first. */
export async function getEvaluation(bill: ReadableBill & { id: string }): Promise<Evaluation> {
  await requirePerson();
  return withFirstRead(firstRead(bill), (await stored(bill.id)).get(bill.id) ?? null);
}

/** The recommended position for a whole list, worked out the same way as on each bill's page. */
export async function recommendedPositions(bills: Array<ReadableBill & { id: string }>): Promise<Map<string, Lean | null>> {
  await requirePerson();
  const saved = await stored(null);
  return new Map(bills.map((bill) => [bill.id, recommend(withFirstRead(firstRead(bill), saved.get(bill.id) ?? null))?.position ?? null]));
}
