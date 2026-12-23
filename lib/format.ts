import { STATUS_ORDER } from "@/lib/constants";

export { STATUS_ORDER };

export const SESSION = {
  stateOfTheState: "2027-01-13",
  convenes: "2027-02-01",
  sineDie: "2027-05-31",
};

export function pacificDay(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function pacificToday(now = new Date()): string {
  return pacificDay(now);
}

export function pacificTimestamp(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) return null;
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  return `${match[1]} ${match[2]}:${match[3] || "00"}`;
}

export function hearingDay(hearing: { day?: string | null; starts_at: string }): string {
  if (hearing.day && /^\d{4}-\d{2}-\d{2}$/.test(hearing.day)) return hearing.day;
  return pacificDay(hearing.starts_at);
}

export function daysUntil(isoDate: string, now = new Date()): number {
  const today = Date.parse(`${pacificToday(now)}T00:00:00Z`);
  const target = Date.parse(`${isoDate}T00:00:00Z`);
  return Math.round((target - today) / 86400000);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

/** Stored words such as vice_chair or press_release, as a person would write them. */
export function sentenceCase(value: string | null | undefined): string {
  const words = (value || "").replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "Not set";
  const day = iso.slice(0, 10);
  const date = new Date(`${day}T12:00:00-08:00`);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatVersionWhen(value: string | Date | null | undefined): string {
  if (!value) return "Date not posted";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not posted";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function versionPostedLabel(label: string, sourceModified: string | null | undefined, fetchedAt?: string | null): string {
  return `${label} · ${formatVersionWhen(sourceModified || fetchedAt || null)}`;
}

export function formatWhen(value: string | Date | null | undefined): string {
  if (!value) return "Not set";
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export const TERMINAL_STATUSES = ["Died", "Vetoed", "Withdrawn"] as const;

export function billLabel(bill: { bill_number: string | null; bdr_number: string | null }): string {
  if (bill.bill_number) return bill.bill_number;
  if (bill.bdr_number) return `BDR ${bill.bdr_number}`;
  return "BDR";
}

export function stepperState(status: string, history: string[]) {
  const terminal = (TERMINAL_STATUSES as readonly string[]).includes(status) ? status : null;
  const reached = history.filter((item) => STATUS_ORDER.includes(item as (typeof STATUS_ORDER)[number]) && !(TERMINAL_STATUSES as readonly string[]).includes(item));
  const current = terminal ? reached.at(-1) : status;
  const furthest = current ? STATUS_ORDER.indexOf(current as (typeof STATUS_ORDER)[number]) : -1;
  return { steps: STATUS_ORDER.slice(0, 10), furthest, terminal };
}

export function billSlug(bill: { bill_number: string | null; bdr_number: string }): string {
  if (bill.bill_number) return bill.bill_number;
  return `bdr-${bill.bdr_number.replace(/ /g, "~")}`;
}

export function billHref(bill: { bill_number: string | null; bdr_number: string }): string {
  return `/bills/${billSlug(bill)}`;
}

export function billTextHref(bill: { bill_number: string | null; bdr_number: string }, page?: number | null, line?: number | null, q?: string): string {
  const hash = page && line ? `#p${page}-l${line}` : page ? `#p${page}` : "";
  const query = q ? `?q=${encodeURIComponent(q)}` : "";
  return `${billHref(bill)}/text${query}${hash}`;
}

export function committeeSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const FIELD_SENTENCE: Record<string, string> = {
  title: "Title updated",
  plain_english_summary: "Summary updated",
  text_posted: "Text posted",
  status: "Status updated",
  position: "Position updated",
  priority: "Priority updated",
};

export function changeSentence(field: string | null | undefined, summary: string | null | undefined): string {
  const key = (field || "").trim().toLowerCase();
  if (FIELD_SENTENCE[key]) return FIELD_SENTENCE[key];
  if (key.includes("fiscal")) return "Fiscal note updated";
  if (key.includes("committee")) return "Committee referral updated";
  if (key.includes("sponsor")) return "Sponsor updated";
  const text = (summary || "").trim();
  if (!text || /^https?:\/\//i.test(text) || /^[a-z0-9_.]+$/.test(text)) return "Updated";
  return text;
}

export function countdownLabel(days: number): string {
  if (days > 1) return `${days} days`;
  if (days === 1) return "Tomorrow";
  if (days === 0) return "Today";
  if (days === -1) return "Yesterday";
  return `${Math.abs(days)} days ago`;
}
