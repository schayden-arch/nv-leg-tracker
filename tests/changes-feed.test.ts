import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { clampDay, groupFeed } from "../lib/changes";
import { changeSentence } from "../lib/format";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_changes";

describe("what changed", () => {
  it("turns log fields into sentences and never opens on a future day", () => {
    expect(changeSentence("title", "title: title changed")).toBe("Title updated");
    expect(changeSentence("plain_english_summary", "https://example.test/ab")).toBe("Summary updated");
    expect(changeSentence("text_posted", null)).toBe("Text posted");
    expect(changeSentence("fiscal_note", "fiscal_note")).toBe("Fiscal note updated");
    expect(changeSentence("committee", "committee_id")).toBe("Committee referral updated");
    expect(changeSentence("sponsor", "sponsor")).toBe("Sponsor updated");
    expect(changeSentence(null, "https://example.test/raw")).toBe("Updated");
    expect(clampDay("2027-06-01", "2026-12-15")).toBe("2026-12-15");
    expect(clampDay("2026-12-01", "2026-12-15")).toBe("2026-12-01");
    expect(clampDay(null, "2026-12-15")).toBe("2026-12-15");
    const page = readFileSync("app/changes/page.tsx", "utf8");
    expect(page.indexOf("await readLastSeen")).toBeLessThan(page.indexOf("await markLastSeen"));
    expect(readFileSync("app/page.tsx", "utf8")).not.toContain("markLastSeen");
  });

  beforeAll(() => {
    execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_changes", { stdio: "pipe" });
    execSync("sudo -n -u postgres createdb -O nvleg nvleg_changes", { stdio: "pipe" });
    process.env.DATABASE_URL = url;
    execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  }, 60000);

  afterAll(async () => {
    const { getPool } = await import("@/lib/db");
    await getPool().end();
    execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_changes", { stdio: "pipe" });
  });

  it("keeps the feed to watched bills since the last visit", async () => {
    const { getPool } = await import("@/lib/db");
    const { listTrackedChanges } = await import("@/lib/queries");
    const db = getPool();
    const tracked = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('1', 'AB1', 'Introduced', 'Tracked bill') returning id")).rows[0].id as string;
    const listed = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('2', 'AB2', 'Introduced', 'Listed bill') returning id")).rows[0].id as string;
    const other = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('3', 'AB3', 'Introduced', 'Other bill') returning id")).rows[0].id as string;
    await db.query("insert into bill_stances (bill_id, position) values ($1, 'Watch')", [tracked]);
    const list = await db.query("insert into watchlists (name) values ('Desk') returning id");
    await db.query("insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2)", [list.rows[0].id, listed]);
    await db.query(
      `insert into app_state (key, value) values ('last_seen_at', jsonb_build_object('at', '2026-12-01T08:00:00Z'))`,
    );
    const rows = [
      ["2026-11-01T08:00:00Z", tracked, "title", "old"],
      ["2026-12-02T08:00:00Z", tracked, "title", "title changed"],
      ["2026-12-02T09:00:00Z", tracked, "text_posted", "text_posted"],
      ["2026-12-02T10:00:00Z", tracked, "fiscal_note", "fiscal_note"],
      ["2026-12-02T11:00:00Z", tracked, "committee", "committee"],
      ["2026-12-02T12:00:00Z", tracked, "sponsor", "sponsor"],
      ["2026-12-02T13:00:00Z", listed, "plain_english_summary", "https://example.test/ab2"],
      ["2026-12-02T14:00:00Z", other, "title", "ignored"],
    ] as const;
    for (const [at, id, field, summary] of rows) {
      await db.query(
        `insert into change_log (happened_at, source, entity_type, entity_id, entity_label, action, field, summary)
         values ($1, 'ingest', 'bill', $2, 'bill', 'update', $3, $4)`,
        [at, id, field, summary],
      );
    }
    await db.query(
      `insert into change_log (happened_at, source, entity_type, entity_id, entity_label, action, field, summary)
       values ('2026-12-02T15:00:00Z', 'import', 'bill', $1, 'AB1', 'import', 'title', 'imported')`,
      [tracked],
    );

    const mine = await listTrackedChanges("2026-12-01T08:00:00Z", false);
    expect(mine.map((row) => row.label).sort()).toEqual(["AB1", "AB1", "AB1", "AB1", "AB1", "AB2"]);
    expect(mine.map((row) => row.sentence).sort()).toEqual([
      "Committee referral updated",
      "Fiscal note updated",
      "Sponsor updated",
      "Summary updated",
      "Text posted",
      "Title updated",
    ]);
    expect(JSON.stringify(mine)).not.toContain("plain_english_summary");
    expect(JSON.stringify(mine)).not.toContain("https://");
    const grouped = groupFeed(mine);
    expect(grouped.map((group) => group.label).sort()).toEqual(["AB1", "AB2"]);
    expect(grouped.find((group) => group.label === "AB1")?.items).toHaveLength(5);

    const everything = await listTrackedChanges("2026-12-01T08:00:00Z", true);
    expect(everything.some((row) => row.label === "AB3")).toBe(true);
  });
});
