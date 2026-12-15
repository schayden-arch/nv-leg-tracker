import { describe, expect, it } from "vitest";
import { matchLegislator, normalizePersonName } from "../lib/names";

describe("legislator names", () => {
  it("matches a normalized name or an alias, and does not guess from a last name", () => {
    const people = [
      { id: "jane", name: "Jane Q. Public", aliases: ["J. Q. Public"] },
      { id: "erica", name: "Erica P. Roth" },
    ];
    expect(normalizePersonName("Jane Q. Public, Jr.")).toBe("jane q public");
    expect(matchLegislator("Jane Q Public Jr.", people)).toBe("jane");
    expect(matchLegislator("J. Q. Public", people)).toBe("jane");
    expect(matchLegislator("Roth", people)).toBeNull();
    expect(matchLegislator("Public", people)).toBeNull();
  });
});
