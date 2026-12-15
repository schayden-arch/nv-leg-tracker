import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { CalendarClock, FileText, Gavel, Landmark, Megaphone, ScrollText, Star, Timer } from "lucide-react";
import { SentimentDonut, SocialVolume } from "@/components/charts";
import { DashboardFunnel, DashboardIssues, DashboardParty, DashboardSponsors, DeskTabs } from "@/components/dashboard-widgets";
import { Hero } from "@/components/hero";
import { SessionTrack } from "@/components/session-track";
import { Card, EmptyState, PriorityPill, StatusPill, Stat } from "@/components/ui";
import { seriesHasCounts } from "@/lib/desk";
import { SESSION, STATUS_ORDER, billHref, billLabel, countdownLabel, daysUntil, formatDay, formatWhen } from "@/lib/format";
import { dashboard, insights, listTrackedChanges, readLastSeen, todayDesk } from "@/lib/queries";

export default async function HomePage() {
  await requirePage();
  const since = await readLastSeen();
  const [data, more, feed, desk] = await Promise.all([dashboard(), insights(), listTrackedChanges(since, false), todayDesk()]);
  const counts = new Map(data.status.map((row) => [row.status, row.n]));
  const funnel = STATUS_ORDER.map((status) => ({ status, n: counts.get(status) ?? 0 }));
  const toConvene = daysUntil(SESSION.convenes);
  const toSos = daysUntil(SESSION.stateOfTheState);
  const party = seriesHasCounts(more.party) ? more.party : [];
  const issues = seriesHasCounts(more.issues) ? more.issues : [];
  const sponsors = seriesHasCounts(more.topSponsors) ? more.topSponsors : [];
  const volume = seriesHasCounts(more.volume) ? more.volume : [];
  const sentiment = seriesHasCounts(more.sentiment) ? more.sentiment : [];
  const insightsEmpty = party.length + issues.length + sponsors.length + volume.length + sentiment.length === 0;
  return (
    <>
      <Hero
        image="legislature"
        desk
        eyebrow="Carson City · 84th Session"
        title="The 2027 session at a glance"
        lead={<>{(data.totals.bills ?? 0).toLocaleString()} bills and BDRs on the desk. State of the State {countdownLabel(toSos).toLowerCase()}.</>}
      />
      <div className="hero-stats">
        <Stat icon={ScrollText} label="Bills and BDRs" value={(data.totals.bills ?? 0).toLocaleString()} hint={`${data.totals.numbered ?? 0} numbered · ${counts.get("BDR") ?? 0} still BDRs`} />
        <Stat icon={Timer} label="Session convenes" value={toConvene > 0 ? `${toConvene}d` : "In session"} hint={formatDay(SESSION.convenes)} />
        <Stat icon={FileText} label="Fiscal note: yes" value={data.totals.fiscal_yes ?? 0} hint="Current fiscal notes marked Yes" />
        <Stat icon={CalendarClock} label="Hearings on the books" value={data.totals.hearings ?? 0} hint={`${data.openTasks} open tasks · ${data.totals.signals ?? 0} signals`} />
      </div>

      <div className="grid grid-2 section">
        <Card title="Today and tomorrow" sub="Hearings on your bills" href="/calendar" linkLabel="Calendar" flush>
          {desk.hearings.length === 0 ? (
            <EmptyState icon={Gavel} title="Nothing on your bills">A hearing shows here when it is today or tomorrow and the agenda includes a bill you watch.</EmptyState>
          ) : (
            <ul className="list">
              {desk.hearings.map((hearing) => (
                <li key={hearing.id}>
                  <Link className="list-row" href={hearing.href}>
                    <span className="main-text"><strong>{hearing.committee}</strong><small>{formatWhen(hearing.startsAt)} · {hearing.bills.map((bill) => bill.label).join(", ")}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Due and overdue" href="/tasks" linkLabel="Tasks" flush>
          {desk.tasks.length === 0 ? (
            <EmptyState icon={Star} title="No tasks due">Tasks with a due date of today or earlier stay in this list until they are done.</EmptyState>
          ) : (
            <ul className="list">
              {desk.tasks.map((task) => (
                <li key={task.id}>
                  <Link className="list-row" href="/tasks">
                    <span className="main-text"><strong>{task.title}</strong><small>{formatDay(task.due)} · {task.status || "To Do"}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Since your last visit" href="/changes" linkLabel="What changed" flush>
          {feed.length === 0 ? (
            <EmptyState icon={Megaphone} title="Quiet so far">Updates on bills you are watching will show here.</EmptyState>
          ) : (
            <ul className="list">
              {feed.slice(0, 8).map((row) => (
                <li key={row.id}>
                  <Link className="list-row" href={row.href}>
                    <span className="id">{row.label}</span>
                    <span className="main-text"><strong>{row.sentence}</strong></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Deadlines this week" href="/calendar" linkLabel="Calendar" flush>
          {desk.deadlines.length === 0 ? (
            <EmptyState icon={Timer} title="None in the next 7 days">Later deadlines stay on the calendar.</EmptyState>
          ) : (
            <ul className="list">
              {desk.deadlines.map((deadline) => (
                <li key={deadline.name}>
                  <Link className="list-row" href="/calendar">
                    <span className="main-text"><strong>{deadline.name}</strong><small>{formatDay(deadline.deadline_date)}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <DeskTabs
        today={
          <>
            <Card title="Road to sine die" sub="Pacific time" href="/calendar" linkLabel="Calendar">
              <SessionTrack deadlines={data.deadlines} />
            </Card>
            <div className="grid grid-2">
              <Card title="Status pipeline" sub="Click a stage to filter" href="/bills" linkLabel="All bills">
                <DashboardFunnel data={funnel} />
              </Card>
              <Card title="Your priorities" sub="High and medium" flush>
                {data.priority.length === 0 ? (
                  <EmptyState icon={Star} title="Nothing marked yet">Set a priority on any bill page. Only you can; the scan never does.</EmptyState>
                ) : (
                  <ul className="list">
                    {data.priority.map((bill) => (
                      <li key={bill.id}>
                        <Link className="list-row" href={billHref(bill)}>
                          <span className="id">{billLabel(bill)}</span>
                          <span className="main-text"><strong>{bill.title}</strong></span>
                          <span className="end"><PriorityPill value={bill.priority} /><StatusPill status={bill.status} /></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        }
        insights={
          insightsEmpty ? (
            <Card title="Insights"><p className="muted">Charts appear when the desk has party, issue, sponsor, or social data.</p></Card>
          ) : (
            <div className="stack">
              {party.length || sponsors.length ? (
                <div className="grid grid-2">
                  {party.length ? <Card title="Sponsor party" sub="Primary sponsor"><DashboardParty data={party} /></Card> : null}
                  {sponsors.length ? (
                    <Card title="Most requests" sub="Primary sponsor" href="/legislators" linkLabel="Members">
                      <DashboardSponsors data={sponsors.map((row) => ({ ...row, detail: row.house ? `${row.house === "Assembly" ? "AD" : "SD"} ${row.district ?? ""}` : undefined }))} />
                    </Card>
                  ) : null}
                </div>
              ) : null}
              {issues.length ? <Card title="Issue mix" sub="Tagged bills"><DashboardIssues data={issues} /></Card> : null}
              {volume.length || sentiment.length ? (
                <div className="grid grid-2">
                  {volume.length ? <Card title="Social volume" sub="Last 45 days, by sentiment"><SocialVolume data={volume} /></Card> : null}
                  {sentiment.length ? <Card title="Sentiment" sub="All posts"><SentimentDonut data={sentiment} /></Card> : null}
                </div>
              ) : null}
            </div>
          )
        }
      />
      <p className="faint footer-note">
        <Landmark size={12} /> Seed from the Airtable export plus pending BDRs. Photo credits in CREDITS.md.
      </p>
    </>
  );
}
