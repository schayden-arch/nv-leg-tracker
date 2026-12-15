export const STATUS_COLORS: Record<string, string> = {
  BDR: "#a3abbb",
  Prefiled: "#b9a6ff",
  Introduced: "#9a7dff",
  "In Committee": "#7f5bff",
  "Passed Committee": "#6a3fff",
  "Passed House of Origin": "#5a2ef0",
  "In Second House": "#4b22d1",
  "Passed Both": "#3c1aa8",
  Enrolled: "#0284c7",
  Signed: "#059669",
  Vetoed: "#e11d48",
  Died: "#64748b",
  Withdrawn: "#d97706",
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
  Watch: "#6236ff",
  Neutral: "#64748b",
  Undecided: "#d97706",
  Unset: "#cbd5e1",
};

export const PRIORITY_COLORS: Record<string, string> = {
  High: "#e11d48",
  Medium: "#d97706",
  Low: "#0284c7",
  None: "#94a3b8",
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
