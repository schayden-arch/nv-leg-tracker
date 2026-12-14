import Link from "next/link";
import { StatusPill } from "@/components/shell";
import { saveWatchlist } from "@/lib/actions";
import { STATUS_ORDER, billHref, formatDay } from "@/lib/format";
import { filterOptions, listBills, type Filters } from "@/lib/queries";

type Search = Record<string, string | string[] | undefined>;

function one(params: Search, key: string): string {
  const value = params[key];
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function href(params: Search, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const text = Array.isArray(value) ? value[0] : value;
    if (text && key !== "page") query.set(key, text);
  }
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `/bills?${text}` : "/bills";
}

export default async function BillsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const filters: Filters = {
    q: one(params, "q"),
    tag: one(params, "tag"),
    sponsor: one(params, "sponsor"),
    committee: one(params, "committee"),
    status: one(params, "status"),
    house: one(params, "house"),
    priority: one(params, "priority"),
    position: one(params, "position"),
    fiscal: one(params, "fiscal"),
    governor: one(params, "governor"),
    watchlist: one(params, "watchlist"),
    page: Number(one(params, "page") || 1),
  };
  const [data, options] = await Promise.all([listBills(filters), filterOptions()]);
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">Measures</p>
          <h1>Bills and BDRs</h1>
        </div>
        <p className="count-line">{data.total.toLocaleString()} on this cut</p>
      </header>

      {options.watchlists.length > 0 ? (
        <div className="chips">
          <Link href="/bills" className={!filters.watchlist ? "chip on" : "chip"}>All</Link>
          {options.watchlists.map((list) => (
            <Link key={list.id} href={`/bills?watchlist=${list.id}`} className={filters.watchlist === list.id ? "chip on" : "chip"}>
              {list.name} <b>{list.n}</b>
            </Link>
          ))}
        </div>
      ) : null}

      <form className="filters" method="get">
        <label className="grow">
          Search
          <input name="q" defaultValue={filters.q} placeholder="Number, title, requester" />
        </label>
        <label>
          Issue
          <select name="tag" defaultValue={filters.tag}>
            <option value="">Any</option>
            {options.tags.map((tag) => <option key={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <label>
          Sponsor
          <select name="sponsor" defaultValue={filters.sponsor}>
            <option value="">Any</option>
            {options.sponsors.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
        <label>
          Committee
          <select name="committee" defaultValue={filters.committee}>
            <option value="">Any</option>
            {options.committees.map((committee) => <option key={committee.id} value={committee.id}>{committee.name}</option>)}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={filters.status}>
            <option value="">Any</option>
            {STATUS_ORDER.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label>
          House
          <select name="house" defaultValue={filters.house}>
            <option value="">Any</option>
            <option>Assembly</option>
            <option>Senate</option>
            <option>Other</option>
          </select>
        </label>
        <label>
          Priority
          <select name="priority" defaultValue={filters.priority}>
            <option value="">Any</option>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
            <option>None</option>
          </select>
        </label>
        <label>
          Position
          <select name="position" defaultValue={filters.position}>
            <option value="">Any</option>
            <option>Support</option>
            <option>Oppose</option>
            <option>Watch</option>
            <option>Neutral</option>
            <option>Undecided</option>
          </select>
        </label>
        <label>
          Fiscal note
          <select name="fiscal" defaultValue={filters.fiscal}>
            <option value="">Any</option>
            <option>Yes</option>
            <option>No</option>
            <option>Unknown</option>
          </select>
        </label>
        <label>
          Governor agenda
          <select name="governor" defaultValue={filters.governor}>
            <option value="">Any</option>
            <option value="yes">On agenda</option>
            <option value="no">Not on agenda</option>
          </select>
        </label>
        <button type="submit">Apply</button>
        <Link className="text-btn" href="/bills">Reset</Link>
      </form>

      <form className="inline-form" action={saveWatchlist}>
        <input name="name" placeholder="Name a watchlist" aria-label="Watchlist name" required />
        <button type="submit">Save list</button>
      </form>

      <div className="bill-list">
        {data.rows.map((bill) => (
          <article key={bill.id} className="bill-row">
            <Link href={billHref(bill)}>
              <div className="bill-id">
                <strong>{bill.bill_number || "BDR"}</strong>
                <span>{bill.bdr_number}</span>
              </div>
              <div className="bill-body">
                <h2>{bill.title || "Untitled request"}</h2>
                <p>
                  {bill.requester || "Requester unknown"}
                  {bill.sponsor ? ` · ${bill.sponsor}` : ""}
                  {bill.committee ? ` · ${bill.committee}` : ""}
                </p>
                <div className="tags">
                  {(bill.tags || []).map((tag) => <span key={tag}>{tag}</span>)}
                </div>
              </div>
              <div className="bill-side">
                <StatusPill status={bill.status} />
                <span>{bill.house || "—"}</span>
                <span>{bill.fiscal ? `Fiscal ${bill.fiscal}` : ""}</span>
                {bill.priority ? <b>{bill.priority}</b> : <span>{formatDay(bill.date_requested)}</span>}
                {bill.governor_agenda ? <em>Agenda</em> : null}
              </div>
            </Link>
          </article>
        ))}
      </div>

      <nav className="pager">
        {data.page > 1 ? <Link href={href(params, data.page - 1)}>Previous</Link> : <span />}
        <span>Page {data.page} of {data.pages}</span>
        {data.page < data.pages ? <Link href={href(params, data.page + 1)}>Next</Link> : <span />}
      </nav>
    </>
  );
}
