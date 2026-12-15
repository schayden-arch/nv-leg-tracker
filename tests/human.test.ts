import { describe, expect, it } from "vitest";
import { humanFieldsIn } from "@/lib/human";

describe("human fields", () => {
  it("names the workspace fields a scan must not send", () => {
    expect(humanFieldsIn({ bdrNumber: "1-1", Notes: "mine", tasks: [], "saved_view": "A" })).toEqual(["Notes", "tasks", "saved_view"]);
    expect(humanFieldsIn({ aiSummary: "Two sentences.", sentiment: "support" })).toEqual([]);
    expect(humanFieldsIn({ relationship: "Ally", staff_contact: "Pat" })).toEqual(["relationship", "staff_contact"]);
    expect(humanFieldsIn({ highlights: [{ color: "yellow" }], annotation: "keep" })).toEqual(["highlights", "annotation"]);
  });
});
