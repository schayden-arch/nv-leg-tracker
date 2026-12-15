import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderPacket } from "@/lib/packet";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_packet";

beforeAll(() => {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_packet", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_packet", { stdio: "pipe" });
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_packet", { stdio: "pipe" });
});

describe("hearing day packet", () => {
  it("renders a read-only page with the saved time and the note", () => {
    const packet = renderPacket("Dec 14, 2026, 9:00 PM", [{
      id: "h1",
      committee: "Assembly Growth",
      when: "Dec 14, 2026, 10:00 AM",
      room: "3138",
      bills: [{ href: "/bills/AB850", label: "AB850", title: "Fee note", note: "Bring the one pager" }],
    }]);
    const hearing = packet.pages.find((page) => page.path === "/hearings/h1");
    const bill = packet.pages.find((page) => page.path === "/bills/AB850");
    expect(hearing?.html).toContain("Saved at Dec 14, 2026, 9:00 PM");
    expect(hearing?.html).toContain("Bring the one pager");
    expect(bill?.html).toContain("Fee note");
    expect(bill?.html.includes("<form")).toBe(false);
    expect(packet.pages.some((page) => page.path === "/offline")).toBe(true);
  });

  it("includes today's hearings and the notes on their bills", async () => {
    const { getPool } = await import("@/lib/db");
    const { todayPacket } = await import("@/lib/packet");
    const db = getPool();
    const committee = (await db.query("insert into committees (name, house, room) values ('Assembly Growth', 'Assembly', '3138') returning id")).rows[0].id as string;
    const bill = (await db.query("insert into bills (bdr_number, bill_number, status, title) values ('pk-1', 'AB850', 'Introduced', 'Fee note') returning id")).rows[0].id as string;
    const hearing = (await db.query("insert into hearings (committee_id, starts_at) values ($1, now()) returning id", [committee])).rows[0].id as string;
    await db.query("insert into agenda_items (hearing_id, bill_id, sort_order) values ($1, $2, 1)", [hearing, bill]);
    await db.query("insert into documents (bill_id, plain_text) values ($1, 'Bring the one pager')", [bill]);
    const yesterday = (await db.query("insert into hearings (committee_id, starts_at) values ($1, now() - interval '2 days') returning id", [committee])).rows[0].id as string;
    await db.query("insert into agenda_items (hearing_id, bill_id) values ($1, $2)", [yesterday, bill]);
    const packet = await todayPacket();
    expect(packet.hearings.map((row) => row.id)).toEqual([hearing]);
    expect(packet.hearings[0].bills[0].note).toBe("Bring the one pager");
    expect(packet.pages.some((page) => page.path === `/hearings/${hearing}`)).toBe(true);
    expect(packet.pages.some((page) => page.path === "/bills/AB850" && page.html.includes("Saved at"))).toBe(true);
    expect(packet.pages.some((page) => page.path.includes(yesterday))).toBe(false);
  });
});
