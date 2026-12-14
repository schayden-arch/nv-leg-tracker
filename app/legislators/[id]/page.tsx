import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusPill } from "@/components/shell";
import { billHref } from "@/lib/format";
import { getLegislator } from "@/lib/queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function LegislatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const data = await getLegislator(id);
  if (!data) notFound();
  const person = data.person;
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker"><Link href="/legislators">Members</Link> · {person.house} {person.district}</p>
          <h1>{person.name}</h1>
          <p className="lede">{person.party}{person.leadership_role ? ` · ${person.leadership_role}` : ""} · {person.counties}</p>
        </div>
        {person.nelis_profile ? <a className="text-btn" href={person.nelis_profile}>NELIS profile</a> : null}
      </header>
      {person.notes ? <p className="note">{person.notes}</p> : null}
      <section className="split">
        <div className="panel">
          <h2>Committees</h2>
          <ul className="people">
            {data.seats.map((seat) => (
              <li key={`${seat.id}-${seat.role}`}>
                <Link href={`/committees/${seat.slug}`}>{seat.name}</Link>
                <span>{seat.role.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel">
          <h2>Requests</h2>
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
        </div>
      </section>
    </>
  );
}
