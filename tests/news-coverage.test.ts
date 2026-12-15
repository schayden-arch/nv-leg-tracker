import { describe, expect, it } from "vitest";
import { jobDelayMinutes, pickBillBatch } from "@/lib/news/coverage";
import type { BillRef } from "@/lib/news/match";
import { mapLimited } from "@/lib/news/pool";
import { queryTerms } from "@/lib/news/sources";

const settings = { numberedRefreshHours: 6, bdrRefreshHours: 72 };
const now = new Date("2027-03-01T18:00:00Z");

function bill(id: string, number: string | null, bdr: string): BillRef {
  return { id, bill_number: number, bdr_number: bdr, title: null };
}

describe("per-bill search coverage", () => {
  it("takes a priority or a list first, then the oldest cursor, and includes a BDR term", () => {
    const watchedFresh = bill("watched", "AB10", "10-1");
    const watchedOld = bill("watched-old", "AB11", "11-1");
    const never = bill("never", "AB12", "12-1");
    const older = bill("older", "AB13", "13-1");
    const draft = bill("draft", null, "52-596");
    const meta = new Map([
      ["watched", { watched: true, fetchedAt: new Date(now.getTime() - 7 * 3600000).toISOString() }],
      ["watched-old", { watched: true, fetchedAt: new Date(now.getTime() - 30 * 3600000).toISOString() }],
      ["never", { watched: false, fetchedAt: null }],
      ["older", { watched: false, fetchedAt: new Date(now.getTime() - 48 * 3600000).toISOString() }],
      ["draft", { watched: false, fetchedAt: null }],
    ]);
    const batch = pickBillBatch([never, older, watchedFresh, draft, watchedOld], meta, 3, now, 6, 72);
    expect(batch.map((item) => item.id)).toEqual(["watched-old", "watched", "draft"]);
    expect(queryTerms(batch[2])).toEqual(["BDR 52-596"]);
  });

  it("waits 6 hours for a numbered bill and 72 hours for a BDR", () => {
    const numbered = bill("n", "AB1", "1-1");
    const draft = bill("d", null, "9-2");
    const recent = new Map([
      ["n", { watched: true, fetchedAt: new Date(now.getTime() - 3600000).toISOString() }],
      ["d", { watched: true, fetchedAt: new Date(now.getTime() - 10 * 3600000).toISOString() }],
    ]);
    expect(pickBillBatch([numbered, draft], recent, 12, now, 6, 72)).toEqual([]);
    const stale = new Map([
      ["n", { watched: false, fetchedAt: new Date(now.getTime() - 7 * 3600000).toISOString() }],
      ["d", { watched: false, fetchedAt: new Date(now.getTime() - 80 * 3600000).toISOString() }],
    ]);
    expect(pickBillBatch([numbered, draft], stale, 12, now, 6, 72).map((item) => item.id).sort()).toEqual(["d", "n"]);
    expect(jobDelayMinutes("AB104", true, 30, settings)).toBe(6 * 60);
    expect(jobDelayMinutes("BDR 52-596", true, 30, settings)).toBe(72 * 60);
    expect(jobDelayMinutes("", false, 45, settings)).toBe(45);
  });

  it("searches more than 12 distinct bills across 10 runs", () => {
    const bills = Array.from({ length: 40 }, (_, index) => bill(`b${String(index).padStart(2, "0")}`, `AB${index + 1}`, `2-${index + 1}`));
    const fetched = new Map<string, string>();
    const seen = new Set<string>();
    const first = new Set<string>();
    let clock = now;
    for (let run = 0; run < 10; run += 1) {
      const meta = new Map(bills.map((item) => [item.id, { watched: Number(item.id.slice(1)) < 2, fetchedAt: fetched.get(item.id) ?? null }]));
      const batch = pickBillBatch(bills, meta, 12, clock, 6, 72);
      if (run === 0) {
        expect(batch).toHaveLength(12);
        for (const item of batch) first.add(item.id);
      }
      if (run === 1) {
        expect(batch.length).toBeGreaterThan(0);
        expect(batch.every((item) => !first.has(item.id))).toBe(true);
      }
      for (const item of batch) {
        seen.add(item.id);
        fetched.set(item.id, clock.toISOString());
      }
      clock = new Date(clock.getTime() + 60 * 1000);
    }
    expect(seen.size).toBeGreaterThan(12);
  });

  it("keeps at most 4 fetches in flight", async () => {
    let active = 0;
    let max = 0;
    await mapLimited(Array.from({ length: 12 }, (_, index) => index), 4, async () => {
      active += 1;
      max = Math.max(max, active);
      await new Promise((resolve) => setTimeout(resolve, 20));
      active -= 1;
    });
    expect(max).toBe(4);
    expect(active).toBe(0);
  });
});
