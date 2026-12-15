import { execSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const name = "nvleg_bottom";

describe("bottom line notes", () => {
  const client = new pg.Client({ connectionString: `postgres://nvleg:nvleg@localhost:5432/${name}` });

  beforeAll(async () => {
    execSync(`sudo -n -u postgres dropdb --if-exists --force ${name}`, { stdio: "pipe" });
    execSync(`sudo -n -u postgres createdb -O nvleg ${name}`, { stdio: "pipe" });
    await client.connect();
    for (const file of ["001_init.sql", "002_legislator_photos.sql", "003_workspace_news.sql", "004_scan_notes.sql", "005_session.sql"]) {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
    }
  }, 60000);

  afterAll(async () => {
    await client.end();
    execSync(`sudo -n -u postgres dropdb --if-exists --force ${name}`, { stdio: "pipe" });
  });

  it("moves a short note into the rich note and clears the stance field", async () => {
    const withDoc = await client.query("insert into bills (bdr_number, status) values ('bl-1', 'BDR') returning id");
    const bare = await client.query("insert into bills (bdr_number, status) values ('bl-2', 'BDR') returning id");
    await client.query("insert into documents (bill_id, blocks, plain_text) values ($1, '[]'::jsonb, 'Existing note')", [withDoc.rows[0].id]);
    await client.query("insert into bill_stances (bill_id, notes) values ($1, 'Watch the fee'), ($2, 'Call first')", [withDoc.rows[0].id, bare.rows[0].id]);
    await client.query(await readFile("migrations/006_bottom_line.sql", "utf8"));
    const notes = await client.query("select plain_text from documents order by plain_text");
    expect(notes.rows.map((row) => row.plain_text)).toEqual([
      "Bottom line: Call first",
      "Bottom line: Watch the fee\nExisting note",
    ]);
    const cleared = await client.query("select count(*)::int as n from bill_stances where notes is not null");
    expect(cleared.rows[0].n).toBe(0);
    expect(JSON.stringify(notes.rows)).not.toContain("AB104");
  });
});