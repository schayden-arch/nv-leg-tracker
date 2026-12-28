import { describe, expect, it } from "vitest";
import { applyFilters, boardColumns, boardGroup, boardValue, compareBills, nextHearing, filtersToQuery, parseExplorerView, parseFilters, type FilterBill } from "../lib/bill-filters";

function bill(patch: Partial<FilterBill> = {}): FilterBill {
  return {
    id: "1", bdr: "1", num: "AB1", title: "One", requester: null, house: "Assembly", rtype: null,
    status: "Introduced", fiscal: null, gov: false, requested: null, priority: null, position: null,
    sponsorId: null, sponsor: null, party: null, committee: null, committeeId: null, tags: [], lists: [],
    ...patch,
  };
}

describe("bills explorer model", () => {
  it("sorts by the next hearing day and ignores a request date", () => {
    const early = bill({ id: "a", hearings: ["2027-02-05", "2027-03-01"], requested: "2026-01-01" });
    const later = bill({ id: "b", hearings: ["2027-04-02"], requested: "2025-01-01" });
    const none = bill({ id: "c", hearings: [], requested: "2024-01-01" });
    expect(nextHearing(early)).toBe("2027-02-05");
    expect(compareBills(early, later, "hearing")).toBeLessThan(0);
    expect(compareBills(none, early, "hearing")).toBeGreaterThan(0);
  });

  it("groups a board by position, priority, or stage and never by status", () => {
    expect(boardGroup("status")).toBe("position");
    expect(boardGroup("priority")).toBe("priority");
    expect(boardGroup("stage")).toBe("stage");
    expect(boardColumns("stage")).toEqual(["Watching", "Working", "Ready", "Done", "Unset"]);
    expect(boardValue(bill({ stage: "Working" }), "stage")).toBe("Working");
    expect(boardValue(bill({ position: null }), "position")).toBe("Unset");
  });

  it("reads the view, sort, and grouping from the url", () => {
    const parsed = parseExplorerView(new URLSearchParams("view=kanban&sort=hearing&dir=desc&group=stage"));
    expect(parsed).toEqual({ view: "kanban", sort: "hearing", dir: "desc", group: "stage" });
    expect(parseExplorerView({ view: "nope", sort: "nope" }).view).toBe("table");
  });

  it("filters by the recommended position apart from the owner's own", () => {
    const rows = [bill({ id: "a", rec: "Oppose" }), bill({ id: "b", rec: "Support", position: "Oppose" }), bill({ id: "c", rec: "Watch" })];
    const ids = (query: string) => applyFilters(rows, parseFilters(new URLSearchParams(query))).map((row) => row.id);
    expect(ids("rec=Oppose")).toEqual(["a"]);
    expect(ids("rec=Oppose,Support")).toEqual(["a", "b"]);
    expect(ids("position=Oppose")).toEqual(["b"]);
    expect(filtersToQuery(parseFilters(new URLSearchParams("rec=Oppose")))).toBe("rec=Oppose");
  });
});
