import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_notes";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_notes", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_notes", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_notes", { stdio: "pipe" });
});

describe("document versions", () => {
  it("keeps the latest note, snapshots at most every ten minutes, and restore writes a new version", async () => {
    const { saveDocument, restoreDocument } = await import("@/lib/workspace-actions");
    const { getPool } = await import("@/lib/db");
    const ownerId = (await getPool().query(
      "insert into bills (bdr_number, status) values ($1, 'BDR') returning id",
      [`note-${randomUUID().slice(0, 8)}`],
    )).rows[0].id as string;
    const first = [{ type: "paragraph", content: [{ type: "text", text: "Call the sponsor" }] }];
    const formatted = [
      {
        type: "taskList",
        content: [{ type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [{ type: "text", text: "Call the sponsor" }] }] }],
      },
    ];
    const later = [{ type: "paragraph", content: [{ type: "text", text: "Called the sponsor" }] }];

    const opened = await saveDocument("bill", ownerId, first, "Call the sponsor");
    if (!opened.ok) throw new Error(opened.error);
    expect(opened.version).not.toBeNull();
    const toggled = await saveDocument("bill", ownerId, formatted, "Call the sponsor");
    if (!toggled.ok) throw new Error(toggled.error);
    expect(toggled.version).toBeNull();

    const db = getPool();
    const stored = await db.query("select blocks, plain_text from documents where bill_id = $1", [ownerId]);
    expect(stored.rows[0].plain_text).toBe("Call the sponsor");
    expect(JSON.stringify(stored.rows[0].blocks)).toContain('"checked":true');

    await db.query("update document_versions set saved_at = now() - interval '11 minutes' where id = $1", [opened.version?.id]);
    const next = await saveDocument("bill", ownerId, later, "Called the sponsor");
    if (!next.ok) throw new Error(next.error);
    expect(next.version).not.toBeNull();

    const restored = await restoreDocument("bill", ownerId, opened.version?.id || "");
    if (!restored.ok) throw new Error(restored.error);
    expect(restored.plainText).toBe("Call the sponsor");
    const versions = await db.query(
      `select count(*)::int as n from document_versions v
       join documents d on d.id = v.document_id
       where d.bill_id = $1`,
      [ownerId],
    );
    expect(versions.rows[0].n).toBe(3);
    const current = await db.query("select plain_text from documents where bill_id = $1", [ownerId]);
    expect(current.rows[0].plain_text).toBe("Call the sponsor");
  });
});
