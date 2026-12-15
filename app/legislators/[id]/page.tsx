import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PersonPhoto } from "@/components/avatar";
import { MemberDesk } from "@/components/member-desk";
import { RecordCrumb } from "@/components/record-crumb";
import { PartyBadge } from "@/components/ui";
import { getLegislator } from "@/lib/queries";

export default async function LegislatorPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage();
  const { id } = await params;
  const data = await getLegislator(id);
  if (!data) notFound();
  const person = data.person;
  return (
    <>
      <RecordCrumb title={person.name} />
      <header className="card person-hero">
        <div className="person-photo lg"><PersonPhoto id={person.id} name={person.name} hasPhoto={Boolean(person.photo_source_url)} priority /></div>
        <div>
          <PartyBadge party={person.party} />
          {person.relationship ? <span className="pill">{person.relationship}</span> : null}
          <h1>{person.name}</h1>
          <p>{person.house} · District {person.district ?? "—"} · {person.party}</p>
          <p className="muted">{person.leadership_role || "Member"}{person.counties ? ` · ${person.counties}` : ""}</p>
          {person.nelis_profile ? <a className="btn btn-sm" href={person.nelis_profile} target="_blank" rel="noreferrer">Official profile</a> : null}
          <p className="muted">Photo: Nevada Legislature</p>
        </div>
      </header>
      <MemberDesk person={person} bills={data.bills} votes={data.votes} interactions={data.interactions} />
      <section className="card">
        <h2>Committees</h2>
        <ul className="list">
          {data.seats.map((seat) => <li key={seat.id} className="list-row"><Link href={`/committees/${seat.slug}`}>{seat.name}</Link><span className="pill">{seat.role}</span></li>)}
        </ul>
      </section>
    </>
  );
}
