import { describe, expect, it } from "vitest";
import raw from "@/config/sources.json";
import { CONFIG, bdrLabel, enabledSources, expandUrl, noAiDomain, queryTerms, validateConfig, weightForDomain } from "@/lib/news/sources";

describe("sources.json", () => {
  it("validates the verified list", () => {
    expect(() => validateConfig(raw)).not.toThrow();
    expect(CONFIG.sources.length).toBeGreaterThanOrEqual(50);
  });

  it("gives The Nevada Independent the top weight, strictly above every other publisher", () => {
    const ni = CONFIG.sources.filter((source) => source.domain === "thenevadaindependent.com");
    expect(ni.length).toBeGreaterThanOrEqual(8);
    const top = Math.max(...ni.map((source) => source.weight));
    expect(top).toBe(10);
    const others = CONFIG.sources.filter((source) => source.domain !== "thenevadaindependent.com");
    for (const source of others) expect(source.weight).toBeLessThan(top);
    expect(weightForDomain("www.thenevadaindependent.com")).toBe(10);
  });

  it("covers The Nevada Independent through category feeds, site search and Google News", () => {
    const urls = enabledSources().filter((s) => s.domain === "thenevadaindependent.com").map((s) => s.url);
    expect(urls).toContain("https://thenevadaindependent.com/feed/");
    expect(urls).toContain("https://thenevadaindependent.com/articles/government/legislature/feed/");
    expect(urls).toContain("https://thenevadaindependent.com/feed/?s={query}");
    expect(urls.some((u) => u.startsWith("https://news.google.com/rss/search?q=site:thenevadaindependent.com"))).toBe(true);
  });

  it("runs search feeds per bill number and per BDR, and keeps the Google News bill query as a template", () => {
    const searches = enabledSources("per_bill");
    expect(searches.every((source) => source.url.includes("{query}"))).toBe(true);
    expect(queryTerms({ bill_number: "AB104", bdr_number: "52-596" })).toEqual(["AB104", "BDR 52-596"]);
    expect(bdrLabel("26 743")).toBe("BDR 26-743");
    expect(bdrLabel("742")).toBeNull();
    const google = searches.find((source) => source.name === "Google News: bill number and Nevada");
    expect(expandUrl(google!.url, "AB104")).toBe("https://news.google.com/rss/search?q=%22AB104%22+Nevada&hl=en-US&gl=US&ceid=US:en");
    expect(expandUrl("https://thenevadaindependent.com/feed/?s={query}", "BDR 52-596")).toBe("https://thenevadaindependent.com/feed/?s=BDR+52-596");
  });

  it("keeps disabled feeds for later, with notes", () => {
    const off = CONFIG.sources.filter((source) => !source.enabled);
    expect(off.map((source) => source.name)).toEqual(expect.arrayContaining([
      "Reno Gazette Journal (direct)",
      "Nevada Legislature / LCB",
      "Office of the Governor",
      "Office of the Attorney General",
      "ACLU of Nevada",
      "Battle Born Progress",
    ]));
    expect(off.every((source) => source.note)).toBe(true);
  });

  it("names the app and a contact address in the user agent", () => {
    expect(CONFIG.settings.userAgent).toMatch(/Bill Desk/i);
    expect(CONFIG.settings.userAgent).toMatch(/contact:\s+https:\/\/www\.leg\.state\.nv\.us\//);
    expect(CONFIG.settings.userAgent).not.toMatch(/Mozilla|Safari|AppleWebKit/i);
    expect(CONFIG.settings.concurrency).toBe(4);
    expect(CONFIG.settings.numberedRefreshHours).toBe(6);
    expect(CONFIG.settings.bdrRefreshHours).toBe(72);
  });

  it("marks Nevada Appeal as headline and excerpt only", () => {
    expect(noAiDomain("nevadaappeal.com")).toBe(true);
    expect(noAiDomain("www.nevadaappeal.com")).toBe(true);
    expect(noAiDomain("thenevadaindependent.com")).toBe(false);
    const elko = CONFIG.sources.find((source) => source.domain === "elkodaily.com");
    expect(elko?.minIntervalMinutes).toBeGreaterThanOrEqual(60);
  });

  it("rejects bad entries", () => {
    const bad = { settings: raw.settings, sources: [{ name: "X", url: "http://x.test/feed", type: "blog", weight: 12, enabled: "yes" }] };
    expect(() => validateConfig(bad)).toThrow(/type must be|weight must be|enabled must be|https/);
    const noPlaceholder = { settings: raw.settings, sources: [{ name: "Y", url: "https://y.test/feed", type: "search", weight: 5, enabled: true }] };
    expect(() => validateConfig(noPlaceholder)).toThrow(/placeholder/);
    const dup = { settings: raw.settings, sources: [raw.sources[0], raw.sources[0]] };
    expect(() => validateConfig(dup)).toThrow(/duplicat/);
  });
});
