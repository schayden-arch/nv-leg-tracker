import { XMLParser } from "fast-xml-parser";

export type FeedItem = {
  url: string;
  title: string | null;
  excerpt: string | null;
  author: string | null;
  publishedAt: string | null;
  publisherUrl: string | null;
  publisherName: string | null;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  trimValues: true,
});

function list<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string" || typeof value === "number") {
    const out = String(value).trim();
    return out || null;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return text(record["#text"] ?? record["@_href"] ?? record["@_url"]);
  }
  return null;
}

export function stripHtml(value: string | null, max = 320): string | null {
  if (!value) return null;
  const plain = value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return null;
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

function published(value: string | null): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  return new Date(time).toISOString();
}

function itemUrl(node: Record<string, unknown>): string | null {
  const link = node.link;
  if (typeof link === "string") return link.trim() || null;
  if (Array.isArray(link)) {
    const alt = link.find((entry) => typeof entry === "object" && (entry as Record<string, unknown>)["@_rel"] === "alternate");
    return text(alt || link[0]);
  }
  return text(link);
}

function oneItem(node: Record<string, unknown>, maxExcerpt: number): FeedItem | null {
  const url = itemUrl(node);
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const source = node.source;
  const publisherUrl = source && typeof source === "object" ? text((source as Record<string, unknown>)["@_url"]) : null;
  const publisherName = source ? text(source) : null;
  return {
    url,
    title: stripHtml(text(node.title), 300),
    excerpt: stripHtml(text(node.description ?? node.summary ?? node["content:encoded"]), maxExcerpt),
    author: text(node["dc:creator"] ?? node.author ?? node.creator),
    publishedAt: published(text(node.pubDate ?? node.published ?? node.updated ?? node["dc:date"])),
    publisherUrl,
    publisherName,
  };
}

export function parseFeed(xml: string, maxExcerpt = 320): FeedItem[] {
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const rss = doc.rss as { channel?: { item?: unknown } } | undefined;
  const atom = doc.feed as { entry?: unknown } | undefined;
  const nodes = list((rss?.channel?.item ?? atom?.entry) as Record<string, unknown> | undefined);
  const items: FeedItem[] = [];
  const seen = new Set<string>();
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const item = oneItem(node as Record<string, unknown>, maxExcerpt);
    if (!item || seen.has(item.url)) continue;
    seen.add(item.url);
    items.push(item);
  }
  return items;
}
