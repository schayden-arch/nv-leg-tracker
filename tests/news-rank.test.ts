import { describe, expect, it } from "vitest";
import { engagementFactor, importanceScore, independentBoost, rankScore, recencyFactor, strongerMatch } from "@/lib/news/rank";
import { weightForDomain } from "@/lib/news/sources";

const now = new Date("2027-03-01T18:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000);

describe("ranking", () => {
  it("halves recency every half-life", () => {
    expect(recencyFactor(now, now, 48)).toBe(1);
    expect(recencyFactor(hoursAgo(48), now, 48)).toBeCloseTo(0.5, 5);
    expect(recencyFactor(null, now, 48)).toBe(0);
  });

  it("puts The Nevada Independent above other outlets when everything else is equal", () => {
    const base = { match: "bill_number" as const, engagement: null, publishedAt: hoursAgo(6) };
    const ni = rankScore({ ...base, sourceWeight: weightForDomain("thenevadaindependent.com")! }, now);
    const rj = rankScore({ ...base, sourceWeight: weightForDomain("reviewjournal.com")! }, now);
    const sun = rankScore({ ...base, sourceWeight: weightForDomain("lasvegassun.com")! }, now);
    const gov = rankScore({ ...base, sourceWeight: weightForDomain("gov.nv.gov")! }, now);
    expect(weightForDomain("thenevadaindependent.com")).toBe(10);
    expect(ni).toBeGreaterThan(rj);
    expect(rj).toBe(sun);
    expect(sun).toBeGreaterThan(gov);
  });

  it("ranks an exact bill number above a keyword hit", () => {
    const base = { sourceWeight: 0.8, engagement: null, publishedAt: hoursAgo(2) };
    expect(rankScore({ ...base, match: "bill_number" }, now)).toBeGreaterThan(rankScore({ ...base, match: "bdr_number" }, now));
    expect(rankScore({ ...base, match: "bdr_number" }, now)).toBeGreaterThan(rankScore({ ...base, match: "keyword" }, now));
  });

  it("ranks fresh items above stale ones", () => {
    const base = { sourceWeight: 0.8, match: "bill_number" as const, engagement: null };
    expect(rankScore({ ...base, publishedAt: hoursAgo(1) }, now)).toBeGreaterThan(rankScore({ ...base, publishedAt: hoursAgo(96) }, now));
  });

  it("does not punish items with unknown engagement", () => {
    expect(engagementFactor(null)).toBeNull();
    expect(engagementFactor({ likes: null, reposts: null })).toBeNull();
    const story = importanceScore({ sourceWeight: 1, match: "bill_number", engagement: null });
    const quietPost = importanceScore({ sourceWeight: 1, match: "bill_number", engagement: { likes: 0, reposts: 0, replies: 0, quotes: 0 } });
    expect(story).toBeGreaterThan(quietPost);
    const loud = importanceScore({ sourceWeight: 0.5, match: "bill_number", engagement: { likes: 4000, reposts: 900 } });
    const quiet = importanceScore({ sourceWeight: 0.5, match: "bill_number", engagement: { likes: 3 } });
    expect(loud).toBeGreaterThan(quiet);
  });

  it("keeps the stronger match", () => {
    expect(strongerMatch("keyword", "bill_number")).toBe("bill_number");
    expect(strongerMatch(null, "bdr_number")).toBe("bdr_number");
    expect(strongerMatch("keyword", "pinned")).toBe("pinned");
  });

  it("boosts the Independent for 36 hours and then lets a fresh story pass it", () => {
    expect(independentBoost(hoursAgo(2), now, "thenevadaindependent.com", "The Nevada Independent")).toBe(15);
    expect(independentBoost(hoursAgo(120), now, "thenevadaindependent.com", "The Nevada Independent")).toBe(0);
    expect(independentBoost(hoursAgo(2), now, "reviewjournal.com", "Review-Journal")).toBe(0);
    const freshOther = rankScore({ sourceWeight: weightForDomain("reviewjournal.com")!, match: "bill_number", engagement: null, publishedAt: hoursAgo(1) }, now);
    const oldIndependent = rankScore({ sourceWeight: weightForDomain("thenevadaindependent.com")!, match: "bill_number", engagement: null, publishedAt: hoursAgo(120) }, now);
    expect(freshOther).toBeGreaterThan(oldIndependent);
  });
});
