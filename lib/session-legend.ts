import { SESSION, daysUntil, formatDay } from "@/lib/format";

export const TRACKING_STARTED = "2026-12-01";

export type TrackMark = { date: string; label: string; color?: string };

export function sessionMarks(deadlines: Array<{ name: string; deadline_date: string }>): TrackMark[] {
  const start = TRACKING_STARTED;
  const end = SESSION.sineDie;
  return [
    { date: SESSION.stateOfTheState, label: "State of the State", color: "#059669" },
    ...deadlines
      .filter((item) => item.deadline_date >= start && item.deadline_date <= end)
      .map((item) => ({
        date: item.deadline_date,
        label: item.name.replace(/^Legislator BDR deadline /, "BDR cutoff ").replace(/ \(day 120\)/, ""),
        color: item.name.startsWith("Session convenes") ? "#6236ff" : item.name.startsWith("Sine die") ? "#e11d48" : "#d97706",
      })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}

export function sessionLegend(marks: TrackMark[], today: string): TrackMark[] {
  return [...marks, { date: today, label: "Today", color: "#0b1020" }].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    if (a.label === "Today") return -1;
    if (b.label === "Today") return 1;
    return a.label.localeCompare(b.label);
  });
}

export function sessionFoot(now = new Date()): [string, string, string] {
  const started = `Started tracking ${formatDay(TRACKING_STARTED)}`;
  const convene = formatDay(SESSION.convenes);
  const sine = formatDay(SESSION.sineDie);
  const toConvene = daysUntil(SESSION.convenes, now);
  const toSine = daysUntil(SESSION.sineDie, now);
  const middle = toConvene > 0
    ? `${toConvene} days until session convenes ${convene}`
    : toSine > 0
      ? `${toSine} days until sine die ${sine}`
      : `Sine die was ${sine}`;
  return [started, middle, `Sine die ${sine}`];
}
