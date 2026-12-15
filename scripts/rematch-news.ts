import { getPool } from "@/lib/db";
import { matchBills, type BillRef } from "@/lib/news/match";
import { CONFIG } from "@/lib/news/sources";

function decode(value: string | null): string | null {
  if (!value) return value;
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

const db = getPool();
const bills = (await db.query<BillRef>("select id, bill_number, bdr_number, title from bills")).rows;
const items = (await db.query<{ id: string; title: string | null; excerpt: string | null; published_at: Date | null }>("select id, title, excerpt, published_at from news_items")).rows;
await db.query("delete from news_item_bills");
let links = 0;
for (const item of items) {
  const title = decode(item.title);
  const excerpt = decode(item.excerpt);
  if (title !== item.title || excerpt !== item.excerpt) {
    await db.query("update news_items set title = $2, excerpt = $3 where id = $1", [item.id, title, excerpt]);
  }
  const published = item.published_at ? new Date(item.published_at).toISOString() : null;
  const hits = matchBills(`${title || ""} ${excerpt || ""}`, bills, published, CONFIG.settings.billMatchSince);
  const strongest = hits.some((hit) => hit.match === "bill_number") ? "bill_number" : hits.some((hit) => hit.match === "bdr_number") ? "bdr_number" : hits[0]?.match ?? null;
  if (strongest) await db.query("update news_items set match_kind = $2 where id = $1", [item.id, strongest]);
  for (const hit of hits) {
    await db.query("insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, $3) on conflict do nothing", [item.id, hit.id, hit.match]);
    links += 1;
  }
}
const summary = await db.query("select match, count(*)::int as n from news_item_bills group by 1");
console.log(JSON.stringify({ items: items.length, links, summary: summary.rows }));
await db.end();
