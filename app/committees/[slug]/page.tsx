import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusPill } from "@/components/shell";
import { billHref, formatWhen } from "@/lib/format";
import { getCommittee } from "@/lib/queries";

export default async function CommitteePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCommittee(slug);
  if (!data) notFound();
  const committee = data.committee;
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker"><Link href="/committees">Committees</Link> · {committee.house}</p>
          <h1>{committee.name}</h1>
          <p className="lede">
            {committee.meeting_days || "Meeting days not posted"}
            {committee.room ? ` · ${committee.room}` : ""}
          </p>
        </div>
        {committee.agenda_link ? <a className="text-btn" href={committee.agenda_link}>Agenda</a> : null}
      </header>
      {committee.notes ? <p className="note">{committee.notes}</p> : null}
      <section className="split">
        <div className="panel">
          <h2>Membership</h2>
          {data.members.length === 0 ? <p className="quiet">No members linked.</p> : (
            <ul className="people">
              {data.members.map((member) => (
                <li key={`${member.id}-${member.role}`}>
                  <Link href={`/legislators/${member.id}`}>{member.name}</Link>
                  <span>{member.role.replace("_", " ")} · {member.party}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="panel">
          <h2>Current bills</h2>
          {data.bills.length === 0 ? <p className="quiet">Nothing referred yet.</p> : (
            <ul className="stack-list">
              {data.bills.map((bill) => (
                <li key={bill.id}>
                  <Link href={billHref(bill)}>
                    <span className="id">{bill.bill_number || bill.bdr_number}</span>
                    <span>{bill.title}</span>
                    <StatusPill status={bill.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {data.hearings.length ? (
            <>
              <h2>Hearings</h2>
              <ul className="stack-list">
                {data.hearings.map((hearing) => (
                  <li key={hearing.id}>
                    <div className="deadline">
                      <span className="id">{formatWhen(hearing.starts_at)}</span>
                      <span>{hearing.type}{hearing.event ? ` · ${hearing.event}` : ""}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </section>
    </>
  );
}
