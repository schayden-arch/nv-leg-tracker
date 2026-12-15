import { SESSION, daysUntil, pacificToday } from "@/lib/format";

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
  const stagger = marks.map((_, index) => (index % 2 === 0 ? 0 : 1));
  return (
    <div>
      <div className="session-track" style={{ height: 92 }}>
        <span className="rail-line" style={{ top: 44 }} />
        <span className="rail-fill" style={{ top: 44, width: `${at(today)}%` }} />
        {marks.map((mark, index) => (
          <span key={mark.date + mark.label} className="mark" style={{ left: `${at(mark.date)}%`, ["--c" as string]: mark.color }}>
            <span style={{ top: stagger[index] ? 0 : 14 }}>{mark.label}</span>
            <i style={{ marginTop: 38 }} />
            <small style={{ top: 62 }}>{shortDay(mark.date)}</small>
          </span>
        ))}
        <span className="mark" style={{ left: `${at(today)}%`, ["--c" as string]: "#0b1020" }}>
          <i style={{ marginTop: 40, width: 10, height: 10, background: "#0b1020", boxShadow: "0 0 0 4px rgba(11,16,32,0.12)" }} />
          <small style={{ top: 74, color: "#0b1020", fontWeight: 650 }}>Today</small>
        </span>
      </div>
      <div className="row muted" style={{ marginTop: 20, fontSize: 12.5, justifyContent: "space-between" }}>
        <span>Dec 1, 2026</span>
        <span>{daysUntil(SESSION.convenes) > 0 ? `${daysUntil(SESSION.convenes)} days to convene · ${daysUntil(SESSION.sineDie)} days to sine die` : `${Math.max(0, daysUntil(SESSION.sineDie))} days to sine die`}</span>
        <span>May 31, 2027</span>
      </div>
    </div>
  );
}
