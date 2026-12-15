import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExpectedVote, PrintButton, TestimonyList } from "@/components/hearing-prep";
import { RecordCrumb } from "@/components/record-crumb";
import { NoteEditor } from "@/components/editor";
import { PositionPill, PriorityPill } from "@/components/ui";
import { formatWhen } from "@/lib/format";
import { expectedYes, votesNeeded } from "@/lib/hearing";
import { ensureTestimony } from "@/lib/actions";
import { getHearing } from "@/lib/queries";
import { getDocument } from "@/lib/workspace";

export default async function HearingPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage();
  const { id } = await params;
  await ensureTestimony(id);
  const data = await getHearing(id);
  if (!data) notFound();
  const doc = await getDocument("hearing", id);
  const needed = votesNeeded(data.roster.length);
  return (
    <>
      <RecordCrumb title={data.hearing.committee} />
      <header className="page-head">
        <div>
          <p className="kicker">{data.hearing.type || "Hearing"}</p>
          <h1>{data.hearing.committee}</h1>
          <p>{formatWhen(data.hearing.startsAt)}{data.hearing.room ? ` · ${data.hearing.room}` : ""}</p>
          {data.hearing.agendaLink ? <a href={data.hearing.agendaLink} target="_blank" rel="noreferrer">Official agenda</a> : <p className="muted">No official agenda link yet.</p>}
        </div>
        <div className="actions"><PrintButton /></div>
      </header>
      {data.agenda.map((bill) => {
        const votes = data.votes.filter((row) => row.bill_id === bill.id);
        const expected = data.expected.filter((row) => row.bill_id === bill.id);
        const yes = expectedYes(data.roster.map((member) => expected.find((row) => row.legislator_id === member.id)?.expected_vote));
        const task = data.tasks.find((row) => row.billId === bill.id);
        return (
          <article key={bill.id} className="card hearing-bill">
            <h2><Link href={bill.href}>{bill.label}</Link> {bill.title || "Untitled"}</h2>
            <p className="row wrap">{bill.position ? <PositionPill value={bill.position} /> : <span className="muted">No position</span>}{bill.priority ? <PriorityPill value={bill.priority} /> : null}</p>
            <p>{bill.bottomLine ? `Bottom line: ${bill.bottomLine}` : "No bottom line yet."}</p>
            <p><strong>{yes} expected yes</strong> · {needed} needed</p>
            <ul className="list">
              {data.roster.map((member) => {
                const recorded = votes.find((row) => row.legislator_id === member.id)?.vote;
                const guess = expected.find((row) => row.legislator_id === member.id)?.expected_vote || null;
                return (
                  <li key={member.id} className="list-row">
                    <span className="main-text">
                      <strong>{member.name}</strong>
                      <small>{member.party || "No party"} · {member.relationship || "Unknown"} · {recorded || "no recorded vote"}</small>
                    </span>
                    <ExpectedVote hearingId={id} billId={bill.id} legislatorId={member.id} value={guess} />
                  </li>
                );
              })}
            </ul>
            {task ? (
              <div>
                <h3>{task.title}</h3>
                <TestimonyList taskId={task.id} items={task.checklist} />
              </div>
            ) : null}
          </article>
        );
      })}
      <section className="card no-print">
        <h2>Hearing note</h2>
        <NoteEditor ownerType="hearing" ownerId={id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
      </section>
    </>
  );
}
