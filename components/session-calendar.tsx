"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { clip, dayKey, marksFor, monthGrid, monthOf, type CalDeadline, type CalHearing, type CalTask } from "@/lib/calendar";
import { billHref, billLabel, formatDay, formatWhen, hearingDay, pacificToday } from "@/lib/format";

export function SessionCalendar({ hearings, deadlines, tasks }: { hearings: CalHearing[]; deadlines: CalDeadline[]; tasks: CalTask[] }) {
  const today = pacificToday();
  const opening = monthOf(today);
  const [cursor, setCursor] = useState(opening);
  const [turn, setTurn] = useState("");
  const [selected, setSelected] = useState(today);
  const cells = monthGrid(cursor.year, cursor.month, today);
  const marks = useMemo(() => marksFor(hearings, deadlines, tasks, hearingDay), [hearings, deadlines, tasks]);
  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, "0")}`;
  const label = new Date(cursor.year, cursor.month, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
  const dayHearings = hearings.filter((hearing) => hearingDay(hearing) === selected);
  const dayDeadlines = deadlines.filter((item) => item.deadline_date.slice(0, 10) === selected);
  const dayTasks = tasks.filter((task) => task.due?.slice(0, 10) === selected);
  const phoneDays = cells.filter((cell) => !cell.muted && (marks.get(cell.key) || []).length > 0);

  function shift(by: number) {
    setTurn(by > 0 ? "turn-next" : "turn-back");
    const next = new Date(cursor.year, cursor.month + by, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  }

  return (
    <div className="grid-2">
      <div className="card cal-month">
        <div className="cal-nav">
          <button type="button" className="btn btn-sm" onClick={() => shift(-1)}>Previous</button>
          <strong key={label} className={turn}>{label}</strong>
          <button type="button" className="btn btn-sm" onClick={() => { const now = monthOf(pacificToday()); setCursor(now); setSelected(pacificToday()); }}>Today</button>
          <button type="button" className="btn btn-sm" onClick={() => shift(1)}>Next</button>
        </div>
        <div className={`cal-grid ${turn}`} key={monthPrefix}>
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="cal-head">{day}</div>)}
          {cells.map((cell) => {
            const dayMarks = marks.get(cell.key) || [];
            const shown = clip(dayMarks);
            return (
              <button key={cell.key} type="button" className={`cal-day ${cell.muted ? "muted-day" : ""} ${cell.today ? "today" : ""} ${cell.key === selected ? "on" : ""}`} onClick={() => setSelected(cell.key)}>
                <span className="cal-num">{cell.date}</span>
                {shown.shown.map((mark) => <span key={`${mark.kind}-${mark.label}`} className={`cal-ev ${mark.kind}`}>{mark.label}</span>)}
                {shown.more > 0 ? <span className="cal-more">+{shown.more} more</span> : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="stack">
        <section className="card cal-phone">
          <h2>This month</h2>
          {phoneDays.length === 0 ? <p className="muted">Nothing scheduled this month.</p> : phoneDays.map((cell) => (
            <div key={cell.key}>
              <h3>{formatDay(cell.key)}{cell.today ? " · Today" : ""}</h3>
              <DayList hearings={hearings.filter((hearing) => hearingDay(hearing) === cell.key)} deadlines={deadlines.filter((item) => item.deadline_date.slice(0, 10) === cell.key)} tasks={tasks.filter((task) => task.due?.slice(0, 10) === cell.key)} />
            </div>
          ))}
        </section>
        <section className="card day-agenda">
          <h2>{selected === today ? "Today" : formatDay(selected)}</h2>
          <DayList hearings={dayHearings} deadlines={dayDeadlines} tasks={dayTasks} />
        </section>
        <section className="card">
          <h2>Deadlines</h2>
          <ul className="list">{deadlines.map((item) => <li key={item.name} className="list-row"><span className="main-text"><strong>{item.name}</strong><small>{formatDay(item.deadline_date)}</small></span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}

function DayList({ hearings, deadlines, tasks }: { hearings: CalHearing[]; deadlines: CalDeadline[]; tasks: CalTask[] }) {
  if (hearings.length + deadlines.length + tasks.length === 0) return <p className="muted">Nothing scheduled.</p>;
  return (
    <div className="stack">
      {hearings.map((hearing) => (
        <article key={hearing.id} className="cal-block hearing">
          <strong><Link href={`/hearings/${hearing.id}`}>{hearing.committee}</Link></strong>
          <p className="muted">{formatWhen(hearing.starts_at)} · {hearing.type || hearing.event || "Hearing"}</p>
          <ul className="list">
            {hearing.agenda.map((bill) => (
              <li key={bill.id || bill.bdr_number} className="list-row">
                <Link href={bill.id ? `/hearings/${hearing.id}` : billHref(bill)}>{billLabel(bill)}</Link>
                <span className="main-text">{bill.title || "Untitled"}{bill.yours ? " · Yours" : ""}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
      {deadlines.map((item) => <p key={item.name} className="cal-block deadline"><strong>{item.name}</strong> {item.description}</p>)}
      {tasks.map((task) => <p key={task.id} className="cal-block task">{task.title}</p>)}
    </div>
  );
}

export function selectedDayKey(date: Date) {
  return dayKey(date);
}
