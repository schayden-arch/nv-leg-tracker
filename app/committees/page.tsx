import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { PageHead } from "@/components/ui";
import { listCommittees } from "@/lib/queries";

export default async function CommitteesPage() {
  await requirePage();
  const committees = await listCommittees();
  return (
    <>
      <PageHead eyebrow="84th Session" title="Committees" icon="landmark" sub={`${committees.length} standing and interim committees.`} actions={<><Link className="btn btn-primary" href="/calendar">Calendar</Link><Link className="btn" href="/legislators">Legislators</Link></>} />
      <div className="grid-2">
        {committees.map((committee) => (
          <Link key={committee.id} href={`/committees/${committee.slug}`} className="card">
            <div className="kicker">{committee.house || "Joint"}</div>
            <h2>{committee.name}</h2>
            {committee.chair_info ? (
              <span className="row">
                <Avatar id={committee.chair_info.id} name={committee.chair_info.name} party={committee.chair_info.party} hasPhoto={committee.chair_info.photo} size="sm" />
                <span className="main-text"><strong>{committee.chair_info.name}</strong><small>Chair · {committee.members} members · {committee.bills} bills</small></span>
              </span>
            ) : <p className="muted">Chair not named</p>}
          </Link>
        ))}
      </div>
    </>
  );
}
