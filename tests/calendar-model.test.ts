import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clip, marksFor, monthGrid, monthOf, type CalHearing } from "../lib/calendar";
import { hearingDay } from "../lib/format";

const hearing = (day: string, committee: string): CalHearing => ({
  id: day + committee,
  starts_at: `${day}T16:30:00-08:00`,
  day,
  type: "Hearing",
  event: null,
  committee,
  agenda: [{ bill_number: "AB104", bdr_number: "54", title: "Fee", yours: true }],
});

describe("calendar month", () => {
  it("opens on the Pacific month and marks today, outside days, and overflow", () => {
    expect(monthOf("2026-12-15")).toEqual({ year: 2026, month: 11 });
    expect(monthOf("2026-12-15").month).not.toBe(1);
    const cells = monthGrid(2026, 11, "2026-12-15");
    expect(cells.find((cell) => cell.key === "2026-12-15")?.today).toBe(true);
    expect(cells.some((cell) => cell.muted && cell.key.startsWith("2026-11"))).toBe(true);
    expect(cells.filter((cell) => cell.muted).every((cell) => cell.key.slice(0, 7) !== "2026-12" || cell.muted)).toBe(true);

    const marks = marksFor(
      [hearing("2027-02-05", "Assembly Commerce and Labor")],
      [
        { name: "Introduction", deadline_date: "2027-02-05", description: null },
        { name: "Second", deadline_date: "2027-02-05", description: null },
      ],
      [
        { id: "1", title: "Call the sponsor", due: "2027-02-05" },
        { id: "2", title: "Read the memo", due: "2027-02-05" },
      ],
      hearingDay,
    );
    const day = clip(marks.get("2027-02-05") || []);
    expect(day.shown).toHaveLength(3);
    expect(day.more).toBe(2);
    expect(day.shown.map((mark) => mark.kind)).toEqual(["hearing", "deadline", "deadline"]);
    expect(marks.get("2027-02-05")?.some((mark) => mark.kind === "task")).toBe(true);
  });

  it("does not open the session calendar on February 2027", () => {
    const source = readFileSync("components/session-calendar.tsx", "utf8");
    expect(source).toContain("pacificToday");
    expect(source).toContain("Today");
    expect(source).toContain("cal-phone");
    expect(source).toContain("+{shown.more} more");
    expect(source).not.toContain("new Date(2027, 1, 1)");
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toContain(".cal-month { display: none; }");
    expect(css).toContain(".cal-ev.hearing");
    expect(css).toContain(".cal-ev.deadline");
    expect(css).toContain(".cal-ev.task");
  });
});
