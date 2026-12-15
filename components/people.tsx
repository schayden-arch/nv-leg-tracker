"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PersonPhoto } from "@/components/avatar";
import { PartyBadge } from "@/components/ui";

export type PersonCard = {
  id: string;
  name: string;
  house: string | null;
  district: number | null;
  party: string | null;
  photo: boolean;
  leadership_role: string | null;
  sponsored: number;
  chairs: string | null;
};

export function PeopleGrid({ people }: { people: PersonCard[] }) {
  const [q, setQ] = useState("");
  const [party, setParty] = useState("");
  const [house, setHouse] = useState("");
  const shown = useMemo(
    () => people.filter((person) => (!q || person.name.toLowerCase().includes(q.toLowerCase())) && (!party || person.party === party) && (!house || person.house === house)),
    [people, q, party, house],
  );
  return (
    <div>
      <div className="filterbar">
        <input className="input" placeholder="Find a member" value={q} onChange={(event) => setQ(event.target.value)} />
        <div className="segmented">
          {["", "Senate", "Assembly"].map((item) => <button key={item || "all"} type="button" className={house === item ? "on" : ""} onClick={() => setHouse(item)}>{item || "Both"}</button>)}
        </div>
        <div className="segmented">
          {["", "Democratic", "Republican", "Nonpartisan", "Vacant"].map((item) => <button key={item || "any"} type="button" className={party === item ? "on" : ""} onClick={() => setParty(item)}>{item || "Any party"}</button>)}
        </div>
        <span className="faint">{shown.length} shown</span>
      </div>
      <div className="people-grid">
        {shown.map((person) => (
          <Link key={person.id} href={`/legislators/${person.id}`} className="person-card card">
            <div className="person-photo"><PersonPhoto id={person.id} name={person.name} hasPhoto={person.photo} /></div>
            <div>
              <PartyBadge party={person.party} />
              <strong>{person.name}</strong>
              <em>{person.house} · District {person.district ?? "—"}</em>
              <small>{person.leadership_role || person.chairs || `${person.sponsored} requests`}</small>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
