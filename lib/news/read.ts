import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { importanceScore, rankScore, type MatchKind } from "@/lib/news/rank";
import { isLegislativeCoverage, isNevadaIndependent } from "@/lib/news/relevance";
import { CONFIG } from "@/lib/news/sources";

export type FeedCard = {
  id: string;
  kind: "news" | "social";
  url: string;
  sourceName: string;
  domain: string | null;
  sourceType: string;
  author: string | null;
  publishedAt: string | null;
  title: string | null;
  excerpt: string | null;
  summary: string | null;
  sentiment: string | null;
  rank: number;
  match: string | null;
};

const SOCIAL_SENTIMENT: Record<string, string> = { positive: "support", negative: "oppose", neutral: "neutral", mixed: "mixed" };

function rankOf(row: { publishedAt: string | null; weight: number; match: MatchKind; engagement: { likes?: number; reposts?: number; replies?: number; quotes?: number } | null }): number {
  return rankScore({ publishedAt: row.publishedAt, sourceWeight: row.weight, match: row.match, engagement: row.engagement });
}

function byRank(a: FeedCard, b: FeedCard): number {
  return b.rank - a.rank || (b.publishedAt || "").localeCompare(a.publishedAt || "");
}

export async function newsFeed(options: { billId?: string; limit?: number } = {}): Promise<FeedCard[]> {
  await requirePerson();
  const db = getPool();
  const limit = options.limit ?? 60;
  const names = (await db.query<{ name: string }>("select name from legislators where name not ilike 'vacant%'")).rows.map((row) => row.name);
  const news = options.billId
    ? await db.query(
        `select n.id, n.url, n.source_name, n.source_domain, n.source_type, n.author, n.published_at, n.title, n.excerpt,
                n.ai_summary, n.sentiment, n.source_weight, n.engagement, l.match
         from news_items n
         join news_item_bills l on l.news_item_id = n.id and l.bill_id = $1
         order by n.published_at desc nulls last
         limit 400`,
        [options.billId],
      )
    : await db.query(
        `select n.id, n.url, n.source_name, n.source_domain, n.source_type, n.author, n.published_at, n.title, n.excerpt,
                n.ai_summary, n.sentiment, n.source_weight, n.engagement, n.match_kind as match
         from news_items n
         order by n.published_at desc nulls last
         limit 400`,
      );
  const posts = options.billId
    ? await db.query(
        `select p.id, p.url, p.author_handle, p.body, p.posted_at, p.ai_summary, p.sentiment, p.likes, p.reposts, p.replies, p.quotes
         from social_posts p join social_post_bills sp on sp.post_id = p.id and sp.bill_id = $1
         order by p.posted_at desc nulls last limit 100`,
        [options.billId],
      )
    : await db.query(
        `select id, url, author_handle, body, posted_at, ai_summary, sentiment, likes, reposts, replies, quotes
         from social_posts order by posted_at desc nulls last limit 100`,
      );
  const cards: FeedCard[] = [];
  for (const row of news.rows) {
    const publishedAt = row.published_at ? new Date(row.published_at).toISOString() : null;
    const match = (row.match || null) as MatchKind;
    cards.push({
      id: `news-${row.id}`,
      kind: "news",
      url: row.url,
      sourceName: row.source_name,
      domain: row.source_domain,
      sourceType: row.source_type,
      author: row.author,
      publishedAt,
      title: row.title,
      excerpt: row.excerpt,
      summary: row.ai_summary,
      sentiment: row.sentiment,
      match,
      rank: rankOf({ publishedAt, weight: Number(row.source_weight), match, engagement: row.engagement }),
    });
  }
  for (const row of posts.rows) {
    const publishedAt = row.posted_at ? new Date(row.posted_at).toISOString() : null;
    const engagement = { likes: row.likes, reposts: row.reposts, replies: row.replies, quotes: row.quotes };
    cards.push({
      id: `social-${row.id}`,
      kind: "social",
      url: row.url,
      sourceName: row.author_handle ? `@${row.author_handle}` : "X",
      domain: "x.com",
      sourceType: "social",
      author: row.author_handle,
      publishedAt,
      title: null,
      excerpt: row.body,
      summary: row.ai_summary,
      sentiment: SOCIAL_SENTIMENT[row.sentiment] || row.sentiment,
      match: options.billId ? "bill_number" : null,
      rank: rankOf({ publishedAt, weight: CONFIG.settings.ingestDefaultWeight, match: options.billId ? "bill_number" : null, engagement }),
    });
  }
  const kept = cards.filter((card) => {
    const linked = card.match === "bill_number" || card.match === "bdr_number";
    return isLegislativeCoverage(`${card.title || ""} ${card.excerpt || ""} ${card.summary || ""}`, { names, linked });
  });
  kept.sort(byRank);
  if (options.billId) return kept.slice(0, limit);
  const independent = kept.filter((card) => isNevadaIndependent(card.domain, card.sourceName));
  const others = kept.filter((card) => !isNevadaIndependent(card.domain, card.sourceName));
  const lead = independent.slice(0, 12);
  const rest = [...independent.slice(12), ...others].sort(byRank);
  return [...lead, ...rest].slice(0, limit);
}

export function importanceOf(weight: number, match: MatchKind): number {
  return importanceScore({ sourceWeight: weight, match, engagement: null });
}
