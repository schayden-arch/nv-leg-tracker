import { describe, expect, it } from "vitest";
import { billNumberPattern, matchBills, significantTokens } from "@/lib/news/match";

const bills = [
  { id: "ab", bill_number: "AB104", bdr_number: "52-596", title: "Revises provisions relating to occupational licensing boards" },
  { id: "bdr", bill_number: null, bdr_number: "26-743", title: "Short title" },
];

describe("bill matching", () => {
  it("matches a compact, spaced, or long bill number and ignores a different number", () => {
    expect(billNumberPattern("AB104")?.test("The story covers AB 104 today")).toBe(true);
    expect(billNumberPattern("AB104")?.test("Assembly Bill AB104")).toBe(true);
    expect(billNumberPattern("AB104")?.test("AB1040 is a different bill")).toBe(false);
  });

  it("requires a date on or after the cutoff, and prefers a bill number over a keyword", () => {
    const text = "AB104 would change occupational licensing boards";
    expect(matchBills(text, bills, "2025-04-01", "2026-11-01")).toEqual([]);
    expect(matchBills(text, bills, null, "2026-11-01")).toEqual([]);
    expect(matchBills(text, bills, "2026-12-02", "2026-11-01")).toEqual([{ id: "ab", match: "bill_number" }]);
  });

  it("matches a BDR and a keyword pair", () => {
    expect(matchBills("See BDR 26-743 for the draft", bills, "2026-12-01", "2026-11-01")).toEqual([{ id: "bdr", match: "bdr_number" }]);
    const tokens = significantTokens(bills[0].title);
    expect(tokens).toContain("occupational");
    expect(matchBills("A look at occupational licensing boards in Carson City", bills, "2026-12-01", "2026-11-01")).toEqual([{ id: "ab", match: "keyword" }]);
    const common = Array.from({ length: 12 }, (_, index) => ({ id: `h${index}`, bill_number: null, bdr_number: `1-${index}`, title: "Revises provisions relating to health care for children" }));
    const unique = { id: "u", bill_number: "SB44", bdr_number: "9-1", title: "Revises provisions relating to the Carson Water Subconservancy District" };
    expect(matchBills("ICE detention threatens health care for children", [...common, unique], "2026-12-01", "2026-11-01")).toEqual([]);
    expect(matchBills("The Carson Water Subconservancy District asked for funding", [...common, unique], "2026-12-01", "2026-11-01")).toEqual([{ id: "u", match: "keyword" }]);
  });
});
