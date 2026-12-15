"use client";

import { SESSION, daysUntil, pacificToday } from "@/lib/format";
import { sessionTrackMode, usePhone } from "@/lib/mobile";

type Mark = { date: string; label: string; color?: string };

function shortDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function SessionTrack({ deadlines }: { deadlines: Array<{ name: string; deadline_date: string }> }) {
  const start = "2026-12-01";
  const end = SESSION.sineDie;
  const span = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  const at = (day: string) => Math.min(100, Math.max(0, ((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / span) * 100));
  const today = pacificToday();
  const mode = sessionTrackMode(usePhone() ? 390 : 1440);
  const marks: Mark[] = [
    { date: SESSION.stateOfTheState, label: "State of the State", color: "#059669" },
    ...deadlines
      .filter((d) => d.deadline_date >= start && d.deadline_date <= end)
      .map((d) => ({
        date: d.deadline_date,
        label: d.name.replace(/^Legislator BDR deadline /, "BDR cutoff ").replace(/ \(day 120\)/, ""),
        color: d.name.startsWith("Session convenes") ? "#6236ff" : d.name.startsWith("Sine die") ? "#e11d48" : "#d97706",
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div data-track={mode}>
      <div className="session-track" aria-hidden="true" hidden={mode === "list"}>
        <span className="rail-line" />
        <span className="rail-fill" style={{ width: `${at(today)}%` }} />
        {marks.map((mark) => (
          <span key={mark.date + mark.label} className="mark" style={{ left: `${at(mark.date)}%`, ["--c" as string]: mark.color }}>
            <i />
          </span>
        ))}
        <span className="mark" style={{ left: `${at(today)}%`, ["--c" as string]: "#0b1020" }}>
          <i style={{ width: 10, height: 10, background: "#0b1020", boxShadow: "0 0 0 4px rgba(11,16,32,0.12)" }} />
        </span>
      </div>
      <ul className="track-legend">
        {marks.map((mark) => (
          <li key={mark.date + mark.label}><strong>{mark.label}</strong><small>{shortDay(mark.date)}</small></li>
        ))}
        <li><strong>Today</strong><small>{shortDay(today)}</small></li>
      </ul>
      <div className="row wrap muted track-foot">
        <span>Dec 1, 2026</span>
        <span>{daysUntil(SESSION.convenes) > 0 ? `${daysUntil(SESSION.convenes)} days to convene · ${daysUntil(SESSION.sineDie)} days to sine die` : `${Math.max(0, daysUntil(SESSION.sineDie))} days to sine die`}</span>
        <span>May 31, 2027</span>
      </div>
    </div>
  );
}
