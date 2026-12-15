import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Attachments } from "@/components/attachments";
import { Avatar } from "@/components/avatar";
import { NoteEditor } from "@/components/editor";
import { NewsFeed } from "@/components/news-feed";
import { StatusPill } from "@/components/ui";
import { saveStance, toggleWatch } from "@/lib/actions";
import { billHref, formatDay, formatWhen, STATUS_ORDER } from "@/lib/format";
import { newsFeed } from "@/lib/news/read";
import { getBill } from "@/lib/queries";
import { fileStore } from "@/lib/storage";
import { getDocument } from "@/lib/workspace";

export default async function BillPage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePage();
  const { slug } = await params;
  const data = await getBill(slug);
  if (!data) notFound();
  const bill = data.bill;
  const label = bill.bill_number || bill.bdr_number;
  const [doc, files, feed] = await Promise.all([
    getDocument("bill", bill.id),
    fileStore().list("bill", bill.id),
    newsFeed({ billId: bill.id }),
  ]);
  const step = Math.max(0, STATUS_ORDER.indexOf(bill.status));
  const committee = data.committees.find((item) => item.is_current) || data.committees[0];
  return (
    <>
      <header className="bill-hero card glass">
        <p className="kicker"><Link href="/bills">Bills</Link> · BDR {bill.bdr_number}{bill.house ? ` · ${bill.house}` : ""}</p>
        <div className="bill-title">
          <h1>{bill.bill_number || "BDR"}</h1>
          <p>{bill.title || "Untitled request"}</p>
        </div>
        <div className="bill-flags">
          <StatusPill status={bill.status} />
          <span className="pill">Fiscal {bill.fiscal_value || "Unknown"}</span>
          {bill.text_posted ? <span className="pill">Text posted</span> : null}
          {bill.governor_agenda ? <span className="pill">Governor agenda</span> : null}
          {bill.nelis_link ? <a className="btn btn-sm" href={bill.nelis_link}>NELIS</a> : null}
        </div>
        <ol className="stepper">
          {STATUS_ORDER.slice(0, 10).map((status, index) => <li key={status} className={index <= step ? "on" : ""}>{status}</li>)}
        </ol>
      </header>
      <div className="detail">
        <div className="detail-main">
          <section className="card">
            <h2>Summary</h2>
            <p>{bill.plain_english_summary || "No summary yet."}</p>
            {bill.pro_business_lens ? <p>{bill.pro_business_lens}</p> : null}
            {bill.fiscal_detail ? <p className="muted">{bill.fiscal_detail}</p> : null}
            {committee ? <p className="muted">Committee · {committee.name}</p> : null}
            <p className="muted">{bill.requester ? `Requested by ${bill.requester}` : "Requester not listed"}{bill.date_requested ? ` · ${formatDay(bill.date_requested)}` : ""}</p>
            <div className="row wrap">{data.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</div>
          </section>
          <section className="card">
            <h2>Notes</h2>
            <p className="muted">Headings, lists, checklists, tables, and @mentions. Saved on this bill only, never by the scan.</p>
            <NoteEditor ownerType="bill" ownerId={bill.id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
          </section>
          <section className="card">
            <h2>Files</h2>
            <Attachments ownerType="bill" ownerId={bill.id} files={files.map((file) => ({ id: file.id, filename: file.filename, contentType: file.contentType, byteSize: file.byteSize, createdAt: new Date(file.createdAt).toISOString() }))} />
          </section>
          <section className="card">
            <NewsFeed initial={feed} billId={bill.id} title="Coverage of this bill" />
          </section>
          <section className="card">
            <h2>Hearings</h2>
            {data.hearings.length === 0 ? <p className="muted">No hearings yet.</p> : (
              <ul className="list">
                {data.hearings.map((hearing) => (
                  <li key={hearing.id}>
                    <strong>{formatWhen(hearing.starts_at)}</strong>
                    <span>{hearing.committee}{hearing.type ? ` · ${hearing.type}` : ""}</span>
                    {hearing.outcome ? <small>{hearing.outcome}{hearing.vote_count ? ` · ${hearing.vote_count}` : ""}</small> : null}
                    {hearing.note ? <small>{hearing.note}</small> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2>Votes</h2>
            {data.votes.length === 0 ? <p className="muted">No votes yet.</p> : data.votes.map((vote) => (
              <article key={vote.id} style={{ marginBottom: 12 }}>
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
            <h2>History</h2>
            <ol className="vtimeline">
              {data.history.map((row) => <li key={`${row.status}-${row.changed_at}`}><StatusPill status={row.status} /><span className="faint">{formatWhen(row.changed_at)} · {row.source}</span></li>)}
            </ol>
          </section>
          {data.signals.length ? (
            <section className="card">
              <h2>Signals</h2>
              <ul className="list">{data.signals.map((signal) => <li key={signal.id}><a href={signal.url}>{signal.title || signal.url}</a><small>{signal.source} · {formatDay(signal.signal_date)}</small></li>)}</ul>
            </section>
          ) : null}
        </div>
        <aside className="rail">
          <section className="card">
            <h2>Sponsors</h2>
            {data.sponsors.length === 0 ? <p className="muted">No member sponsor yet.</p> : data.sponsors.map((person) => (
              <Link key={person.id} href={`/legislators/${person.id}`} className="row" style={{ gap: 8, marginBottom: 8 }}>
                <Avatar id={person.id} name={person.name} party={person.party} hasPhoto={person.photo} size="sm" />
                <span className="main-text"><strong>{person.name}</strong><small>{person.role} · {person.party}</small></span>
              </Link>
            ))}
          </section>
          <section className="card">
            <h2>Your read</h2>
            <p className="muted">Position and priority stay yours. The scan cannot set them.</p>
            <form action={saveStance} className="stack">
              <input type="hidden" name="billId" value={bill.id} />
              <label className="field">Position<select className="select" name="position" defaultValue={bill.position || ""}><option value="">Unset</option><option>Support</option><option>Oppose</option><option>Watch</option><option>Neutral</option><option>Undecided</option></select></label>
              <label className="field">Priority<select className="select" name="priority" defaultValue={bill.priority || ""}><option value="">Unset</option><option>High</option><option>Medium</option><option>Low</option><option>None</option></select></label>
              <label className="field">Short note<textarea className="input" name="notes" rows={4} defaultValue={bill.notes || ""} /></label>
              <button className="btn btn-primary" type="submit">Save</button>
            </form>
          </section>
          <section className="card">
            <h2>Watchlists</h2>
            {data.watchlists.map((list) => (
              <form key={list.id} action={toggleWatch} className="row" style={{ marginBottom: 6 }}>
                <input type="hidden" name="billId" value={bill.id} />
                <input type="hidden" name="watchlistId" value={list.id} />
                <input type="hidden" name="on" value={list.on_list ? "1" : "0"} />
                <button className="btn btn-sm" type="submit">{list.on_list ? "Remove" : "Add"}</button>
                <span>{list.name}</span>
              </form>
            ))}
            <p className="faint"><Link href={billHref(bill)}>Permalink</Link></p>
          </section>
        </aside>
      </div>
    </>
  );
}
