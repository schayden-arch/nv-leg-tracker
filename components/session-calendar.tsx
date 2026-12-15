"use client";

import { useMemo, useState } from "react";
import { formatWhen, hearingDay } from "@/lib/format";
import type { TaskRow } from "@/lib/workspace";

type Hearing = { id: string; starts_at: string; day?: string; type: string | null; event: string | null; committee: string; agenda: Array<{ bill_number: string | null; bdr_number: string; title: string | null }> };
type Deadline = { name: string; deadline_date: string; description: string | null };

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function SessionCalendar({ hearings, deadlines, tasks }: { hearings: Hearing[]; deadlines: Deadline[]; tasks: TaskRow[] }) {
  const [month, setMonth] = useState(() => new Date(2027, 1, 1));
  const year = month.getFullYear();
  const index = month.getMonth();
  const first = new Date(year, index, 1);
  const start = new Date(year, index, 1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const events = useMemo(() => {
    const map = new Map<string, string[]>();
    const add = (key: string, label: string) => map.set(key, [...(map.get(key) || []), label]);
    for (const hearing of hearings) add(hearingDay(hearing), hearing.committee);
    for (const deadline of deadlines) add(deadline.deadline_date.slice(0, 10), deadline.name);
    for (const task of tasks) if (task.due) add(task.due.slice(0, 10), task.title);
    return map;
  }, [hearings, deadlines, tasks]);
  const selectedKey = dayKey(new Date(year, index, 15));
  const monthKey = `${year}-${String(index + 1).padStart(2, "0")}`;
  const monthHearings = hearings.filter((hearing) => hearingDay(hearing).startsWith(monthKey));
  return (
    <div className="grid-2">
      <div className="card" style={{ padding: 12 }}>
        <div className="row" style={{ marginBottom: 8 }}>
          <button type="button" className="btn btn-sm" onClick={() => setMonth(new Date(year, index - 1, 1))}>Previous</button>
          <strong style={{ margin: "0 auto" }}>{month.toLocaleString("en-US", { month: "long", year: "numeric" })}</strong>
          <button type="button" className="btn btn-sm" onClick={() => setMonth(new Date(year, index + 1, 1))}>Next</button>
        </div>
        <div className="cal-grid">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="cal-head">{day}</div>)}
          {days.map((day) => {
            const key = dayKey(day);
            const labels = events.get(key) || [];
            return (
              <div key={key} className={`cal-day ${day.getMonth() === index ? "" : "muted-day"} ${key === selectedKey ? "" : ""}`}>
                <span className="cal-num">{day.getDate()}</span>
                {labels.slice(0, 2).map((label) => <span key={label} className="cal-ev">{label}</span>)}
              </div>
            );
          })}
        </div>
      </div>
      <div className="stack">
        <section className="card">
          <h2>Deadlines</h2>
          <ul className="list">{deadlines.map((item) => <li key={item.name}><strong>{item.deadline_date}</strong> {item.name}<small>{item.description}</small></li>)}</ul>
        </section>
        <section className="card">
          <h2>Hearings this month</h2>
          {monthHearings.length === 0 ? <p className="muted">No hearings loaded for this month. Agendas arrive through the ingest API.</p> : monthHearings.map((hearing) => (
            <article key={hearing.id} style={{ marginBottom: 10 }}>
              <strong>{hearing.committee}</strong>
              <p className="muted">{formatWhen(hearing.starts_at)} · {hearing.type || hearing.event || "Hearing"}</p>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
