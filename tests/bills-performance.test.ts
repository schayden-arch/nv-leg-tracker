import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyFilters, emptyFilters, sortBills, type FilterBill } from "../lib/bill-filters";
import { FILTER_DEBOUNCE_MS, visibleWindow } from "../lib/window-rows";

function bill(index: number): FilterBill {
  return {
    id: String(index),
    bdr: `${index}`,
    num: index % 17 === 0 ? null : `AB${index}`,
    title: index % 9 === 0 ? `Occupational licensing ${index}` : `Title ${index}`,
    requester: "Assembly",
    house: "Assembly",
    rtype: "Legislator",
    status: "Introduced",
    fiscal: null,
    gov: false,
    requested: null,
    priority: null,
    position: null,
    sponsorId: null,
    sponsor: "Ada",
    party: "Democratic",
    committee: null,
    committeeId: null,
    tags: [],
    lists: [],
  };
}

describe("bills page performance", () => {
  it("debounces the text filter and windows 1,500 rows so a keystroke stays under 50 ms", () => {
    expect(FILTER_DEBOUNCE_MS).toBe(150);
    const bills = Array.from({ length: 1500 }, (_, index) => bill(index));
    const filters = { ...emptyFilters(), q: "licensing" };
    const started = performance.now();
    const matched = sortBills(applyFilters(bills, filters), "number", "asc");
    const windowed = visibleWindow(matched.length, 0, 0, 844, 48);
    const elapsed = performance.now() - started;
    expect(matched.length).toBeGreaterThan(0);
    expect(matched.length).toBeLessThan(200);
    expect(windowed.end - windowed.start).toBeLessThan(40);
    expect(elapsed).toBeLessThan(50);
  });

  it("loads timeline events only when the timeline view is open", () => {
    const page = readFileSync("app/bills/page.tsx", "utf8");
    const explorer = readFileSync("components/bills-explorer.tsx", "utf8");
    expect(page).toContain('query.view === "timeline" ? await sessionTimeline() : null');
    expect(page).not.toContain("sessionTimeline()]");
    expect(explorer).toContain("FILTER_DEBOUNCE_MS");
    expect(explorer).toContain("visibleWindow");
    expect(explorer).toContain("loadTimeline");
  });
});