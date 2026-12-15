import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { voteAgainst, yourBillFirst } from "@/lib/member";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_member";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_member", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_member", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_member", { stdio: "pipe" });
});

describe("legislator relationships", () => {
  it("marks a vote against your position and sorts listed bills first", () => {
    expect(voteAgainst("Support", "nay")).toBe(true);
    expect(voteAgainst("Oppose", "yea")).toBe(true);
    expect(voteAgainst("Support", "yea")).toBe(false);
    const sorted = yourBillFirst([
      { onList: false, label: "AB2" },
      { onList: true, label: "AB9" },
    ]);
    expect(sorted.map((row) => row.label)).toEqual(["AB9", "AB2"]);
  });

  it("saves a human profile, a dated interaction, and votes on your bills", async () => {
    const { getPool } = await import("@/lib/db");
    const { saveLegislator, addInteraction } = await import("@/lib/actions");
    const { getLegislator } = await import("@/lib/queries");
    const db = getPool();
    const member = (await db.query(
      "insert into legislators (name, house, party) values ('Alex Chair', 'Assembly', 'Democratic') returning id",
    )).rows[0].id as string;
    const listed = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('mem-1', 'AB2', 'Introduced', 'Listed') returning id")).rows[0].id as string;
    const other = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('mem-2', 'AB9', 'Introduced', 'Other') returning id")).rows[0].id as string;
    await db.query("insert into sponsorships (bill_id, legislator_id, role) values ($1, $2, 'sponsor'), ($3, $2, 'sponsor')", [other, member, listed]);
    const list = (await db.query("insert into watchlists (name) values ('Floor') returning id")).rows[0].id as string;
    await db.query("insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2)", [list, listed]);
    await db.query("insert into bill_stances (bill_id, position) values ($1, 'Support')", [other]);
    const vote = (await db.query("insert into votes (bill_id, yea, nay) values ($1, 0, 1) returning id", [other])).rows[0].id as string;
    await db.query("insert into member_votes (vote_id, legislator_id, vote) values ($1, $2, 'nay')", [vote, member]);
    const ignored = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('mem-3', 'AB3', 'Introduced', 'Unwatched') returning id")).rows[0].id as string;
    const otherVote = (await db.query("insert into votes (bill_id, yea, nay) values ($1, 1, 0) returning id", [ignored])).rows[0].id as string;
    await db.query("insert into member_votes (vote_id, legislator_id, vote) values ($1, $2, 'yea')", [otherVote, member]);

    await saveLegislator(member, "Persuadable", "Pat in the office", "Ask about the fee");
    await addInteraction(member, "2027-02-05", "Call", "Left a message", listed);
    const data = await getLegislator(member);
    expect(data?.person.relationship).toBe("Persuadable");
    expect(data?.person.staff_contact).toBe("Pat in the office");
    expect(data?.person.human_edited).toBe(true);
    expect(data?.bills.map((bill: { bill_number: string }) => bill.bill_number)).toEqual(["AB2", "AB9"]);
    expect(data?.votes).toHaveLength(1);
    expect(data?.votes[0].vote).toBe("nay");
    expect(data?.interactions[0].summary).toBe("Left a message");
    expect(data?.interactions[0].bill_number).toBe("AB2");
  });
});
