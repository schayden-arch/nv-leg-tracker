import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_newsact";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_newsact", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_newsact", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_newsact", { stdio: "pipe" });
});

describe("news bill links", () => {
  it("pins a possible match, removes it, and attaches a story from the feed", async () => {
    const { getPool } = await import("@/lib/db");
    const { pinNewsLink, dismissNewsLink, attachNewsToBill } = await import("@/lib/news/actions");
    const db = getPool();
    const bill = await db.query(
      "insert into bills (bdr_number, bill_number, title, status) values ('77-1', 'AB771', 'Pin me', 'Introduced') returning id",
    );
    const news = await db.query(
      `insert into news_items (url, source_name, source_type, title, relevant) values
       ('https://example.com/possible', 'Example', 'news', 'Occupational licensing boards meet', true) returning id`,
    );
    const other = await db.query(
      `insert into news_items (url, source_name, source_type, title, relevant) values
       ('https://example.com/loose', 'Example', 'news', 'A Nevada budget story', true) returning id`,
    );
    await db.query("insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, 'keyword')", [news.rows[0].id, bill.rows[0].id]);

    await pinNewsLink(news.rows[0].id, bill.rows[0].id);
    const pinned = await db.query("select match from news_item_bills where news_item_id = $1", [news.rows[0].id]);
    expect(pinned.rows[0].match).toBe("pinned");

    await dismissNewsLink(news.rows[0].id, bill.rows[0].id);
    const gone = await db.query("select count(*)::int as n from news_item_bills where news_item_id = $1", [news.rows[0].id]);
    expect(gone.rows[0].n).toBe(0);
    const kept = await db.query("select count(*)::int as n from news_items where id = $1", [news.rows[0].id]);
    expect(kept.rows[0].n).toBe(1);

    await attachNewsToBill(other.rows[0].id, "ab 771");
    const attached = await db.query("select match from news_item_bills where news_item_id = $1 and bill_id = $2", [other.rows[0].id, bill.rows[0].id]);
    expect(attached.rows[0].match).toBe("pinned");
  });
});
