"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { PersonPhoto } from "@/components/avatar";
import { Popover } from "@/components/popover";
import { SideTicker } from "@/components/side-ticker";
import { PartyBadge } from "@/components/ui";
import { plural } from "@/lib/format";
import { usePhone } from "@/lib/mobile";

export type PersonCard = {
  id: string;
  name: string;
  house: string | null;
  district: number | null;
  party: string | null;
  photo: boolean;
  leadership_role: string | null;
  sponsored: number;
  support: number;
  oppose: number;
  chairs: string | null;
  relationship: string | null;
};

function MemberFilters({ house, setHouse, party, setParty }: { house: string; setHouse: (value: string) => void; party: string; setParty: (value: string) => void }) {
  return (
    <>
      <div className="segmented">
        {["", "Senate", "Assembly"].map((item) => <button key={item || "all"} type="button" className={house === item ? "on" : ""} onClick={() => setHouse(item)}>{item || "Both"}</button>)}
      </div>
      <div className="segmented">
        {["", "Democratic", "Republican", "Nonpartisan", "Vacant"].map((item) => <button key={item || "any"} type="button" className={party === item ? "on" : ""} onClick={() => setParty(item)}>{item || "Any party"}</button>)}
      </div>
    </>
  );
}

export function PeopleGrid({ people }: { people: PersonCard[] }) {
  const [q, setQ] = useState("");
  const [party, setParty] = useState("");
  const [house, setHouse] = useState("");
  const [filters, setFilters] = useState(false);
  const phone = usePhone();
  const box = useRef<HTMLDivElement>(null);
  const shown = useMemo(
    () => people.filter((person) => (!q || person.name.toLowerCase().includes(q.toLowerCase())) && (!party || person.party === party) && (!house || person.house === house)),
    [people, q, party, house],
  );
  return (
    <div>
      <div className="filterbar" ref={box}>
        <input className="input" placeholder="Find a member" value={q} onChange={(event) => setQ(event.target.value)} />
        <button type="button" className="btn people-filter-btn" aria-expanded={filters} onClick={() => setFilters((value) => !value)}>Filters</button>
        {phone ? (
          <Popover open={filters} onClose={() => setFilters(false)} label="Filters" boundary={box} className="people-filters open">
            <MemberFilters house={house} setHouse={setHouse} party={party} setParty={setParty} />
            <button type="button" className="btn people-filter-close" onClick={() => setFilters(false)}>Done</button>
          </Popover>
        ) : (
          <div className="people-filters">
            <MemberFilters house={house} setHouse={setHouse} party={party} setParty={setParty} />
          </div>
        )}
        <span className="faint people-count">{shown.length} shown</span>
      </div>
      <div className="people-grid">
        {shown.map((person) => (
          <article key={person.id} className={`person-card card${person.party ? ` party-${person.party}` : ""}`}>
            <div className="person-photo"><PersonPhoto id={person.id} name={person.name} hasPhoto={person.photo} priority={person.district != null && person.district <= 8} /></div>
            <div className="person-body">
              <div className="person-name">
                <PartyBadge party={person.party} />
                {person.relationship ? <span className="pill">{person.relationship}</span> : null}
                <strong title={person.name}><Link className="person-open" href={`/legislators/${person.id}`}>{person.name}</Link></strong>
              </div>
              <span className="meta" title={`${person.house || "Member"} · District ${person.district ?? "not set"}`}>{person.house || "Member"} · District {person.district ?? "not set"}</span>
              <span className="role" title={person.leadership_role || person.chairs || plural(person.sponsored, "request")}>{person.leadership_role || person.chairs || plural(person.sponsored, "request")}</span>
              <SideTicker id={person.id} name={person.name} support={person.support} oppose={person.oppose} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
