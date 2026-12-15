import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { hearingDay, pacificDay } from "../lib/format";

describe("Pacific hearing days", () => {
  it("keeps a 4:30 p.m. hearing on the Pacific day, not the next UTC day", () => {
    expect(pacificDay("2027-02-06T00:30:00.000Z")).toBe("2027-02-05");
    expect(pacificDay("2027-02-06T00:00:00.000Z")).toBe("2027-02-05");
    expect(pacificDay("2027-02-05T23:59:00.000Z")).toBe("2027-02-05");
    expect(hearingDay({ starts_at: "2027-02-06T00:30:00.000Z" })).toBe("2027-02-05");
    expect(hearingDay({ starts_at: "2027-02-06T00:30:00.000Z", day: "2027-02-05" })).toBe("2027-02-05");
    const sql = execSync(
      `psql "postgres://nvleg:nvleg@localhost:5432/nvleg" -tA -c "select to_char(timestamptz '2027-02-06 00:30:00+00' at time zone 'America/Los_Angeles', 'YYYY-MM-DD')"`,
      { encoding: "utf8" },
    );
    expect(sql.trim()).toBe("2027-02-05");
  });
});
