import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addDays, deadlineSoon, onDeskDay, seriesHasCounts, taskDueOrOverdue } from "@/lib/desk";
import { pacificToday } from "@/lib/format";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_today";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_today", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_today", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_today", { stdio: "pipe" });
});

describe("today desk window", () => {
  it("keeps today, tomorrow, due tasks, and the next seven days", () => {
    const today = "2027-02-05";
    expect(addDays(today, 1)).toBe("2027-02-06");
    expect(onDeskDay("2027-02-05", today)).toBe(true);
    expect(onDeskDay("2027-02-06", today)).toBe(true);
    expect(onDeskDay("2027-02-07", today)).toBe(false);
    expect(deadlineSoon("2027-02-12", today)).toBe(true);
    expect(deadlineSoon("2027-02-13", today)).toBe(false);
    expect(deadlineSoon("2027-02-04", today)).toBe(false);
    expect(taskDueOrOverdue("2027-02-05", "To Do", today)).toBe(true);
    expect(taskDueOrOverdue("2027-02-04", "To Do", today)).toBe(true);
    expect(taskDueOrOverdue("2027-02-04", "Done", today)).toBe(false);
    expect(taskDueOrOverdue("2027-02-06", "To Do", today)).toBe(false);
    expect(seriesHasCounts([{ n: 0 }, { n: 2 }])).toBe(true);
    expect(seriesHasCounts([{ n: 0 }, { total: 0 }])).toBe(false);
  });

  it("returns only your hearings today and tomorrow, due tasks, and near deadlines", async () => {
    const { getPool } = await import("@/lib/db");
    const { todayDesk } = await import("@/lib/queries");
    const db = getPool();
    const today = pacificToday();
    const committee = (await db.query("insert into committees (name, house) values ('Assembly Commerce and Labor', 'Assembly') returning id")).rows[0].id as string;
    const watched = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('desk-today', 'AB801', 'Introduced', 'Watched bill') returning id")).rows[0].id as string;
    const other = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('desk-other', 'AB802', 'Introduced', 'Unwatched bill') returning id")).rows[0].id as string;
    await db.query("insert into bill_stances (bill_id, position) values ($1, 'Support')", [watched]);
    async function hearing(billId: string, dayOffset: number, hour = 10) {
      const row = await db.query(
        `insert into hearings (committee_id, starts_at, type)
         values ($1, (((now() at time zone 'America/Los_Angeles')::date + $2::int) + make_time($3, 0, 0)) at time zone 'America/Los_Angeles', 'Hearing')
         returning id`,
        [committee, dayOffset, hour],
      );
      await db.query("insert into agenda_items (hearing_id, bill_id, sort_order) values ($1, $2, 1)", [row.rows[0].id, billId]);
      return row.rows[0].id as string;
    }
    const todayId = await hearing(watched, 0);
    const tomorrowId = await hearing(watched, 1);
    await hearing(watched, 2);
    await hearing(other, 0, 11);
    await db.query("insert into tasks (title, due_date, status, bill_id) values ('Due today', (now() at time zone 'America/Los_Angeles')::date, 'To Do', $1)", [watched]);
    await db.query("insert into tasks (title, due_date, status, bill_id) values ('Already done', (now() at time zone 'America/Los_Angeles')::date - 1, 'Done', $1)", [watched]);
    await db.query("insert into tasks (title, due_date, status, bill_id) values ('Next week', (now() at time zone 'America/Los_Angeles')::date + 8, 'To Do', $1)", [watched]);
    await db.query("insert into deadlines (name, deadline_date) values ('Close deadline', (now() at time zone 'America/Los_Angeles')::date + 3)");
    await db.query("insert into deadlines (name, deadline_date) values ('Far deadline', (now() at time zone 'America/Los_Angeles')::date + 10)");

    const desk = await todayDesk();
    expect(desk.hearings.map((row) => row.id).sort()).toEqual([todayId, tomorrowId].sort());
    expect(desk.hearings.every((row) => row.href.startsWith("/hearings/"))).toBe(true);
    expect(desk.hearings.find((row) => row.id === todayId)?.day).toBe(today);
    expect(desk.tasks.map((row) => row.title)).toEqual(["Due today"]);
    expect(desk.deadlines.map((row) => row.name)).toEqual(["Close deadline"]);
  });
});
