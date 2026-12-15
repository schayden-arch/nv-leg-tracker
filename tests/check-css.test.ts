import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("css check", () => {
  it("fails when a class is defined twice or a used class has no rule", () => {
    const output = execSync("node scripts/check-css.mjs --self-test", { encoding: "utf8" });
    expect(output).toContain("css self-test ok");
  });

  it("accepts the app stylesheet and runs before the build", () => {
    const output = execSync("node scripts/check-css.mjs", { encoding: "utf8" });
    expect(output).toContain("css ok");
    const build = JSON.parse(readFileSync("package.json", "utf8")).scripts.build as string;
    expect(build.startsWith("node scripts/check-css.mjs")).toBe(true);
  });
});