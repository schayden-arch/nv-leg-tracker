import Link from "next/link";
import { notFound } from "next/navigation";
import { SentimentChart, VolumeChart } from "@/components/charts";
import { StatusPill } from "@/components/shell";
import { saveStance, toggleWatch } from "@/lib/actions";
import { billHref, formatDay, formatWhen } from "@/lib/format";
import { getBill } from "@/lib/queries";

export default async function BillPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getBill(slug);
  if (!data) notFound();
  const bill = data.bill;
  const label = bill.bill_number || bill.bdr_number;
  return (
    <>
      <header className="bill-hero">
        <p className="kicker">
          <Link href="/bills">Bills</Link>
          {" · "}
          BDR {bill.bdr_number}
          {bill.house ? ` · ${bill.house}` : ""}
        </p>
        <div className="bill-title">
          <h1>{bill.bill_number || "BDR"}</h1>
          <p>{bill.title || "Untitled request"}</p>
        </div>
        <div className="bill-flags">
          <StatusPill status={bill.status} />
          <span>Fiscal {bill.fiscal_value || "Unknown"}</span>
          {bill.text_posted ? <span>Text posted</span> : <span>No text yet</span>}
          {bill.governor_agenda ? <span>Governor agenda</span> : null}
          {bill.nelis_link ? <a href={bill.nelis_link}>NELIS</a> : null}
        </div>
      </header>

      <div className="detail">
        <div className="detail-main">
          <section>
            <h2>Summary</h2>
            <p>{bill.plain_english_summary || "No plain-English summary yet. That is written from bill text, not the title."}</p>
            {bill.pro_business_lens ? <blockquote>{bill.pro_business_lens}</blockquote> : null}
            <dl className="facts">
              <div><dt>Requester</dt><dd>{bill.requester || "—"}</dd></div>
              <div><dt>Type</dt><dd>{bill.requester_type || "—"}</dd></div>
              <div><dt>Requested</dt><dd>{formatDay(bill.date_requested)}</dd></div>
              <div><dt>Last checked</dt><dd>{formatDay(bill.last_checked)}</dd></div>
            </dl>
            {data.tags.length ? (
              <div className="tags">
                {data.tags.map((tag) => (
                  <Link key={tag} href={`/bills?tag=${encodeURIComponent(tag)}`}>{tag}</Link>
                ))}
              </div>
            ) : <p className="quiet">No issue tags.</p>}
          </section>

          <section>
            <h2>Status</h2>
            <ol className="timeline">
              {data.history.map((item) => (
                <li key={`${item.status}-${item.changed_at}`}>
                  <StatusPill status={item.status} />
                  <span>{formatWhen(item.changed_at)}</span>
                  <em>{item.source}</em>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2>Sponsor and committee</h2>
            {data.sponsors.length === 0 ? <p className="quiet">No sponsor linked.</p> : (
              <ul className="people">
                {data.sponsors.map((person) => (
                  <li key={person.id}>
                    <Link href={`/legislators/${person.id}`}>{person.name}</Link>
                    <span>{person.role} · {person.house} · {person.party}</span>
                  </li>
                ))}
              </ul>
            )}
            {data.committees.length === 0 ? <p className="quiet">No committee referral.</p> : (
              <ul className="people">
                {data.committees.map((committee) => (
                  <li key={committee.id}>
                    <Link href={`/committees/${committee.slug}`}>{committee.name}</Link>
                    <span>{committee.is_current ? "Current" : "Earlier"} · {committee.house}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>Hearings</h2>
            {data.hearings.length === 0 ? <p className="quiet">Not on an agenda yet.</p> : (
              <ul className="stack-list">
                {data.hearings.map((hearing) => (
                  <li key={hearing.id}>
                    <div className="deadline">
                      <span className="id">{formatWhen(hearing.starts_at)}</span>
                      <span>
                        <strong>{hearing.committee}</strong>
                        <small>{hearing.type}{hearing.outcome ? ` · ${hearing.outcome}` : ""}{hearing.note ? ` · ${hearing.note}` : ""}</small>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>Votes</h2>
            {data.votes.length === 0 ? <p className="quiet">No recorded votes.</p> : data.votes.map((vote) => (
              <article key={vote.id} className="vote">
                <header>
                  <strong>{vote.outcome || "Vote"}</strong>
                  <span>{formatWhen(vote.taken_at)}</span>
                  <span>{[vote.yea != null ? `${vote.yea} yea` : null, vote.nay != null ? `${vote.nay} nay` : null].filter(Boolean).join(" · ")}</span>
                </header>
                <ul>
                  {(vote.members as Array<{ name: string; vote: string }>).map((member) => (
                    <li key={member.name}><span>{member.name}</span><b data-vote={member.vote}>{member.vote}</b></li>
                  ))}
                </ul>
              </article>
            ))}
          </section>

          <section>
            <h2>Fiscal note</h2>
            <p className="fiscal">{bill.fiscal_value || "Unknown"}</p>
            <p>{bill.fiscal_detail || "No detail line. Unknown means the text is not posted yet."}</p>
          </section>

          <section>
            <h2>Signals</h2>
            {data.signals.length === 0 ? <p className="quiet">No matched clips.</p> : (
              <ul className="posts">
                {data.signals.map((signal) => (
                  <li key={signal.id}>
                    <a href={signal.url}>{signal.title || signal.url}</a>
                    <p>{signal.source} · {formatDay(signal.signal_date)} · {signal.matched ? "Matched" : "Unconfirmed"}</p>
                    {signal.notes ? <p>{signal.notes}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2>Social</h2>
            <div className="social-grid">
              <VolumeChart points={data.volume} />
              <SentimentChart rows={data.sentiment} />
            </div>
            {data.posts.length === 0 ? <p className="quiet">Posts arrive only through the ingest API. This app does not call X.</p> : (
              <ul className="posts">
                {data.posts.map((post) => (
                  <li key={post.id}>
                    <a href={post.url}>@{post.author_handle || "unknown"} · {post.author_type}</a>
                    <p>{post.body}</p>
                    <p className="quiet">
                      {formatWhen(post.posted_at)}
                      {" · "}
                      {post.sentiment || "no sentiment"}
                      {post.sentiment_score != null ? ` (${post.sentiment_score})` : ""}
                      {" · "}
                      {post.likes} likes · {post.reposts} reposts · {post.replies} replies · {post.quotes} quotes
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="stance">
          <h2>Your read</h2>
          <p className="quiet">Position, priority, and notes are never written by the scan.</p>
          <form action={saveStance}>
            <input type="hidden" name="billId" value={bill.id} />
            <label>
              Position
              <select name="position" defaultValue={bill.position || ""}>
                <option value="">Unset</option>
                <option>Support</option>
                <option>Oppose</option>
                <option>Watch</option>
                <option>Neutral</option>
                <option>Undecided</option>
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={bill.priority || ""}>
                <option value="">Unset</option>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
                <option>None</option>
              </select>
            </label>
            <label>
              Notes
              <textarea name="notes" rows={8} defaultValue={bill.notes || ""} />
            </label>
            <button type="submit">Save</button>
          </form>

          <h2>Watchlists</h2>
          {data.watchlists.length === 0 ? <p className="quiet">Name one from the bills list.</p> : data.watchlists.map((list) => (
            <form key={list.id} action={toggleWatch} className="watch-row">
              <input type="hidden" name="billId" value={bill.id} />
              <input type="hidden" name="watchlistId" value={list.id} />
              <input type="hidden" name="on" value={list.on_list ? "1" : "0"} />
              <button type="submit">{list.on_list ? "Remove" : "Add"}</button>
              <span>{list.name}</span>
            </form>
          ))}
          <p className="quiet"><Link href={billHref(bill)}>Permalink</Link> · {label}</p>
        </aside>
      </div>
    </>
  );
}
