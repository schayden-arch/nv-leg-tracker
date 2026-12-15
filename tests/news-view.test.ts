import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shouldRefresh, visibleCards } from "@/lib/news/view";

const cards = [
  { id: "a", sourceType: "news", sourceName: "The Nevada Independent", title: "Nevada lawmakers approve a bill", excerpt: "Carson City", summary: null, sentiment: null },
  { id: "b", sourceType: "social", sourceName: "@reporter", title: null, excerpt: "Hearing tomorrow on AB104", summary: null, sentiment: "support" },
  { id: "c", sourceType: "news", sourceName: "Las Vegas Review-Journal", title: "Budget preview", excerpt: null, summary: null, sentiment: null },
];

describe("news feed view", () => {
  it("filters by source, text, and unread", () => {
    const base = { type: "", source: "", query: "", sentiment: "", unreadOnly: false, readIds: [] as string[] };
    expect(visibleCards(cards, { ...base, source: "Las Vegas Review-Journal" }).map((card) => card.id)).toEqual(["c"]);
    expect(visibleCards(cards, { ...base, query: "ab104" }).map((card) => card.id)).toEqual(["b"]);
    expect(visibleCards(cards, { ...base, unreadOnly: true, readIds: ["a", "c"] }).map((card) => card.id)).toEqual(["b"]);
    expect(visibleCards(cards, { ...base, sentiment: "support" }).map((card) => card.id)).toEqual(["b"]);
  });

  it("refreshes only while the tab is visible", () => {
    expect(shouldRefresh("visible")).toBe(true);
    expect(shouldRefresh("hidden")).toBe(false);
    expect(shouldRefresh("prerender")).toBe(false);
  });

  it("links every card, hides the rank, and uses local favicons", () => {
    const source = readFileSync("components/news-feed.tsx", "utf8");
    expect(source).not.toMatch(/google\.com/);
    expect(source).toContain("/favicons/");
    expect(source).toContain("Possible match");
    expect(source).toContain("Not this bill");
    expect(source).toContain("Attach to bill");
    expect(source).toContain("shouldRefresh(document.visibilityState)");
    expect(source).not.toMatch(/rank \{/);
    expect(source).toContain("item.url");
    expect(existsSync("public/favicons/thenevadaindependent.com.svg")).toBe(true);
    expect(existsSync("public/favicons/x.com.svg")).toBe(true);
    expect(readFileSync("public/favicons/thenevadaindependent.com.svg", "utf8")).toContain("<svg");
  });
});
