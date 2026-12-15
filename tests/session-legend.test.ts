import { describe, expect, it } from "vitest";
import { sessionFoot, sessionLegend, sessionMarks } from "@/lib/session-legend";

const deadlines = [
  { name: "Sine die (day 120)", deadline_date: "2027-05-31" },
  { name: "Legislator BDR deadline before session", deadline_date: "2026-12-10" },
  { name: "Session convenes", deadline_date: "2027-02-01" },
  { name: "Legislator BDR deadline during session", deadline_date: "2027-02-08" },
];

describe("road to sine die", () => {
  it("sorts Today into the calendar instead of leaving it after sine die", () => {
    const legend = sessionLegend(sessionMarks(deadlines), "2026-12-14");
    const labels = legend.map((mark) => mark.label);
    expect(labels.indexOf("Today")).toBeGreaterThan(labels.indexOf("BDR cutoff before session"));
    expect(labels.indexOf("Today")).toBeLessThan(labels.indexOf("State of the State"));
    expect(labels.indexOf("Today")).toBeLessThan(labels.indexOf("Sine die"));
    expect(legend.map((mark) => mark.date)).toEqual([...legend.map((mark) => mark.date)].sort());
    expect(labels.at(-1)).toBe("Sine die");
  });

  it("labels when tracking started, when the session convenes, and sine die", () => {
    expect(sessionFoot(new Date("2026-12-14T20:00:00Z"))).toEqual([
      "Started tracking Dec 1, 2026",
      "49 days until session convenes Feb 1, 2027",
      "Sine die May 31, 2027",
    ]);
  });
});
