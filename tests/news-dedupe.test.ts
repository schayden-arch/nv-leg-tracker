import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { collapseWire, dedupeKey, publishDay } from "@/lib/news/dedupe";
import type { NewsSource } from "@/lib/news/sources";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_dedupe";

const google: NewsSource = {
  id: "google",
  name: "Google News",
  url: "https://news.google.com/rss/search?q=test",
  type: "search",
  weight: 5,
  enabled: true,
  scope: "per_bill",
  domain: "news.google.com",
  aggregator: true,
  itemType: "news",
  minIntervalMinutes: 30,
  noAi: false,
};

const direct: NewsSource = {
  ...google,
  id: "direct",
  name: "The Nevada Independent",
  url: "https://thenevadaindependent.com/feed/",
  domain: "thenevadaindependent.com",
  aggregator: false,
  scope: "global",
};

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_dedupe", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_dedupe", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_dedupe", { stdio: "pipe" });
});

describe("news dedupe and ranking", () => {
  it("keys a story by title, publisher, and the Pacific day", () => {
    expect(publishDay("2027-02-06T07:30:00.000Z")).toBe("2027-02-05");
    expect(publishDay("2027-02-06T08:30:00.000Z")).toBe("2027-02-06");
    const published = "2027-03-01T18:00:00.000Z";
    expect(dedupeKey("Nevada Lawmakers Approve a Bill!", "www.thenevadaindependent.com", published)).toBe(
      dedupeKey("nevada lawmakers approve a bill", "thenevadaindependent.com", published),
    );
    expect(dedupeKey("nevada lawmakers approve a bill", "reviewjournal.com", published)).not.toBe(
      dedupeKey("nevada lawmakers approve a bill", "thenevadaindependent.com", published),
    );
  });

  it("collapses wire copies into one card and lists the other outlets", () => {
    const cards = collapseWire([
      { id: "a", title: "Nevada lawmakers set the calendar", publishedAt: "2027-03-01T18:00:00.000Z", sourceName: "Associated Press", rank: 40, alsoIn: [] },
      { id: "b", title: "Nevada lawmakers set the calendar", publishedAt: "2027-03-01T20:00:00.000Z", sourceName: "Las Vegas Review-Journal", rank: 70, alsoIn: [] },
      { id: "c", title: "A different story", publishedAt: "2027-03-01T20:00:00.000Z", sourceName: "Las Vegas Sun", rank: 10, alsoIn: [] },
    ]);
    expect(cards).toHaveLength(2);
    const wire = cards.find((card) => card.id === "b");
    expect(wire?.alsoIn).toEqual(["Associated Press"]);
  });

  it("stores the Google News copy and the direct feed as one relevant row", async () => {
    const { storeItem } = await import("@/lib/news/fetch");
    const { getPool } = await import("@/lib/db");
    const story = {
      title: "Nevada lawmakers approve a fentanyl bill",
      excerpt: "The measure is on the desk in Carson City.",
      author: null,
      publishedAt: "2027-03-01T18:00:00.000Z",
    };
    await storeItem(google, {
      ...story,
      url: "https://news.google.com/rss/articles/fentanyl",
      publisherUrl: "https://thenevadaindependent.com/article/fentanyl",
      publisherName: "The Nevada Independent",
    }, []);
    await storeItem(direct, {
      ...story,
      url: "https://thenevadaindependent.com/article/fentanyl",
      publisherUrl: null,
      publisherName: null,
    }, []);
    const rows = await getPool().query("select url, canonical_url, source_domain, relevant, dedupe_key from news_items");
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].url).toBe("https://thenevadaindependent.com/article/fentanyl");
    expect(rows.rows[0].canonical_url).toBe("https://thenevadaindependent.com/article/fentanyl");
    expect(rows.rows[0].source_domain).toBe("thenevadaindependent.com");
    expect(rows.rows[0].relevant).toBe(true);
    expect(rows.rows[0].dedupe_key).toContain("thenevadaindependent.com");
  });

  it("shows a wire story once, uses the stored relevance flag, and does not pin an old Independent story", async () => {
    const { getPool } = await import("@/lib/db");
    const { newsFeed } = await import("@/lib/news/read");
    const db = getPool();
    await db.query(
      `insert into news_items (url, source_name, source_domain, source_type, title, published_at, relevant, source_weight) values
       ('https://ap.example/one', 'Associated Press', 'apnews.com', 'news', 'Nevada lawmakers set the hearing calendar', '2027-03-01T18:00:00Z', true, 6),
       ('https://rj.example/one', 'Las Vegas Review-Journal', 'reviewjournal.com', 'news', 'Nevada lawmakers set the hearing calendar', '2027-03-01T20:00:00Z', true, 8),
       ('https://example.com/stored-utah', 'Example', 'example.com', 'news', 'Utah legislature passes bill restricting social media', '2027-03-02T18:00:00Z', true, 5),
       ('https://example.com/hidden-nevada', 'Example', 'example.com', 'news', 'Nevada lawmakers approve a budget', '2027-03-02T18:00:00Z', false, 9),
       ('https://thenevadaindependent.com/old', 'The Nevada Independent', 'thenevadaindependent.com', 'news', 'An old Independent story', '2026-06-01T18:00:00Z', true, 10)`,
    );
    const cards = await newsFeed({ limit: 20 });
    const urls = cards.map((card) => card.url);
    expect(urls.filter((item) => item === "https://ap.example/one" || item === "https://rj.example/one")).toHaveLength(1);
    const wire = cards.find((card) => card.url === "https://rj.example/one" || card.url === "https://ap.example/one");
    expect(wire?.alsoIn.join(" ")).toMatch(/Associated Press|Review-Journal/);
    expect(urls).toContain("https://example.com/stored-utah");
    expect(urls).not.toContain("https://example.com/hidden-nevada");
    const old = cards.find((card) => card.url === "https://thenevadaindependent.com/old");
    const fresh = cards.find((card) => card.url === "https://example.com/stored-utah");
    expect(old).toBeTruthy();
    expect(fresh).toBeTruthy();
    expect(fresh!.rank).toBeGreaterThan(old!.rank);
    const text = cards.map((card) => `${card.sourceName} ${card.alsoIn.join(" ")}`).join("\n");
    expect(text).toMatch(/Also in|Associated Press|Review-Journal/);
  });
});
