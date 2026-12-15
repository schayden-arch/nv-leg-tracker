import { describe, expect, it } from "vitest";
import { gutterFaults, startFault } from "../scripts/gutters.mjs";

describe("page gutters", () => {
  const page = { left: 10, right: 380 };

  it("fails a bill card that is inset on the left and flush on the right", () => {
    const faults = gutterFaults([{ name: "li.bill-card", left: 50, right: 380, parent: 1 }], page.left, page.right);
    expect(faults.some((fault) => fault.startsWith("gutter 40.0px left"))).toBe(true);
  });

  it("passes blocks that share the page edges and their siblings' left edge", () => {
    const blocks = [
      { name: "div.filterbar", left: 10, right: 380, parent: 2 },
      { name: "div.view-save", left: 10, right: 380, parent: 2 },
      { name: "li.bill-card", left: 10, right: 380, parent: 3 },
    ];
    expect(gutterFaults(blocks, page.left, page.right)).toEqual([]);
  });

  it("fails when a block's left edge differs from its sibling by more than 2px", () => {
    const faults = gutterFaults([
      { name: "div.filterbar", left: 10, right: 380, parent: 2 },
      { name: "div.view-save", left: 24, right: 366, parent: 2 },
    ], page.left, page.right);
    expect(faults.some((fault) => fault.includes("left edge"))).toBe(true);
  });

  it("allows a 2px difference and rejects the next pixel", () => {
    expect(gutterFaults([{ name: "header.page-head", left: 12, right: 378, parent: 1 }], page.left, page.right)).toEqual([]);
    expect(gutterFaults([
      { name: "div.filterbar", left: 10, right: 380, parent: 2 },
      { name: "div.view-save", left: 12, right: 378, parent: 2 },
    ], page.left, page.right).some((fault) => fault.includes("left edge"))).toBe(false);
    expect(gutterFaults([
      { name: "div.filterbar", left: 10, right: 380, parent: 2 },
      { name: "div.view-save", left: 12.2, right: 377.8, parent: 2 },
    ], page.left, page.right).some((fault) => fault.includes("left edge"))).toBe(true);
  });

  it("fails when the save row starts further left than the filter row", () => {
    expect(startFault("save row", 10, "filter row", 23)).toMatch(/starts 13\.0px/);
    expect(startFault("save row", 23, "filter row", 23)).toBe("");
    expect(startFault("save row", 23, "filter row", 25)).toBe("");
  });
});
