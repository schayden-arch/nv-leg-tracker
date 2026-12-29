"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { useSave } from "@/components/toaster";
import { PositionPill } from "@/components/ui";
import { setStanceField } from "@/lib/actions";
import { formatDay } from "@/lib/format";
import type { Forecast } from "@/lib/nevada-policy";
import { recommend, type Evaluation } from "@/lib/recommend";

const BASIS = {
  text: "Read from the full bill text",
  digest: "Read from the official digest of the bill",
  title: "Read from the title only, so this is a first look. The digest is read next, once it is out",
};

/** Its past, in its own column of facts. Nothing here says Nevada Policy took a side on this bill. */
function PolicyRecord({ forecast }: { forecast: Forecast }) {
  return (
    <section className="recommend-record">
      <h4>Nevada Policy on {forecast.name}</h4>
      <p>{forecast.view} <a href={forecast.url} target="_blank" rel="noreferrer">Read it</a></p>
      {forecast.lean ? null : <p><b>It would back:</b> {forecast.supports}. <b>It would fight:</b> {forecast.opposes}.</p>}
      {forecast.past.length ? (
        <ul>
          {forecast.past.map((past) => (
            <li key={`${past.bill}${past.year}`}>{past.side === "Support" ? "Backed" : "Fought"} <a href={past.url} target="_blank" rel="noreferrer">{past.bill} in {past.year}</a>, {past.about}</li>
          ))}
        </ul>
      ) : null}
      <p className="faint">This is its record on the subject, not a position on this bill. <Link href={`/playbook#${forecast.issue}`}>See the playbook</Link></p>
    </section>
  );
}

export function Recommendation({ billId, evaluation, mine }: { billId: string; evaluation: Evaluation; mine: string | null }) {
  const router = useRouter();
  const save = useSave();
  const [busy, setBusy] = useState(false);
  const pick = recommend(evaluation);
  if (!pick) return null;
  async function use() {
    setBusy(true);
    const result = await save("Position", () => setStanceField(billId, "position", pick!.position));
    setBusy(false);
    if (result.ok) router.refresh();
  }
  return (
    <div className="recommend" data-tone={pick.position}>
      <header>
        <h3>Recommended position</h3>
        <strong>{pick.position}</strong>
        {pick.position === "Too early" ? null : mine === pick.position ? <span className="faint">Matches yours</span> : (
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void use()}>Use this position</button>
        )}
      </header>
      <dl>
        <div>
          <dt>Nevada Policy</dt>
          <dd>
            {evaluation.npriPosition ? <PositionPill value={evaluation.npriPosition} /> : <span className="muted">No position on this bill yet</span>}
            {evaluation.npriUrl ? <a href={evaluation.npriUrl} target="_blank" rel="noreferrer">Source<ArrowUpRight /></a> : null}
          </dd>
        </div>
        {evaluation.forecast && !evaluation.npriPosition ? (
          <div>
            <dt>Its record points to</dt>
            <dd>{evaluation.forecast.lean ? <PositionPill value={evaluation.forecast.lean} /> : <span className="muted">Depends on the text</span>}</dd>
          </div>
        ) : null}
        <div>
          <dt>AI review</dt>
          <dd>
            {evaluation.aiPosition ? <PositionPill value={evaluation.aiPosition} /> : <span className="muted">Not reviewed yet</span>}
            {evaluation.confidence ? <span className="muted">{evaluation.confidence} confidence</span> : null}
          </dd>
        </div>
      </dl>
      {pick.agree === false ? <p className="recommend-split">Nevada Policy and the AI review disagree on this bill. {pick.from === "npri" ? "Nevada Policy leads, so read the reasons before you decide." : "Nevada Policy is neutral, so the AI review is shown."}</p> : null}
      {evaluation.npriNote ? <p><b>Nevada Policy:</b> {evaluation.npriNote}</p> : null}
      {evaluation.why ? <p>{evaluation.why}</p> : null}
      {evaluation.pointsFor.length || evaluation.pointsAgainst.length ? (
        <div className="recommend-points">
          {evaluation.pointsFor.length ? <div><h4>For</h4><ul>{evaluation.pointsFor.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
          {evaluation.pointsAgainst.length ? <div><h4>Against</h4><ul>{evaluation.pointsAgainst.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
        </div>
      ) : null}
      {evaluation.forecast ? <PolicyRecord forecast={evaluation.forecast} /> : null}
      <p className="faint">{BASIS[evaluation.basedOn]}{evaluation.evaluatedAt ? `, ${formatDay(evaluation.evaluatedAt)}` : ""}. Judged from a free market, limited government view. Your own position changes only when you set it.</p>
    </div>
  );
}
