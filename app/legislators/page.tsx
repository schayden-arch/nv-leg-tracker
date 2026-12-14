import Link from "next/link";
import { listLegislators } from "@/lib/queries";

export default async function LegislatorsPage() {
  const people = await listLegislators();
  const houses = ["Senate", "Assembly"];
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">84th roster</p>
          <h1>Members</h1>
        </div>
        <p className="count-line">{people.length} seats, including vacancies</p>
      </header>
      {houses.map((house) => (
        <section key={house}>
          <h2>{house}</h2>
          <div className="roster">
            {people.filter((person) => person.house === house).map((person) => (
              <Link key={person.id} href={`/legislators/${person.id}`} className="card">
                <span>{person.party}</span>
                <strong>{person.name}</strong>
                <em>District {person.district ?? "—"}</em>
                <small>{person.leadership_role || `${person.sponsored} requests`}</small>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
