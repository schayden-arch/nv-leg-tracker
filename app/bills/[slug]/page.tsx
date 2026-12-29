import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Attachments } from "@/components/attachments";
import { Avatar } from "@/components/avatar";
import { BillText } from "@/components/bill-text";
import { BillControls } from "@/components/bill-controls";
import { BillTasks } from "@/components/bill-tasks";
import { NoteEditor } from "@/components/editor";
import { NewsFeed } from "@/components/news-feed";
import { RecordCrumb } from "@/components/record-crumb";
import { StatusPill } from "@/components/ui";
import { billHref, billLabel, billSlug, billTextHref, formatDay, formatWhen, sentenceCase, stepperState } from "@/lib/format";
import { earlierVersions, KIND_LABEL } from "@/lib/past-bills";
import { EarlierVersions } from "@/components/earlier-versions";
import { Recommendation } from "@/components/recommendation";
import { getEvaluation } from "@/lib/evaluations";
import { textCheck } from "@/lib/bill-text/auto";
import { newsFeed } from "@/lib/news/read";
import { memberNames, billSpot, getBill } from "@/lib/queries";
import { fileStore } from "@/lib/storage";
import { getDocument, listTasks } from "@/lib/workspace";

const SHORT: Record<string, string> = {
  BDR: "BDR",
  Prefiled: "Pre",
  Introduced: "Intro",
  "In Committee": "Comm",
  "Passed Committee": "Pass",
  "Passed House of Origin": "House",
  "In Second House": "2nd",
  "Passed Both": "Both",
  Enrolled: "Enr",
  Signed: "Sign",
};

export default async function BillPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<{ view?: string; q?: string }> }) {
  await requirePage();
  const { slug } = await params;
  const query = searchParams ? await searchParams : {};
  const data = await getBill(slug);
  if (!data) notFound();
  const bill = data.bill;
  const canonical = billSlug(bill);
  if (slug !== canonical) redirect(billHref(bill));
  const label = billLabel(bill);
  const [doc, files, feed, tasks, spot, check, evaluation] = await Promise.all([
    getDocument("bill", bill.id),
    fileStore().list("bill", bill.id),
    newsFeed({ billId: bill.id }),
    listTasks(),
    billSpot(bill.id),
    textCheck(bill.id),
    getEvaluation(bill),
  ]);
  const earlier = earlierVersions(bill);
  const roster = earlier ? await memberNames() : [];
  const stepper = stepperState(bill.status, data.history.map((row) => row.status as string));
  const committee = data.committees.find((item) => item.is_current) || null;
  return (
    <>
      <RecordCrumb title={label} bill={{ here: billHref(bill), spot }} />
      <header className="bill-hero card">
        <p className="kicker">{[bill.house === "Assembly" || bill.house === "Senate" ? bill.house : null, bill.bill_number ? "bill" : "bill request"].filter(Boolean).join(" ")}</p>
        <div className="bill-hero-top">
          <h1 className="bill-name">{label}</h1>
          <div className="actions">
            {bill.nelis_link ? <a className="btn" href={bill.nelis_link} target="_blank" rel="noreferrer">NELIS</a> : null}
            {data.texts.length ? <Link className="btn btn-primary" href={billTextHref(bill)}>Read text</Link> : null}
          </div>
        </div>
        <p className="bill-dek">{bill.title || "Untitled request"}</p>
        <div className="bill-flags">
          <StatusPill status={bill.status} />
          {committee ? <span className="pill">{committee.name}</span> : null}
          <span className="pill">Fiscal {bill.fiscal_value || "Unknown"}</span>
          {bill.text_posted ? <span className="pill">Text posted</span> : null}
          {earlier ? <a className="pill" href="#earlier">{KIND_LABEL[earlier.kind]}, {earlier.past[0].bill} of {earlier.past[0].year}</a> : null}
          {bill.governor_agenda ? <span className="pill">Governor agenda</span> : null}
          {stepper.terminal ? <span className="pill terminal">{stepper.terminal}</span> : null}
        </div>
        <BillControls key={`controls-${bill.id}-${bill.position || ""}`} billId={bill.id} position={bill.position} priority={bill.priority} lists={data.watchlists} />
        <ol className="stepper">
          {stepper.steps.map((status, index) => (
            <li key={status} className={index === stepper.furthest ? "on now" : index < stepper.furthest ? "on" : ""}>
              <span className="step-full">{status}</span>
              <span className="step-short">{SHORT[status]}</span>
            </li>
          ))}
        </ol>
      </header>
      <div className="detail">
        <div className="detail-main">
          <section className="card">
            <h2>Summary</h2>
            <p>{bill.plain_english_summary || "No summary yet."}</p>
            {bill.pro_business_lens ? <p>{bill.pro_business_lens}</p> : null}
            {bill.fiscal_detail ? <p className="muted">{bill.fiscal_detail}</p> : null}
            {committee ? <p className="muted">Current committee · {committee.name}</p> : null}
            <p className="muted">{bill.requester ? `Requested by ${bill.requester}` : "Requester not listed"}{bill.date_requested ? ` · ${formatDay(bill.date_requested)}` : ""}</p>
            <div className="row wrap">{data.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</div>
            <Recommendation billId={bill.id} evaluation={evaluation} mine={bill.position} />
          </section>
          <EarlierVersions earlier={earlier} roster={roster} />
          <BillText key={`text-${bill.id}`} name={label} due={check.due} last={check.last} numbered={Boolean(bill.bill_number)} nelisUrl={bill.nelis_link || null} billId={String(bill.id)} versions={data.texts} annotations={data.annotations} query={query.q || ""} initialView={query.view === "pdf" ? "pdf" : "text"} />
          <section className="card" id="bill-note" tabIndex={-1}>
            <h2>Notes</h2>
            <p className="muted">Saves by itself as you type. Use @ to mention a bill or a member.</p>
            <NoteEditor key={bill.id} ownerType="bill" ownerId={bill.id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
          </section>
          <BillTasks billId={bill.id} tasks={tasks} />
          <section className="card">
            <h2>Files</h2>
            <Attachments ownerType="bill" ownerId={bill.id} files={files.map((file) => ({ id: file.id, filename: file.filename, contentType: file.contentType, byteSize: file.byteSize, createdAt: new Date(file.createdAt).toISOString() }))} />
          </section>
          <section className="card">
            <NewsFeed key={bill.id} initial={feed} billId={bill.id} title="Coverage of this bill" />
          </section>
          {data.signals.length ? (
            <section className="card">
              <h2>Signals</h2>
              <ul className="list">{data.signals.map((signal) => <li key={signal.id} className="list-row"><a href={signal.url} target="_blank" rel="noreferrer">{signal.title || signal.url}</a><small>{signal.source} · {formatDay(signal.signal_date)}</small></li>)}</ul>
            </section>
          ) : null}
        </div>
        <aside className="rail">
          <section className="card">
            <h2>Sponsors</h2>
            {data.sponsors.length === 0 ? <p className="muted">No member sponsor yet.</p> : data.sponsors.map((person) => (
              <Link key={person.id} href={`/legislators/${person.id}`} className="row person-link">
                <Avatar id={person.id} name={person.name} party={person.party} hasPhoto={person.photo} size="sm" />
                <span className="main-text"><strong>{person.name}</strong><small>{sentenceCase(person.role)} · {person.party}</small></span>
              </Link>
            ))}
          </section>
          <section className="card">
            <h2>Hearings</h2>
            {data.hearings.length === 0 ? <p className="muted">No hearings yet.</p> : (
              <ul className="list">
                {data.hearings.map((hearing) => (
                  <li key={hearing.id} className="list-row">
                    <Link className="hearing-meta" href={`/hearings/${hearing.id}`}>
                      <strong>{formatWhen(hearing.starts_at)}</strong>
                      <span>{hearing.committee}{hearing.type ? ` · ${hearing.type}` : ""} · Agenda {Number(hearing.sort_order) + 1}</span>
                      {hearing.outcome ? <small>{hearing.outcome}{hearing.vote_count ? ` · ${hearing.vote_count}` : ""}</small> : null}
                      {hearing.note ? <small>{hearing.note}</small> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2>Votes</h2>
            {data.votes.length === 0 ? <p className="muted">No votes yet.</p> : data.votes.map((vote) => (
              <article key={vote.id} className="vote-block">
                <strong>{vote.outcome || "Vote"}</strong>
                <p className="muted">{formatWhen(vote.taken_at)} · Yea {vote.yea ?? 0} · Nay {vote.nay ?? 0}{vote.excused ? ` · Excused ${vote.excused}` : ""}{vote.absent ? ` · Absent ${vote.absent}` : ""}</p>
                {vote.scan_notes ? <p>{vote.scan_notes}</p> : null}
                {Array.isArray(vote.members) && vote.members.length ? (
                  <ul className="list">{vote.members.map((member: { name: string; vote: string }) => <li key={`${member.name}-${member.vote}`}><span>{member.name}</span><small>{member.vote}</small></li>)}</ul>
                ) : null}
              </article>
            ))}
          </section>
          <section className="card">
            <h2>Amendments</h2>
            {data.amendments.length === 0 ? <p className="muted">No amendments yet.</p> : (
              <ul className="list">
                {data.amendments.map((item) => (
                  <li key={item.id} className="list-row">
                    <span className="main-text">
                      <strong>Amendment {item.number}</strong>
                      <small>{item.adopted ? "Adopted" : "Proposed"}{item.house ? ` · ${item.house}` : ""}{item.proposed_by ? ` · ${item.proposed_by}` : ""}{item.adopted_at ? ` · ${formatWhen(item.adopted_at)}` : ""}</small>
                    </span>
                    {item.url ? <a href={item.url} target="_blank" rel="noreferrer">Text</a> : null}
                  </li>
                ))}
              </ul>
            )}
            <h2>Versions</h2>
            {data.versions.length === 0 ? <p className="muted">No versions yet.</p> : (
              <ul className="list">
                {data.versions.map((item) => (
                  <li key={item.id} className="list-row">
                    <span className="main-text">
                      <strong>{item.label}</strong>
                      <small>{item.posted_at ? formatWhen(item.posted_at) : "Date not posted"}</small>
                    </span>
                    {item.url ? <a href={item.url} target="_blank" rel="noreferrer">Read</a> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2>History</h2>
            <ol className="vtimeline">
              {data.history.map((row) => <li key={`${row.status}-${row.changed_at}`}><StatusPill status={row.status} /><span className="faint">{formatWhen(row.changed_at)} · {sentenceCase(row.source)}</span></li>)}
            </ol>
          </section>
        </aside>
      </div>
    </>
  );
}
