import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { RecordCrumb } from "@/components/record-crumb";
import { StatusPill } from "@/components/ui";
import { billHref, billLabel, formatWhen } from "@/lib/format";
import { getCommittee } from "@/lib/queries";

export default async function CommitteePage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePage();
  const { slug } = await params;
  const data = await getCommittee(slug);
  if (!data) notFound();
  return (
    <>
      <RecordCrumb title={data.committee.name} />
      <header className="page-head">
        <div>
          <p className="kicker">{data.committee.house || "Joint"}</p>
          <h1>{data.committee.name}</h1>
          <p className="muted">{[data.committee.meeting_days, data.committee.room].filter(Boolean).join(" · ") || "Meeting details arrive with the first agenda."}</p>
        </div>
      </header>
      <div className="grid-2">
        <section className="card">
          <h2>Members</h2>
          <ul className="list">
            {data.members.map((member) => (
              <li key={member.id}>
                <Link href={`/legislators/${member.id}`} className="row" style={{ gap: 8 }}>
                  <Avatar id={member.id} name={member.name} party={member.party} hasPhoto={member.photo} size="sm" />
                  <span className="main-text"><strong>{member.name}</strong><small>{member.role} · {member.party}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2>Current bills</h2>
          {data.bills.length === 0 ? <p className="muted">None referred yet.</p> : (
            <ul className="list">{data.bills.map((bill) => <li key={bill.id} className="list-row"><Link href={billHref(bill)}>{billLabel(bill)} · {bill.title || "Untitled"}</Link><StatusPill status={bill.status} /></li>)}</ul>
          )}
          <h2 style={{ marginTop: 18 }}>Hearings</h2>
          {data.hearings.length === 0 ? <p className="muted">No hearings on the calendar.</p> : data.hearings.map((hearing) => <p key={hearing.id}><Link href={`/hearings/${hearing.id}`}>{formatWhen(hearing.starts_at)} · {hearing.type || "Hearing"}</Link></p>)}
        </section>
      </div>
    </>
  );
}
