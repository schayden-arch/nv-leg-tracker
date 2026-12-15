import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_export";
const token = "vitest-only-ingest-token";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_export", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_export", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = token;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_export", { stdio: "pipe" });
});

describe("desk export", () => {
  it("returns the same human data to a person and to the export job", async () => {
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const bill = await db.query("insert into bills (bdr_number, status, title) values ('export-1', 'BDR', 'Export bill') returning id");
    const billId = bill.rows[0].id as string;
    await db.query("insert into bill_stances (bill_id, position, priority, notes) values ($1, 'Watch', 'High', 'stance note')", [billId]);
    const doc = await db.query(
      "insert into documents (owner_type, owner_id, blocks, plain_text) values ('bill', $1, '[]'::jsonb, 'old') returning id",
      [billId],
    );
    await db.query("insert into document_versions (document_id, blocks, plain_text, saved_at) values ($1, '[]'::jsonb, 'old note', now() - interval '1 hour')", [doc.rows[0].id]);
    await db.query("insert into document_versions (document_id, blocks, plain_text) values ($1, '[]'::jsonb, 'latest note')", [doc.rows[0].id]);
    await db.query("insert into tasks (title, notes) values ('Call', 'task note')");
    const project = await db.query("insert into projects (name, summary) values ('Floor', 'project note') returning id");
    await db.query("insert into pages (project_id, title) values ($1, 'One pager')", [project.rows[0].id]);
    await db.query("insert into saved_views (name, entity, view_type, config) values ('Mine', 'bills', 'table', '{\"q\":\"tax\"}'::jsonb)");
    const list = await db.query("insert into watchlists (name) values ('Priority') returning id");
    await db.query("insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2)", [list.rows[0].id, billId]);
    await db.query("insert into legislators (name, relationship, staff_contact, notes) values ('Export Member', 'Ally', 'aide@example.test', 'member note')");
    await db.query(
      "insert into attachments (owner_type, owner_id, filename, content_type, byte_size, bytes) values ('bill', $1, 'memo.txt', 'text/plain', 12, $2)",
      [billId, Buffer.from("secret-bytes")],
    );

    const person = await (await import("@/app/api/export/route")).GET();
    const job = await (await import("@/app/api/jobs/export/route")).POST(new Request("http://localhost/api/jobs/export", {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    }));
    expect(person.status).toBe(200);
    expect(person.headers.get("content-disposition")).toContain("bill-desk-export.json");
    expect(job.status).toBe(200);
    const downloaded = await person.json();
    const scheduled = await job.json();
    delete downloaded.exportedAt;
    delete scheduled.exportedAt;
    expect(scheduled).toEqual(downloaded);
    expect(downloaded.bill_stances[0].notes).toBe("stance note");
    expect(downloaded.documents[0].plain_text).toBe("old");
    expect(downloaded.document_versions).toHaveLength(1);
    expect(downloaded.document_versions[0].plain_text).toBe("latest note");
    expect(downloaded.tasks[0].notes).toBe("task note");
    expect(downloaded.projects[0].summary).toBe("project note");
    expect(downloaded.pages[0].title).toBe("One pager");
    expect(downloaded.saved_views[0].name).toBe("Mine");
    expect(downloaded.watchlists[0].name).toBe("Priority");
    expect(downloaded.watchlist_bills).toHaveLength(1);
    expect(downloaded.legislators[0].notes).toBe("member note");
    expect(downloaded.interactions).toEqual([]);
    expect(downloaded.attachments[0].filename).toBe("memo.txt");
    expect(JSON.stringify(downloaded)).not.toContain("secret-bytes");
  });
});
