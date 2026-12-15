import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("production audit", () => {
  it("has no high or critical issues", () => {
    const raw = execSync("npm audit --omit=dev --json", { encoding: "utf8" });
    const report = JSON.parse(raw) as { metadata?: { vulnerabilities?: { high?: number; critical?: number } } };
    const counts = report.metadata?.vulnerabilities || {};
    expect(counts.high ?? 0).toBe(0);
    expect(counts.critical ?? 0).toBe(0);
  });
});