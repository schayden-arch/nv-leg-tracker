import { requirePerson } from "@/lib/auth";
import { parseBillNumber } from "@/lib/bill-text/parse";
import { getPool } from "@/lib/db";
import { firstRead, withFirstRead, type ReadableBill } from "@/lib/first-read";
import { humanFieldsIn } from "@/lib/human";
import { npriPage, recommend, type Evaluation, type Lean } from "@/lib/recommend";

const LEANS = ["Support", "Oppose", "Watch", "Neutral"];
const SESSION = "84th2027";
const LIMIT = 1500;

type Row = Record<string, unknown>;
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
  if (!ai && !npri) return { bill, ok: false, error: "ai_position or npri_position is required" };
  const found = await getPool().query<{ id: string }>(
    number
      ? "select id from bills where upper(regexp_replace(coalesce(bill_number, ''), '[^A-Za-z0-9]', '', 'g')) = $1 limit 1"
      : "select id from bills where lower(bdr_number) = lower($1) limit 1",
    [bill],
  );
  if (!found.rows[0]) return { bill, ok: false, error: "bill not found" };
  await getPool().query(
    `insert into bill_evaluations (bill_id, ai_position, confidence, based_on, why, points_for, points_against, npri_position, npri_url, npri_note, evaluated_at)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, now())
     on conflict (bill_id) do update set
       ai_position = coalesce(excluded.ai_position, bill_evaluations.ai_position),
       confidence = case when excluded.ai_position is null then bill_evaluations.confidence else excluded.confidence end,
       based_on = case when excluded.ai_position is null then bill_evaluations.based_on else excluded.based_on end,
       why = case when excluded.ai_position is null then bill_evaluations.why else excluded.why end,
       points_for = case when excluded.ai_position is null then bill_evaluations.points_for else excluded.points_for end,
       points_against = case when excluded.ai_position is null then bill_evaluations.points_against else excluded.points_against end,
       npri_position = coalesce(excluded.npri_position, bill_evaluations.npri_position),
       npri_url = coalesce(excluded.npri_url, bill_evaluations.npri_url),
       npri_note = case when excluded.npri_position is null then bill_evaluations.npri_note else excluded.npri_note end,
       evaluated_at = now()`,
    [found.rows[0].id, ai, pick(item.confidence, ["High", "Medium", "Low"]), item.based_on === "text" ? "text" : "title", words(item.why, 900), JSON.stringify(list(item.points_for)), JSON.stringify(list(item.points_against)), npri, url, words(item.npri_note, 400)],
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
    const result = await getPool().query<Evaluation & { billId: string }>(
      `select bill_id as "billId", ai_position as "aiPosition", confidence, based_on as "basedOn", why, points_for as "pointsFor", points_against as "pointsAgainst",
              npri_position as "npriPosition", npri_url as "npriUrl", npri_note as "npriNote",
              to_char(evaluated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "evaluatedAt"
       from bill_evaluations where $1::uuid is null or bill_id = $1::uuid`,
      [billId],
    );
    return new Map(result.rows.map(({ billId: id, ...row }) => [id, row]));
  } catch (error) {
    if ((error as { code?: string }).code === "42P01") return new Map(); // Not migrated yet.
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
