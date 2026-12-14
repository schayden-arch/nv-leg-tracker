import Link from "next/link";
import { billHref, formatWhen } from "@/lib/format";
import { calendar } from "@/lib/queries";

const MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];

function monthLabel(month: string) {
  const [year, index] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, index - 1, 1)));
}

function grid(month: string) {
  const [year, index] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, index - 1, 1));
  const start = first.getUTCDay();
  const days = new Date(Date.UTC(year, index, 0)).getUTCDate();
  const cells: Array<number | null> = [...Array(start).fill(null)];
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7) cells.push(null);
  return cells;
}

function dayKey(month: string, day: number) {
  return `${month}-${String(day).padStart(2, "0")}`;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const month = MONTHS.includes(params.month || "") ? params.month! : "2027-02";
  const data = await calendar(month);
  const hearingsByDay = new Map<string, typeof data.hearings>();
  for (const hearing of data.hearings) {
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(hearing.starts_at));
    const list = hearingsByDay.get(key) || [];
    list.push(hearing);
    hearingsByDay.set(key, list);
  }
  const deadlinesByDay = new Map(data.deadlines.map((item) => [item.deadline_date, item]));
  const index = MONTHS.indexOf(month);
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">Pacific time</p>
          <h1>{monthLabel(month)}</h1>
        </div>
        <div className="pager">
          {index > 0 ? <Link href={`/calendar?month=${MONTHS[index - 1]}`}>Previous</Link> : <span />}
          {index < MONTHS.length - 1 ? <Link href={`/calendar?month=${MONTHS[index + 1]}`}>Next</Link> : <span />}
        </div>
      </header>
      <div className="cal-head">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="cal-grid">
        {grid(month).map((day, cell) => {
          if (!day) return <div key={`e-${cell}`} className="cal-day empty" />;
          const key = dayKey(month, day);
          const hearings = hearingsByDay.get(key) || [];
          const deadline = deadlinesByDay.get(key);
          return (
            <div key={key} className="cal-day">
              <strong>{day}</strong>
              {deadline ? <em>{deadline.name}</em> : null}
              {hearings.map((hearing) => (
                <span key={hearing.id}>{hearing.committee.replace(/^(Assembly|Senate) /, "")}</span>
              ))}
            </div>
          );
        })}
      </div>
      <section className="panel">
        <h2>On the docket</h2>
        {data.hearings.length === 0 && data.deadlines.length === 0 ? (
          <p className="quiet">Nothing scheduled this month. Hearings show up when the scan posts committee, date, and time.</p>
        ) : (
          <ul className="stack-list">
            {data.deadlines.map((deadline) => (
              <li key={deadline.name}>
                <div className="deadline">
                  <span className="id">{deadline.deadline_date}</span>
                  <span><strong>{deadline.name}</strong><small>{deadline.description}</small></span>
                </div>
              </li>
            ))}
            {data.hearings.map((hearing) => (
              <li key={hearing.id}>
                <div className="deadline">
                  <span className="id">{formatWhen(hearing.starts_at)}</span>
                  <span>
                    <strong>{hearing.committee}</strong>
                    <small>
                      {hearing.type || "Hearing"}
                      {(hearing.agenda as Array<{ bill_number: string | null; bdr_number: string; title: string | null }>).map((item) => (
                        <Link key={item.bdr_number} href={billHref(item)}> {item.bill_number || item.bdr_number}</Link>
                      ))}
                    </small>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
