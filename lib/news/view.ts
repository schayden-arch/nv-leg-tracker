export type NewsFilter = {
  type: string;
  source: string;
  query: string;
  sentiment: string;
  unreadOnly: boolean;
  readIds: string[];
};

type Card = {
  id: string;
  sourceType: string;
  sourceName: string;
  title: string | null;
  excerpt: string | null;
  summary: string | null;
  sentiment: string | null;
};

export function visibleCards<T extends Card>(items: T[], filters: NewsFilter): T[] {
  const query = filters.query.trim().toLowerCase();
  const read = new Set(filters.readIds);
  return items.filter((item) => {
    if (filters.type && item.sourceType !== filters.type) return false;
    if (filters.source && item.sourceName !== filters.source) return false;
    if (filters.sentiment && item.sentiment !== filters.sentiment) return false;
    if (filters.unreadOnly && read.has(item.id)) return false;
    if (!query) return true;
    return `${item.title || ""} ${item.excerpt || ""} ${item.summary || ""} ${item.sourceName}`.toLowerCase().includes(query);
  });
}

export function shouldRefresh(visibilityState: string): boolean {
  return visibilityState === "visible";
}
