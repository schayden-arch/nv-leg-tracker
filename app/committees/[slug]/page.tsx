import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BillTrailList } from "@/components/bill-trail-list";
import { PersonPhoto } from "@/components/avatar";
import { RecordCrumb } from "@/components/record-crumb";
import { PartyBadge, PositionPill, PriorityPill, StatusPill } from "@/components/ui";
import { billHref, billLabel, formatDay, formatWhen, plural, sentenceCase } from "@/lib/format";
import { getCommittee } from "@/lib/queries";

const SHORT_PARTY: Record<string, string> = { Democratic: "D", Republican: "R", Nonpartisan: "NP", Vacant: "Vacant" };

export default async function CommitteePage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePage();
  const { slug } = await params;
  const data = await getCommittee(slug);
  if (!data) notFound();
  const { committee, members, bills, hearings, issues } = data;
  const parties = ["Democratic", "Republican", "Nonpartisan", "Vacant"]
    .map((party) => ({ party, n: members.filter((member) => member.party === party).length }))
    .filter((item) => item.n);
  const now = Date.now();
  const next = hearings.find((hearing) => new Date(hearing.starts_at).getTime() >= now);
  const upcoming = hearings.filter((hearing) => new Date(hearing.starts_at).getTime() >= now);
  const past = hearings.filter((hearing) => new Date(hearing.starts_at).getTime() < now).reverse();
  const yours = bills.filter((bill) => bill.position || (bill.priority && bill.priority !== "None"));
  const meets = [committee.meeting_days, committee.room].filter(Boolean).join(" · ");
  return (
    <>
      <RecordCrumb title={committee.name} />
      <header className="page-head">
        <div>
          <p className="kicker">{committee.house || "Joint"}</p>
          <h1>{committee.name}</h1>
          {meets ? <p className="muted">{meets}</p> : null}
        </div>
      </header>
      <section className="fact-strip">
        <div className="card fact">
          <span>Party split</span>
          <strong>{parties.length ? parties.map((item) => `${item.n} ${SHORT_PARTY[item.party]}`).join(" · ") : "Not named"}</strong>
          {parties.length ? <i className="split-bar" aria-hidden="true">{parties.map((item) => <b key={item.party} className={`party-${item.party}`} style={{ flexGrow: item.n }} />)}</i> : null}
        </div>
        <div className="card fact">
          <span>Bills here now</span>
          <strong>{bills.length.toLocaleString()}</strong>
          <small>{bills.length ? `Votes needed to pass: ${Math.floor(members.length / 2) + 1}` : "None referred yet"}</small>
        </div>
        <div className="card fact">
          <span>Bills you follow</span>
          <strong>{yours.length.toLocaleString()}</strong>
          <small>{yours.length ? yours.slice(0, 4).map((bill) => billLabel(bill)).join(", ") : "Set a position or priority on a bill"}</small>
        </div>
        <div className="card fact">
          <span>Next hearing</span>
          <strong>{next ? formatDay(next.day) : "Not scheduled"}</strong>
          {next ? <small><Link href={`/hearings/${next.id}`}>Open the hearing</Link></small> : <small>Shows here with the first agenda</small>}
        </div>
      </section>
      <div className="grid-2 committee-body">
        <section className="card">
          <h2>Members <span className="count">{members.length}</span></h2>
          {members.length === 0 ? <p className="muted">No members named yet.</p> : (
            <div className="member-tiles">
              {members.map((member) => (
                <Link key={member.id} href={`/legislators/${member.id}`} className={member.party ? `member-tile party-${member.party}` : "member-tile"} data-lead={member.role === "member" ? undefined : ""}>
                  <span className="tile-photo"><PersonPhoto id={member.id} name={member.name} hasPhoto={member.photo} priority /></span>
                  <span className="tile-text">
                    {member.role === "member" ? null : <em>{sentenceCase(member.role)}</em>}
                    <strong>{member.name}</strong>
                    <small><PartyBadge party={member.party} /> District {member.district ?? "not set"}</small>
                    {member.relationship && member.relationship !== "Unknown" ? <small>{member.relationship}</small> : null}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
        <div className="stack">
          <section className="card">
            <h2>Current bills <span className="count">{bills.length}</span></h2>
            {issues.length ? <div className="row wrap issue-row">{issues.map((issue) => <span key={issue.name} className="tag">{issue.name} · {issue.n}</span>)}</div> : null}
            {bills.length === 0 ? <p className="muted">None referred yet.</p> : (
              <BillTrailList label={committee.name} className="trail-list">
                <ul className="list">
                  {bills.map((bill) => (
                    <li key={bill.id}>
                      <Link href={billHref(bill)} className="list-row">
                        <span className="id">{billLabel(bill)}</span>
                        <span className="main-text"><strong>{bill.title || "Untitled"}</strong>{bill.next_hearing ? <small>Hearing {formatDay(bill.next_hearing)}</small> : null}</span>
                        <span className="end"><PriorityPill value={bill.priority} /><PositionPill value={bill.position} /><StatusPill status={bill.status} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </BillTrailList>
            )}
          </section>
          <section className="card">
            <h2>Hearings</h2>
            {hearings.length === 0 ? <p className="muted">No hearings on the calendar.</p> : (
              <ul className="list">
                {[...upcoming, ...past].map((hearing) => (
                  <li key={hearing.id}>
                    <Link className="list-row" href={`/hearings/${hearing.id}`}>
                      <span className="main-text"><strong>{formatWhen(hearing.starts_at)}</strong><small>{hearing.type || "Hearing"}{hearing.outcome ? ` · ${hearing.outcome}` : ""}</small></span>
                      <span className="end">{plural(Number(hearing.agenda), "bill")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
