import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const name = "nvleg_session";

function recreate() {
  execSync(`sudo -n -u postgres dropdb --if-exists --force ${name}`, { stdio: "pipe" });
  execSync(`sudo -n -u postgres createdb -O nvleg ${name}`, { stdio: "pipe" });
}

async function apply(client: pg.Client, file: string) {
  await client.query(await readFile(`migrations/${file}`, "utf8"));
}

describe("session schema", () => {
  const client = new pg.Client({ connectionString: `postgres://nvleg:nvleg@localhost:5432/${name}` });

  beforeAll(async () => {
    recreate();
    await client.connect();
    for (const file of ["001_init.sql", "002_legislator_photos.sql", "003_workspace_news.sql", "004_scan_notes.sql"]) {
      await apply(client, file);
    }
  }, 60000);

  afterAll(async () => {
    await client.end();
    execSync(`sudo -n -u postgres dropdb --if-exists --force ${name}`, { stdio: "pipe" });
  });

  it("keeps bill, document, and attachment counts and uses the new indexes", async () => {
    const bill = await client.query("insert into bills (bdr_number, bill_number, status, title, requester) values ('54', 'AB1', 'Introduced', 'A tax credit', 'Commerce') returning id");
    const billId = bill.rows[0].id as string;
    await client.query("insert into documents (owner_type, owner_id, blocks, plain_text) values ('bill', $1, '[]'::jsonb, 'Call the sponsor')", [billId]);
    await client.query(
      "insert into attachments (owner_type, owner_id, filename, content_type, byte_size, bytes) values ('bill', $1, 'memo.txt', 'text/plain', 4, 'note')",
      [billId],
    );
    const before = await counts(client);
    await apply(client, "005_session.sql");
    const after = await counts(client);
    expect(after).toEqual(before);

    const owned = await client.query("select bill_id::text from documents");
    expect(owned.rows[0].bill_id).toBe(billId);
    const session = await client.query("select session from bills");
    expect(session.rows[0].session).toBe("84");

    const news = await client.query(
      "insert into news_items (url, source_name, source_type, title) values ('https://example.test/a', 'Desk', 'news', 'AB1 hearing') returning id",
    );
    await client.query("insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, 'bill_number')", [news.rows[0].id, billId]);

    await client.query("set enable_seqscan = off");
    const plans = await Promise.all([
      client.query("explain select id from votes where bill_id = $1", [billId]),
      client.query("explain select news_item_id from news_item_bills where bill_id = $1", [billId]),
      client.query("explain select id from documents where search_vector @@ plainto_tsquery('english', 'sponsor')"),
      client.query("explain select id from bills where title ilike '%tax%'"),
    ]);
    const text = plans.map((plan) => plan.rows.map((row) => row["QUERY PLAN"]).join("\n")).join("\n");
    expect(text).toContain("votes_bill_idx");
    expect(text).toContain("news_item_bills_bill_idx");
    expect(text).toContain("documents_search_idx");
    expect(text).toContain("bills_title_trgm_idx");
  });
});

async function counts(client: pg.Client) {
  const bills = await client.query("select count(*)::int as n from bills");
  const documents = await client.query("select count(*)::int as n from documents");
  const attachments = await client.query("select count(*)::int as n from attachments");
  return { bills: bills.rows[0].n, documents: documents.rows[0].n, attachments: attachments.rows[0].n };
}
