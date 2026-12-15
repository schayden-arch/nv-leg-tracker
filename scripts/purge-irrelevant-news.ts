import { getPool } from "@/lib/db";
import { isLegislativeCoverage } from "@/lib/news/relevance";

const db = getPool();
const names = (await db.query<{ name: string }>("select name from legislators where name not ilike 'vacant%'")).rows.map((row) => row.name);
const rows = await db.query<{ id: string; title: string | null; excerpt: string | null; ai_summary: string | null; linked: boolean }>(
  `select n.id::text, n.title, n.excerpt, n.ai_summary,
          exists (
            select 1 from news_item_bills l
            where l.news_item_id = n.id and l.match in ('bill_number', 'bdr_number')
          ) as linked
   from news_items n`,
);
const drop = rows.rows.filter((row) => !isLegislativeCoverage(`${row.title || ""} ${row.excerpt || ""} ${row.ai_summary || ""}`, { names, linked: row.linked })).map((row) => row.id);
if (drop.length) await db.query("delete from news_items where id = any($1::uuid[])", [drop]);
const left = await db.query("select count(*)::int as n from news_items");
console.log(JSON.stringify({ checked: rows.rows.length, removed: drop.length, kept: left.rows[0].n }));
await db.end();
