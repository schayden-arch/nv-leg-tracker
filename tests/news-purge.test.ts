import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_purge";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_purge", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_purge", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_purge", { stdio: "pipe" });
});

function runPurge(): { checked: number; removed: number; kept: number; skipped: boolean } {
  const out = execSync("node --experimental-strip-types --import ./scripts/register-news.mjs scripts/purge-irrelevant-news.ts", {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
  });
  const line = out.trim().split("\n").filter((item) => item.startsWith("{")).at(-1);
  if (!line) throw new Error(out);
  return JSON.parse(line);
}

describe("news purge", () => {
  it("runs once, drops out-of-state stories, and reports counts", async () => {
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const bill = await db.query(
      "insert into bills (bdr_number, bill_number, title, status) values ('99-9', 'AB999', 'Purge fixture', 'Introduced') returning id",
    );
    await db.query(
      `insert into news_items (url, source_name, source_domain, source_type, title) values
       ('https://example.com/utah', 'Example', 'example.com', 'news', 'Utah legislature passes bill restricting social media'),
       ('https://example.com/nv', 'Example', 'example.com', 'news', 'Nevada lawmakers approve bill making fentanyl trafficking a felony'),
       ('https://example.com/linked', 'Example', 'example.com', 'news', 'School assembly honors veterans in Henderson')`,
    );
    const linked = await db.query("select id from news_items where url = 'https://example.com/linked'");
    await db.query("insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, 'bill_number')", [linked.rows[0].id, bill.rows[0].id]);

    const first = runPurge();
    expect(first).toMatchObject({ checked: 3, removed: 1, kept: 2, skipped: false });
    const left = await db.query("select url from news_items order by url");
    expect(left.rows.map((row) => row.url)).toEqual(["https://example.com/linked", "https://example.com/nv"]);

    const second = runPurge();
    expect(second.skipped).toBe(true);
    expect(second.removed).toBe(0);
    expect(second.kept).toBe(2);
    const still = await db.query("select count(*)::int as n from news_items");
    expect(still.rows[0].n).toBe(2);
  });
});
