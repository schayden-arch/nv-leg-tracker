import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { VoteLine } from "@/components/earlier-versions";
import { PageHead } from "@/components/ui";
import { requirePage } from "@/lib/auth";
import { formatDay } from "@/lib/format";
import { sideOnPast } from "@/lib/nevada-policy";
import { OVERRIDE, reachedOverride, refiledAs, returningVetoes, secondPassage, type PastBill } from "@/lib/past-bills";
import { memberNames } from "@/lib/queries";

function Returning({ past, roster }: { past: PastBill; roster: string[] }) {
  const again = refiledAs(past);
  const side = sideOnPast(past.bill, past.year);
  return (
    <article className="past-bill">
      <h3><a href={past.url} target="_blank" rel="noreferrer">{past.bill}</a></h3>
      <p>{past.title}</p>
      <p className="muted">Sponsored by {past.sponsor}.{past.veto ? ` Vetoed ${formatDay(past.veto)}.` : ""}</p>
      {past.status === "passed" ? <p>{past.outcome}</p> : null}
      <dl><VoteLine past={past} roster={roster} /></dl>
      {side ? <p>Nevada Policy {side === "Support" ? "backed" : "fought"} it in {past.year}.</p> : null}
      {again.length ? <p>Also filed again this session as {again.map((bill, index) => <span key={bill}>{index ? " and " : ""}<Link href={`/bills/${bill}`}>{bill}</Link></span>)}.</p> : null}
      {past.vetoUrl ? <p className="past-links"><a href={past.vetoUrl} target="_blank" rel="noreferrer">Veto message<ArrowUpRight /></a></p> : null}
    </article>
  );
}

export default async function CarryoversPage() {
  await requirePage();
  const [vetoes, roster] = [returningVetoes(), await memberNames()];
  const both = (past: PastBill) => reachedOverride(past, "Assembly") === true && reachedOverride(past, "Senate") === true;
  const groups = [
    { name: "Passed with override numbers in both houses", id: "both", rows: vetoes.filter(both) },
    { name: "Fell short in at least one house", id: "short", rows: vetoes.filter((past) => !both(past)) },
  ];
  return (
    <>
      <PageHead eyebrow="84th Session" title="Carryovers" icon="return" sub="Business from 2025 that comes back to this session on its own." actions={<><Link className="btn" href="/bills?past=Filed again">Filed again</Link><Link className="btn" href="/bills?past=Reworked">Reworked</Link></>} />
      <section className="card">
        <div className="card-body past-page">
          <p>An override takes two thirds of each house, which is {OVERRIDE.Assembly} votes in the Assembly and {OVERRIDE.Senate} in the Senate. Everything else from 2025 is dead and has to be filed again under a new number. When that happens, the new bill shows its history on its own page.</p>
          <section id="amendments">
            <h2>Constitutional amendments on their second vote <span className="muted">{secondPassage().length}</span></h2>
            <div className="past-bills">{secondPassage().map((past) => <Returning key={past.bill} past={past} roster={roster} />)}</div>
          </section>
          {groups.map((group) => (
            <section key={group.id} id={group.id}>
              <h2>{group.name} <span className="muted">{group.rows.length}</span></h2>
              <div className="past-bills">{group.rows.map((past) => <Returning key={past.bill} past={past} roster={roster} />)}</div>
            </section>
          ))}
        </div>
      </section>
    </>
  );
}
