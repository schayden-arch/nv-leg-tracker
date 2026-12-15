import { describe, expect, it } from "vitest";
import { billLabel, stepperState } from "@/lib/format";

describe("bill labels and the status stepper", () => {
  it("shows BDR plus the number, and a numbered bill as its number", () => {
    expect(billLabel({ bill_number: null, bdr_number: "54" })).toBe("BDR 54");
    expect(billLabel({ bill_number: "AB104", bdr_number: "54" })).toBe("AB104");
  });

  it("keeps the furthest real step and a terminal badge for Died, Vetoed, and Withdrawn", () => {
    const died = stepperState("Died", ["BDR", "Prefiled", "Introduced", "Died"]);
    expect(died.terminal).toBe("Died");
    expect(died.steps[died.furthest]).toBe("Introduced");
    expect(died.steps).not.toContain("Died");
    expect(stepperState("Vetoed", ["BDR", "Signed", "Vetoed"]).steps[stepperState("Vetoed", ["BDR", "Signed", "Vetoed"]).furthest]).toBe("Signed");
    expect(stepperState("Withdrawn", ["Withdrawn"]).furthest).toBe(-1);
    expect(stepperState("In Committee", ["BDR", "Introduced", "In Committee"]).terminal).toBeNull();
  });
});
