export const RELATIONSHIPS = ["Ally", "Persuadable", "Opposed", "Unknown"] as const;

export function voteAgainst(position: string | null, vote: string): boolean {
  return (position === "Support" && vote === "nay") || (position === "Oppose" && vote === "yea");
}

export function yourBillFirst<T extends { onList: boolean; label: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.onList) - Number(a.onList) || a.label.localeCompare(b.label));
}

/** Percentages are of the bills you took a side on, so the two always add up to 100. */
export function sides(support: number, oppose: number): { taken: number; supportPct: number; opposePct: number } {
  const taken = support + oppose;
  if (taken === 0) return { taken: 0, supportPct: 0, opposePct: 0 };
  // One lone bill on either side still shows, rather than rounding away to nothing.
  const raw = Math.round((support / taken) * 100);
  const supportPct = support && oppose ? Math.min(99, Math.max(1, raw)) : raw;
  return { taken, supportPct, opposePct: 100 - supportPct };
}

export const SIDE_VIEWS = ["All", "Support", "Oppose", "Unmarked"] as const;
export type SideView = (typeof SIDE_VIEWS)[number];

export function sideView(value: unknown): SideView {
  return SIDE_VIEWS.find((item) => item === value) ?? "All";
}

export function onSide(position: string | null, side: SideView): boolean {
  if (side === "All") return true;
  return side === "Unmarked" ? !position || position === "Undecided" : position === side;
}
