import { execSync } from "node:child_process";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { npriPage, recommend, type Evaluation } from "@/lib/recommend";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = databaseUrl("nvleg_evals");
beforeAll(async () => {
  await recreateDatabase("nvleg_evals");
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);
afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  await dropDatabase("nvleg_evals");
});

const base: Evaluation = { aiPosition: null, confidence: null, basedOn: "text", why: null, pointsFor: [], pointsAgainst: [], npriPosition: null, npriUrl: null, npriNote: null, evaluatedAt: "2026-12-23T00:00:00Z" };

describe("recommended position", () => {
  it("lets Nevada Policy lead and says when the AI review differs", () => {
    expect(recommend(null)).toBeNull();
    expect(recommend({ ...base, aiPosition: "Support" })).toEqual({ position: "Support", from: "ai", agree: null });
    expect(recommend({ ...base, aiPosition: "Support", npriPosition: "Oppose" })).toEqual({ position: "Oppose", from: "npri", agree: false });
    expect(recommend({ ...base, aiPosition: "Oppose", npriPosition: "Oppose" })).toEqual({ position: "Oppose", from: "npri", agree: true });
    expect(recommend({ ...base, aiPosition: "Oppose", npriPosition: "Neutral" })).toEqual({ position: "Oppose", from: "ai", agree: false });
  });

  it("accepts only Nevada Policy's own pages", () => {
    expect(npriPage("https://learn.nevadapolicy.org/?p=1012")).toContain("nevadapolicy.org");
    expect(npriPage("https://nevadapolicy.org.example.com/x")).toBeNull();
    expect(npriPage("http://nevadapolicy.org/x")).toBeNull();
  });

  it("stores a review, never touches the owner's position, and refuses an unsourced one", async () => {
    const { getPool } = await import("@/lib/db");
    const { getEvaluation, ingestEvaluations } = await import("@/lib/evaluations");
    const id = (await getPool().query("insert into bills (bdr_number, bill_number, status, title) values ('1 13', 'AB13', 'Prefiled', 'Test') returning id")).rows[0].id;
    await getPool().query("insert into bill_stances (bill_id, position) values ($1, 'Watch')", [id]);
    const npri = { npri_position: "Oppose", npri_url: "https://nevadapolicy.org/bill-tracker", npri_session: "84th2027" };
    const run = async (item: object) => (await ingestEvaluations(item)).results[0];
    expect(await run({ bill: "AB 13", ai_position: "support", confidence: "medium", based_on: "text", why: "Because.", points_for: ["One"] })).toMatchObject({ ok: true });
    expect((await run({ bill: "AB13", npri_position: "Oppose" })).error).toContain("npri_url");
    expect((await run({ bill: "AB13", ...npri, npri_session: "83rd2025" })).error).toContain("84th2027");
    expect((await run({ bill: "AB13", ai_position: "Oppose", position: "Oppose" })).error).toContain("human-only");
    expect((await run({ bill: "AB999", ai_position: "Oppose" })).error).toBe("bill not found");
    expect(await run({ bill: "AB13", ...npri })).toMatchObject({ ok: true });
    expect(await getEvaluation({ id, bill_number: "AB13", title: "Test", session: "84" })).toMatchObject({ aiPosition: "Support", why: "Because.", pointsFor: ["One"], npriPosition: "Oppose" });
    expect((await getPool().query("select position from bill_stances where bill_id = $1", [id])).rows[0].position).toBe("Watch");
    const { explorerBills } = await import("@/lib/queries");
    const plain = (await getPool().query("insert into bills (bdr_number, status, title) values ('9 99', 'BDR', 'Limits the maximum rate of interest that may be charged for certain loans.') returning id")).rows[0].id;
    const recs = new Map((await explorerBills()).map((row) => [row.id, [row.rec, row.position]]));
    expect(recs.get(id)).toEqual(["Oppose", "Watch"]); // Nevada Policy leads, and the owner's own stays apart.
    expect(recs.get(plain)).toEqual(["Oppose", null]);
  });
});

describe("tracking", () => {
  it("tracks with one tap, treats a tag as tracking, and can undo", async () => {
    const { getPool } = await import("@/lib/db");
    const { createList, setTracked } = await import("@/lib/actions");
    const { billTags } = await import("@/lib/queries");
    const { listAlerts, recordAlert } = await import("@/lib/alerts");
    const { withTx } = await import("@/lib/db");
    const id = (await getPool().query("insert into bills (bdr_number, bill_number, status, title) values ('1 77', 'AB77', 'Prefiled', 'Test') returning id")).rows[0].id;
    const alert = () => withTx((client) => recordAlert(client, { kind: "status", billId: id, title: "AB77 moved", body: "In Committee", href: "/bills/AB77" }));
    expect(await alert()).toBe(false);
    expect(await setTracked(id, true)).toMatchObject({ ok: true });
    expect(await alert()).toBe(true);
    await createList("Clinics", id);
    const tags = await billTags();
    expect(tags.map((tag) => [tag.name, tag.n])).toEqual([["Clinics", 1], ["Tracked", 1]]);
    expect((await listAlerts())[0].tags.sort()).toEqual(tags.map((tag) => tag.id).sort());
    const off = await setTracked(id, false);
    expect(off.ok && off.removed.length).toBe(2);
    expect(await alert()).toBe(false);
    await setTracked(id, true, off.ok ? off.removed : []);
    expect((await billTags()).every((tag) => tag.n === 1)).toBe(true);
  });
});
