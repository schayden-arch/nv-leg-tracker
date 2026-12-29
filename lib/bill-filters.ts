import { STATUS_ORDER } from "@/lib/format";

export type FilterBill = {
  id: string;
  bdr: string;
  num: string | null;
  title: string | null;
  requester: string | null;
  house: string | null;
  rtype: string | null;
  status: string;
  fiscal: string | null;
  gov: boolean;
  requested: string | null;
  changed?: string | null;
  checked?: string | null;
  priority: string | null;
  position: string | null;
  /** The recommended position. Never the owner's own. */
  rec?: string | null;
  /** How it relates to a bill from an earlier session, and which one. */
  past?: string | null;
  pastFrom?: string | null;
  sponsorId: string | null;
  sponsor: string | null;
  party: string | null;
  committee: string | null;
  committeeId: string | null;
  tags: string[];
  lists: string[];
  stage?: string | null;
  hearings?: string[];
};

export const MULTI_KEYS = ["status", "party", "sponsor", "tag", "house", "committee", "priority", "position", "rec", "past", "fiscal", "rtype"] as const;
export type MultiKey = (typeof MULTI_KEYS)[number];
export type BillFilters = Record<MultiKey, string[]> & { q: string; gov: string; list: string };
export type FilterKey = MultiKey | "q" | "gov" | "list";

export const NO_SPONSOR = "No member sponsor";
export const UNSET = "Unset";
export const NEW_BILL = "No earlier version found";

export function emptyFilters(): BillFilters {
  return { q: "", gov: "", list: "", status: [], party: [], sponsor: [], tag: [], house: [], committee: [], priority: [], position: [], rec: [], past: [], fiscal: [], rtype: [] };
}

export function partyOf(bill: FilterBill): string {
  return bill.party || NO_SPONSOR;
}

function normal(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

export function matchesQuery(bill: FilterBill, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const compact = normal(needle);
  if (bill.num && normal(bill.num).startsWith(compact)) return true;
  if (normal(bill.bdr).includes(compact)) return true;
  return [bill.title, bill.requester, bill.sponsor, bill.committee].some((field) => field && field.toLowerCase().includes(needle));
}

export function valueOf(bill: FilterBill, key: MultiKey): string | string[] {
  switch (key) {
    case "status": return bill.status;
    case "party": return partyOf(bill);
    case "sponsor": return bill.sponsorId || NO_SPONSOR;
    case "tag": return bill.tags;
    case "house": return bill.house || "Other";
    case "committee": return bill.committeeId || "None";
    case "priority": return bill.priority || UNSET;
    case "position": return bill.position || UNSET;
    case "rec": return bill.rec || UNSET;
    case "past": return bill.past || NEW_BILL;
    case "fiscal": return bill.fiscal || "Unknown";
    case "rtype": return bill.rtype || "Unknown";
  }
}

export function matches(bill: FilterBill, filters: BillFilters, skip?: FilterKey): boolean {
  if (skip !== "q" && !matchesQuery(bill, filters.q)) return false;
  if (skip !== "gov" && filters.gov === "yes" && !bill.gov) return false;
  if (skip !== "gov" && filters.gov === "no" && bill.gov) return false;
  if (skip !== "list" && filters.list && !bill.lists.includes(filters.list)) return false;
  for (const key of MULTI_KEYS) {
    if (key === skip) continue;
    const wanted = filters[key];
    if (wanted.length === 0) continue;
    const value = valueOf(bill, key);
    if (Array.isArray(value)) {
      if (!wanted.every((item) => value.includes(item))) return false;
    } else if (!wanted.includes(value)) {
      return false;
    }
  }
  return true;
}

export function applyFilters<T extends FilterBill>(bills: T[], filters: BillFilters, skip?: FilterKey): T[] {
  return bills.filter((bill) => matches(bill, filters, skip));
}

export function countBy<T extends FilterBill>(bills: T[], key: MultiKey): Map<string, number> {
  const out = new Map<string, number>();
  for (const bill of bills) {
    const value = valueOf(bill, key);
    for (const item of Array.isArray(value) ? value : [value]) out.set(item, (out.get(item) ?? 0) + 1);
  }
  return out;
}

export function toggle(filters: BillFilters, key: MultiKey, value: string): BillFilters {
  const list = filters[key];
  return { ...filters, [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] };
}

export function activeCount(filters: BillFilters): number {
  return MULTI_KEYS.reduce((sum, key) => sum + filters[key].length, 0) + (filters.q ? 1 : 0) + (filters.gov ? 1 : 0) + (filters.list ? 1 : 0);
}

export function parseFilters(params: URLSearchParams | Record<string, string | string[] | undefined>): BillFilters {
  const get = (key: string): string => {
    if (params instanceof URLSearchParams) return params.get(key) || "";
    const value = params[key];
    return Array.isArray(value) ? value.join(",") : value || "";
  };
  const filters = emptyFilters();
  filters.q = get("q");
  filters.gov = ["yes", "no"].includes(get("governor")) ? get("governor") : ["yes", "no"].includes(get("gov")) ? get("gov") : "";
  filters.list = get("watchlist") || get("list");
  for (const key of MULTI_KEYS) {
    const raw = get(key);
    filters[key] = raw ? raw.split(",").map((item) => item.trim()).filter(Boolean) : [];
  }
  return filters;
}

export function filtersToQuery(filters: BillFilters, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  for (const key of MULTI_KEYS) if (filters[key].length) query.set(key, filters[key].join(","));
  if (filters.gov) query.set("gov", filters.gov);
  if (filters.list) query.set("list", filters.list);
  for (const [key, value] of Object.entries(extra)) if (value) query.set(key, value);
  return query.toString();
}

export type SortKey = "number" | "title" | "status" | "sponsor" | "committee" | "requested" | "changed" | "hearing" | "priority" | "position";
export type SortDir = "asc" | "desc";

function billNumberKey(bill: FilterBill): [number, string, number, string] {
  if (!bill.num) return [1, "", 0, bill.bdr];
  const prefix = bill.num.match(/^[A-Za-z]+/)?.[0] || "";
  const digits = Number(bill.num.match(/\d+$/)?.[0] || 0);
  return [0, prefix, digits, bill.bdr];
}

const PRIORITY_RANK: Record<string, number> = { High: 0, Medium: 1, Low: 2, None: 3 };
const POSITION_RANK: Record<string, number> = { Support: 0, Oppose: 1, Watch: 2, Undecided: 3, Neutral: 4 };

export function compareBills(a: FilterBill, b: FilterBill, key: SortKey): number {
  switch (key) {
    case "number": {
      const x = billNumberKey(a);
      const y = billNumberKey(b);
      return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2] || x[3].localeCompare(y[3], undefined, { numeric: true });
    }
    case "title": return (a.title || "~").localeCompare(b.title || "~");
    case "status": return STATUS_ORDER.indexOf(a.status as never) - STATUS_ORDER.indexOf(b.status as never);
    case "sponsor": return (a.sponsor || "~").localeCompare(b.sponsor || "~");
    case "committee": return (a.committee || "~").localeCompare(b.committee || "~");
    case "requested": return (a.requested || "9999").localeCompare(b.requested || "9999");
    case "changed": return (a.changed || "0000").localeCompare(b.changed || "0000");
    case "hearing": return (nextHearing(a) || "9999").localeCompare(nextHearing(b) || "9999");
    case "priority": return (PRIORITY_RANK[a.priority || ""] ?? 9) - (PRIORITY_RANK[b.priority || ""] ?? 9);
    case "position": return (POSITION_RANK[a.position || ""] ?? 9) - (POSITION_RANK[b.position || ""] ?? 9);
  }
}

export function nextHearing(bill: { hearings?: string[] | null }): string | null {
  const days = (bill.hearings || []).filter(Boolean).sort();
  return days[0] || null;
}

export type BoardGroup = "position" | "priority" | "stage";

export function boardGroup(value: string): BoardGroup {
  if (value === "priority" || value === "stage") return value;
  return "position";
}

export function boardColumns(field: BoardGroup): string[] {
  if (field === "priority") return ["High", "Medium", "Low", "None", UNSET];
  if (field === "stage") return ["Watching", "Working", "Ready", "Done", UNSET];
  return ["Support", "Oppose", "Watch", "Neutral", "Undecided", UNSET];
}

export function boardValue(bill: { position: string | null; priority: string | null; stage?: string | null }, field: BoardGroup): string {
  const value = field === "position" ? bill.position : field === "priority" ? bill.priority : bill.stage;
  return value || UNSET;
}

const VIEWS = ["table", "kanban", "calendar", "timeline"] as const;
export type ExplorerView = (typeof VIEWS)[number];

export function parseExplorerView(params: URLSearchParams | Record<string, string | string[] | undefined>): { view: ExplorerView; sort: SortKey; dir: SortDir; group: GroupKey } {
  const get = (key: string): string => {
    if (params instanceof URLSearchParams) return params.get(key) || "";
    const value = params[key];
    return Array.isArray(value) ? value[0] || "" : value || "";
  };
  const sorts: SortKey[] = ["number", "title", "status", "sponsor", "committee", "requested", "changed", "hearing", "priority", "position"];
  const groups: GroupKey[] = ["none", "status", "party", "house", "committee", "priority", "position", "rec", "past", "stage", "fiscal", "rtype", "tag", "sponsor"];
  const view = VIEWS.includes(get("view") as ExplorerView) ? get("view") as ExplorerView : "table";
  const sort = sorts.includes(get("sort") as SortKey) ? get("sort") as SortKey : "number";
  const dir = get("dir") === "desc" ? "desc" : "asc";
  const group = groups.includes(get("group") as GroupKey) ? get("group") as GroupKey : "none";
  return { view, sort, dir, group };
}

export function sortBills<T extends FilterBill>(bills: T[], key: SortKey, dir: SortDir): T[] {
  const sorted = [...bills].sort((a, b) => compareBills(a, b, key) || compareBills(a, b, "number"));
  return dir === "desc" ? sorted.reverse() : sorted;
}

export type GroupKey = "none" | "status" | "party" | "house" | "committee" | "priority" | "position" | "rec" | "past" | "stage" | "fiscal" | "rtype" | "tag" | "sponsor";

export function groupBills<T extends FilterBill>(bills: T[], key: GroupKey, labels: Record<string, string> = {}): Array<{ key: string; label: string; rows: T[] }> {
  if (key === "none") return [{ key: "all", label: "All", rows: bills }];
  const groups = new Map<string, T[]>();
  for (const bill of bills) {
    const value = key === "stage" ? bill.stage || UNSET : valueOf(bill, key);
    const keys = Array.isArray(value) ? (value.length ? value : ["Untagged"]) : [value];
    for (const item of keys) {
      const list = groups.get(item) || [];
      list.push(bill);
      groups.set(item, list);
    }
  }
  const order = key === "status" ? [...STATUS_ORDER] as string[] : key === "priority" ? ["High", "Medium", "Low", "None", UNSET] : key === "position" || key === "rec" ? ["Support", "Oppose", "Watch", "Undecided", "Neutral", "Too early", UNSET] : null;
  const entries = [...groups.entries()];
  entries.sort((a, b) => {
    if (order) return (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99);
    return b[1].length - a[1].length || a[0].localeCompare(b[0]);
  });
  return entries.map(([item, rows]) => ({ key: item, label: labels[item] || item, rows }));
}
