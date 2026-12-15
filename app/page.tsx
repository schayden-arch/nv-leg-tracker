import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { CalendarClock, FileText, Gavel, Landmark, Megaphone, ScrollText, Star, Timer } from "lucide-react";
import { SentimentDonut, SocialVolume } from "@/components/charts";
import { DashboardFunnel, DashboardIssues, DashboardParty, DashboardSponsors } from "@/components/dashboard-widgets";
import { Hero } from "@/components/hero";
import { SessionTrack } from "@/components/session-track";
import { Card, EmptyState, PriorityPill, StatusPill, Stat } from "@/components/ui";
import { SESSION, STATUS_ORDER, billHref, countdownLabel, daysUntil, formatDay, formatWhen } from "@/lib/format";
import { dashboard, insights } from "@/lib/queries";

export default async function HomePage() {
  await requirePage();
  const [data, more] = await Promise.all([dashboard(), insights()]);
  const counts = new Map(data.status.map((row) => [row.status, row.n]));
  const funnel = STATUS_ORDER.map((status) => ({ status, n: counts.get(status) ?? 0 }));
  const toConvene = daysUntil(SESSION.convenes);
  const toSos = daysUntil(SESSION.stateOfTheState);
  return (
    <>
      <Hero
        image="legislature"
        eyebrow="Carson City · 84th Session"
        title="The 2027 session at a glance"
        lead={<>{(data.totals.bills ?? 0).toLocaleString()} bills and BDRs on the desk, {data.totals.numbered ?? 0} already numbered. State of the State {countdownLabel(toSos).toLowerCase()}, session convenes {toConvene > 0 ? `in ${toConvene} days` : formatDay(SESSION.convenes)}.</>}
      />
      <div className="hero-stats">
        <Stat icon={ScrollText} label="Bills and BDRs" value={(data.totals.bills ?? 0).toLocaleString()} hint={`${data.totals.numbered ?? 0} numbered · ${counts.get("BDR") ?? 0} still BDRs`} />
        <Stat icon={Timer} label="Session convenes" value={toConvene > 0 ? `${toConvene}d` : "In session"} hint={formatDay(SESSION.convenes)} />
        <Stat icon={FileText} label="Fiscal note: yes" value={data.totals.fiscal_yes ?? 0} hint="Current fiscal notes marked Yes" />
        <Stat icon={CalendarClock} label="Hearings on the books" value={data.totals.hearings ?? 0} hint={`${data.openTasks} open tasks · ${data.totals.signals ?? 0} signals`} />
      </div>

      <div className="section">
        <Card title="Road to sine die" sub="Pacific time" href="/calendar" linkLabel="Calendar" glass>
          <SessionTrack deadlines={data.deadlines} />
        </Card>
      </div>

      <div className="grid grid-3 section">
        <Card title="Status pipeline" sub="Click a stage to filter" href="/bills" linkLabel="All bills" className="span-2">
          <DashboardFunnel data={funnel} />
        </Card>
        <Card title="Sponsor party" sub="Primary sponsor">
          <DashboardParty data={more.party} />
        </Card>
      </div>

      <div className="grid grid-2 section">
        <Card title="Issue mix" sub="Tagged bills">
          <DashboardIssues data={more.issues} />
        </Card>
        <Card title="Most requests" sub="Primary sponsor" href="/legislators" linkLabel="Members">
          <DashboardSponsors data={more.topSponsors.map((row) => ({ ...row, detail: row.house ? `${row.house === "Assembly" ? "AD" : "SD"} ${row.district ?? ""}` : undefined }))} />
        </Card>
      </div>

      <div className="grid grid-3 section">
        <Card title="Your priorities" sub="High and medium" flush>
          {data.priority.length === 0 ? (
            <EmptyState icon={Star} title="Nothing marked yet">Set a priority on any bill page. Only you can; the scan never does.</EmptyState>
          ) : (
            <ul className="list">
              {data.priority.map((bill) => (
                <li key={bill.id}>
                  <Link className="list-row" href={billHref(bill)}>
                    <span className="id">{bill.bill_number || bill.bdr_number}</span>
                    <span className="main-text"><strong className="truncate">{bill.title}</strong></span>
                    <span className="end"><PriorityPill value={bill.priority} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Upcoming hearings" href="/calendar" linkLabel="Calendar" flush>
          {data.hearings.length === 0 ? (
            <EmptyState icon={Gavel} title="No hearings posted">Hearings arrive through the ingest API, keyed by committee and time.</EmptyState>
          ) : (
            <ul className="list">
              {data.hearings.map((hearing) => (
                <li key={hearing.id}>
                  <Link className="list-row" href="/calendar">
                    <span className="main-text"><strong className="truncate">{hearing.committee}</strong><small>{formatWhen(hearing.starts_at)}</small></span>
                    <span className="end"><span className="flag">{hearing.type || "Hearing"}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Deadlines" flush>
          <ul className="list">
            {data.deadlines.map((deadline) => {
              const days = daysUntil(deadline.deadline_date);
              return (
                <li key={deadline.name} className="list-row">
                  <span className="main-text"><strong className="truncate">{deadline.name}</strong><small>{formatDay(deadline.deadline_date)}</small></span>
                  <span className="end"><span className={`flag ${days < 0 ? "" : days < 14 ? "warn" : "accent"}`}>{countdownLabel(days)}</span></span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid grid-3 section">
        <Card title="Social volume" sub="Last 45 days, by sentiment" className="span-2">
          <SocialVolume data={more.volume} />
        </Card>
        <Card title="Sentiment" sub="All posts">
          <SentimentDonut data={more.sentiment} />
        </Card>
      </div>

      <div className="section">
        <Card title="Latest changes" href="/changes" linkLabel="What changed" flush>
          {more.recent.length === 0 ? (
            <EmptyState icon={Megaphone} title="Quiet so far">Only the seed import has run. Scan updates and your own edits will show here.</EmptyState>
          ) : (
            <ul className="list">
              {more.recent.map((row) => (
                <li key={row.id} className="list-row">
                  <span className={`source ${row.source}`}>{row.source}</span>
                  <span className="main-text"><strong className="truncate">{row.entity_label || row.entity_type}</strong><small className="truncate">{row.summary || `${row.action}${row.field ? ` · ${row.field}` : ""}`}</small></span>
                  <span className="end">{formatWhen(row.happened_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="faint" style={{ marginTop: 18, fontSize: 11.5, textAlign: "center" }}>
        <Landmark size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> Seed from the Airtable export plus pending BDRs. Photo credits in CREDITS.md.
      </p>
    </>
  );
}
