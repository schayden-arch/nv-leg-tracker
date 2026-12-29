// Status moves from violet (on its way) to green (made it). Blue and red are left to the
// parties, so a bill's stage never reads as a side.
export const STATUS_COLORS: Record<string, string> = {
  BDR: "#a3abbd",
  Prefiled: "#a594f9",
  Introduced: "#8672f5",
  "In Committee": "#5b3df5",
  "Passed Committee": "#0e8f9c",
  "Passed House of Origin": "#0d9488",
  "In Second House": "#0b8a6f",
  "Passed Both": "#059669",
  Enrolled: "#15803d",
  Signed: "#166534",
  Vetoed: "#be123c",
  Died: "#9f5566",
  Withdrawn: "#94a3b8",
};

export const PARTY_COLORS: Record<string, string> = {
  Democratic: "#2563eb",
  Republican: "#dc2626",
  Nonpartisan: "#64748b",
  Vacant: "#cbd5e1",
  "No member sponsor": "#d6d9e1",
};

export const SENTIMENT_COLORS: Record<string, string> = {
  positive: "#059669",
  support: "#059669",
  negative: "#e11d48",
  oppose: "#e11d48",
  neutral: "#94a3b8",
  mixed: "#d97706",
  unset: "#d6d9e1",
};

export const POSITION_COLORS: Record<string, string> = {
  Support: "#059669",
  Oppose: "#e11d48",
  Watch: "#5b3df5",
  Neutral: "#64748b",
  Undecided: "#d97706",
  "Too early": "#b6bfcc",
  Unset: "#cbd5e1",
};

export const PRIORITY_COLORS: Record<string, string> = {
  High: "#18181b",
  Medium: "#4b5563",
  Low: "#9ca3af",
  None: "#d1d5db",
};

export function statusColor(status: string | null | undefined): string {
  return STATUS_COLORS[status || ""] || "#94a3b8";
}

export function initials(name: string | null | undefined): string {
  const parts = (name || "").replace(/[^\p{L}\s'-]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] || "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
