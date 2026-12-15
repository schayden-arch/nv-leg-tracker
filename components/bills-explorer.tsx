"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, GanttChart, LayoutGrid, Search, Scale, Table2 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { IssueBars, PartyDonut, StatusFunnel } from "@/components/charts";
import { StatusDot } from "@/components/status-dot";
import { EmptyState, PositionPill, PriorityPill, StatusPill } from "@/components/ui";
import { applyFilters, countBy, emptyFilters, filtersToQuery, groupBills, NO_SPONSOR, parseFilters, sortBills, UNSET, type BillFilters, type GroupKey, type SortDir, type SortKey } from "@/lib/bill-filters";
import { billHref, billLabel, formatDay, STATUS_ORDER } from "@/lib/format";
import { STATUS_COLORS } from "@/lib/palette";
import type { ExplorerBill, TimelineEvent } from "@/lib/queries";
import { deleteView, saveView, setBillBoard } from "@/lib/workspace-actions";

type ViewName = "table" | "kanban" | "calendar" | "timeline";
type SavedConfig = { filters?: BillFilters; view?: ViewName; sort?: SortKey; dir?: SortDir; group?: GroupKey };
const POSITIONS = ["Support", "Oppose", "Watch", "Neutral", "Undecided", UNSET];

function href(bill: ExplorerBill) {
  return billHref({ bill_number: bill.num, bdr_number: bill.bdr });
}
function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function BillsExplorer({
  bills,
  tags,
  sponsors,
  committees,
  watchlists,
  views,
  initial,
  events,
}: {
  bills: ExplorerBill[];
  tags: Array<{ id: number; name: string }>;
  sponsors: Array<{ id: string; name: string }>;
  committees: Array<{ id: string; name: string }>;
  watchlists: Array<{ id: string; name: string; n: number }>;
  views: Array<{ id: string; name: string; viewType: string; config: SavedConfig }>;
  initial: BillFilters;
  events: TimelineEvent[];
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<BillFilters>(initial);
  const [view, setView] = useState<ViewName>("table");
  const [sort, setSort] = useState<SortKey>("number");
  const [dir, setDir] = useState<SortDir>("asc");
  const [group, setGroup] = useState<GroupKey>("none");
  const [month, setMonth] = useState(() => new Date(2027, 0, 1));
  const [name, setName] = useState("");
  const labels = useMemo(() => Object.fromEntries([...sponsors.map((item) => [item.id, item.name]), ...committees.map((item) => [item.id, item.name]), ["None", "No committee"]]), [sponsors, committees]);

  function update(next: BillFilters) {
    setFilters(next);
    const query = filtersToQuery(next);
    window.history.replaceState(null, "", query ? `/bills?${query}` : "/bills");
  }
  function toggle(key: keyof BillFilters & string, value: string) {
    const current = filters[key as keyof BillFilters];
    if (!Array.isArray(current)) return;
    update({ ...filters, [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value] });
  }

  const rows = useMemo(() => sortBills(applyFilters(bills, filters), sort, dir), [bills, filters, sort, dir]);
  const statusCounts = countBy(applyFilters(bills, filters, "status"), "status");
  const partyCounts = countBy(applyFilters(bills, filters, "party"), "party");
  const tagCounts = countBy(applyFilters(bills, filters, "tag"), "tag");
  const statusData = STATUS_ORDER.map((status) => ({ status, n: statusCounts.get(status) || 0 })).filter((item) => item.n);
  const partyData = [...partyCounts.entries()].map(([party, n]) => ({ party, n }));
  const issueData = tags.map((tag) => ({ tag: tag.name, n: tagCounts.get(tag.name) || 0 })).filter((item) => item.n).sort((a, b) => b.n - a.n);

  function loadView(saved: (typeof views)[number]) {
    const config = saved.config || {};
    setView(config.view || (saved.viewType as ViewName) || "table");
    setSort(config.sort || "number");
    setDir(config.dir || "asc");
    setGroup(config.group || (saved.viewType === "kanban" ? "status" : "none"));
    update({ ...emptyFilters(), ...(config.filters || {}) });
  }

  return (
    <div>
      <div className="filterbar">
        <label className="search-trigger" style={{ minWidth: 240, flex: "1 1 240px" }}>
          <Search size={15} />
          <input className="input" style={{ border: 0, background: "transparent", padding: "0 4px", minHeight: 28 }} placeholder="Filter this list" value={filters.q} onChange={(event) => update({ ...filters, q: event.target.value })} />
        </label>
        <Select label="Status" options={STATUS_ORDER.map((item) => ({ id: item, name: item }))} selected={filters.status} onToggle={(value) => toggle("status", value)} />
        <Select label="Party" options={["Democratic", "Republican", "Nonpartisan", NO_SPONSOR].map((item) => ({ id: item, name: item }))} selected={filters.party} onToggle={(value) => toggle("party", value)} />
        <Select label="Position" options={POSITIONS.map((item) => ({ id: item, name: item }))} selected={filters.position} onToggle={(value) => toggle("position", value)} />
        <Select label="Priority" options={["High", "Medium", "Low", "None", UNSET].map((item) => ({ id: item, name: item }))} selected={filters.priority} onToggle={(value) => toggle("priority", value)} />
        <label className="field" style={{ margin: 0 }}>
          <span className="sr">Group</span>
          <select className="select" value={group} onChange={(event) => setGroup(event.target.value as GroupKey)}>
            {(["none", "status", "party", "house", "committee", "priority", "position", "fiscal", "rtype", "tag", "sponsor"] as GroupKey[]).map((item) => <option key={item} value={item}>{item === "none" ? "No grouping" : `Group by ${item}`}</option>)}
          </select>
        </label>
        <div className="segmented" style={{ marginLeft: "auto" }}>
          <button type="button" className={view === "table" ? "on" : ""} onClick={() => setView("table")}><Table2 size={14} />Table</button>
          <button type="button" className={view === "kanban" ? "on" : ""} onClick={() => setView("kanban")}><LayoutGrid size={14} />Board</button>
          <button type="button" className={view === "calendar" ? "on" : ""} onClick={() => setView("calendar")}><CalendarDays size={14} />Calendar</button>
          <button type="button" className={view === "timeline" ? "on" : ""} onClick={() => setView("timeline")}><GanttChart size={14} />Timeline</button>
        </div>
      </div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        {views.map((saved) => (
          <span key={saved.id} className="chip on" style={{ cursor: "pointer" }} onClick={() => loadView(saved)}>
            {saved.name}
            <button type="button" aria-label={`Remove ${saved.name}`} onClick={(event) => { event.stopPropagation(); deleteView(saved.id, "bills"); router.refresh(); }} style={{ border: 0, background: "transparent", cursor: "pointer" }}>×</button>
          </span>
        ))}
        <form className="row" action={async (form) => { const value = String(form.get("name") || "").trim(); if (!value) return; await saveView("bills", value, view, { filters, view, sort, dir, group }); setName(""); router.refresh(); }}>
          <input className="input" name="name" placeholder="Save this view" value={name} onChange={(event) => setName(event.target.value)} style={{ minHeight: 32, width: 160 }} />
          <button className="btn btn-sm" type="submit">Save</button>
        </form>
        <span className="faint" style={{ marginLeft: "auto", fontSize: 12 }}>{rows.length.toLocaleString()} bills</span>
      </div>
      {view === "table" ? (
        <div className="grid-3" style={{ marginBottom: 16 }}>
          <div className="card" style={{ padding: 14 }}><div className="card-title">Status</div><StatusFunnel data={statusData} selected={filters.status} onSelect={(status) => toggle("status", status)} /></div>
          <div className="card" style={{ padding: 14 }}><div className="card-title">Sponsor party</div><PartyDonut data={partyData} selected={filters.party} onSelect={(party) => toggle("party", party)} /></div>
          <div className="card" style={{ padding: 14 }}><div className="card-title">Issues</div><IssueBars data={issueData} selected={filters.tag} onSelect={(tag) => toggle("tag", tag)} /></div>
        </div>
      ) : null}
      {rows.length === 0 ? <EmptyState title="Nothing matches">Clear a filter or try another word.</EmptyState> : null}
      {view === "table" && rows.length > 0 ? <BillTable rows={rows} group={group} labels={labels} sort={sort} dir={dir} onSort={(key) => { setDir(sort === key && dir === "asc" ? "desc" : "asc"); setSort(key); }} /> : null}
      {view === "kanban" ? <BillBoard rows={rows} group={group === "position" ? "position" : "status"} onGroup={(next) => setGroup(next)} /> : null}
      {view === "calendar" ? <BillCalendar rows={rows} month={month} setMonth={setMonth} /> : null}
      {view === "timeline" ? <BillTimeline rows={rows} events={events} /> : null}
      <details style={{ marginTop: 16 }}>
        <summary className="faint" style={{ cursor: "pointer" }}>More filters</summary>
        <div className="row wrap" style={{ marginTop: 10 }}>
          <Select label="Sponsor" options={sponsors} selected={filters.sponsor} onToggle={(value) => toggle("sponsor", value)} />
          <Select label="Committee" options={committees} selected={filters.committee} onToggle={(value) => toggle("committee", value)} />
          <Select label="Issue" options={tags.map((tag) => ({ id: tag.name, name: tag.name }))} selected={filters.tag} onToggle={(value) => toggle("tag", value)} />
          <Select label="House" options={["Assembly", "Senate", "Other"].map((item) => ({ id: item, name: item }))} selected={filters.house} onToggle={(value) => toggle("house", value)} />
          <Select label="Fiscal" options={["Yes", "No", "Unknown"].map((item) => ({ id: item, name: item }))} selected={filters.fiscal} onToggle={(value) => toggle("fiscal", value)} />
          <Select label="Requester" options={["Legislator", "Committee", "Governor", "Agency", "Local Government", "Other"].map((item) => ({ id: item, name: item }))} selected={filters.rtype} onToggle={(value) => toggle("rtype", value)} />
          <label className="field" style={{ margin: 0 }}>
            <span className="sr">List</span>
            <select className="select" value={filters.list} onChange={(event) => update({ ...filters, list: event.target.value })}>
              <option value="">Any list</option>
              {watchlists.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.n})</option>)}
            </select>
          </label>
          <label className="chip"><input type="checkbox" checked={filters.gov === "yes"} onChange={(event) => update({ ...filters, gov: event.target.checked ? "yes" : "" })} /> Governor bills</label>
        </div>
      </details>
    </div>
  );
}

function Select({ label, options, selected, onToggle }: { label: string; options: Array<{ id: string; name: string }>; selected: string[]; onToggle: (value: string) => void }) {
  return (
    <details className="select-pop">
      <summary className="btn btn-sm">{label}{selected.length ? ` · ${selected.length}` : ""}</summary>
      <div className="popover glass-strong">
        {options.map((option) => (
          <label key={option.id} className="menu-item"><input type="checkbox" checked={selected.includes(option.id)} onChange={() => onToggle(option.id)} /> {option.name}</label>
        ))}
      </div>
    </details>
  );
}

function BillTable({ rows, group, labels, sort, dir, onSort }: { rows: ExplorerBill[]; group: GroupKey; labels: Record<string, string>; sort: SortKey; dir: SortDir; onSort: (sort: SortKey) => void }) {
  const groups = groupBills(rows, group, labels);
  const head = (key: SortKey, label: string) => <th><button type="button" className="sort" onClick={() => onSort(key)}>{label}{sort === key ? (dir === "asc" ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <div className="card flush">
      <table className="data">
        <thead><tr>{head("number", "Bill")}{head("title", "Title")}{head("status", "Status")}{head("sponsor", "Sponsor")}{head("committee", "Committee")}{head("priority", "Priority")}{head("position", "Position")}</tr></thead>
        <tbody>
          {groups.flatMap((bucket) => [
            group !== "none" ? <tr key={`g-${bucket.key}`}><td colSpan={7} className="group-row">{bucket.label} · {bucket.rows.length}</td></tr> : null,
            ...bucket.rows.map((bill) => (
              <tr key={bill.id} onClick={() => { window.location.href = href(bill); }} style={{ cursor: "pointer" }}>
                <td className="num">{billLabel({ bill_number: bill.num, bdr_number: bill.bdr })}</td>
                <td className="truncate" style={{ maxWidth: 360 }}>{bill.title || "Untitled"}</td>
                <td><StatusPill status={bill.status} /></td>
                <td>{bill.sponsor ? <span className="row" style={{ gap: 6 }}><Avatar id={bill.sponsorId} name={bill.sponsor} party={bill.party} hasPhoto={bill.photo} size="sm" /><span className="truncate">{bill.sponsor}</span></span> : <span className="faint">—</span>}</td>
                <td className="truncate" style={{ maxWidth: 180 }}>{bill.committee || "—"}</td>
                <td><PriorityPill value={bill.priority} /></td>
                <td><PositionPill value={bill.position} /></td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

function BillBoard({ rows, group, onGroup }: { rows: ExplorerBill[]; group: "status" | "position"; onGroup: (group: "status" | "position") => void }) {
  const columns = group === "status" ? STATUS_ORDER.filter((status) => rows.some((bill) => bill.status === status)) : POSITIONS;
  return (
    <div>
      <div className="segmented" style={{ marginBottom: 10 }}>
        <button type="button" className={group === "status" ? "on" : ""} onClick={() => onGroup("status")}>By status</button>
        <button type="button" className={group === "position" ? "on" : ""} onClick={() => onGroup("position")}>By position</button>
      </div>
      <div className="board">
        {columns.map((column) => {
          const all = rows.filter((bill) => (group === "status" ? bill.status : bill.position || UNSET) === column);
          return (
            <section key={column} className="board-col" onDragOver={(event) => event.preventDefault()} onDrop={async (event) => {
              const id = event.dataTransfer.getData("text/plain");
              if (id) await setBillBoard(id, group, column === UNSET ? "" : column);
            }}>
              <header><StatusDot status={group === "status" ? column : "BDR"} /><strong>{column}</strong><span className="count">{all.length}</span></header>
              {all.slice(0, 30).map((bill) => (
                <a key={bill.id} href={href(bill)} className="board-card" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", bill.id)}>
                  <span className="num">{billLabel({ bill_number: bill.num, bdr_number: bill.bdr })}</span>
                  <span className="truncate">{bill.title || "Untitled"}</span>
                </a>
              ))}
              {all.length > 30 ? <p className="faint" style={{ fontSize: 11.5, padding: "0 8px 8px" }}>{all.length - 30} more in this column</p> : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function BillCalendar({ rows, month, setMonth }: { rows: ExplorerBill[]; month: Date; setMonth: (date: Date) => void }) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const first = new Date(year, index, 1);
  const start = new Date(year, index, 1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const byDay = new Map<string, ExplorerBill[]>();
  for (const bill of rows) {
    if (!bill.requested) continue;
    const key = bill.requested.slice(0, 10);
    byDay.set(key, [...(byDay.get(key) || []), bill]);
  }
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="row" style={{ marginBottom: 8 }}>
        <button type="button" className="btn btn-sm" onClick={() => setMonth(new Date(year, index - 1, 1))}>Previous</button>
        <strong style={{ margin: "0 auto" }}>{month.toLocaleString("en-US", { month: "long", year: "numeric" })}</strong>
        <button type="button" className="btn btn-sm" onClick={() => setMonth(new Date(year, index + 1, 1))}>Next</button>
      </div>
      <div className="cal-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="cal-head">{day}</div>)}
        {days.map((day) => {
          const key = dayKey(day);
          const events = byDay.get(key) || [];
          return (
            <div key={key} className={`cal-day ${day.getMonth() === index ? "" : "muted-day"}`}>
              <span className="cal-num">{day.getDate()}</span>
              {events.slice(0, 3).map((bill) => <a key={bill.id} className="cal-ev" href={href(bill)} style={{ ["--c" as string]: STATUS_COLORS[bill.status] }}>{billLabel({ bill_number: bill.num, bdr_number: bill.bdr })}</a>)}
              {events.length > 3 ? <span className="faint" style={{ fontSize: 10 }}>+{events.length - 3}</span> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BillTimeline({ rows, events }: { rows: ExplorerBill[]; events: TimelineEvent[] }) {
  const visible = new Set(rows.map((bill) => bill.id));
  const shown = events.filter((event) => event.kind === "deadline" || !event.billId || visible.has(event.billId));
  const deadlines = shown.filter((event) => event.kind === "deadline").sort((a, b) => a.day.localeCompare(b.day));
  const lanes: Array<{ kind: TimelineEvent["kind"]; title: string; hint: string; icon: typeof Scale }> = [
    { kind: "hearing", title: "Hearings", hint: "Committee hearings and work sessions", icon: CalendarDays },
    { kind: "vote", title: "Floor votes", hint: "Recorded votes on the floor", icon: Scale },
    { kind: "status", title: "Status changes", hint: "Prefiles and later movement. 2025 request dates are not plotted.", icon: GanttChart },
  ];
  return (
    <div className="timeline">
      <section className="card glass">
        <div className="card-head">
          <h2>84th Session deadlines</h2>
          <span className="sub">February 1 through May 31, 2027</span>
        </div>
        <div className="card-body">
          {deadlines.length === 0 ? <EmptyState title="No session deadlines in this window" /> : (
            <div className="tl-track">
              {deadlines.map((event) => (
                <a key={event.id} href={event.href || "/calendar"} className="milestone">
                  <span>{formatDay(event.day)}</span>
                  <strong>{event.title}</strong>
                  <em>{event.detail}</em>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>
      <div className="tl-lanes">
        {lanes.map((lane) => {
          const items = shown.filter((event) => event.kind === lane.kind);
          const months = [...new Set(items.map((event) => event.day.slice(0, 7)))].sort().reverse();
          return (
            <section key={lane.kind} className="card glass tl-lane">
              <div className="card-head">
                <h2>{lane.title}</h2>
                <span className="sub">{items.length.toLocaleString()}</span>
              </div>
              <div className="card-body">
                <p className="faint" style={{ fontSize: 12 }}>{lane.hint}</p>
                {items.length === 0 ? (
                  <EmptyState icon={lane.icon} title={`No ${lane.title.toLowerCase()} yet`}>{lane.kind === "status" ? "Prefiles and floor movement show up here." : "These appear when the scan posts them."}</EmptyState>
                ) : months.map((month) => {
                  const group = items.filter((event) => event.day.startsWith(month));
                  return (
                    <div key={month} className="tl-month">
                      <header><strong>{formatDay(`${month}-01`).replace(/ \d+,/, "")}</strong><span>{group.length}</span></header>
                      {group.slice(0, 6).map((event) => (
                        <a key={event.id} href={event.href || "/bills"} className="tl-event">
                          <b>{event.title}</b>
                          <small>{formatDay(event.day)}{event.detail ? ` · ${event.detail}` : ""}</small>
                        </a>
                      ))}
                      {group.length > 6 ? <p className="faint" style={{ fontSize: 11.5 }}>{group.length - 6} more in {formatDay(`${month}-01`).replace(/ \d+,/, "")}</p> : null}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function initialBillFilters(params: Record<string, string | string[] | undefined>) {
  return parseFilters(params);
}
