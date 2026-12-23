"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSave } from "@/components/toaster";
import { addInteraction, saveLegislator } from "@/lib/actions";
import { billHref, billLabel, formatDay, formatWhen } from "@/lib/format";
import { RELATIONSHIPS, voteAgainst } from "@/lib/member";
import { BillTrailList } from "@/components/bill-trail-list";
import { EmptyState, StatusPill } from "@/components/ui";

type Person = { id: string; name: string; relationship: string | null; staff_contact: string | null; notes: string | null };
type Bill = { id: string; bill_number: string | null; bdr_number: string; title: string | null; status: string; role: string; on_list: boolean };
type Vote = { id: string; taken_at: string | null; vote: string; bill_number: string | null; bdr_number: string; title: string | null; position: string | null };
type Interaction = { id: string; happened_at: string; kind: string; summary: string; bill_number: string | null; bdr_number: string | null };

export function MemberDesk({ person, bills, votes, interactions, children }: { children?: ReactNode; person: Person; bills: Bill[]; votes: Vote[]; interactions: Interaction[] }) {
  const router = useRouter();
  const report = useSave();
  const [tab, setTab] = useState<"bills" | "votes" | "contact">("bills");
  const [relationship, setRelationship] = useState(person.relationship || "");
  const [staff, setStaff] = useState(person.staff_contact || "");
  const [notes, setNotes] = useState(person.notes || "");
  const [when, setWhen] = useState("");
  const [kind, setKind] = useState("Call");
  const [summary, setSummary] = useState("");
  const [billId, setBillId] = useState("");

  // Saves a moment after you stop typing, when you leave a field, and before the page changes.
  const latest = useRef({ relationship, staff, notes });
  latest.current = { relationship, staff, notes };
  const stored = useRef(JSON.stringify(latest.current));
  const save = useCallback(async (next = latest.current) => {
    const mark = JSON.stringify(next);
    if (mark === stored.current) return true;
    const before = stored.current;
    stored.current = mark;
    const result = await report("Member notes", () => saveLegislator(person.id, next.relationship, next.staff, next.notes));
    if (!result.ok) stored.current = before;
    return result.ok;
  }, [person.id, report]);
  useEffect(() => {
    const timer = window.setTimeout(() => void save(), 900);
    return () => window.clearTimeout(timer);
  }, [staff, notes, save]);
  useEffect(() => {
    const flush = () => { void save(); };
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [save]);

  return (
    <div className="detail member-detail">
      <aside className="member-side">
        <section className="card form-card">
          <h2>Your read</h2>
          <label className="field"><span>Relationship</span>
            <select className="input" aria-label="Relationship" value={relationship} onChange={(event) => { setRelationship(event.target.value); void save({ relationship: event.target.value, staff, notes }); }}>
              <option value="">Not set</option>
              {RELATIONSHIPS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="field"><span>Staff contact</span>
            <input className="input" aria-label="Staff contact" placeholder="Name, phone or email" value={staff} onChange={(event) => setStaff(event.target.value)} onBlur={() => void save()} />
          </label>
          <label className="field"><span>Notes</span>
            <textarea className="textarea" aria-label="Member notes" placeholder="What matters to this member" value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => void save()} />
          </label>
        </section>
        {children}
      </aside>
      <div className="detail-main">
      <div className="segmented" role="tablist" aria-label="Member">
        <button type="button" className={tab === "bills" ? "on" : ""} onClick={() => setTab("bills")}>Bills <span className="count">{bills.length}</span></button>
        <button type="button" className={tab === "votes" ? "on" : ""} onClick={() => setTab("votes")}>Votes</button>
        <button type="button" className={tab === "contact" ? "on" : ""} onClick={() => setTab("contact")}>Contact log</button>
      </div>
      {tab === "bills" ? (
        <section className="card flush">
          {bills.length === 0 ? <EmptyState title="No bills yet">Requests from this member show here.</EmptyState> : (
            <BillTrailList label={person.name} className="trail-list wide-id">
              <ul className="list">
                {bills.map((bill) => (
                  <li key={bill.id}>
                    <Link className="list-row" href={billHref(bill)}>
                      <span className="id">{billLabel(bill)}</span>
                      <span className="main-text"><strong>{bill.title || "Untitled"}</strong></span>
                      <span className="end">{bill.on_list ? <span className="flag accent">On a list</span> : null}<StatusPill status={bill.status} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </BillTrailList>
          )}
        </section>
      ) : null}
      {tab === "votes" ? (
        <section className="card flush">
          {votes.length === 0 ? <EmptyState title="No votes yet">Recorded votes on the bills you follow show here.</EmptyState> : (
            <ul className="list">
              {votes.map((vote) => (
                <li key={vote.id} className="list-row">
                  <span className="main-text">
                    <strong>{billLabel(vote)} · {vote.vote}</strong>
                    <small>{formatWhen(vote.taken_at)}{vote.position ? ` · You ${vote.position.toLowerCase()}` : ""}</small>
                  </span>
                  {voteAgainst(vote.position, vote.vote) ? <span className="flag warn">Against your position</span> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {tab === "contact" ? (
        <section className="card">
          <form className="stack" onSubmit={async (event) => {
            event.preventDefault();
            await report("Contact", () => addInteraction(person.id, when, kind, summary, billId));
            setSummary("");
            router.refresh();
          }}>
            <div className="row wrap">
              <input className="input" type="date" aria-label="Date" value={when} onChange={(event) => setWhen(event.target.value)} required />
              <select className="input" aria-label="Kind" value={kind} onChange={(event) => setKind(event.target.value)}>
                {["Call", "Meeting", "Email", "Note"].map((item) => <option key={item}>{item}</option>)}
              </select>
              <select className="input" aria-label="Bill" value={billId} onChange={(event) => setBillId(event.target.value)}>
                <option value="">No bill</option>
                {bills.map((bill) => <option key={bill.id} value={bill.id}>{billLabel(bill)}</option>)}
              </select>
            </div>
            <textarea className="textarea" aria-label="Summary" value={summary} onChange={(event) => setSummary(event.target.value)} required placeholder="What was said" />
            <button type="submit" className="btn">Add to the log</button>
          </form>
          <ul className="list">
            {interactions.map((item) => (
              <li key={item.id} className="list-row">
                <span className="main-text">
                  <strong>{item.kind} · {formatDay(item.happened_at)}</strong>
                  <small>{item.summary}{item.bill_number || item.bdr_number ? ` · ${billLabel(item)}` : ""}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
    </div>
  );
}
