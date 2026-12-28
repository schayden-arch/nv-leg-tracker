import { describe, expect, it } from "vitest";
import { emptyFilters } from "@/lib/bill-filters";
import { spotIn, trailLabel } from "@/lib/bill-trail";
import { onBeforeMove, settleSaves, trackSave } from "@/lib/pending-saves";

describe("bill trail", () => {
  it("names the list by its filters", () => {
    expect(trailLabel(emptyFilters())).toBe("");
    expect(trailLabel({ ...emptyFilters(), tag: ["Education"] })).toBe("Education");
    expect(trailLabel({ ...emptyFilters(), tag: ["Education"], status: ["Prefiled"] })).toBe("Education, Prefiled");
    expect(trailLabel({ ...emptyFilters(), tag: ["Education", "Labor"], status: ["Prefiled"] })).toBe("Education and 2 more");
    expect(trailLabel({ ...emptyFilters(), committee: ["c1"] }, { c1: "Assembly Judiciary" })).toBe("Assembly Judiciary");
    expect(trailLabel({ ...emptyFilters(), rec: ["Oppose"] })).toBe("Recommended Oppose");
    expect(trailLabel({ ...emptyFilters(), list: "w" }, {}, "Clinics")).toBe("Clinics");
  });
  it("finds the neighbors and stops at both ends", () => {
    const stops = ["/bills/AB1", "/bills/AB7", "/bills/SB2"];
    expect(spotIn(stops, "/bills/AB7")).toEqual({ at: 2, total: 3, prev: "/bills/AB1", next: "/bills/SB2" });
    expect(spotIn(stops, "/bills/AB1")?.prev).toBeNull();
    expect(spotIn(stops, "/bills/SB2")?.next).toBeNull();
    expect(spotIn(stops, "/bills/AB9")).toBeNull();
  });
});

describe("saving before moving", () => {
  it("waits for typed notes and running saves", async () => {
    const seen: string[] = [];
    const off = onBeforeMove(async () => { await new Promise((r) => setTimeout(r, 15)); seen.push("note"); return true; });
    void trackSave(new Promise<void>((r) => setTimeout(() => { seen.push("position"); r(); }, 30)));
    expect(await settleSaves()).toBe(true);
    expect(seen).toEqual(["note", "position"]);
    off();
  });
  it("reports a save that failed or hung", async () => {
    const off = onBeforeMove(async () => false);
    expect(await settleSaves()).toBe(false);
    off();
    const hung = onBeforeMove(() => new Promise<boolean>(() => {}));
    expect(await settleSaves(20)).toBe(false);
    hung();
    expect(await settleSaves()).toBe(true);
  });
});
