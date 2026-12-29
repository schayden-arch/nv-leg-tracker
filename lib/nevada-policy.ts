import data from "@/data/nevada-policy.json";
import { parseBillNumber } from "@/lib/bill-text/parse";

/**
 * How Nevada Policy tends to see a bill, from its own record: the bills it backed and fought from
 * 2019 to 2025, its Sourcebook and its articles. This is a forecast. It is never shown or stored as
 * a position Nevada Policy took on a 2027 bill, which only the ingest route can record.
 */
export type PastBill = { bill: string; year: number; side: "Support" | "Oppose"; about: string };
export type Issue = {
  name: string;
  /** How a bare title is read: split by sponsor, one side only, always one way, or not at all. */
  mode: "split" | "high" | "low" | "oppose" | "support" | "none";
  confidence: "High" | "Medium" | "Low";
  title: string;
  view: string;
  supports: string;
  opposes: string;
  url: string;
  past: PastBill[];
  trend?: string;
};
export type Forecast = {
  issue: string;
  name: string;
  lean: "Support" | "Oppose" | null;
  view: string;
  supports: string;
  opposes: string;
  url: string;
  past: Array<PastBill & { url: string }>;
  /** Set when only a title is out and the lean took the sponsor's record into account. */
  sponsor?: { name: string; score: number };
};
type Mapped = { issue: string; lean?: "Support" | "Oppose"; past?: string[] };

export const PRINCIPLES = data.principles;
export const SCORECARD = data.scorecard;
export const ISSUES = data.issues as Record<string, Issue>;
const BILLS = data.bills as Record<string, Mapped>;
const SCORES = data.scores as Record<string, number>;
const SOURCES = data.sources as Record<string, string>;
const TITLES = Object.entries(ISSUES).filter(([, issue]) => issue.title).map(([id, issue]) => ({ id, issue, pattern: new RegExp(issue.title, "i") }));
const ALL_PAST = new Map(Object.values(ISSUES).flatMap((issue) => issue.past).map((past) => [`${past.bill} ${past.year}`, past]));

/** Nevada Policy says a score above 50 marks a general supporter of individual liberty. */
const LINE = 50;

export const pastUrl = (past: PastBill) => SOURCES[String(past.year)];

/** Its 2025 score for whoever asked for the bill. Members who were not there in 2025 have none. */
export function sponsorScore(requester: string | null | undefined): number | null {
  return SCORES[(requester || "").trim()] ?? null;
}

function build(id: string, lean: Forecast["lean"], past?: string[]): Forecast {
  const issue = ISSUES[id];
  const rows = past ? past.map((key) => ALL_PAST.get(key)!) : [...issue.past].sort((a, b) => Number(b.side === lean) - Number(a.side === lean)).slice(0, 3);
  return { issue: id, name: issue.name, lean, view: issue.view, supports: issue.supports, opposes: issue.opposes, url: issue.url, past: rows.map((row) => ({ ...row, url: pastUrl(row) })) };
}

/** For a bill that was read from its digest and matched by hand to an issue. */
export function forecastBill(number: string): Forecast | null {
  const mapped = BILLS[parseBillNumber(number)?.compact ?? ""];
  return mapped ? build(mapped.issue, mapped.lean ?? null, mapped.past) : null;
}

/** For a bill the daily review read, from the subject and past bills it named. */
export function forecastSubject(id: string | null, lean: Forecast["lean"], past: string[]): Forecast | null {
  if (!id || !ISSUES[id]) return null;
  const known = past.filter((key) => ALL_PAST.has(key));
  return build(id, lean, known.length ? known : undefined);
}

export const isPastBill = (key: string) => ALL_PAST.has(key);

export type TitleForecast = Forecast & { confidence: Issue["confidence"]; why: string | null };

/** For a request with only a title. It takes a side only when the record and the sponsor point one way. */
export function forecastTitle(title: string | null | undefined, requester?: string | null): TitleForecast | null {
  const text = (title || "").trim();
  if (!text) return null;
  const score = sponsorScore(requester);
  // Nevada Policy names Senator Neal as the sponsor of all three home buying limits since 2023.
  const neal = /^Senator Neal$/i.test((requester || "").trim()) && /relating to housing\.$/i.test(text);
  const hit = neal ? { id: "corporate-homes", issue: ISSUES["corporate-homes"] } : TITLES.find(({ pattern }) => pattern.test(text));
  if (!hit) return null;
  const { id, issue } = hit;
  if (neal) return { ...build(id, "Oppose"), confidence: "Low", why: "The title says only housing. Nevada Policy points out that Senator Neal has carried three bills since 2023 to limit how many homes a company can buy, so expect another." };
  const high = score != null && score > LINE;
  const low = score != null && score <= LINE;
  const lean: Forecast["lean"] =
    issue.mode === "support" ? "Support"
    : issue.mode === "oppose" ? (high ? null : "Oppose")
    : high && (issue.mode === "split" || issue.mode === "high") ? "Support"
    : low && (issue.mode === "split" || issue.mode === "low") ? "Oppose"
    : null;
  const bySponsor = lean != null && issue.mode !== "oppose" && issue.mode !== "support";
  const why = lean == null ? null
    : bySponsor ? `The title names ${issue.name} and nothing more, so this is an early lean. ${requester} scored ${score} percent on Nevada Policy's 2025 scorecard, so a bill on this subject from this sponsor most likely ${lean === "Support" ? "fits your view" : "cuts against your view"}.`
    : `The title names ${issue.name} and little more, so this is an early lean. ${issue.trend ?? "Its past bills on this subject all point the same way."}`;
  return { ...build(id, lean), ...(bySponsor ? { sponsor: { name: requester!.trim(), score: score! } } : {}), confidence: issue.confidence, why };
}

/** The playbook page, in the order a lobbyist would look for a subject. */
export const GROUPS: Array<{ name: string; ids: string[] }> = [
  { name: "Taxes and spending", ids: ["new-taxes", "commerce-tax", "property-tax", "service-tax", "digital-tax", "small-tax-cuts", "license-fee", "spending", "earmarks", "incentives", "film", "stadiums", "redevelopment", "infrastructure-bank"] },
  { name: "Work and business", ids: ["right-to-work", "bargaining", "prevailing-wage", "paid-leave", "employer-rules", "portable-benefits", "licensing", "compacts", "price-controls", "lending", "product-bans", "ai", "lawsuits"] },
  { name: "Housing and property", ids: ["rent-rules", "corporate-homes", "housing", "zoning", "housing-money", "forfeiture"] },
  { name: "Health care and assistance", ids: ["insurance-mandates", "public-option", "presumptions", "welfare"] },
  { name: "Schools", ids: ["school-choice", "schools", "teachers", "career-ed", "class-size"] },
  { name: "Government and elections", ids: ["transparency", "inspector-general", "ethics", "regulations", "bill-limits", "elections", "public-pay", "double-dipping", "justice"] },
  { name: "Energy, land and water", ids: ["energy", "data-centers", "climate", "water", "federal-land"] },
];

/** Filed bills that were matched by hand to an issue, with the way its record points. */
export function billsOn(id: string): Array<{ bill: string; lean: "Support" | "Oppose" | null }> {
  return Object.entries(BILLS).filter(([, mapped]) => mapped.issue === id).map(([bill, mapped]) => ({ bill, lean: mapped.lean ?? null }));
}

/** The side it took on a bill in an earlier session, when the playbook has it. */
export function sideOnPast(bill: string, year: number): "Support" | "Oppose" | null {
  return ALL_PAST.get(`${bill} ${year}`)?.side ?? null;
}
