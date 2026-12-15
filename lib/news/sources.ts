import raw from "@/config/sources.json";

export const FEED_TYPES = ["news", "search", "public_radio", "tv", "advocacy", "press_release", "op_ed"] as const;
export type FeedType = (typeof FEED_TYPES)[number];
export const ITEM_TYPES = ["news", "press_release", "op_ed", "social"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export type SourceScope = "global" | "per_bill";

export const MAX_WEIGHT = 10;

export type NewsSource = {
  id: string;
  name: string;
  url: string;
  type: FeedType;
  weight: number;
  enabled: boolean;
  scope: SourceScope;
  domain: string | null;
  aggregator: boolean;
  itemType: ItemType;
  minIntervalMinutes: number;
  noAi: boolean;
  note?: string;
};

export type RankingSettings = {
  recencyHalfLifeHours: number;
  weights: { recency: number; source: number; match: number; engagement: number };
  match: { billNumber: number; bdrNumber: number; keyword: number };
};

export type NewsSettings = {
  pollMinutes: number;
  billMatchSince: string;
  perBillBatch: number;
  numberedRefreshHours: number;
  bdrRefreshHours: number;
  timeBudgetSeconds: number;
  hostDelayMs: number;
  concurrency: number;
  maxItemsPerFeed: number;
  requestTimeoutMs: number;
  excerptChars: number;
  unknownPublisherWeight: number;
  ingestDefaultWeight: number;
  userAgent: string;
  ranking: RankingSettings;
};

export type SourceConfig = { settings: NewsSettings; sources: NewsSource[] };

export function slug(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url.replace("{query}", "q")).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function publisherDomain(url: string): string | null {
  const host = hostOf(url);
  if (host !== "news.google.com") return host;
  const q = url.match(/[?&]q=([^&]*)/)?.[1] || "";
  const site = decodeURIComponent(q.replace(/\+/g, " ")).match(/site:([a-z0-9.-]+)/i)?.[1];
  return site ? site.toLowerCase().replace(/^www\./, "") : null;
}

function defaultItemType(type: FeedType): ItemType {
  if (type === "advocacy" || type === "press_release") return "press_release";
  if (type === "op_ed") return "op_ed";
  return "news";
}

export function validateConfig(input: unknown): SourceConfig {
  const errors: string[] = [];
  const config = input as { settings?: NewsSettings; sources?: unknown[] };
  if (!config || typeof config !== "object") throw new Error("sources config must be an object");
  if (!Array.isArray(config.sources)) throw new Error("sources config needs a sources array");
  const settings = config.settings;
  if (!settings) errors.push("settings is required");
  const seen = new Set<string>();
  const sources: NewsSource[] = config.sources.map((item, index) => {
    const source = item as Record<string, unknown>;
    const where = `sources[${index}]`;
    const name = typeof source.name === "string" ? source.name.trim() : "";
    const url = typeof source.url === "string" ? source.url.trim() : "";
    if (!name) errors.push(`${where}.name is required`);
    if (!url) errors.push(`${where}.url is required`);
    else if (!/^https:\/\//.test(url)) errors.push(`${where}.url must be https`);
    if (!FEED_TYPES.includes(source.type as FeedType)) errors.push(`${where}.type must be one of ${FEED_TYPES.join(", ")}`);
    if (typeof source.weight !== "number" || source.weight < 0 || source.weight > MAX_WEIGHT) errors.push(`${where}.weight must be between 0 and ${MAX_WEIGHT}`);
    if (typeof source.enabled !== "boolean") errors.push(`${where}.enabled must be true or false`);
    if (source.itemType != null && !ITEM_TYPES.includes(source.itemType as ItemType)) errors.push(`${where}.itemType must be one of ${ITEM_TYPES.join(", ")}`);
    const id = typeof source.id === "string" && source.id ? source.id : slug(name);
    if (seen.has(id)) errors.push(`${where} duplicates the name or id "${id}"`);
    seen.add(id);
    const scope: SourceScope = url.includes("{query}") ? "per_bill" : "global";
    if (source.type === "search" && scope === "global" && hostOf(url) !== "news.google.com") {
      errors.push(`${where} is a search feed without a {query} placeholder`);
    }
    const domain = typeof source.domain === "string" && source.domain ? source.domain.toLowerCase().replace(/^www\./, "") : publisherDomain(url);
    const minInterval = typeof source.minIntervalMinutes === "number" && source.minIntervalMinutes > 0 ? source.minIntervalMinutes : settings?.pollMinutes ?? 30;
    return {
      id,
      name,
      url,
      type: source.type as FeedType,
      weight: Number(source.weight),
      enabled: Boolean(source.enabled),
      scope,
      domain,
      aggregator: hostOf(url) === "news.google.com",
      itemType: (source.itemType as ItemType) || defaultItemType(source.type as FeedType),
      minIntervalMinutes: minInterval,
      noAi: source.noAi === true,
      note: typeof source.note === "string" ? source.note : undefined,
    };
  });
  const w = settings?.ranking?.weights;
  if (!w || [w.recency, w.source, w.match, w.engagement].some((n) => typeof n !== "number" || n < 0)) {
    errors.push("settings.ranking.weights needs recency, source, match and engagement");
  }
  if (errors.length) throw new Error(`invalid sources config: ${errors.join("; ")}`);
  return { settings: settings as NewsSettings, sources };
}

export const CONFIG: SourceConfig = validateConfig(raw);

export function enabledSources(scope?: SourceScope, config: SourceConfig = CONFIG): NewsSource[] {
  return config.sources.filter((source) => source.enabled && (!scope || source.scope === scope));
}

function domainMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function weightForDomain(domain: string | null | undefined, config: SourceConfig = CONFIG): number | null {
  if (!domain) return null;
  const host = domain.toLowerCase().replace(/^www\./, "");
  let best: number | null = null;
  for (const source of config.sources) {
    if (!source.domain) continue;
    if (domainMatches(host, source.domain)) best = Math.max(best ?? 0, source.weight);
  }
  return best;
}

export function noAiDomain(domain: string | null | undefined, config: SourceConfig = CONFIG): boolean {
  if (!domain) return false;
  const host = domain.toLowerCase().replace(/^www\./, "");
  return config.sources.some((source) => source.noAi && source.domain && domainMatches(host, source.domain));
}

// Weight for one item, 0 to 10. A publisher listed in the config keeps its own weight
// wherever the item was found; aggregator hits from unlisted publishers are capped.
export function itemWeight(source: NewsSource, publisher: string | null, config: SourceConfig = CONFIG): number {
  const known = weightForDomain(publisher, config);
  if (known != null) return known;
  if (source.aggregator) return Math.min(source.weight, config.settings.unknownPublisherWeight);
  return source.weight;
}

export function sourceById(id: string, config: SourceConfig = CONFIG): NewsSource | undefined {
  return config.sources.find((source) => source.id === id);
}

export function bdrLabel(bdr: string | null | undefined): string | null {
  const match = (bdr || "").trim().match(/^(\d{1,3})[\s-](\d{1,4})$/);
  return match ? `BDR ${match[1]}-${match[2]}` : null;
}

export function queryTerms(bill: { bill_number: string | null; bdr_number: string }): string[] {
  const terms: string[] = [];
  if (bill.bill_number) terms.push(bill.bill_number.replace(/\s+/g, "").toUpperCase());
  const bdr = bdrLabel(bill.bdr_number);
  if (bdr) terms.push(bdr);
  return terms;
}

export function expandUrl(template: string, query: string): string {
  return template.replace(/\{query\}/g, encodeURIComponent(query).replace(/%20/g, "+"));
}
