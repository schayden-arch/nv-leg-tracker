import Link from "next/link";
import { listCommittees } from "@/lib/queries";

export default async function CommitteesPage() {
  const committees = await listCommittees();
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">Both houses</p>
          <h1>Committees</h1>
        </div>
        <p className="count-line">{committees.length} standing committees</p>
      </header>
      <div className="roster">
        {committees.map((committee) => (
          <Link key={committee.id} href={`/committees/${committee.slug}`} className="card">
            <span>{committee.house}</span>
            <strong>{committee.name.replace(/^(Assembly|Senate) /, "")}</strong>
            <em>{committee.chair || "No chair"}</em>
            <small>{committee.members} members · {committee.bills} bills</small>
          </Link>
        ))}
      </div>
    </>
  );
}
