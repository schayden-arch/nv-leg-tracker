"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { useSave } from "@/components/toaster";
import { PositionPill } from "@/components/ui";
import { setStanceField } from "@/lib/actions";
import { formatDay } from "@/lib/format";
import { recommend, type Evaluation } from "@/lib/recommend";

const BASIS = {
  text: "Read from the full bill text",
  digest: "Read from the official digest of the bill as filed",
  title: "Only the title is out, so this is a first look that will firm up when the text posts",
};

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
        {mine === pick.position ? <span className="faint">Matches yours</span> : (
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
      {evaluation.issue ? <p><b>Nevada Policy on the issue:</b> {evaluation.issue.text} <a href={evaluation.issue.url} target="_blank" rel="noreferrer">Read it</a></p> : null}
      {evaluation.pointsFor.length || evaluation.pointsAgainst.length ? (
        <div className="recommend-points">
          {evaluation.pointsFor.length ? <div><h4>For</h4><ul>{evaluation.pointsFor.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
          {evaluation.pointsAgainst.length ? <div><h4>Against</h4><ul>{evaluation.pointsAgainst.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
        </div>
      ) : null}
      <p className="faint">{BASIS[evaluation.basedOn]}{evaluation.evaluatedAt ? `, ${formatDay(evaluation.evaluatedAt)}` : ""}. Judged from a pro business, limited government view. Your own position changes only when you set it.</p>
    </div>
  );
}
