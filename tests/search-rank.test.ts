import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_search";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_search", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_search", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_search", { stdio: "pipe" });
});

describe("global search", () => {
  it("ranks AB104 first for ab 104 and returns the other record types", async () => {
    const { getPool } = await import("@/lib/db");
    const { search, nextHearing } = await import("@/lib/queries");
    const { addBillSlugToList } = await import("@/lib/actions");
    const db = getPool();
    const ab = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('52-104', 'AB104', 'Introduced', 'Fee bill') returning id")).rows[0].id as string;
    await db.query("insert into bills (bdr_number, bill_number, status, title) values ('52-1040', 'AB1040', 'Introduced', 'A different bill')");
    await db.query("insert into bills (bdr_number, bill_number, status, title) values ('52-9', 'AB9', 'Introduced', 'Talks about ab 104 in the title')");
    await db.query("insert into documents (bill_id, blocks, plain_text) values ($1, '[]'::jsonb, 'Keep the fee note for the hearing')", [ab]);
    await db.query("insert into tasks (title, notes, bill_id) values ('Call the chair', 'fee follow up', $1)", [ab]);
    const project = (await db.query("insert into projects (name, summary) values ('Fee project', 'Session work') returning id")).rows[0].id as string;
    await db.query("insert into pages (project_id, title) values ($1, 'Fee worksheet')", [project]);
    await db.query("insert into news_items (url, source_name, source_type, title) values ('https://example.com/fee', 'Review', 'news', 'Fee bill coverage')");
    const committee = (await db.query("insert into committees (name, house) values ('Assembly Growth', 'Assembly') returning id")).rows[0].id as string;
    const hearing = (await db.query(
      `insert into hearings (committee_id, starts_at, type)
       values ($1, now() + interval '1 day', 'Hearing') returning id`,
      [committee],
    )).rows[0].id as string;
    await db.query("insert into agenda_items (hearing_id, bill_id, sort_order) values ($1, $2, 1)", [hearing, ab]);

    const found = await search("ab 104");
    expect(found.bills[0].number).toBe("AB104");
    expect(found.bills.map((bill) => bill.number)).toContain("AB1040");
    const notes = await search("fee");
    expect(notes.notes[0].label).toBe("AB104");
    expect(notes.tasks[0].label).toBe("Call the chair");
    expect(notes.projects[0].label).toBe("Fee project");
    expect(notes.pages[0].label).toBe("Fee worksheet");
    expect(notes.news[0].label).toBe("Fee bill coverage");
    expect(await nextHearing("AB104")).toBe(`/hearings/${hearing}`);
    const list = await addBillSlugToList("AB104", "Floor team");
    expect(list).toBeTruthy();
    const linked = await db.query(
      `select w.name from watchlists w join watchlist_bills wb on wb.watchlist_id = w.id where wb.bill_id = $1`,
      [ab],
    );
    expect(linked.rows[0].name).toBe("Floor team");
  });
});
