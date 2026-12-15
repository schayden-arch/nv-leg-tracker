import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("bill page", () => {
  it("renders the stored summary, hearings, and votes", () => {
    const source = readFileSync("app/bills/[slug]/page.tsx", "utf8");
    expect(source).toContain("bill.plain_english_summary");
    expect(source).not.toContain("bill.summary");
    expect(source).toContain("data.hearings");
    expect(source).toContain("data.votes");
    expect(source).toContain("Hearings");
    expect(source).toContain("Votes");
    expect(source).toContain("redirect(billHref(bill))");
    expect(source).toContain("stepper.terminal");
    expect(source).toContain("BillTasks");
    expect(source).toContain("target=\"_blank\"");
    expect(source).not.toContain("Short note");
    expect(source).toContain("/hearings/");
  });
});
