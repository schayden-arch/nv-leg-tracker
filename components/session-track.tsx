"use client";

import { SESSION, pacificToday } from "@/lib/format";
import { sessionTrackMode, usePhone } from "@/lib/mobile";
import { TRACKING_STARTED, sessionFoot, sessionLegend, sessionMarks } from "@/lib/session-legend";

function shortDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function SessionTrack({ deadlines }: { deadlines: Array<{ name: string; deadline_date: string }> }) {
  const start = TRACKING_STARTED;
  const end = SESSION.sineDie;
  const span = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  const at = (day: string) => Math.min(100, Math.max(0, ((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / span) * 100));
  const today = pacificToday();
  const mode = sessionTrackMode(usePhone() ? 390 : 1440);
  const marks = sessionMarks(deadlines);
  const legend = sessionLegend(marks, today);
  return (
    <div data-track={mode}>
      <div className="session-track" aria-hidden="true" hidden={mode === "list"}>
        <span className="rail-line" />
        <span className="rail-fill" style={{ ["--w" as string]: `${at(today)}%` }} />
        {marks.map((mark) => (
          <span key={mark.date + mark.label} className="mark" style={{ ["--at" as string]: `${at(mark.date)}%`, ["--c" as string]: mark.color }}>
            <i />
          </span>
        ))}
        <span className="mark" style={{ ["--at" as string]: `${at(today)}%`, ["--c" as string]: "#0b1020" }}>
          <i className="today-dot" />
        </span>
      </div>
      <ul className="track-legend">
        {legend.map((mark) => (
          <li key={mark.date + mark.label}><strong>{mark.label}</strong><small>{shortDay(mark.date)}</small></li>
        ))}
      </ul>
      <div className="row wrap muted track-foot">
        {sessionFoot().map((line) => <span key={line}>{line}</span>)}
      </div>
    </div>
  );
}
