"use client";

import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { plural } from "@/lib/format";

type CommitteeCard = {
  id: string;
  slug: string;
  name: string;
  house: string | null;
  members: number;
  bills: number;
  chair_info: { id: string; name: string; party: string | null; photo: boolean } | null;
};

const houseOf = (committee: CommitteeCard) => committee.house || "Joint";

export function CommitteeGrid({ committees }: { committees: CommitteeCard[] }) {
  const [house, setHouse] = useState("");
  const choices = ["", ...["Assembly", "Senate", "Joint"].filter((item) => item !== "Joint" || committees.some((committee) => houseOf(committee) === item))];

  // The choice lives in the address, so Back returns to the same view.
  useLayoutEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("house") || "";
    if (["Assembly", "Senate", "Joint"].includes(asked)) setHouse(asked);
  }, []);
  function choose(next: string) {
    setHouse(next);
    window.history.replaceState(null, "", next ? `/committees?house=${next}` : "/committees");
  }

  const shown = committees.filter((committee) => !house || houseOf(committee) === house);
  return (
    <div>
      <div className="row wrap list-tools">
        <div className="segmented" role="group" aria-label="House">
          {choices.map((item) => <button key={item || "all"} type="button" className={house === item ? "on" : ""} aria-pressed={house === item} onClick={() => choose(item)}>{item || "All"}</button>)}
        </div>
        <span className="faint">{plural(shown.length, "committee")}</span>
      </div>
      <div className="grid-2">
        {shown.map((committee) => (
          <Link key={committee.id} href={`/committees/${committee.slug}`} className="card">
            <div className="kicker">{houseOf(committee)}</div>
            <h2>{committee.name}</h2>
            {committee.chair_info ? (
              <span className="row">
                <Avatar id={committee.chair_info.id} name={committee.chair_info.name} party={committee.chair_info.party} hasPhoto={committee.chair_info.photo} size="sm" />
                <span className="main-text"><strong>{committee.chair_info.name}</strong><small>Chair · {plural(committee.members, "member")} · {plural(committee.bills, "bill")}</small></span>
              </span>
            ) : <p className="muted">Chair not named</p>}
          </Link>
        ))}
      </div>
    </div>
  );
}
