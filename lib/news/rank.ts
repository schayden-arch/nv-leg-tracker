import { isNevadaIndependent } from "@/lib/news/relevance";
import { CONFIG, MAX_WEIGHT, type RankingSettings } from "@/lib/news/sources";

export type MatchKind = "bill_number" | "bdr_number" | "keyword" | "pinned" | null;

export const INDEPENDENT_BOOST = 15;
export const INDEPENDENT_BOOST_HOURS = 36;

export type Engagement = { likes?: number | null; reposts?: number | null; replies?: number | null; quotes?: number | null } | null;

export function recencyFactor(publishedAt: Date | string | null | undefined, now: Date, halfLifeHours: number): number {
  if (!publishedAt) return 0;
  const time = new Date(publishedAt).getTime();
  if (!Number.isFinite(time)) return 0;
  const ageHours = Math.max(0, (now.getTime() - time) / 3600000);
  return Math.pow(0.5, ageHours / halfLifeHours);
}

export function matchFactor(kind: MatchKind, settings: RankingSettings = CONFIG.settings.ranking): number {
  if (kind === "bill_number" || kind === "pinned") return settings.match.billNumber;
  if (kind === "bdr_number") return settings.match.bdrNumber;
  if (kind === "keyword") return settings.match.keyword;
  return 0;
}

export function engagementFactor(engagement: Engagement): number | null {
  if (!engagement) return null;
  const values = [engagement.likes, engagement.reposts, engagement.replies, engagement.quotes];
  if (values.every((value) => value == null)) return null;
  const total = (engagement.likes ?? 0) + 2 * (engagement.reposts ?? 0) + (engagement.replies ?? 0) + 1.5 * (engagement.quotes ?? 0);
  return Math.min(1, Math.log10(1 + Math.max(0, total)) / 4);
}

type Parts = { sourceWeight: number; match: MatchKind; engagement: Engagement };

// Without engagement data the remaining weights are rescaled, so a news story
// is not ranked below a post just because it has no like count.
function sourceUnit(weight: number): number {
  return Math.max(0, Math.min(1, weight / MAX_WEIGHT));
}

function blend(parts: Array<[number, number | null]>): number {
  let sum = 0;
  let weight = 0;
  for (const [w, value] of parts) {
    if (value == null) continue;
    sum += w * value;
    weight += w;
  }
  return weight === 0 ? 0 : sum / weight;
}

export function importanceScore(parts: Parts, settings: RankingSettings = CONFIG.settings.ranking): number {
  const w = settings.weights;
  const score = blend([
    [w.source, sourceUnit(parts.sourceWeight)],
    [w.match, matchFactor(parts.match, settings)],
    [w.engagement, engagementFactor(parts.engagement)],
  ]);
  return Math.round(score * 1000) / 10;
}

export function rankScore(
  parts: Parts & { publishedAt: Date | string | null | undefined },
  now = new Date(),
  settings: RankingSettings = CONFIG.settings.ranking,
): number {
  const w = settings.weights;
  const score = blend([
    [w.recency, recencyFactor(parts.publishedAt, now, settings.recencyHalfLifeHours)],
    [w.source, sourceUnit(parts.sourceWeight)],
    [w.match, matchFactor(parts.match, settings)],
    [w.engagement, engagementFactor(parts.engagement)],
  ]);
  return Math.round(score * 1000) / 10;
}

export function strongerMatch(a: MatchKind, b: MatchKind): MatchKind {
  const order: MatchKind[] = ["bill_number", "pinned", "bdr_number", "keyword", null];
  return order.indexOf(a) <= order.indexOf(b) ? a : b;
}

/** The Independent leads only while the story is still fresh. Older pieces rank on their own. */
export function independentBoost(
  publishedAt: Date | string | null | undefined,
  now: Date,
  domain: string | null | undefined,
  sourceName: string | null | undefined,
): number {
  if (!publishedAt || !isNevadaIndependent(domain, sourceName)) return 0;
  const time = new Date(publishedAt).getTime();
  if (!Number.isFinite(time)) return 0;
  const age = now.getTime() - time;
  if (age < 0 || age > INDEPENDENT_BOOST_HOURS * 3600000) return 0;
  return INDEPENDENT_BOOST;
}
