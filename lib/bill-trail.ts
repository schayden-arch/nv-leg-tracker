import type { BillFilters } from "@/lib/bill-filters";

/** The bill list you opened a bill from: where it lives, what it is called, and its order. */
export type BillTrail = { href: string; label: string; stops: string[]; at: string };
export type BillSpot = { at: number; total: number; prev: string | null; next: string | null };

const KEY = "bill-trail";
const RETURN = "bill-trail-return";

export function trailLabel(filters: BillFilters, names: Record<string, string> = {}, listName = ""): string {
  const picked = [
    ...filters.tag,
    ...filters.committee.map((id) => names[id] || id),
    ...filters.sponsor.map((id) => names[id] || id),
    ...filters.status,
    ...filters.party,
    ...filters.house,
    ...filters.position.map((item) => (item === "Unset" ? "No position" : item)),
    ...filters.rec.map((item) => `Recommended ${item}`),
    ...filters.past,
    ...filters.priority.map((item) => (item === "Unset" ? "No priority" : `${item} priority`)),
    ...filters.fiscal.map((item) => `Fiscal ${item}`),
    ...filters.rtype,
    ...(filters.list ? [listName || "My list"] : []),
    ...(filters.gov ? ["Governor agenda"] : []),
    ...(filters.q.trim() ? [`“${filters.q.trim()}”`] : []),
  ];
  if (picked.length === 0) return "";
  if (picked.length <= 2) return picked.join(", ");
  return `${picked[0]} and ${picked.length - 1} more`;
}

export function spotIn(stops: string[], here: string): BillSpot | null {
  const at = stops.indexOf(here);
  if (at < 0) return null;
  return { at: at + 1, total: stops.length, prev: stops[at - 1] ?? null, next: stops[at + 1] ?? null };
}

function store(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function write(trail: BillTrail) {
  try {
    store()?.setItem(KEY, JSON.stringify(trail));
  } catch {
    /* without storage the arrows follow bill number order */
  }
}

function read(): BillTrail | null {
  try {
    const raw = store()?.getItem(KEY);
    const trail = raw ? (JSON.parse(raw) as BillTrail) : null;
    return trail && Array.isArray(trail.stops) && /^\/(bills(\?|$)|committees\/|legislators\/)/.test(trail.href) ? trail : null;
  } catch {
    return null;
  }
}

export function leaveTrail(trail: BillTrail) {
  write({ ...trail, stops: [...new Set(trail.stops)] });
}

/** Only for the bill last opened from that list, so a bill found through search is not mislabeled. */
export function trailFor(here: string): BillTrail | null {
  const trail = read();
  return trail && trail.at === here && trail.stops.includes(here) ? trail : null;
}

export function stepTrail(to: string) {
  const trail = read();
  if (trail) write({ ...trail, at: to });
}

export function askReturn(here: string) {
  store()?.setItem(RETURN, here);
}

let firstLoad = true;

/** The bill to scroll back to, if this visit is a return to the list. */
export function takeReturn(): string | null {
  const asked = store()?.getItem(RETURN) || null;
  store()?.removeItem(RETURN);
  const loaded = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const wentBack = firstLoad && loaded?.type === "back_forward";
  firstLoad = false;
  if (asked) return asked;
  const trail = wentBack ? read() : null;
  return trail && trail.href === `${window.location.pathname}${window.location.search}` ? trail.at : null;
}

export function lastStop(): string | null {
  return read()?.at ?? null;
}
