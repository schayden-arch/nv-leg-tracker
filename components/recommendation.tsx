"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { useSave } from "@/components/toaster";
import { PositionPill } from "@/components/ui";
import { setStanceField } from "@/lib/actions";
import { formatDay } from "@/lib/format";
import { recommend, type Evaluation } from "@/lib/recommend";

export function Recommendation({ billId, evaluation, mine }: { billId: string; evaluation: Evaluation | null; mine: string | null }) {
  const router = useRouter();
  const save = useSave();
  const [busy, setBusy] = useState(false);
  const pick = recommend(evaluation);
  if (!evaluation || !pick) {
    return (
      <div className="recommend" data-empty="">
        <h3>Recommended position</h3>
        <p className="muted">Not reviewed yet. The daily review adds one here, and Nevada Policy&apos;s position leads when it has published one.</p>
      </div>
    );
  }
  const source = pick.from === "npri" ? "Nevada Policy" : "AI review";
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
            {evaluation.npriPosition ? <PositionPill value={evaluation.npriPosition} /> : <span className="muted">No published position found</span>}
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
      {evaluation.pointsFor.length || evaluation.pointsAgainst.length ? (
        <div className="recommend-points">
          {evaluation.pointsFor.length ? <div><h4>For</h4><ul>{evaluation.pointsFor.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
          {evaluation.pointsAgainst.length ? <div><h4>Against</h4><ul>{evaluation.pointsAgainst.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
        </div>
      ) : null}
      <p className="faint">{source} leads here. {evaluation.basedOn === "text" ? "Read from the full bill text" : "Read from the title only, so treat it as a first look"}, {formatDay(evaluation.evaluatedAt)}. Your own position changes only when you set it.</p>
    </div>
  );
}
