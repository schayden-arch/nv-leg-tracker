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
      <PageHead eyebrow="84th Session" title="Committees" sub={`${committees.length} standing and interim committees.`} />
      <div className="grid-2">
        {committees.map((committee) => (
          <Link key={committee.id} href={`/committees/${committee.slug}`} className="card">
            <div className="kicker">{committee.house || "Joint"}</div>
            <h2>{committee.name}</h2>
            {committee.chair_info ? (
              <span className="row" style={{ gap: 8 }}>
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
