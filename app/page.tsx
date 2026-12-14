import Link from "next/link";
import { SESSION, STATUS_ORDER, billHref, countdownLabel, daysUntil, formatDay, formatWhen } from "@/lib/format";
import { dashboard } from "@/lib/queries";

export default async function HomePage() {
  const data = await dashboard();
  const counts = new Map(data.status.map((row) => [row.status, row.n]));
  const total = data.status.reduce((sum, row) => sum + row.n, 0) || 1;
  const marks = [
    { label: "State of the State", date: SESSION.stateOfTheState, note: "Governor's address" },
    { label: "Session convenes", date: SESSION.convenes, note: "Day 1 · Article 4" },
    { label: "Sine die", date: SESSION.sineDie, note: "Day 120 · midnight" },
  ];
  return (
    <>
      <section className="hero">
        <div>
          <p className="kicker">Carson City · 2027</p>
          <h1>The session, before it starts.</h1>
          <p className="lede">
            {data.totals.bills ?? 0} bills and BDRs on the desk, {data.totals.numbered ?? 0} already numbered.
            Fiscal notes on {data.totals.fiscal_yes ?? 0}. Governor agenda still empty.
          </p>
        </div>
        <dl className="counts">
          <div><dt>Signals</dt><dd>{data.totals.signals ?? 0}</dd></div>
          <div><dt>Hearings</dt><dd>{data.totals.hearings ?? 0}</dd></div>
          <div><dt>Open tasks</dt><dd>{data.openTasks}</dd></div>
          <div><dt>Gov. agenda</dt><dd>{data.totals.agenda ?? 0}</dd></div>
        </dl>
      </section>

      <section className="clocks">
        {marks.map((mark) => {
          const days = daysUntil(mark.date);
          return (
            <article key={mark.date}>
              <p>{mark.label}</p>
              <strong>{countdownLabel(days)}</strong>
              <span>{formatDay(mark.date)} · {mark.note}</span>
            </article>
          );
        })}
      </section>

      <section className="split">
        <div className="panel">
          <header className="panel-head">
            <h2>By status</h2>
            <Link href="/bills">All bills</Link>
          </header>
          <div className="bar" aria-hidden="true">
            {STATUS_ORDER.map((status) => {
              const n = counts.get(status) ?? 0;
              if (!n) return null;
              return <span key={status} data-status={status} style={{ width: `${(n / total) * 100}%` }} title={`${status} ${n}`} />;
            })}
          </div>
          <ul className="legend">
            {STATUS_ORDER.map((status) => (
              <li key={status}>
                <Link href={`/bills?status=${encodeURIComponent(status)}`}>
                  <i data-status={status} />
                  {status}
                  <b>{counts.get(status) ?? 0}</b>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <header className="panel-head">
            <h2>Priority</h2>
            <span className="quiet">Yours alone</span>
          </header>
          {data.priority.length === 0 ? (
            <p className="quiet">Nothing is marked High or Medium yet. Open a bill and set a priority. The scan cannot.</p>
          ) : (
            <ul className="stack-list">
              {data.priority.map((bill) => (
                <li key={bill.id}>
                  <Link href={billHref(bill)}>
                    <span className="id">{bill.bill_number || bill.bdr_number}</span>
                    <span>{bill.title}</span>
                    <em>{bill.priority}</em>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="split">
        <div className="panel">
          <header className="panel-head">
            <h2>Upcoming hearings</h2>
            <Link href="/calendar">Calendar</Link>
          </header>
          {data.hearings.length === 0 ? (
            <p className="quiet">No hearings on the books. They arrive through the ingest API, keyed by committee and time.</p>
          ) : (
            <ul className="stack-list">
              {data.hearings.map((hearing) => (
                <li key={hearing.id}>
                  <Link href="/calendar">
                    <span className="id">{formatWhen(hearing.starts_at)}</span>
                    <span>{hearing.committee}</span>
                    <em>{hearing.type || "Hearing"}</em>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel">
          <header className="panel-head">
            <h2>Deadlines</h2>
          </header>
          <ul className="stack-list">
            {data.deadlines.map((deadline) => {
              const days = daysUntil(deadline.deadline_date);
              return (
                <li key={deadline.name}>
                  <div className="deadline">
                    <span className="id">{formatDay(deadline.deadline_date)}</span>
                    <span>
                      <strong>{deadline.name}</strong>
                      <small>{deadline.description}</small>
                    </span>
                    <em className={days < 0 ? "past" : ""}>{countdownLabel(days)}</em>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}
