import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bottomLine, expectedYes, votesNeeded } from "@/lib/hearing";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_hearing";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_hearing", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_hearing", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_hearing", { stdio: "pipe" });
});

describe("hearing prep", () => {
  it("counts a majority and reads a bottom line", () => {
    expect(votesNeeded(7)).toBe(4);
    expect(votesNeeded(0)).toBe(0);
    expect(expectedYes(["yea", "nay", "yea", null])).toBe(2);
    expect(bottomLine("Bottom line: Call first\nThe rest")).toBe("Call first");
  });

  it("loads the agenda, roster, expected yes, testimony task, and a hearing note", async () => {
    const { getPool } = await import("@/lib/db");
    const { ensureTestimony, setExpectedVote } = await import("@/lib/actions");
    const { getHearing } = await import("@/lib/queries");
    const { saveDocument } = await import("@/lib/workspace-actions");
    const db = getPool();
    const committee = (await db.query(
      "insert into committees (name, house, room, agenda_link) values ('Assembly Growth', 'Assembly', 'Room 3138', 'https://www.leg.state.nv.us/agenda') returning id",
    )).rows[0].id as string;
    const member = (await db.query(
      "insert into legislators (name, house, party, relationship) values ('Alex Chair', 'Assembly', 'Democratic', 'Ally') returning id",
    )).rows[0].id as string;
    await db.query("insert into committee_memberships (committee_id, legislator_id, role) values ($1, $2, 'chair')", [committee, member]);
    const bill = (await db.query(
      "insert into bills (bdr_number, bill_number, status, title) values ('hear-1', 'AB810', 'Introduced', 'Prep bill') returning id",
    )).rows[0].id as string;
    await db.query("insert into bill_stances (bill_id, position, priority) values ($1, 'Support', 'High')", [bill]);
    await db.query(
      "insert into documents (bill_id, blocks, plain_text) values ($1, '[]'::jsonb, 'Bottom line: Hold the fee')",
      [bill],
    );
    const hearing = (await db.query(
      "insert into hearings (committee_id, starts_at, type) values ($1, '2027-02-05 16:30:00 America/Los_Angeles', 'Hearing') returning id",
      [committee],
    )).rows[0].id as string;
    await db.query("insert into agenda_items (hearing_id, bill_id, sort_order) values ($1, $2, 1)", [hearing, bill]);
    const vote = (await db.query(
      "insert into votes (bill_id, hearing_id, yea, nay) values ($1, $2, 1, 0) returning id",
      [bill, hearing],
    )).rows[0].id as string;
    await db.query("insert into member_votes (vote_id, legislator_id, vote) values ($1, $2, 'yea')", [vote, member]);

    await ensureTestimony(hearing);
    await setExpectedVote(hearing, bill, member, "yea");
    const data = await getHearing(hearing);
    expect(data?.hearing.room).toBe("Room 3138");
    expect(data?.hearing.agendaLink).toBe("https://www.leg.state.nv.us/agenda");
    expect(data?.agenda[0]).toMatchObject({ label: "AB810", position: "Support", priority: "High", bottomLine: "Hold the fee" });
    expect(data?.roster[0]).toMatchObject({ name: "Alex Chair", relationship: "Ally" });
    expect(data?.votes[0]).toMatchObject({ vote: "yea" });
    expect(data?.tasks[0].checklist.map((item) => item.text)).toEqual(["Sign in", "NELIS opinion", "Written testimony", "One pager"]);
    expect(expectedYes(data?.expected.map((row) => row.expected_vote) || [])).toBe(1);
    await saveDocument("hearing", hearing, [], "Prep notes");
    const note = await db.query("select plain_text from documents where hearing_id = $1", [hearing]);
    expect(note.rows[0].plain_text).toBe("Prep notes");
    expect(readFileSync("app/globals.css", "utf8")).toContain("break-after: page");
  });
});
