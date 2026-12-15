export function normalizeTitle(title: string | null | undefined): string {
  return (title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Calendar day in America/Los_Angeles, so a story published just after midnight UTC stays on the Pacific day. */
export function publishDay(published: string | null | undefined): string {
  if (!published) return "";
  const time = new Date(published);
  if (Number.isNaN(time.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(time);
}

export function dedupeKey(title: string | null | undefined, domain: string | null | undefined, published: string | null | undefined): string | null {
  const norm = normalizeTitle(title);
  if (!norm) return null;
  const host = (domain || "").toLowerCase().replace(/^www\./, "");
  return `${norm}|${host}|${publishDay(published)}`;
}

export function wireKey(title: string | null | undefined, published: string | null | undefined): string | null {
  const norm = normalizeTitle(title);
  if (!norm) return null;
  return `${norm}|${publishDay(published)}`;
}

export type WireCard = {
  id: string;
  title: string | null;
  publishedAt: string | null;
  sourceName: string;
  rank: number;
  alsoIn: string[];
};

/** One card per title and Pacific day. The other outlets are listed under Also in. */
export function collapseWire<T extends WireCard>(cards: T[]): T[] {
  const groups = new Map<string, T>();
  for (const card of cards) {
    const key = wireKey(card.title, card.publishedAt) ?? card.id;
    const current = groups.get(key);
    if (!current) {
      groups.set(key, { ...card, alsoIn: [...card.alsoIn] });
      continue;
    }
    const names = new Set([...current.alsoIn, ...card.alsoIn]);
    if (card.rank > current.rank) {
      names.add(current.sourceName);
      names.delete(card.sourceName);
      groups.set(key, { ...card, alsoIn: [...names] });
    } else {
      names.add(card.sourceName);
      names.delete(current.sourceName);
      current.alsoIn = [...names];
    }
  }
  return [...groups.values()];
}
