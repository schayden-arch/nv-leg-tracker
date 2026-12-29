import Link from "next/link";
import { PageHead } from "@/components/ui";
import { requirePage } from "@/lib/auth";
import { billsOn, GROUPS, ISSUES, pastUrl, PRINCIPLES, SCORECARD } from "@/lib/nevada-policy";

const anchor = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "_");

function Subject({ id }: { id: string }) {
  const issue = ISSUES[id];
  const here = billsOn(id);
  return (
    <article id={id} className="playbook-subject">
      <h3>{issue.name}</h3>
      <p>{issue.view} <a href={issue.url} target="_blank" rel="noreferrer">Read it</a></p>
      <dl>
        <div data-side="Support"><dt>Backs</dt><dd>{issue.supports}</dd></div>
        <div data-side="Oppose"><dt>Fights</dt><dd>{issue.opposes}</dd></div>
        {issue.past.length ? (
          <div>
            <dt>Record</dt>
            <dd className="playbook-bills">{issue.past.map((past) => <span key={`${past.bill}${past.year}`}>{past.side === "Support" ? "Backed" : "Fought"} <a href={pastUrl(past)} target="_blank" rel="noreferrer">{past.bill} in {past.year}</a></span>)}</dd>
          </div>
        ) : null}
        {here.length ? (
          <div>
            <dt>This session</dt>
            <dd className="playbook-bills">{here.map((item) => <Link key={item.bill} href={`/bills/${item.bill}`} data-side={item.lean ?? undefined}>{item.bill}</Link>)}</dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}

export default async function PlaybookPage() {
  await requirePage();
  return (
    <>
      <PageHead eyebrow="Nevada Policy" title="Policy playbook" icon="pages" sub="How Nevada Policy decides, and where its record points on this session's bills." actions={<Link className="btn" href="/bills">Bills</Link>} />
      <section className="card">
        <div className="card-body playbook">
          <h2>How it decides</h2>
          <ul className="playbook-tests">
            {PRINCIPLES.map((item) => <li key={item.text}>{item.text} <a href={item.url} target="_blank" rel="noreferrer">Source</a></li>)}
          </ul>
          <p className="muted">Built from its bill trackers for 2019, 2021, 2023 and 2025, its <a href={SCORECARD} target="_blank" rel="noreferrer">2025 scorecard</a>, its Sourcebook and its articles. The bills listed under This session show where that record points. They are not positions it has taken.</p>
          <nav className="row wrap playbook-jump" aria-label="Jump to a subject">
            {GROUPS.map((group) => <a key={group.name} className="chip" href={`#${anchor(group.name)}`}>{group.name}</a>)}
          </nav>
          {GROUPS.map((group) => (
            <section key={group.name} id={anchor(group.name)} className="playbook-group">
              <h2>{group.name}</h2>
              <div>{group.ids.map((id) => <Subject key={id} id={id} />)}</div>
            </section>
          ))}
        </div>
      </section>
    </>
  );
}
