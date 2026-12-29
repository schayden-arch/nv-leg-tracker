import { ArrowUpRight } from "lucide-react";
import { formatDay } from "@/lib/format";
import { finalVotes, KIND_LABEL, stillServing, type Earlier, type PastBill } from "@/lib/past-bills";

function Side({ label, count, names }: { label: string; count: number; names: string[] }) {
  if (!count) return null;
  const gone = count - names.length;
  return <p><b>{label}:</b> {names.length ? names.join(", ") : "none who still serve"}{gone ? ` and ${gone} no longer serving` : ""}</p>;
}

export function VoteLine({ past, roster }: { past: PastBill; roster: string[] }) {
  return (
    <>
      {finalVotes(past).map((vote) => {
        const now = stillServing(past, vote, roster);
        return (
          <div key={vote.chamber} className="past-vote">
            <dt>{vote.chamber}</dt>
            <dd>
              <b>{vote.yes} to {vote.no}</b> <span className="muted">{formatDay(vote.date)}</span>
              <details>
                <summary>Who voted</summary>
                <Side label="No" count={vote.no} names={now.no} />
                <Side label="Yes" count={vote.yes} names={now.yes} />
              </details>
              <span className="faint">Still serving: {now.yes.length} yes, {now.no.length} no</span>
            </dd>
          </div>
        );
      })}
    </>
  );
}

function Version({ past, roster }: { past: PastBill; roster: string[] }) {
  return (
    <article className="past-bill">
      <h3>{past.bill} in {past.year}<span className="pill" data-past={past.status}>{past.status === "law" ? "Became law" : past.status === "vetoed" ? "Vetoed" : past.status === "passed" ? "Passed once" : "Died"}</span></h3>
      <p>{past.outcome}</p>
      <p className="muted">Sponsored by {past.sponsor}</p>
      {past.votes.length ? <dl><VoteLine past={past} roster={roster} /></dl> : null}
      <details>
        <summary>Full paper trail, {past.steps.length} steps</summary>
        <ol>{past.steps.map((step, index) => <li key={index}><time dateTime={step.date}>{formatDay(step.date)}</time><span>{step.text}</span></li>)}</ol>
        {past.amendments.length ? <p className="muted">{past.amendments.length === 1 ? "Amendment" : "Amendments"} adopted: {past.amendments.join(", ")}</p> : null}
      </details>
      <p className="past-links">
        <a href={past.url} target="_blank" rel="noreferrer">Official record<ArrowUpRight /></a>
        {past.vetoUrl ? <a href={past.vetoUrl} target="_blank" rel="noreferrer">Veto message<ArrowUpRight /></a> : null}
      </p>
    </article>
  );
}

/** What happened to this bill the last time it was tried. */
export function EarlierVersions({ earlier, roster }: { earlier: Earlier | null; roster: string[] }) {
  if (!earlier) return null;
  const newest = earlier.past[0];
  return (
    <section className="card past-card" id="earlier">
      <h2>{earlier.kind === "law" ? "The law this one builds on" : `Back from ${newest.year}`}</h2>
      <p>
        <b>{KIND_LABEL[earlier.kind]}.</b>{" "}
        {earlier.kind === "same" ? "The official title matches the earlier bill almost word for word. The text can still differ, so compare the two. " : ""}
        {earlier.note}
      </p>
      <div className="past-bills">{earlier.past.map((past) => <Version key={`${past.bill}${past.year}`} past={past} roster={roster} />)}</div>
    </section>
  );
}
