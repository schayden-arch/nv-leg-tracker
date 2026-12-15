export const RELATIONSHIPS = ["Ally", "Persuadable", "Opposed", "Unknown"] as const;

export function voteAgainst(position: string | null, vote: string): boolean {
  return (position === "Support" && vote === "nay") || (position === "Oppose" && vote === "yea");
}

export function yourBillFirst<T extends { onList: boolean; label: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(b.onList) - Number(a.onList) || a.label.localeCompare(b.label));
}
