// Keeps Nevada government and legislative coverage. Sports, crime, entertainment,
// and national stories stay out unless the text is actually about a bill,
// the legislature, or a lawmaker doing that work.

const BILL_NUMBER = /\b(?:AB|SB|ACR|SCR|AJR|SJR)\s*\d{1,4}\b/i;
const BDR_NUMBER = /\bBDR\s*\d+\s*[-–]\s*\d+\b/i;

const ANCHOR = [
  /\blawmakers?\b/i,
  /\bpre-?files?\b/i,
  /\bprefiled\b/i,
  /\bbill draft\b/i,
  /\bfloor vote\b/i,
  /\bsine die\b/i,
  /\bspecial session\b/i,
  /\binterim committee\b/i,
  /\blegislative counsel\b/i,
  /\blegislative building\b/i,
  /\blegislative session\b/i,
  /\bnevada legislature\b/i,
  /\bthe legislature\b/i,
  /\blegislature\b/i,
  /\bnelis\b/i,
  /\b(?:assembly|senate)\s+bill\b/i,
  BILL_NUMBER,
  BDR_NUMBER,
  /\bLCB\b/,
];

const SOFT = [
  /\bassembly(?:member|man|woman|women)?\b/i,
  /\bstate senate\b/i,
  /\bnevada senate\b/i,
  /\bsenators?\b/i,
  /\bgovernor\b/i,
  /\blombardo\b/i,
  /\bcapitol\b/i,
  /\bballot\b/i,
  /\belection\b/i,
  /\bsecretary of state\b/i,
  /\battorney general\b/i,
  /\bstate treasurer\b/i,
  /\bstate controller\b/i,
  /\belection officials?\b/i,
  /\bregistrar of voters\b/i,
  /\btax abatement\b/i,
  /\bdepartment of (?:motor vehicles|education|taxation|transportation|corrections|wildlife|health|employment)\b/i,
  /\b(?:dhhs|ndot|ndoc|pucn|nshe|detr)\b/i,
  /\bgaming control board\b/i,
  /\bpublic utilities commission\b/i,
  /\bnevada system of higher education\b/i,
  /\boffice of the governor\b/i,
];

const SPORTS = [
  /\bgolden knights\b/i,
  /\bvegas knights\b/i,
  /\braiders\b/i,
  /\blas vegas aces\b/i,
  /\bsilver knights\b/i,
  /\baviators\b/i,
  /\blights fc\b/i,
  /\bstanley cup\b/i,
  /\bsuper bowl\b/i,
  /\bworld series\b/i,
  /\btouchdowns?\b/i,
  /\bquarterbacks?\b/i,
  /\bgoalies?\b/i,
  /\bhat tricks?\b/i,
  /\b(?:nhl|nfl|nba|wnba|mls)\b/i,
  /\bunlv (?:football|basketball)\b/i,
  /\bwrestl(?:er|ers|ing)\b/i,
  /\bvarsity\b/i,
  /\bpodium\b/i,
  /\bhigh school\b/i,
];

const CRIME = [
  /\bhomicides?\b/i,
  /\bmurder(?:ed|er|s)?\b/i,
  /\bmanslaughter\b/i,
  /\bshootings?\b/i,
  /\bshot and killed\b/i,
  /\brobber(?:y|ies)\b/i,
  /\bburglar(?:y|ies|ized)\b/i,
  /\bcarjack(?:ing|ed)?\b/i,
  /\barrested\b/i,
  /\bmanhunt\b/i,
  /\bfatal crash\b/i,
  /\bofficer-involved\b/i,
  /\bpleaded guilty\b/i,
  /\bsentenced\b/i,
  /\bprobation\b/i,
  /\blarceny\b/i,
  /\bfelon(?:y|ies)\b/i,
  /\bmisdemeanor\b/i,
];

const ENTERTAINMENT = [
  /\bbox office\b/i,
  /\bgrammys?\b/i,
  /\bacademy awards?\b/i,
  /\boscars?\b/i,
  /\bconcert tour\b/i,
  /\bnew album\b/i,
  /\bbillboard hot\b/i,
];

const NATIONAL = [/\bcomey\b/i, /\bfbi director\b/i, /\bcapitol hill\b/i, /\bwhite house\b/i, /\bscotus\b/i, /\bcongress\b/i, /\bgovernment shutdown\b/i];
const TRAFFIC = /\b(crash|pile-?up|pileup|tunnel|detour)\b/i;
const FLUFF = /\b(obituary|mural)\b/i;

const TITLES = /\b(?:sen(?:ator|\.)?|assembly(?:member|man|woman)|asm\.?)\b/i;

function hit(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const SKIP_TOKEN = new Set(["jr", "sr", "ii", "iii", "iv"]);

export function legislatorMention(text: string, names: string[]): boolean {
  for (const name of names) {
    const parts = name
      .replace(/\./g, "")
      .split(/\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 1 && !SKIP_TOKEN.has(part.toLowerCase()) && !/^vacant$/i.test(part));
    if (parts.length < 2) continue;
    const first = parts[0];
    const last = parts[parts.length - 1];
    if (last.length < 4) continue;
    const lastHit = new RegExp(`\\b${escapeRegExp(last)}\\b`, "i").test(text);
    if (!lastHit) continue;
    if (new RegExp(`\\b${escapeRegExp(first)}\\b`, "i").test(text)) return true;
    if (TITLES.test(text)) return true;
  }
  return false;
}

export function isNevadaIndependent(domain: string | null | undefined, sourceName: string | null | undefined): boolean {
  const host = (domain || "").toLowerCase().replace(/^www\./, "");
  return host === "thenevadaindependent.com" || /nevada independent/i.test(sourceName || "");
}

function nevadaLegislature(text: string): boolean {
  if (hit(text, ANCHOR)) return true;
  return /\b(legislat(?:ure|ive|ors?)|lawmakers?)\b/i.test(text) && /\b(nevada|lombardo)\b/i.test(text);
}

function carsonPolitics(text: string): boolean {
  if (/serving carson city/i.test(text)) return false;
  return /\bcarson city\b/i.test(text) && /\b(republicans?|democrats?|gop|lawmakers?|legislat|governor|lombardo|bills?|session|capitol|assembly|senate|ballot|election)\b/i.test(text);
}

export function isLegislativeCoverage(text: string, options?: { names?: string[]; linked?: boolean }): boolean {
  if (options?.linked) return true;
  const body = text || "";
  const names = options?.names ?? [];
  const anchor = nevadaLegislature(body);
  const named = legislatorMention(body, names);
  const governor = /\b(?:governor|lombardo)\b/i.test(body);
  if (!(anchor || named || governor || carsonPolitics(body) || hit(body, SOFT))) return false;
  if (FLUFF.test(body) && !anchor) return false;
  if (hit(body, SPORTS) && !anchor) return false;
  if (hit(body, ENTERTAINMENT) && !anchor) return false;
  if (hit(body, CRIME) && !anchor) return false;
  if (TRAFFIC.test(body) && !(anchor || governor || named)) return false;
  if (hit(body, NATIONAL) && !(anchor || named || governor || carsonPolitics(body))) return false;
  return true;
}
