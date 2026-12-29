import data from "@/data/past-bills.json";
import { parseBillNumber } from "@/lib/bill-text/parse";
import { hasDigestRead } from "@/lib/first-read";
import { normalizePersonName } from "@/lib/names";

/**
 * Earlier versions of this session's bills, from the official NELIS record. Nevada starts bills over
 * every session, so an earlier version is a different bill with its own number. Two kinds
 * carry over: a bill the Governor vetoed after the session closed, which comes back for a possible
 * override, and a constitutional amendment, which has to pass two sessions in a row.
 */
export type PastVote = { chamber: "Assembly" | "Senate"; date: string; yes: number; no: number; against: string[]; away?: string[] };
export type PastBill = {
  bill: string;
  year: number;
  title: string;
  sponsor: string;
  status: "law" | "vetoed" | "died" | "passed";
  outcome: string;
  returns?: boolean;
  veto?: string;
  vetoUrl?: string;
  votes: PastVote[];
  steps: Array<{ date: string; text: string }>;
  amendments: number[];
  url: string;
};
export type PastKind = "same" | "close" | "law";
export type Earlier = { kind: PastKind; note: string | null; past: PastBill[] };
type Row = { bill?: string; title?: string; kind: PastKind; past: string[]; note?: string };

const PAST = data.past as unknown as Record<string, PastBill>;
const BY_BILL = new Map((data.bills as Row[]).map((row) => [row.bill!, row]));
const BY_TITLE = (data.titles as Row[]).map((row) => ({ row, pattern: new RegExp(row.title!, "i") }));
const MEMBERS = data.members as Record<string, string[]>;

export const KIND_LABEL: Record<PastKind, string> = { same: "Filed again", close: "Reworked", law: "Updates a law" };
/** Two thirds of the members elected to each house. */
export const OVERRIDE = { Assembly: 28, Senate: 14 } as const;

export type Findable = { bill_number: string | null; title: string | null; session?: string | number | null };

export function earlierVersions(bill: Findable): Earlier | null {
  if (bill.session != null && !String(bill.session).startsWith(data.session)) return null;
  const number = parseBillNumber(bill.bill_number || "")?.compact;
  // Bills filed by the first pass were matched by hand. A newer one keeps the match its request had.
  const row = (number ? BY_BILL.get(number) : null) ?? (number && hasDigestRead(bill) ? null : BY_TITLE.find(({ pattern }) => pattern.test((bill.title || "").trim()))?.row) ?? null;
  return row ? { kind: row.kind, note: row.note ?? null, past: row.past.map((key) => PAST[key]) } : null;
}

/** The last vote in each house, which is the one that counted. */
export function finalVotes(past: PastBill): PastVote[] {
  const last = new Map(past.votes.map((vote) => [vote.chamber, vote]));
  return [...last.values()];
}

/** Whether the last vote in a house reached two thirds. Null when that house never voted. */
export function reachedOverride(past: PastBill, chamber: "Assembly" | "Senate"): boolean | null {
  const vote = finalVotes(past).find((item) => item.chamber === chamber);
  return vote ? vote.yes >= OVERRIDE[chamber] : null;
}

const surname = (name: string) => normalizePersonName(name).split(" ").at(-1) ?? "";
const first = (name: string) => normalizePersonName(name).split(" ")[0] ?? "";

/** Same person if the last names match and the first names start alike, so Max E. Carter II is Max Carter. */
export function samePerson(a: string, b: string): boolean {
  const x = first(a);
  const y = first(b);
  if (surname(a) !== surname(b)) return false;
  if (x === y) return true;
  // C.H. Miller was listed as Cameron Miller, and Angela Taylor as Angie.
  if (x.length === 1 || y.length === 1) return x[0] === y[0];
  return x.slice(0, 3) === y.slice(0, 3);
}

export type Tally = { yes: string[]; no: string[] };

/** How the members who still serve voted last time, in whichever house they sit in now. */
export function stillServing(past: PastBill, vote: PastVote, roster: string[]): Tally {
  const members = MEMBERS[`${past.year} ${vote.chamber}`] ?? [];
  const absent = new Set([...vote.against, ...(vote.away ?? [])]);
  const serves = (name: string) => roster.some((person) => samePerson(person, name));
  return { yes: members.filter((name) => !absent.has(name) && serves(name)), no: vote.against.filter(serves) };
}

/** Constitutional amendments that passed once and need a second session. */
export function secondPassage(): PastBill[] {
  return Object.values(PAST).filter((past) => past.returns && past.status === "passed");
}

/** Vetoes the state lists as returning to the 2027 session. */
export function returningVetoes(): PastBill[] {
  return Object.values(PAST).filter((past) => past.returns && past.status === "vetoed").sort((a, b) => a.bill.localeCompare(b.bill, "en", { numeric: true }));
}

/** This session's bills and titles that name a past bill. */
export function refiledAs(past: PastBill): string[] {
  const key = `${past.bill} ${past.year}`;
  return [...BY_BILL.values()].filter((row) => row.past.includes(key) && row.kind !== "law").map((row) => row.bill!);
}
