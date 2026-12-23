import { execSync } from "node:child_process";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = databaseUrl("nvleg_newsauto");

beforeAll(async () => {
  await recreateDatabase("nvleg_newsauto");
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  await dropDatabase("nvleg_newsauto");
});

describe("news without a scheduler", () => {
  it("fills an empty desk, one round at a time, and then waits its turn", async () => {
    const { fillNews } = await import("@/lib/news/auto");
    const { newsFeed } = await import("@/lib/news/read");
    let calls = 0;
    const fetchImpl = (async (input: RequestInfo | URL) => {
      calls += 1;
      if (!String(input).includes("thenevadaindependent")) return new Response("", { status: 404 });
      return new Response(`<?xml version="1.0"?><rss version="2.0"><channel><title>NI</title><item><title>Nevada Legislature lawmakers prefile bills before the 2027 session</title><link>https://thenevadaindependent.com/article/prefile</link><pubDate>${new Date().toUTCString()}</pubDate><description>Lawmakers in Carson City.</description></item></channel></rss>`, { status: 200 });
    }) as typeof fetch;
    const [first, second] = await Promise.all([fillNews({ fetchImpl, budgetMs: 15000 }), fillNews({ fetchImpl, budgetMs: 15000 })]);
    expect([first.ran, second.ran].sort()).toEqual([false, true]);
    expect((await newsFeed({ limit: 10 })).some((item) => item.title?.includes("prefile"))).toBe(true);
    const before = calls;
    expect((await fillNews({ fetchImpl })).ran || calls > before).toBe(first.more || second.more);
    // The Refresh button runs a round now, and feeds that are not due yet are still left alone.
    const asked = await fillNews({ fetchImpl, asked: true, budgetMs: 15000 });
    expect(asked.ran).toBe(true);
  }, 60000);
});
