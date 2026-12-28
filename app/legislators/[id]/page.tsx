import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PersonPhoto } from "@/components/avatar";
import { MemberDesk } from "@/components/member-desk";
import { RecordCrumb } from "@/components/record-crumb";
import { SideTicker } from "@/components/side-ticker";
import { PartyBadge } from "@/components/ui";
import { formatDay, sentenceCase } from "@/lib/format";
import { sideView } from "@/lib/member";
import { getLegislator } from "@/lib/queries";

export default async function LegislatorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ side?: string | string[] }> }) {
  await requirePage();
  const { id } = await params;
  const side = sideView((await searchParams)?.side);
  const data = await getLegislator(id);
  if (!data) notFound();
  const { person, bills, seats, interactions } = data;
  const numbered = bills.filter((bill) => bill.bill_number).length;
  const listed = bills.filter((bill) => bill.on_list).length;
  const leads = seats.filter((seat) => seat.role !== "member");
  const last = interactions[0];
  return (
    <>
      <RecordCrumb title={person.name} />
      <header className="card person-hero">
        <div className="person-photo lg"><PersonPhoto id={person.id} name={person.name} hasPhoto={Boolean(person.photo_source_url)} priority /></div>
        <div className="person-id">
          <div className="row wrap person-tags">
            <PartyBadge party={person.party} />
            {person.leadership_role ? <span className="tag">{person.leadership_role}</span> : null}
            {person.relationship ? <span className="pill">{person.relationship}</span> : null}
          </div>
          <h1>{person.name}</h1>
          <p>{[person.house, `District ${person.district ?? "not set"}`, person.party].filter(Boolean).join(" · ")}</p>
          {person.counties ? <p className="muted">{person.counties}</p> : null}
          {person.nelis_profile ? <a className="btn btn-sm" href={person.nelis_profile} target="_blank" rel="noreferrer">Official profile</a> : null}
          <SideTicker id={person.id} name={person.name} support={bills.filter((bill) => bill.position === "Support").length} oppose={bills.filter((bill) => bill.position === "Oppose").length} />
        </div>
        <dl className="person-facts">
          <div><dt>Bills and requests</dt><dd>{bills.length}</dd><dd className="note">{numbered ? `${numbered} numbered` : "None numbered yet"}</dd></div>
          <div><dt>On your lists</dt><dd>{listed}</dd><dd className="note">{listed ? "Shown first below" : "Add one from its bill page"}</dd></div>
          <div><dt>Committees</dt><dd>{seats.length}</dd><dd className="note">{leads.length ? `Leads ${leads.length}` : "No chair seats"}</dd></div>
          <div><dt>Last contact</dt><dd>{last ? formatDay(last.happened_at) : "None yet"}</dd><dd className="note">{last ? last.kind : "Use the contact log"}</dd></div>
        </dl>
      </header>
      <MemberDesk key={person.id} side={side} person={person} bills={data.bills} votes={data.votes} interactions={data.interactions}>
        <section className="card">
          <h2>Committees <span className="count">{seats.length}</span></h2>
          {seats.length === 0 ? <p className="muted">No seats named yet.</p> : (
            <ul className="list">
              {seats.map((seat) => (
                <li key={seat.id}>
                  <Link className="list-row" href={`/committees/${seat.slug}`}>
                    <span className="main-text"><strong>{seat.name}</strong></span>
                    {seat.role === "member" ? null : <span className="pill">{sentenceCase(seat.role)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </MemberDesk>
      {person.photo_source_url ? <p className="photo-credit faint">Photo: Nevada Legislature.</p> : null}
    </>
  );
}
