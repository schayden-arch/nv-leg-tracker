import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { databaseUrl, testAdminUrl } from "./db";

describe("test database url", () => {
  const previous = process.env.TEST_DATABASE_URL;

  afterEach(() => {
    if (previous === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = previous;
  });

  it("reads TEST_DATABASE_URL and points a throwaway database at the same server", () => {
    process.env.TEST_DATABASE_URL = "postgres://nvleg:nvleg@localhost:5432/postgres";
    expect(testAdminUrl()).toBe("postgres://nvleg:nvleg@localhost:5432/postgres");
    expect(databaseUrl("nvleg_desk")).toBe("postgres://nvleg:nvleg@localhost:5432/nvleg_desk");
  });

  it("creates throwaway databases as the test role", () => {
    const sources = readdirSync("tests")
      .filter((name) => name.endsWith(".ts") && name !== "db-url.test.ts")
      .map((name) => readFileSync(`tests/${name}`, "utf8"));
    expect(sources.some((source) => source.includes("sudo"))).toBe(false);
    expect(readFileSync("tests/db.ts", "utf8")).toContain("TEST_DATABASE_URL");
  });
});
