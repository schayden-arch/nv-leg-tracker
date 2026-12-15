import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_alert";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_alert", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_alert", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_alert", { stdio: "pipe" });
});

describe("alerts", () => {
  it("records a hearing for a watched bill, skips a muted type, and the job marks it pushed", async () => {
    const { getPool } = await import("@/lib/db");
    const { ingestBills, ingestHearings } = await import("@/lib/ingest");
    const { setAlertPref } = await import("@/lib/actions");
    const { sendAlerts } = await import("@/lib/alerts");
    const db = getPool();
    await ingestBills({ bdrNumber: "alert-1", billNumber: "AB820", status: "Introduced", title: "Alert bill" });
    const bill = (await db.query("select id from bills where bill_number = 'AB820'")).rows[0].id as string;
    await db.query("insert into bill_stances (bill_id, position) values ($1, 'Watch') on conflict (bill_id) do update set position = 'Watch'", [bill]);
    await ingestHearings({
      committee: "Assembly Growth",
      startsAt: "2027-03-02T10:00:00-08:00",
      type: "Hearing",
      agenda: [{ billNumber: "AB820", sortOrder: 1 }],
    });
    const created = await db.query("select title, href, pushed_at from alerts where bill_id = $1", [bill]);
    expect(created.rows[0].title).toBe("Hearing scheduled");
    expect(String(created.rows[0].href)).toMatch(/^\/hearings\//);
    expect(created.rows[0].pushed_at).toBeNull();

    await ingestBills({ billNumber: "AB820", status: "In Committee" });
    const status = await db.query("select title from alerts where bill_id = $1 and kind = 'status'", [bill]);
    expect(status.rows[0].title).toBe("Status changed");

    await setAlertPref("fiscal", false);
    await ingestBills({ billNumber: "AB820", fiscalNote: "Yes" });
    const fiscal = await db.query("select id from alerts where bill_id = $1 and kind = 'fiscal'", [bill]);
    expect(fiscal.rows).toEqual([]);

    const sent = await sendAlerts();
    expect(sent.length).toBeGreaterThan(0);
    const pushed = await db.query("select count(*)::int as n from alerts where bill_id = $1 and pushed_at is null", [bill]);
    expect(pushed.rows[0].n).toBe(0);
  });
});
