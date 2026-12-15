import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_desk";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_desk", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_desk", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_desk", { stdio: "pipe" });
});

describe("desk actions", () => {
  it("moves a board card by stance and never writes the bill status", async () => {
    const { setBillBoard, bulkBills, deleteTask, removeCheckItem, addCheckItem } = await import("@/lib/workspace-actions");
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const id = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('desk-1', 'AB900', 'Introduced', 'Desk bill') returning id")).rows[0].id as string;
    await setBillBoard(id, "stage", "Working");
    await setBillBoard(id, "position", "Support");
    const stance = await db.query("select stage, position from bill_stances where bill_id = $1", [id]);
    expect(stance.rows[0]).toEqual({ stage: "Working", position: "Support" });
    const status = await db.query("select status from bills where id = $1", [id]);
    expect(status.rows[0].status).toBe("Introduced");
    await (setBillBoard as unknown as (billId: string, field: string, value: string) => Promise<unknown>)(id, "status", "Signed");
    const still = await db.query("select status from bills where id = $1", [id]);
    expect(still.rows[0].status).toBe("Introduced");

    await bulkBills([id], "task", "Call the chair");
    const task = await db.query("select id, title, bill_id from tasks where bill_id = $1", [id]);
    expect(task.rows[0].title).toBe("Call the chair");
    await addCheckItem(task.rows[0].id, "Leave a message");
    await addCheckItem(task.rows[0].id, "Try again");
    await removeCheckItem(task.rows[0].id, 0);
    const checks = await db.query("select checklist from tasks where id = $1", [task.rows[0].id]);
    expect(checks.rows[0].checklist).toEqual([{ text: "Try again", done: false }]);
    await deleteTask(task.rows[0].id);
    const gone = await db.query("select id from tasks where bill_id = $1", [id]);
    expect(gone.rows).toEqual([]);
  });
});
