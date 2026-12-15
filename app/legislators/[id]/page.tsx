import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PersonPhoto } from "@/components/avatar";
import { PartyBadge, StatusPill } from "@/components/ui";
import { billHref, billLabel } from "@/lib/format";
import { getLegislator } from "@/lib/queries";

export default async function LegislatorPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage();
  const { id } = await params;
  const data = await getLegislator(id);
  if (!data) notFound();
  const person = data.person;
  return (
    <>
      <header className="card glass person-hero">
        <div className="person-photo lg"><PersonPhoto id={person.id} name={person.name} hasPhoto={Boolean(person.photo_source_url)} priority /></div>
        <div>
          <PartyBadge party={person.party} />
          <h1>{person.name}</h1>
          <p>{person.house} · District {person.district ?? "—"} · {person.party}</p>
          <p className="muted">{person.leadership_role || "Member"}{person.counties ? ` · ${person.counties}` : ""}</p>
          {person.nelis_profile ? <a className="btn btn-sm" href={person.nelis_profile} target="_blank" rel="noreferrer">Official profile</a> : null}
          <p className="credit">Photo: Nevada Legislature</p>
        </div>
      </header>
      <div className="grid-2">
        <section className="card">
          <h2>Requests and bills</h2>
          <ul className="list">
            {data.bills.map((bill) => (
              <li key={bill.id} className="list-row"><Link href={billHref(bill)}><strong>{billLabel(bill)}</strong> {bill.title || "Untitled"}</Link><StatusPill status={bill.status} /></li>
            ))}
          </ul>
        </section>
        <section className="card">
          <h2>Committees</h2>
          <ul className="list">
            {data.seats.map((seat) => <li key={seat.id}><Link href={`/committees/${seat.slug}`}>{seat.name}</Link><span className="pill">{seat.role}</span></li>)}
          </ul>
        </section>
      </div>
    </>
  );
}
