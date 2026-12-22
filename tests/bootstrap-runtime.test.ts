import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bootstrapPreview, findBootstrapRoot } from "@/lib/bootstrap-db";

describe("production bootstrap", () => {
  it("never lets instrumentation throw a raw 500", () => {
    const source = readFileSync("instrumentation.ts", "utf8");
    expect(source).toContain("catch (error)");
    expect(source).not.toContain("throw new Error");
    expect(source).not.toContain("database migrate failed");
  });

  it("finds the repo root that holds migrations", () => {
    expect(findBootstrapRoot(process.cwd())).toBe(process.cwd());
    expect(findBootstrapRoot("/tmp")).toBeNull();
  });

  it("treats preview stages as skippable", () => {
    const previousStage = process.env.APP_STAGE;
    const previousVercel = process.env.VERCEL_ENV;
    process.env.APP_STAGE = "preview";
    process.env.VERCEL_ENV = "";
    expect(bootstrapPreview()).toBe(true);
    if (previousStage === undefined) delete process.env.APP_STAGE;
    else process.env.APP_STAGE = previousStage;
    if (previousVercel === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previousVercel;
  });
});
