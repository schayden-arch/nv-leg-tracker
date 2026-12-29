"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, GanttChart, LayoutGrid, Search, Scale, Table2 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { IssueBars, StatusFunnel } from "@/components/bars";
import { PartyDonut } from "@/components/lazy-charts";
import { StatusDot } from "@/components/status-dot";
import { EmptyState, PositionPill, PriorityPill, StatusPill } from "@/components/ui";
import { applyFilters, boardColumns, boardGroup, boardValue, countBy, emptyFilters, filtersToQuery, groupBills, nextHearing, NO_SPONSOR, sortBills, UNSET, type BillFilters, type BoardGroup, type ExplorerView, type GroupKey, type SortDir, type SortKey } from "@/lib/bill-filters";
import { billHref, billLabel, formatDay, pacificToday, plural, STATUS_ORDER } from "@/lib/format";
import { cardPositionLine, filterBarSlots, phoneBillCard, PHONE_MAX, usePhone } from "@/lib/mobile";
import { Popover } from "@/components/popover";
import { MotionIcon } from "@/components/motion-icons";
import { TagFilter } from "@/components/tag-filter";
import { useSave } from "@/components/toaster";
import { POSITION_COLORS, PRIORITY_COLORS, STATUS_COLORS } from "@/lib/palette";
import type { ExplorerBill, TimelineEvent } from "@/lib/queries";
import { loadTimeline } from "@/lib/actions";
import { POSITIONS as STORED_POSITIONS, PRIORITIES as STORED_PRIORITIES } from "@/lib/constants";
import { lastStop, leaveTrail, takeReturn, trailLabel } from "@/lib/bill-trail";
import { FILTER_DEBOUNCE_MS, visibleWindow } from "@/lib/window-rows";
import { bulkBills, deleteView, saveView, setBillBoard } from "@/lib/workspace-actions";

type SavedConfig = { filters?: BillFilters; view?: ExplorerView; sort?: SortKey; dir?: SortDir; group?: GroupKey };
const GROUP_NAMES: Record<string, string> = { tag: "issue", rtype: "requester", fiscal: "fiscal note", rec: "recommendation", past: "earlier version" };
const POSITIONS = [...STORED_POSITIONS, UNSET];
const RECOMMENDED = ["Support", "Oppose", "Watch", "Neutral", "Too early"];
const PAST_KINDS = ["Filed again", "Reworked", "Updates a law"];
const PRIORITIES = [...STORED_PRIORITIES, UNSET];

function href(bill: ExplorerBill) {
  return billHref({ bill_number: bill.num, bdr_number: bill.bdr });
}
function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function monthStart(day: string) {
  const [year, month] = day.split("-").map(Number);
  return new Date(year || 2027, (month || 1) - 1, 1);
}

export function BillsExplorer({
  bills,
  tags,
  sponsors,
  committees,
  watchlists,
  views,
  initial,
  query,
  events,
}: {
  bills: ExplorerBill[];
  tags: Array<{ id: number; name: string }>;
  sponsors: Array<{ id: string; name: string }>;
  committees: Array<{ id: string; name: string }>;
  watchlists: Array<{ id: string; name: string; n: number }>;
  views: Array<{ id: string; name: string; viewType: string; config: SavedConfig }>;
  initial: BillFilters;
  query: { view: ExplorerView; sort: SortKey; dir: SortDir; group: GroupKey };
  events: TimelineEvent[] | null;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<BillFilters>(initial);
  const [view, setView] = useState<ExplorerView>(query.view);
  const [sort, setSort] = useState<SortKey>(query.sort);
  const [dir, setDir] = useState<SortDir>(query.dir);
  const [group, setGroup] = useState<GroupKey>(query.group);
  const [month, setMonth] = useState(() => monthStart(pacificToday()));
  const [name, setName] = useState("");
  const [activeId, setActiveId] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const phone = usePhone();
  const save = useSave();
  const [charts, setCharts] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [patches, setPatches] = useState<Record<string, Partial<ExplorerBill>>>({});
  const [taskTitle, setTaskTitle] = useState("");
  const [openCols, setOpenCols] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState(initial.q);
  const [timeline, setTimeline] = useState<TimelineEvent[] | null>(events);
  const labels = useMemo(() => Object.fromEntries([...sponsors.map((item) => [item.id, item.name]), ...committees.map((item) => [item.id, item.name]), ["None", "No committee"]]), [sponsors, committees]);
  const live = useMemo(() => bills.map((bill) => (patches[bill.id] ? { ...bill, ...patches[bill.id] } : bill)), [bills, patches]);

  function write(nextFilters: BillFilters, nextView = view, nextSort = sort, nextDir = dir, nextGroup = group) {
    const search = filtersToQuery(nextFilters, {
      view: nextView === "table" ? "" : nextView,
      sort: nextSort === "number" ? "" : nextSort,
      dir: nextDir === "asc" ? "" : nextDir,
      group: nextGroup === "none" ? "" : nextGroup,
    });
    window.history.replaceState(null, "", search ? `/bills?${search}` : "/bills");
  }
  function update(next: BillFilters) {
    setFilters(next);
    write(next);
  }
  function toggle(key: keyof BillFilters & string, value: string) {
    const current = filters[key as keyof BillFilters];
    if (!Array.isArray(current)) return;
    update({ ...filters, [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value] });
  }
  const filtersRef = useRef(filters);
  const commitRef = useRef(update);
  filtersRef.current = filters;
  commitRef.current = update;
  useEffect(() => { setDraft(filters.q); }, [filters.q]);
  useEffect(() => {
    const handle = window.setTimeout(() => {
      const current = filtersRef.current;
      if (draft === current.q) return;
      commitRef.current({ ...current, q: draft });
    }, FILTER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [draft]);
  useEffect(() => {
    if (view !== "timeline" || timeline) return;
    let cancel = false;
    void loadTimeline().then((result) => {
      if (!cancel && result.ok) setTimeline(result.events);
    });
    return () => { cancel = true; };
  }, [view, timeline]);

  function chooseView(next: ExplorerView) {
    const nextGroup = next === "kanban" && group !== "position" && group !== "priority" && group !== "stage" ? "position" : group;
    setView(next);
    setGroup(nextGroup);
    write(filters, next, sort, dir, nextGroup);
  }

  const rows = useMemo(() => sortBills(applyFilters(live, filters), sort, dir), [live, filters, sort, dir]);
  const statusCounts = countBy(applyFilters(live, filters, "status"), "status");
  const partyCounts = countBy(applyFilters(live, filters, "party"), "party");
  const recCounts = countBy(applyFilters(live, filters, "rec"), "rec");
  const pastCounts = countBy(applyFilters(live, filters, "past"), "past");
  const tagCounts = countBy(applyFilters(live, filters, "tag"), "tag");
  const statusData = STATUS_ORDER.map((status) => ({ status, n: statusCounts.get(status) || 0 })).filter((item) => item.n);
  const partyData = [...partyCounts.entries()].map(([party, n]) => ({ party, n }));
  const issueData = tags.map((tag) => ({ tag: tag.name, n: tagCounts.get(tag.name) || 0 })).filter((item) => item.n).sort((a, b) => b.n - a.n);
  const active = views.find((saved) => saved.id === activeId) || null;

  // Opening a bill remembers this list and its order, so the bill page can step through it and come back.
  function remember(event: ReactMouseEvent) {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[href^='/bills/']");
    if (!link) return;
    const at = link.getAttribute("href") || "";
    const field = boardGroup(group);
    const inOrder = view === "table"
      ? groupBills(rows, group, labels).flatMap((bucket) => bucket.rows)
      : view === "kanban" ? boardColumns(field).flatMap((column) => rows.filter((bill) => boardValue(bill, field) === column)) : rows;
    leaveTrail({
      href: `${window.location.pathname}${window.location.search}`,
      label: active?.name || trailLabel(filters, labels, watchlists.find((item) => item.id === filters.list)?.name),
      stops: inOrder.map(href),
      at,
    });
  }

  const [returning, setReturning] = useState<string | null>(null);
  useEffect(() => {
    setReturning(takeReturn());
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setReturning(lastStop());
      router.refresh();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [router]);
  const root = useRef<HTMLDivElement>(null);
  const revealed = useRef<string | null>(null);
  useEffect(() => {
    if (!returning || revealed.current === returning) return;
    revealed.current = returning;
    return revealBill(root.current, returning, rows.findIndex((bill) => href(bill) === returning), rows.length, () => { setReturning(null); revealed.current = null; });
  // Runs once per return. The list may still be drawing, and revealBill waits for the row.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returning]);

  function loadView(saved: (typeof views)[number]) {
    const config = saved.config || {};
    const nextView = config.view || (saved.viewType as ExplorerView) || "table";
    const nextSort = config.sort || "number";
    const nextDir = config.dir || "asc";
    const nextGroup = config.group || (saved.viewType === "kanban" ? "position" : "none");
    const nextFilters = { ...emptyFilters(), ...(config.filters || {}) };
    setView(nextView);
    setSort(nextSort);
    setDir(nextDir);
    setGroup(nextGroup);
    setFilters(nextFilters);
    setActiveId(saved.id);
    write(nextFilters, nextView, nextSort, nextDir, nextGroup);
  }

  // The table heading sticks right under the filter bar, whatever height the bar wraps to.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = bar.current;
    if (!node) return;
    const watch = new ResizeObserver(() => root.current?.style.setProperty("--bar-h", `${node.offsetHeight}px`));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);

  async function runBulk(kind: "priority" | "position" | "list" | "task", value: string) {
    if (!value || selected.length === 0) return;
    if (kind === "priority" || kind === "position") {
      setPatches((current) => {
        const next = { ...current };
        for (const id of selected) next[id] = { ...next[id], [kind]: value };
        return next;
      });
    }
    await save(kind === "task" ? "Task" : kind === "list" ? "Tag" : kind === "priority" ? "Priority" : "Position", () => bulkBills(selected, kind, value));
    setSelected([]);
    setTaskTitle("");
    router.refresh();
  }

  return (
    <div ref={root} onClickCapture={remember}>
      <div className="filterbar" ref={bar} data-slots={filterBarSlots(phone ? PHONE_MAX : 1440).join(" ")}>
        <label className="search-trigger">
          <Search size={15} />
          <input className="input" placeholder="Filter this list" value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Filter this list" />
        </label>
        <div className="bar-extra">
          <FilterMenu name="status" label="Status" count={filters.status.length} open={menu} setOpen={setMenu}>
            {STATUS_ORDER.map((item) => <Check key={item} label={item} checked={filters.status.includes(item)} onChange={() => toggle("status", item)} />)}
          </FilterMenu>
          <button type="button" className="btn btn-sm charts-toggle" onClick={() => setCharts((value) => !value)}>{charts ? "Hide charts" : "Charts"}</button>
        </div>
        <FilterMenu name="filters" label="Filters" end count={filters.party.length + filters.sponsor.length + filters.committee.length + filters.tag.length + filters.house.length + filters.fiscal.length + filters.rtype.length + filters.position.length + filters.priority.length + (filters.list ? 1 : 0) + (filters.gov ? 1 : 0)} open={menu} setOpen={setMenu}>
          <div className="sheet-tools">
            <p className="faint">Status</p>
            {STATUS_ORDER.map((item) => <Check key={`sheet-${item}`} label={item} checked={filters.status.includes(item)} onChange={() => toggle("status", item)} />)}
            <p className="faint">Group</p>
            <select className="select" aria-label="Group" value={group} onChange={(event) => { const next = event.target.value as GroupKey; setGroup(next); write(filters, view, sort, dir, next); }}>
              {(["none", "status", "party", "house", "committee", "priority", "position", "rec", "past", "fiscal", "rtype", "tag", "sponsor"] as GroupKey[]).map((item) => <option key={item} value={item}>{item === "none" ? "No grouping" : `Group by ${GROUP_NAMES[item] || item}`}</option>)}
            </select>
            <div className="segmented">
              <button type="button" className={view === "table" ? "on" : ""} onClick={() => chooseView("table")}><Table2 size={14} />Table</button>
              <button type="button" className={view === "kanban" ? "on" : ""} onClick={() => chooseView("kanban")}><LayoutGrid size={14} />Board</button>
              <button type="button" className={view === "calendar" ? "on" : ""} onClick={() => chooseView("calendar")}><CalendarDays size={14} />Calendar</button>
              <button type="button" className={view === "timeline" ? "on" : ""} onClick={() => chooseView("timeline")}><GanttChart size={14} />Timeline</button>
            </div>
            <button type="button" className="btn" onClick={() => setCharts((value) => !value)}>{charts ? "Hide charts" : "Charts"}</button>
          </div>
          <p className="faint">Party</p>
          {["Democratic", "Republican", "Nonpartisan", NO_SPONSOR].map((item) => <Check key={item} label={item} checked={filters.party.includes(item)} onChange={() => toggle("party", item)} />)}
          <p className="faint">Position</p>
          {POSITIONS.map((item) => <Check key={item} label={item} checked={filters.position.includes(item)} onChange={() => toggle("position", item)} />)}
          <p className="faint">Priority</p>
          {PRIORITIES.map((item) => <Check key={item} label={item} checked={filters.priority.includes(item)} onChange={() => toggle("priority", item)} />)}
          <p className="faint">Sponsor</p>
          {sponsors.map((item) => <Check key={item.id} label={item.name} checked={filters.sponsor.includes(item.id)} onChange={() => toggle("sponsor", item.id)} />)}
          <p className="faint">Committee</p>
          {committees.map((item) => <Check key={item.id} label={item.name} checked={filters.committee.includes(item.id)} onChange={() => toggle("committee", item.id)} />)}
          <p className="faint">Issue</p>
          {tags.map((item) => <Check key={item.name} label={item.name} checked={filters.tag.includes(item.name)} onChange={() => toggle("tag", item.name)} />)}
          <p className="faint">House</p>
          {["Assembly", "Senate", "Other"].map((item) => <Check key={item} label={item} checked={filters.house.includes(item)} onChange={() => toggle("house", item)} />)}
          <p className="faint">Fiscal</p>
          {["Yes", "No", "Unknown"].map((item) => <Check key={item} label={item} checked={filters.fiscal.includes(item)} onChange={() => toggle("fiscal", item)} />)}
          <p className="faint">Requester</p>
          {["Legislator", "Committee", "Governor", "Agency", "Local Government", "Other"].map((item) => <Check key={item} label={item} checked={filters.rtype.includes(item)} onChange={() => toggle("rtype", item)} />)}
          <label className="field">
            <span>List</span>
            <select className="select" value={filters.list} onChange={(event) => update({ ...filters, list: event.target.value })}>
              <option value="">Any tag</option>
              {watchlists.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.n})</option>)}
            </select>
          </label>
          <Check label="Governor bills" checked={filters.gov === "yes"} onChange={() => update({ ...filters, gov: filters.gov === "yes" ? "" : "yes" })} />
        </FilterMenu>
        <div className="bar-extra">
          <label className="field">
            <span className="sr">Group</span>
            <select className="select" value={group} onChange={(event) => { const next = event.target.value as GroupKey; setGroup(next); write(filters, view, sort, dir, next); }}>
              {(["none", "status", "party", "house", "committee", "priority", "position", "rec", "past", "fiscal", "rtype", "tag", "sponsor"] as GroupKey[]).map((item) => <option key={item} value={item}>{item === "none" ? "No grouping" : `Group by ${GROUP_NAMES[item] || item}`}</option>)}
            </select>
          </label>
          <div className="segmented spacer-left">
            <button type="button" className={view === "table" ? "on" : ""} onClick={() => chooseView("table")}><Table2 size={14} />Table</button>
            <button type="button" className={view === "kanban" ? "on" : ""} onClick={() => chooseView("kanban")}><LayoutGrid size={14} />Board</button>
            <button type="button" className={view === "calendar" ? "on" : ""} onClick={() => chooseView("calendar")}><CalendarDays size={14} />Calendar</button>
            <button type="button" className={view === "timeline" ? "on" : ""} onClick={() => chooseView("timeline")}><GanttChart size={14} />Timeline</button>
          </div>
        </div>
      </div>
      <div className="row wrap rec-filter" role="group" aria-label="Filter by recommended position">
        <span className="muted">Recommended</span>
        {RECOMMENDED.map((item) => (
          <button key={item} type="button" className={filters.rec.includes(item) ? "chip on" : "chip"} aria-pressed={filters.rec.includes(item)} onClick={() => toggle("rec", item)}>
            <StatusDot status={item} color={POSITION_COLORS[item]} />{item} <b>{(recCounts.get(item) || 0).toLocaleString()}</b>
          </button>
        ))}
      </div>
      <div className="row wrap rec-filter" role="group" aria-label="Filter by earlier version">
        <span className="muted">Past sessions</span>
        {PAST_KINDS.map((item) => (
          <button key={item} type="button" className={filters.past.includes(item) ? "chip on" : "chip"} aria-pressed={filters.past.includes(item)} onClick={() => toggle("past", item)}>
            {item} <b>{(pastCounts.get(item) || 0).toLocaleString()}</b>
          </button>
        ))}
      </div>
      <div className="row wrap view-save">
        <TagFilter tags={watchlists} value={filters.list} all="" onChange={(id) => update({ ...filters, list: id })} />
        {views.map((saved) => (
          <button key={saved.id} type="button" className={saved.id === activeId ? "chip on watch-chip" : "chip watch-chip"} onClick={() => loadView(saved)}><MotionIcon name="star" active={saved.id === activeId} />{saved.name}</button>
        ))}
        {active ? (
          <>
            <button type="button" className="btn btn-sm" onClick={async () => { await save("View", () => saveView("bills", active.name, view, { filters, view, sort, dir, group })); router.refresh(); }}>Update</button>
            <button type="button" className="btn btn-sm" onClick={async () => { if (!window.confirm(`Delete the saved view ${active.name}?`)) return; await save("View", () => deleteView(active.id, "bills")); setActiveId(""); router.refresh(); }}>Delete</button>
          </>
        ) : null}
        <form className="row" action={async (form) => { const value = String(form.get("name") || "").trim(); if (!value) return; await save("View", () => saveView("bills", value, view, { filters, view, sort, dir, group })); setName(""); router.refresh(); }}>
          <input className="input" name="name" placeholder="Save this view" value={name} onChange={(event) => setName(event.target.value)} aria-label="View name" />
          <button className="btn btn-sm" type="submit">Save</button>
        </form>
        <span className="faint spacer-left">{plural(rows.length, "bill")}</span>
      </div>
      {view === "table" ? (
        <div className={charts ? "charts-desktop grid-3 open" : "charts-desktop grid-3"}>
          <div className="card"><div className="card-title">Status</div><StatusFunnel data={statusData} selected={filters.status} onSelect={(status) => toggle("status", status)} /></div>
          <div className="card"><div className="card-title">Sponsor party</div><PartyDonut data={partyData} selected={filters.party} onSelect={(party) => toggle("party", party)} /></div>
          <div className="card"><div className="card-title">Issues</div><IssueBars data={issueData} selected={filters.tag} onSelect={(tag) => toggle("tag", tag)} /></div>
        </div>
      ) : null}
      {selected.length > 0 ? (
        <div className="bulk-bar card">
          <strong>{selected.length} selected</strong>
          <select className="select" aria-label="Set priority" defaultValue="" onChange={(event) => { const value = event.target.value; event.target.value = ""; void runBulk("priority", value); }}>
            <option value="">Set priority</option>
            {PRIORITIES.filter((item) => item !== UNSET).map((item) => <option key={item}>{item}</option>)}
          </select>
          <select className="select" aria-label="Set position" defaultValue="" onChange={(event) => { const value = event.target.value; event.target.value = ""; void runBulk("position", value); }}>
            <option value="">Set position</option>
            {POSITIONS.filter((item) => item !== UNSET).map((item) => <option key={item}>{item}</option>)}
          </select>
          <select className="select" aria-label="Track or tag" defaultValue="" onChange={(event) => { const value = event.target.value; event.target.value = ""; void runBulk("list", value); }}>
            <option value="">Track or tag</option>
            {watchlists.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <input className="input" value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Task title" aria-label="Task title" />
          <button type="button" className="btn btn-sm" onClick={() => void runBulk("task", taskTitle)}>Create task</button>
        </div>
      ) : null}
      {rows.length === 0 ? <EmptyState title="Nothing matches">Clear a filter or try another word.</EmptyState> : null}
      {view === "table" && rows.length > 0 ? (
        <BillTable
          rows={rows}
          group={group}
          labels={labels}
          sort={sort}
          dir={dir}
          selected={selected}
          onSort={(key) => { const next = sort === key && dir === "asc" ? "desc" : "asc"; setDir(next); setSort(key); write(filters, view, key, next, group); }}
          onToggle={(id) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
          onToggleAll={() => setSelected((current) => current.length === rows.length ? [] : rows.map((bill) => bill.id))}
        />
      ) : null}
      {view === "kanban" ? (
        <BillBoard
          rows={rows}
          field={boardGroup(group)}
          openCols={openCols}
          onField={(next) => { setGroup(next); write(filters, view, sort, dir, next); }}
          onShow={(column) => setOpenCols((current) => ({ ...current, [column]: true }))}
          onMove={async (id, field, value) => {
            setPatches((current) => ({ ...current, [id]: { ...current[id], [field]: value || null } }));
            await save(field === "position" ? "Position" : field === "priority" ? "Priority" : "Stage", () => setBillBoard(id, field, value));
          }}
        />
      ) : null}
      {view === "calendar" ? <BillCalendar rows={rows} month={month} setMonth={setMonth} /> : null}
      {view === "timeline" ? (timeline ? <BillTimeline rows={rows} events={timeline} /> : <p className="faint">Loading the session timeline</p>) : null}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return <label className="menu-item"><input type="checkbox" checked={checked} onChange={onChange} /> {label}</label>;
}

function FilterMenu({ name, label, count, open, setOpen, end = false, children }: { name: string; label: string; count: number; open: string | null; setOpen: (name: string | null) => void; end?: boolean; children: ReactNode }) {
  const on = open === name;
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className={end ? "select-pop menu-end" : "select-pop"}>
      <button type="button" className="btn btn-sm" aria-expanded={on} onClick={() => setOpen(on ? null : name)}>{label}{count ? ` · ${count}` : ""}</button>
      <Popover open={on} onClose={() => setOpen(null)} label={label} boundary={box}>{children}</Popover>
    </div>
  );
}

/**
 * Brings a bill back into view. Long lists draw only the rows near the screen, so this jumps to
 * where the row should be, lets the list draw, and then settles on the row itself.
 */
function revealBill(root: HTMLElement | null, target: string, index: number, count: number, done: () => void): () => void {
  let frame = 0;
  let calm = 0;
  let turns = 0;
  let last = Number.NaN;
  const finish = (row?: HTMLElement) => {
    if (row) {
      row.classList.add("came-back");
      window.setTimeout(() => row.classList.remove("came-back"), 2200);
    }
    done();
  };
  const look = () => {
    turns += 1;
    const row = [...(root?.querySelectorAll<HTMLElement>("[data-bill]") || [])].find((node) => node.dataset.bill === target && node.getClientRects().length > 0);
    if (row) {
      row.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      const top = Math.round(row.getBoundingClientRect().top);
      calm = top === last ? calm + 1 : 0;
      last = top;
      if (calm >= 3 || turns > 60) return finish(row);
    } else {
      const list = [...(root?.querySelectorAll<HTMLElement>("[data-list]") || [])].find((node) => node.getClientRects().length > 0);
      if (index < 0 || !list || turns > 60) return finish();
      const box = list.getBoundingClientRect();
      window.scrollTo({ top: box.top + window.scrollY + (box.height * index) / Math.max(1, count) - window.innerHeight / 2, behavior: "instant" });
    }
    frame = requestAnimationFrame(look);
  };
  frame = requestAnimationFrame(look);
  return () => cancelAnimationFrame(frame);
}

// Typical heights, used only for rows that have not been drawn yet.
const CARD_ROW = 167;
const TABLE_ROW = 68;
const DRAW_AHEAD = 18;

function useSlice(keys: string[], rowPx: number, node: RefObject<HTMLElement | null>) {
  const count = keys.length;
  const [range, setRange] = useState(() => visibleWindow(count, 0, 0, 900, rowPx, DRAW_AHEAD));
  const sizes = useRef(new Map<string, number>());

  useEffect(() => {
    let frame = 0;
    let width = 0;
    const sizeOf = (index: number) => sizes.current.get(keys[index]);
    const measure = () => {
      frame = 0;
      const el = node.current;
      if (!el || getComputedStyle(el).display === "none") return;
      if (width !== el.clientWidth) { if (width) sizes.current.clear(); width = el.clientWidth; }
      for (const row of el.querySelectorAll<HTMLElement>("[data-row]")) {
        if (!sizes.current.has(row.dataset.row!)) sizes.current.set(row.dataset.row!, row.getBoundingClientRect().height + (parseFloat(getComputedStyle(row.parentElement!).rowGap) || 0));
      }
      const listTop = el.getBoundingClientRect().top + window.scrollY;
      const near = visibleWindow(count, window.scrollY, listTop, window.innerHeight, rowPx, 5, sizeOf);
      // Draw a new batch only when the edge of the last one comes near.
      setRange((prev) => (near.start >= prev.start && near.end <= prev.end && prev.end <= count ? prev : visibleWindow(count, window.scrollY, listTop, window.innerHeight, rowPx, DRAW_AHEAD, sizeOf)));
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(measure); };
    measure();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, [keys, count, rowPx, node]);

  const space = (from: number, to: number) => {
    let total = 0;
    for (let index = from; index < to; index += 1) total += sizes.current.get(keys[index]) ?? rowPx;
    return total;
  };
  return { ...range, before: space(0, range.start), after: space(range.end, count) };
}

function BillTable({ rows, group, labels, sort, dir, selected, onSort, onToggle, onToggleAll }: { rows: ExplorerBill[]; group: GroupKey; labels: Record<string, string>; sort: SortKey; dir: SortDir; selected: string[]; onSort: (sort: SortKey) => void; onToggle: (id: string) => void; onToggleAll: () => void }) {
  const groups = useMemo(() => groupBills(rows, group, labels), [rows, group, labels]);
  const lines = useMemo(() => {
    const out: Array<{ kind: "group"; key: string; label: string; n: number } | { kind: "bill"; key: string; bill: ExplorerBill }> = [];
    for (const bucket of groups) {
      if (group !== "none") out.push({ kind: "group", key: bucket.key, label: bucket.label, n: bucket.rows.length });
      for (const bill of bucket.rows) out.push({ kind: "bill", key: group === "none" ? bill.id : `${bucket.key}-${bill.id}`, bill });
    }
    return out;
  }, [groups, group]);
  const cardsRef = useRef<HTMLUListElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const cardKeys = useMemo(() => rows.map((bill) => bill.id), [rows]);
  const lineKeys = useMemo(() => lines.map((line) => (line.kind === "group" ? `g-${line.key}` : line.key)), [lines]);
  const cards = useSlice(cardKeys, CARD_ROW, cardsRef);
  const table = useSlice(lineKeys, TABLE_ROW, tableRef);
  const cardRows = rows.slice(cards.start, cards.end);
  const tableLines = lines.slice(table.start, table.end);
  const head = (key: SortKey, label: string) => <th><button type="button" className="sort" onClick={() => onSort(key)}>{label}{sort === key ? (dir === "asc" ? " ↑" : " ↓") : ""}</button></th>;
  return (
    <>
      <ul className="bill-cards" ref={cardsRef} data-list="">
        {cards.start > 0 ? <li className="v-pad" style={{ ["--span" as string]: `${cards.before}px` }} /> : null}
        {cardRows.map((bill) => {
          const card = phoneBillCard({
            number: billLabel({ bill_number: bill.num, bdr_number: bill.bdr }),
            title: bill.title || "",
            status: bill.status,
            nextHearing: formatDay(nextHearing(bill)),
            position: bill.position,
          });
          const position = cardPositionLine(card.position);
          return (
            <li key={bill.id} data-row={bill.id} data-bill={href(bill)} className="card bill-card">
              <a className="bill-card-number" href={href(bill)}>{card.number}</a>
              <p className="bill-card-title">{card.title}{bill.pastFrom ? <small className="past-tag">{bill.past}, {bill.pastFrom}</small> : null}</p>
              <p className="bill-card-status"><StatusPill status={card.status} /></p>
              <p className="bill-card-hearing">{nextHearing(bill) ? `Next hearing ${card.nextHearing}` : "No hearing set"}</p>
              {position ? <p className="bill-card-position">{position}</p> : null}
            </li>
          );
        })}
        {cards.end < rows.length ? <li className="v-pad" style={{ ["--span" as string]: `${cards.after}px` }} /> : null}
      </ul>
      <div className="card flush data-scroll table-pin" ref={tableRef} data-list="">
        <table className="data explorer">
          <colgroup>
            <col className="col-check" /><col className="col-num" /><col className="col-title" /><col className="col-status" /><col className="col-sponsor" /><col className="col-committee" /><col className="col-hearing" /><col className="col-changed" /><col className="col-priority" /><col className="col-position" />
          </colgroup>
          <thead>
            <tr>
              <th className="check-cell"><input type="checkbox" aria-label="Select all" checked={selected.length === rows.length && rows.length > 0} onChange={onToggleAll} /></th>
              {head("number", "Bill")}{head("title", "Title")}{head("status", "Status")}{head("sponsor", "Sponsor")}{head("committee", "Committee")}{head("hearing", "Next hearing")}{head("changed", "Last changed")}{head("priority", "Priority")}{head("position", "Position")}
            </tr>
          </thead>
          <tbody>
            {table.start > 0 ? <tr className="v-pad"><td colSpan={10} style={{ ["--span" as string]: `${table.before}px` }} /></tr> : null}
            {tableLines.map((line) => line.kind === "group" ? (
              <tr key={`g-${line.key}`} data-row={`g-${line.key}`} className="group-row"><td colSpan={10}>{line.label} · {line.n}</td></tr>
            ) : (
              <tr key={line.key} data-row={line.key} data-bill={href(line.bill)}>
                <td className="check-cell"><input type="checkbox" aria-label={`Select ${billLabel({ bill_number: line.bill.num, bdr_number: line.bill.bdr })}`} checked={selected.includes(line.bill.id)} onChange={() => onToggle(line.bill.id)} /></td>
                <td className="num"><a className="row-link" href={href(line.bill)}>{billLabel({ bill_number: line.bill.num, bdr_number: line.bill.bdr })}</a></td>
                <td>{line.bill.title || "Untitled"}{line.bill.pastFrom ? <small className="past-tag">{line.bill.past}, {line.bill.pastFrom}</small> : null}</td>
                <td><StatusPill status={line.bill.status} /></td>
                <td>{line.bill.sponsor ? <span className="row"><Avatar id={line.bill.sponsorId} name={line.bill.sponsor} party={line.bill.party} hasPhoto={line.bill.photo} size="sm" /><span>{line.bill.sponsor}</span></span> : null}</td>
                <td>{line.bill.committee}</td>
                <td className="nowrap">{nextHearing(line.bill) ? formatDay(nextHearing(line.bill)) : null}</td>
                <td className="nowrap">{line.bill.changed ? formatDay(line.bill.changed) : null}</td>
                <td><PriorityPill value={line.bill.priority} /></td>
                <td><PositionPill value={line.bill.position} /></td>
              </tr>
            ))}
            {table.end < lines.length ? <tr className="v-pad"><td colSpan={10} style={{ ["--span" as string]: `${table.after}px` }} /></tr> : null}
          </tbody>
        </table>
      </div>
    </>
  );
}

function BillBoard({ rows, field, openCols, onField, onShow, onMove }: { rows: ExplorerBill[]; field: BoardGroup; openCols: Record<string, boolean>; onField: (field: BoardGroup) => void; onShow: (column: string) => void; onMove: (id: string, field: BoardGroup, value: string) => Promise<void> }) {
  const columns = boardColumns(field);
  return (
    <div>
      <div className="segmented">
        <button type="button" className={field === "position" ? "on" : ""} onClick={() => onField("position")}>By position</button>
        <button type="button" className={field === "priority" ? "on" : ""} onClick={() => onField("priority")}>By priority</button>
        <button type="button" className={field === "stage" ? "on" : ""} onClick={() => onField("stage")}>By stage</button>
      </div>
      <div className="board">
        {columns.map((column) => {
          const all = rows.filter((bill) => boardValue(bill, field) === column);
          const shown = openCols[column] ? all : all.slice(0, 30);
          return (
            <section key={column} className="board-col" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { const id = event.dataTransfer.getData("text/plain"); if (id) void onMove(id, field, column === UNSET ? "" : column); }}>
              <header><StatusDot status={column} color={field === "position" ? POSITION_COLORS[column] : field === "priority" ? PRIORITY_COLORS[column] : undefined} /><strong>{column}</strong><span className="count">{all.length}</span></header>
              {shown.map((bill) => (
                <article key={bill.id} data-bill={href(bill)} className="board-card" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", bill.id)}>
                  <a href={href(bill)} className="num">{billLabel({ bill_number: bill.num, bdr_number: bill.bdr })}</a>
                  <span>{bill.title || "Untitled"}</span>
                  <select className="select" aria-label={`Move ${billLabel({ bill_number: bill.num, bdr_number: bill.bdr })}`} value={column} onChange={(event) => void onMove(bill.id, field, event.target.value === UNSET ? "" : event.target.value)}>
                    {columns.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </article>
              ))}
              {!openCols[column] && all.length > 30 ? <button type="button" className="btn btn-sm" onClick={() => onShow(column)}>Show all</button> : null}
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
    for (const key of bill.hearings || []) byDay.set(key, [...(byDay.get(key) || []), bill]);
  }
  return (
    <div className="card">
      <div className="cal-nav">
        <button type="button" className="btn btn-sm" onClick={() => setMonth(new Date(year, index - 1, 1))}>Previous</button>
        <strong>{month.toLocaleString("en-US", { month: "long", year: "numeric" })}</strong>
        <button type="button" className="btn btn-sm" onClick={() => setMonth(monthStart(pacificToday()))}>Today</button>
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
              {events.length > 3 ? <span className="cal-more">+{events.length - 3}</span> : null}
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
      <section className="card">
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
            <section key={lane.kind} className="card tl-lane">
              <div className="card-head">
                <h2>{lane.title}</h2>
                <span className="sub">{items.length.toLocaleString()}</span>
              </div>
              <div className="card-body">
                <p className="faint">{lane.hint}</p>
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
                      {group.length > 6 ? <p className="faint">{group.length - 6} more in {formatDay(`${month}-01`).replace(/ \d+,/, "")}</p> : null}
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
