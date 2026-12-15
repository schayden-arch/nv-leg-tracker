import { isLegislativeCoverage, isNevadaPoliticsFeed } from "@/lib/news/relevance";

export const NEWS_PURGE_FLAG = "news_relevance_purge";

type Querier = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount: number | null }>;
};

type NewsRow = {
  id: string;
  title: string | null;
  excerpt: string | null;
  ai_summary: string | null;
  source_domain: string | null;
  source_name: string | null;
  linked: boolean;
};

export type PurgeReport = { checked: number; removed: number; kept: number; skipped: boolean };

export async function purgeIrrelevantNews(db: Querier, names: string[]): Promise<PurgeReport> {
  const flag = await db.query("select 1 from app_flags where key = $1", [NEWS_PURGE_FLAG]);
  const keptNow = async () => Number((await db.query("select count(*)::int as n from news_items")).rows[0]?.n ?? 0);
  if ((flag.rowCount ?? 0) > 0) return { checked: 0, removed: 0, kept: await keptNow(), skipped: true };
  const rows = await db.query(
    `select n.id::text as id, n.title, n.excerpt, n.ai_summary, n.source_domain, n.source_name,
            exists (
              select 1 from news_item_bills l
              where l.news_item_id = n.id and l.match in ('bill_number', 'bdr_number', 'pinned')
            ) as linked
     from news_items n`,
  );
  const drop = (rows.rows as NewsRow[])
    .filter((row) => !isLegislativeCoverage(`${row.title || ""} ${row.excerpt || ""} ${row.ai_summary || ""}`, {
      names,
      linked: row.linked,
      nevadaFeed: isNevadaPoliticsFeed(row.source_domain, row.source_name),
    }))
    .map((row) => row.id);
  if (drop.length) await db.query("delete from news_items where id = any($1::uuid[])", [drop]);
  await db.query("insert into app_flags (key) values ($1) on conflict (key) do nothing", [NEWS_PURGE_FLAG]);
  return { checked: rows.rows.length, removed: drop.length, kept: await keptNow(), skipped: false };
}
