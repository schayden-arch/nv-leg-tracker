import { execSync } from "node:child_process";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { onSide, sides, sideView, voteAgainst, yourBillFirst } from "@/lib/member";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = databaseUrl("nvleg_member");

beforeAll(async () => {
  await recreateDatabase("nvleg_member");
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  await dropDatabase("nvleg_member");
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

  it("tallies the sides you took as shares that add up to 100", () => {
    expect(sides(3, 2)).toEqual({ taken: 5, supportPct: 60, opposePct: 40 });
    expect(sides(1, 2)).toEqual({ taken: 3, supportPct: 33, opposePct: 67 });
    expect(sides(0, 0)).toEqual({ taken: 0, supportPct: 0, opposePct: 0 });
    expect(sides(300, 1)).toMatchObject({ supportPct: 99, opposePct: 1 });
    expect(sides(0, 4)).toMatchObject({ supportPct: 0, opposePct: 100 });
    expect([sideView("Oppose"), sideView("nope"), sideView(undefined)]).toEqual(["Oppose", "All", "All"]);
    expect([onSide("Watch", "All"), onSide(null, "Unmarked"), onSide("Undecided", "Unmarked"), onSide("Watch", "Unmarked"), onSide("Support", "Oppose")]).toEqual([true, true, true, false, false]);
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
    expect(data?.bills.map((bill: { position: string | null; rec: string | null }) => [bill.position, Boolean(bill.rec)])).toEqual([[null, true], ["Support", true]]);
    const { listLegislators } = await import("@/lib/queries");
    expect((await listLegislators()).find((row) => row.id === member)).toMatchObject({ sponsored: 2, support: 1, oppose: 0 });
  });
});
