import { getPool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COUNT_SQL = `
  select
    (select count(*)::int from bills) as bills,
    (select count(*)::int from legislators) as legislators,
    (select count(*)::int from committees) as committees,
    (select count(*)::int from signals) as signals
`;

export async function GET() {
  try {
    const result = await getPool().query(COUNT_SQL);
    return Response.json(
      { ok: true, db: "up", counts: result.rows[0] },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return Response.json(
      { ok: false, db: "down", error: publicDbError(error) },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
}

function publicDbError(error: unknown): string {
  const message = error instanceof Error ? error.message : "database unavailable";
  return message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]").slice(0, 180);
}
