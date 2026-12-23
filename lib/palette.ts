export const STATUS_COLORS: Record<string, string> = {
  BDR: "#d1d5db",
  Prefiled: "#9ca3af",
  Introduced: "#6b7280",
  "In Committee": "#4b5563",
  "Passed Committee": "#374151",
  "Passed House of Origin": "#1f2937",
  "In Second House": "#18181b",
  "Passed Both": "#111827",
  Enrolled: "#374151",
  Signed: "#059669",
  Vetoed: "#e11d48",
  Died: "#9ca3af",
  Withdrawn: "#6b7280",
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
  Watch: "#18181b",
  Neutral: "#64748b",
  Undecided: "#d97706",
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
