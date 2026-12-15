import { describe, expect, it } from "vitest";
import { lineCount } from "../scripts/single-line.mjs";

describe("single line text", () => {
  it("counts wrapped lines from client rects and ignores a taller tap target", () => {
    expect(lineCount([{ top: 10, width: 40, height: 14 }])).toBe(1);
    expect(lineCount([
      { top: 10, width: 20, height: 14 },
      { top: 11, width: 18, height: 14 },
    ])).toBe(1);
    expect(lineCount([
      { top: 10, width: 28, height: 14 },
      { top: 26, width: 12, height: 14 },
    ])).toBe(2);
    expect(lineCount([{ top: 0, width: 0, height: 0 }])).toBe(0);
  });
});
