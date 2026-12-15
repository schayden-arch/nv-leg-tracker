export const NELIS_SESSION = "84th2027";

export type BillTextKind = "introduced" | "reprint" | "amendment" | "enrolled";

export type ParsedVersion = {
  label: string;
  kind: BillTextKind;
  versionN: number | null;
};

export type PlannedVersion = ParsedVersion & { url: string };

const HOSTS = new Set(["www.leg.state.nv.us", "leg.state.nv.us", "archive.leg.state.nv.us"]);

export function parseBillNumber(value: string): { prefix: string; number: string; compact: string } | null {
  const compact = value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const match = /^([A-Z]{1,4})(\d+[A-Z]?)$/.exec(compact);
  if (!match) return null;
  return { prefix: match[1], number: match[2], compact: `${match[1]}${match[2]}` };
}

const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
};

function versionNumber(text: string): number | null {
  const digit = /\b(\d{1,2})(?:st|nd|rd|th)?\b/i.exec(text);
  if (digit) {
    const value = Number(digit[1]);
    if (value >= 1 && value <= 99) return value;
  }
  const word = /\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/i.exec(text);
  return word ? ORDINALS[word[1].toLowerCase()] : null;
}

function namedVersion(text: string): ParsedVersion | null {
  if (/^introduced$/i.test(text)) return { label: "Introduced", kind: "introduced", versionN: 0 };
  if (/^(as )?introduced$/i.test(text)) return { label: text, kind: "introduced", versionN: 0 };
  if (/^enrolled$/i.test(text)) return { label: "Enrolled", kind: "enrolled", versionN: 100 };
  if (/\benrolled\b/i.test(text) && !/\b(reprint|amendment)\b/i.test(text)) return { label: text, kind: "enrolled", versionN: 100 };
  if (/\bamendment\b/i.test(text)) {
    const versionN = versionNumber(text);
    if (!versionN) return null;
    return { label: new RegExp(`^amendment\\s+${versionN}$`, "i").test(text) ? `Amendment ${versionN}` : text, kind: "amendment", versionN };
  }
  if (/\breprint\b/i.test(text)) {
    const versionN = versionNumber(text);
    if (!versionN) return null;
    return { label: new RegExp(`^reprint\\s+${versionN}$`, "i").test(text) ? `Reprint ${versionN}` : text, kind: "reprint", versionN };
  }
  return null;
}

export function parseVersion(input: string): ParsedVersion | null {
  const trimmed = input.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  const words = namedVersion(trimmed);
  if (words) return words;
  let name = trimmed;
  try {
    name = new URL(trimmed).pathname.split("/").pop() || trimmed;
  } catch {
    /* a filename, not a URL */
  }
  name = decodeURIComponent(name).replace(/\.pdf$/i, "");
  const reprint = /_R(\d+)$/i.exec(name);
  if (reprint) {
    const versionN = Number(reprint[1]);
    if (versionN < 1 || versionN > 99) return null;
    return { label: `Reprint ${versionN}`, kind: "reprint", versionN };
  }
  const amendment = /_A(\d+)$/i.exec(name);
  if (amendment) {
    const versionN = Number(amendment[1]);
    if (versionN < 1 || versionN > 99) return null;
    return { label: `Amendment ${versionN}`, kind: "amendment", versionN };
  }
  if (/_EN$/i.test(name)) return { label: "Enrolled", kind: "enrolled", versionN: null };
  if (/^[A-Z]{1,4}\d+[A-Z]?$/i.test(name)) return { label: "Introduced", kind: "introduced", versionN: null };
  return null;
}

export function allowedNelisPdf(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  if (!url.pathname.toLowerCase().endsWith(".pdf")) return null;
  url.hash = "";
  return url.toString();
}

export function allowedNelisHost(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  url.hash = "";
  return url.toString();
}

export function billPdfUrl(billNumber: string, suffix = ""): string | null {
  const bill = parseBillNumber(billNumber);
  if (!bill) return null;
  return `https://www.leg.state.nv.us/Session/${NELIS_SESSION}/Bills/${bill.prefix}/${bill.compact}${suffix}.pdf`;
}

export function plannedVersions(billNumber: string, reprintCap = 6): PlannedVersion[] {
  const introduced = billPdfUrl(billNumber);
  if (!introduced) return [];
  const plan: PlannedVersion[] = [{ label: "Introduced", kind: "introduced", versionN: null, url: introduced }];
  for (let versionN = 1; versionN <= reprintCap; versionN += 1) {
    const url = billPdfUrl(billNumber, `_R${versionN}`);
    if (url) plan.push({ label: `Reprint ${versionN}`, kind: "reprint", versionN, url });
  }
  const enrolled = billPdfUrl(billNumber, "_EN");
  if (enrolled) plan.push({ label: "Enrolled", kind: "enrolled", versionN: null, url: enrolled });
  return plan;
}
