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

export function parseVersion(input: string): ParsedVersion | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const words = /^(introduced|enrolled)$/i.exec(trimmed) || /^(reprint|amendment)\s+(\d+)$/i.exec(trimmed);
  if (words) {
    const kind = words[1].toLowerCase();
    if (kind === "introduced") return { label: "Introduced", kind: "introduced", versionN: null };
    if (kind === "enrolled") return { label: "Enrolled", kind: "enrolled", versionN: null };
    const versionN = Number(words[2]);
    if (!Number.isInteger(versionN) || versionN < 1 || versionN > 99) return null;
    if (kind === "reprint") return { label: `Reprint ${versionN}`, kind: "reprint", versionN };
    return { label: `Amendment ${versionN}`, kind: "amendment", versionN };
  }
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
