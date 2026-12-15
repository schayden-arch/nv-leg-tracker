import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildIcs, pacificStamp } from "@/lib/ics";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_ics";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_ics", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_ics", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_ics", { stdio: "pipe" });
});

describe("calendar export", () => {
  it("writes 4:30 PM Pacific as a Pacific stamp", () => {
    expect(pacificStamp("2027-02-06T00:30:00.000Z")).toBe("20270205T163000");
    const ics = buildIcs(
      [{ id: "h1", startsAt: "2027-02-06T00:30:00.000Z", summary: "Assembly Growth" }],
      [{ id: "deadline-intro", day: "2027-02-01", summary: "Introduction" }],
    );
    expect(ics).toContain("DTSTART;TZID=America/Los_Angeles:20270205T163000");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270201");
    expect(ics).toContain("SUMMARY:Assembly Growth");
  });

  it("includes hearings only for bills you watch, plus deadlines and task dates", async () => {
    const { getPool } = await import("@/lib/db");
    const { calendarExport } = await import("@/lib/queries");
    const db = getPool();
    const committee = (await db.query("insert into committees (name, house) values ('Assembly Growth', 'Assembly') returning id")).rows[0].id as string;
    const watched = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('ics-1', 'AB840', 'Introduced', 'Watched') returning id")).rows[0].id as string;
    const other = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('ics-2', 'AB841', 'Introduced', 'Other') returning id")).rows[0].id as string;
    await db.query("insert into bill_stances (bill_id, priority) values ($1, 'High')", [watched]);
    const yours = (await db.query(
      "insert into hearings (committee_id, starts_at) values ($1, '2027-02-05 16:30:00 America/Los_Angeles') returning id",
      [committee],
    )).rows[0].id as string;
    const skipped = (await db.query(
      "insert into hearings (committee_id, starts_at) values ($1, '2027-02-06 09:00:00 America/Los_Angeles') returning id",
      [committee],
    )).rows[0].id as string;
    await db.query("insert into agenda_items (hearing_id, bill_id) values ($1, $2), ($3, $4)", [yours, watched, skipped, other]);
    await db.query("insert into deadlines (name, deadline_date) values ('Introduction', '2027-02-01')");
    await db.query("insert into tasks (title, due_date, status) values ('Call the chair', '2027-02-05', 'To Do')");
    const feed = await calendarExport();
    expect(feed.hearings.map((row) => row.id)).toEqual([yours]);
    expect(pacificStamp(feed.hearings[0].startsAt)).toBe("20270205T163000");
    expect(feed.deadlines.map((row) => row.name)).toContain("Introduction");
    expect(feed.tasks.map((row) => row.title)).toContain("Call the chair");
  });
});
