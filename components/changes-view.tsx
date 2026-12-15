"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DayBars } from "@/components/charts";
import { EmptyState } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import type { ActivityDay, ActivityItem } from "@/lib/queries";

const KINDS = [
  { key: "status", name: "Status", color: "#6236ff" },
  { key: "hearing", name: "Hearings", color: "#0284c7" },
  { key: "vote", name: "Votes", color: "#d97706" },
  { key: "news", name: "News", color: "#0f766e" },
  { key: "notes", name: "Notes", color: "#db2777" },
] as const;

type Kind = (typeof KINDS)[number]["key"];

export function ChangesView({ days, selected, rows }: { days: ActivityDay[]; selected: string | null; rows: ActivityItem[] }) {
  const router = useRouter();
  const [on, setOn] = useState<Kind[]>(KINDS.map((item) => item.key));
  const keys = KINDS.filter((item) => on.includes(item.key));
  const data = useMemo(
    () => days.map((day) => {
      const next: Record<string, number | string> = { day: day.day };
      for (const item of KINDS) next[item.key] = on.includes(item.key) ? day[item.key] : 0;
      return next;
    }),
    [days, on],
  );
  const shown = rows.filter((row) => on.includes(row.kind));
  function toggle(kind: Kind) {
    setOn((current) => (current.includes(kind) ? current.filter((item) => item !== kind) : [...current, kind]));
  }
  return (
    <div className="stack">
      <section className="card glass">
        <div className="card-head">
          <h2>Activity</h2>
          <span className="sub">Status, hearings, votes, news, and notes. Request dates and the bulk import are left out.</span>
        </div>
        <div className="card-body">
          <div className="row wrap" style={{ marginBottom: 8 }}>
            {KINDS.map((item) => (
              <button key={item.key} type="button" className={`chip ${on.includes(item.key) ? "on" : ""}`} onClick={() => toggle(item.key)}>
                <i style={{ width: 8, height: 8, borderRadius: 3, background: item.color, display: "inline-block" }} /> {item.name}
              </button>
            ))}
          </div>
          {days.length === 0 || keys.length === 0 ? (
            <EmptyState title="No activity in this cut">Status changes, hearings, votes, news, and notes will stack here by day.</EmptyState>
          ) : (
            <DayBars data={data} keys={keys.map((item) => ({ ...item }))} selected={selected} onSelect={(day) => router.push(`/changes?day=${day}`)} height={240} />
          )}
        </div>
      </section>
      <section className="card">
        <div className="card-head">
          <h2>{selected || "Pick a day"}</h2>
          <span className="sub">{shown.length.toLocaleString()} events</span>
        </div>
        <div className="card-body flush">
          {shown.length === 0 ? (
            <EmptyState title="Nothing on this day">Choose another day, or turn a type back on.</EmptyState>
          ) : (
            <ul className="log">
              {shown.map((row) => {
                const tone = KINDS.find((item) => item.key === row.kind);
                const body = (
                  <>
                    <span className="pill" style={{ ["--c" as string]: tone?.color }}>{tone?.name}</span>
                    <span>
                      <strong>{row.title}</strong>
                      {row.detail ? <small style={{ display: "block" }}>{row.detail}</small> : null}
                    </span>
                    <small>{formatWhen(row.happenedAt)}</small>
                  </>
                );
                return row.href ? (
                  <li key={row.id}><a href={row.href} style={{ display: "contents", color: "inherit" }}>{body}</a></li>
                ) : (
                  <li key={row.id}>{body}</li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
