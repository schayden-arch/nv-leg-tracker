import { getPool } from "@/lib/db";
import { jobDelayMinutes, oldestCursor, pickBillBatch, type BillSearchMeta } from "@/lib/news/coverage";
import { dedupeKey } from "@/lib/news/dedupe";
import { compileMatcher, type BillRef } from "@/lib/news/match";
import { mapLimited } from "@/lib/news/pool";
import { isLegislativeCoverage, isNevadaPoliticsFeed } from "@/lib/news/relevance";
import { parseFeed } from "@/lib/news/rss";
import { CONFIG, enabledSources, expandUrl, hostOf, itemWeight, noAiDomain, queryTerms, type NewsSource } from "@/lib/news/sources";

export type FetchReport = {
  feeds: Array<{ id: string; name: string; query: string; http: number | null; items: number; linked: number; error: string | null }>;
  stoppedEarly: boolean;
};

type Cursor = { etag: string | null; last_modified: string | null; next_due_at: string | null };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function bills(): Promise<BillRef[]> {
  const result = await getPool().query<BillRef>("select id, bill_number, bdr_number, title from bills");
  return result.rows;
}

async function legislatorNames(): Promise<string[]> {
  const result = await getPool().query<{ name: string }>("select name from legislators where name not ilike 'vacant%'");
  return result.rows.map((row) => row.name);
}

async function cursor(sourceId: string, query: string): Promise<Cursor> {
  const result = await getPool().query<Cursor>(
    "select etag, last_modified, next_due_at::text from feed_cursors where source_id = $1 and query = $2",
    [sourceId, query],
  );
  return result.rows[0] || { etag: null, last_modified: null, next_due_at: null };
}

async function saveCursor(sourceId: string, query: string, patch: { etag?: string | null; lastModified?: string | null; http: number | null; items: number; error: string | null; delayMinutes: number }) {
  const due = new Date(Date.now() + patch.delayMinutes * 60000).toISOString();
  await getPool().query(
    `insert into feed_cursors (source_id, query, etag, last_modified, fetched_at, next_due_at, http_status, item_count, error)
     values ($1, $2, $3, $4, now(), $5, $6, $7, $8)
     on conflict (source_id, query) do update set
       etag = excluded.etag, last_modified = excluded.last_modified, fetched_at = now(),
       next_due_at = excluded.next_due_at, http_status = excluded.http_status,
       item_count = excluded.item_count, error = excluded.error`,
    [sourceId, query, patch.etag ?? null, patch.lastModified ?? null, due, patch.http, patch.items, patch.error],
  );
}

async function due(source: NewsSource, query: string): Promise<boolean> {
  const row = await cursor(source.id, query);
  if (!row.next_due_at) return true;
  return new Date(row.next_due_at).getTime() <= Date.now();
}

const lastHit = new Map<string, number>();
const hostChain = new Map<string, Promise<void>>();

function polite(url: string, delayMs: number): Promise<void> {
  const host = hostOf(url) || url;
  const prev = hostChain.get(host) ?? Promise.resolve();
  const run = prev.then(async () => {
    const wait = delayMs - (Date.now() - (lastHit.get(host) || 0));
    if (wait > 0) await sleep(wait);
    lastHit.set(host, Date.now());
  });
  hostChain.set(host, run.then(() => undefined, () => undefined));
  return run;
}

async function pull(url: string, source: NewsSource, query: string, fetchImpl: typeof fetch, timeoutMs: number) {
  const saved = await cursor(source.id, query);
  const headers: Record<string, string> = {
    "user-agent": CONFIG.settings.userAgent,
    accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
  };
  if (saved.etag) headers["if-none-match"] = saved.etag;
  if (saved.last_modified) headers["if-modified-since"] = saved.last_modified;
  await polite(url, CONFIG.settings.hostDelayMs);
  const response = await fetchImpl(url, { headers, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
  return { response, saved };
}

function canonicalLink(item: ReturnType<typeof parseFeed>[number], source: NewsSource): string | null {
  if (item.publisherUrl && !/news\.google\.com/i.test(item.publisherUrl)) return item.publisherUrl;
  if (!source.aggregator && item.url && !/news\.google\.com/i.test(item.url)) return item.url;
  return null;
}

export async function storeItem(source: NewsSource, item: ReturnType<typeof parseFeed>[number], links: Array<{ id: string; match: "bill_number" | "bdr_number" | "keyword" }>) {
  const domain = hostOf(item.publisherUrl) || (source.aggregator ? null : hostOf(item.url)) || source.domain;
  const canonical = canonicalLink(item, source);
  const key = dedupeKey(item.title, domain, item.publishedAt);
  const weight = itemWeight(source, domain);
  const blocked = source.noAi || noAiDomain(domain);
  const strongest = links.some((link) => link.match === "bill_number") ? "bill_number" : links.some((link) => link.match === "bdr_number") ? "bdr_number" : links[0]?.match ?? null;
  const found = await getPool().query<{ id: string; url: string }>(
    `select id, url from news_items
     where url = $1
        or ($2::text is not null and canonical_url = $2)
        or ($3::text is not null and dedupe_key = $3)
     order by (url = $1) desc
     limit 1`,
    [item.url, canonical, key],
  );
  let id: string;
  if (found.rows[0]) {
    id = found.rows[0].id;
    const keepUrl = /news\.google\.com/i.test(found.rows[0].url) && canonical ? canonical : found.rows[0].url;
    await getPool().query(
      `update news_items set
         url = $2, canonical_url = coalesce($3, canonical_url), source_name = $4,
         source_domain = coalesce($5, source_domain), title = coalesce($6, title),
         excerpt = coalesce($7, excerpt), author = coalesce($8, author),
         published_at = coalesce($9, published_at), source_weight = $10, no_ai = $11,
         ai_summary = case when $11 then null else ai_summary end,
         match_kind = coalesce($12, match_kind), dedupe_key = coalesce($13, dedupe_key),
         relevant = true, fetched_at = now()
       where id = $1`,
      [id, keepUrl, canonical, item.publisherName || source.name, domain, item.title, item.excerpt, item.author, item.publishedAt, weight, blocked, strongest, key],
    );
  } else {
    const result = await getPool().query(
      `insert into news_items (
         url, canonical_url, source_id, source_name, source_domain, source_type, author, published_at, title, excerpt,
         ai_summary, no_ai, source_weight, match_kind, dedupe_key, relevant
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,null,$11,$12,$13,$14,true)
       on conflict (url) do update set
         canonical_url = coalesce(excluded.canonical_url, news_items.canonical_url),
         source_name = excluded.source_name,
         source_domain = coalesce(excluded.source_domain, news_items.source_domain),
         title = coalesce(excluded.title, news_items.title),
         excerpt = coalesce(excluded.excerpt, news_items.excerpt),
         author = coalesce(excluded.author, news_items.author),
         published_at = coalesce(excluded.published_at, news_items.published_at),
         source_weight = excluded.source_weight,
         no_ai = excluded.no_ai,
         ai_summary = case when excluded.no_ai then null else news_items.ai_summary end,
         match_kind = coalesce(excluded.match_kind, news_items.match_kind),
         dedupe_key = coalesce(excluded.dedupe_key, news_items.dedupe_key),
         relevant = true,
         fetched_at = now()
       returning id`,
      [item.url, canonical, source.id, item.publisherName || source.name, domain, source.itemType, item.author, item.publishedAt, item.title, item.excerpt, blocked, weight, strongest, key],
    );
    id = result.rows[0].id as string;
  }
  for (const link of links) {
    await getPool().query(
      `insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, $3)
       on conflict (news_item_id, bill_id) do update set match = case
         when news_item_bills.match = 'bill_number' or excluded.match = 'bill_number' then 'bill_number'
         when news_item_bills.match = 'pinned' and excluded.match <> 'bill_number' then 'pinned'
         when news_item_bills.match = 'bdr_number' or excluded.match = 'bdr_number' then 'bdr_number'
         else excluded.match end`,
      [id, link.id, link.match],
    );
  }
  return links.length;
}

async function searchMeta(catalog: BillRef[]): Promise<Map<string, BillSearchMeta>> {
  const [watched, cursors] = await Promise.all([
    getPool().query<{ id: string }>(
      `select b.id from bills b
       where exists (select 1 from bill_stances s where s.bill_id = b.id and s.priority is not null)
          or exists (select 1 from watchlist_bills w where w.bill_id = b.id)`,
    ),
    getPool().query<{ query: string; fetched_at: string | null }>(
      `select query, to_char(min(fetched_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as fetched_at
       from feed_cursors group by query`,
    ),
  ]);
  const watchedIds = new Set(watched.rows.map((row) => row.id));
  const byQuery = new Map(cursors.rows.map((row) => [row.query, row.fetched_at]));
  const meta = new Map<string, BillSearchMeta>();
  for (const bill of catalog) meta.set(bill.id, { watched: watchedIds.has(bill.id), fetchedAt: oldestCursor(bill, byQuery) });
  return meta;
}

export async function runNewsFetch(options: { budgetMs?: number; fetchImpl?: typeof fetch; includePerBill?: boolean; perBillBatch?: number; concurrency?: number } = {}): Promise<FetchReport> {
  const started = Date.now();
  const budget = options.budgetMs ?? CONFIG.settings.timeBudgetSeconds * 1000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const [catalog, names] = await Promise.all([bills(), legislatorNames()]);
  const matcher = compileMatcher(catalog, CONFIG.settings.billMatchSince);
  const jobs: Array<{ source: NewsSource; query: string; url: string; focus: string | null }> = [];
  for (const source of enabledSources("global")) jobs.push({ source, query: "", url: source.url, focus: null });
  if (options.includePerBill !== false) {
    const batch = options.perBillBatch ?? CONFIG.settings.perBillBatch;
    const chosen = pickBillBatch(catalog, await searchMeta(catalog), batch, new Date(), CONFIG.settings.numberedRefreshHours, CONFIG.settings.bdrRefreshHours);
    for (const source of enabledSources("per_bill")) {
      for (const bill of chosen) {
        for (const term of queryTerms(bill)) {
          jobs.push({ source, query: term, url: expandUrl(source.url, term), focus: bill.id });
        }
      }
    }
  }
  const report: FetchReport = { feeds: [], stoppedEarly: false };
  let stopped = false;
  await mapLimited(jobs, options.concurrency ?? CONFIG.settings.concurrency, async (job) => {
    if (stopped || Date.now() - started > budget) {
      stopped = true;
      report.stoppedEarly = true;
      return;
    }
    const delayMinutes = jobDelayMinutes(job.query, job.focus != null, job.source.minIntervalMinutes, CONFIG.settings);
    if (!(await due(job.source, job.query))) return;
    const entry = { id: job.source.id, name: job.source.name, query: job.query, http: null as number | null, items: 0, linked: 0, error: null as string | null };
    try {
      const { response } = await pull(job.url, job.source, job.query, fetchImpl, CONFIG.settings.requestTimeoutMs);
      entry.http = response.status;
      if (response.status === 304) {
        await saveCursor(job.source.id, job.query, { http: 304, items: 0, error: null, delayMinutes, etag: response.headers.get("etag"), lastModified: response.headers.get("last-modified") });
        report.feeds.push(entry);
        return;
      }
      if (response.status === 429) {
        entry.error = "429, backing off";
        await saveCursor(job.source.id, job.query, { http: 429, items: 0, error: entry.error, delayMinutes: Math.max(60, job.source.minIntervalMinutes * 2, delayMinutes) });
        report.feeds.push(entry);
        return;
      }
      if (!response.ok) {
        entry.error = `HTTP ${response.status}`;
        await saveCursor(job.source.id, job.query, { http: response.status, items: 0, error: entry.error, delayMinutes });
        report.feeds.push(entry);
        return;
      }
      const xml = await response.text();
      const items = parseFeed(xml, CONFIG.settings.excerptChars).slice(0, CONFIG.settings.maxItemsPerFeed);
      entry.items = items.length;
      for (const item of items) {
        const haystack = `${item.title || ""} ${item.excerpt || ""}`;
        let links = matcher(haystack, item.publishedAt);
        if (job.focus) links = links.filter((link) => link.id === job.focus);
        if (job.source.scope === "per_bill" && links.length === 0) continue;
        const anchored = links.some((link) => link.match === "bill_number" || link.match === "bdr_number");
        if (!isLegislativeCoverage(haystack, { names, linked: anchored, nevadaFeed: isNevadaPoliticsFeed(job.source.domain, job.source.name) })) continue;
        entry.linked += await storeItem(job.source, item, links);
      }
      await saveCursor(job.source.id, job.query, {
        http: response.status,
        items: items.length,
        error: null,
        delayMinutes,
        etag: response.headers.get("etag"),
        lastModified: response.headers.get("last-modified"),
      });
    } catch (error) {
      entry.error = error instanceof Error ? error.message : "fetch failed";
      await saveCursor(job.source.id, job.query, { http: entry.http, items: 0, error: entry.error, delayMinutes });
    }
    report.feeds.push(entry);
  });
  return report;
}
