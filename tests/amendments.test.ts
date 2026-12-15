import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_amend";
const token = "vitest-only-ingest-token";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_amend", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_amend", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = token;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_amend", { stdio: "pipe" });
});

describe("amendments and versions", () => {
  it("upserts by bill, keeps adopted status, and lists newest first", async () => {
    const route = await import("@/app/api/ingest/amendments/route");
    const bills = await import("@/app/api/ingest/bills/route");
    const { getPool } = await import("@/lib/db");
    const created = await bills.POST(new Request("http://localhost/api/ingest/bills", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ bdrNumber: "am-1", billNumber: "AB830", status: "Introduced", title: "Amend me" }),
    }));
    expect(created.status).toBe(200);
    const response = await route.POST(new Request("http://localhost/api/ingest/amendments", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        billNumber: "AB830",
        amendments: [
          { number: "1", house: "Assembly", proposedBy: "Smith", adopted: false, url: "https://example.com/a1" },
          { number: "2", house: "Assembly", adopted: true, adoptedAt: "2027-03-02T11:00:00-08:00", url: "https://example.com/a2" },
        ],
        versions: [
          { label: "As introduced", postedAt: "2027-02-01T09:00:00-08:00", url: "https://example.com/v1" },
          { label: "Reprint 1", postedAt: "2027-03-02T12:00:00-08:00", url: "https://example.com/v2" },
        ],
      }),
    }));
    expect(response.status).toBe(200);
    const again = await route.POST(new Request("http://localhost/api/ingest/amendments", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        billNumber: "AB830",
        amendments: [{ number: "1", adopted: true, adoptedAt: "2027-03-03T11:00:00-08:00", url: "https://example.com/a1b" }],
        versions: [{ label: "As introduced", postedAt: "2027-02-01T09:00:00-08:00", url: "https://example.com/v1b" }],
      }),
    }));
    expect(again.status).toBe(200);
    const db = getPool();
    const amendments = await db.query("select number, adopted from amendments a join bills b on b.id = a.bill_id where b.bill_number = 'AB830' order by number");
    expect(amendments.rows).toEqual([
      { number: "1", adopted: true },
      { number: "2", adopted: true },
    ]);
    const versions = await db.query(
      "select label from bill_versions v join bills b on b.id = v.bill_id where b.bill_number = 'AB830' order by posted_at desc",
    );
    expect(versions.rows.map((row) => row.label)).toEqual(["Reprint 1", "As introduced"]);
    const rejected = await route.POST(new Request("http://localhost/api/ingest/amendments", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ billNumber: "AB830", notes: "mine", amendments: [], versions: [] }),
    }));
    expect(rejected.status).toBe(400);
    const body = await rejected.json();
    expect(body.ok).toBe(false);
  });
});
