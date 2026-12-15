import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pacificTimestamp } from "../lib/format";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_remind";
const token = "vitest-only-ingest-token";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_remind", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_remind", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = token;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_remind", { stdio: "pipe" });
});

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("reminders", () => {
  it("stores Pacific local time, keeps the sent flag until the time changes, and the job marks it sent", async () => {
    expect(pacificTimestamp("2027-02-05T16:30")).toBe("2027-02-05 16:30:00");
    expect(pacificTimestamp("2027-02-06T00:30:00.000Z")).toBeNull();
    const { saveTask } = await import("@/lib/workspace-actions");
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    await saveTask(form({ title: "Call the sponsor", status: "To Do", priority: "High", reminder: "2027-02-05T16:30" }));
    const stored = await db.query("select id, to_char(reminder_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as utc from tasks");
    expect(stored.rows[0].utc).toBe("2027-02-06 00:30");
    const id = stored.rows[0].id as string;
    await db.query("update tasks set reminder_sent = true where id = $1", [id]);

    await saveTask(form({ id, title: "Call the sponsor again", status: "To Do", priority: "High", reminder: "2027-02-05T16:30" }));
    const same = await db.query("select title, reminder_sent, to_char(reminder_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as utc from tasks where id = $1", [id]);
    expect(same.rows[0].title).toBe("Call the sponsor again");
    expect(same.rows[0].reminder_sent).toBe(true);
    expect(same.rows[0].utc).toBe("2027-02-06 00:30");

    await saveTask(form({ id, title: "Call the sponsor again", status: "To Do", priority: "High", reminder: "2027-07-15T16:30" }));
    const moved = await db.query("select reminder_sent, to_char(reminder_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as utc from tasks where id = $1", [id]);
    expect(moved.rows[0].reminder_sent).toBe(false);
    expect(moved.rows[0].utc).toBe("2027-07-15 23:30");

    await db.query("update tasks set reminder_at = now() - interval '1 minute', reminder_sent = false where id = $1", [id]);
    const job = await (await import("@/app/api/jobs/reminders/route")).POST(new Request("http://localhost/api/jobs/reminders", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    }));
    expect(job.status).toBe(200);
    const body = await job.json();
    expect(body.tasks.map((task: { id: string }) => task.id)).toContain(id);
    const sent = await db.query("select reminder_sent from tasks where id = $1", [id]);
    expect(sent.rows[0].reminder_sent).toBe(true);
  });
});
