// Keeps Nevada government and legislative coverage. Sports, crime, entertainment,
// and national stories stay out unless the text is actually about a bill,
// the legislature, or a lawmaker doing that work.

const BILL_NUMBER = /\b(?:AB|SB|ACR|SCR|AJR|SJR)\s*\d{1,4}\b/i;
const BDR_NUMBER = /\bBDR\s*\d+\s*[-–]\s*\d+\b/i;

const ANCHOR = [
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
  /\bnelis\b/i,
  BILL_NUMBER,
  BDR_NUMBER,
  /\bLCB\b/,
];

// These words show up in other states, in Congress, and in school events.
// They count only with Nevada context.
const GENERIC = [
  /\blawmakers?\b/i,
  /\bthe legislature\b/i,
  /\blegislature\b/i,
  /\b(?:assembly|senate)\s+bill\b/i,
  /\bsenators?\b/i,
  /\belection officials?\b/i,
  /\bassembly\b/i,
];

const OTHER_STATE = /\b(?:alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/i;
const FEDERAL = /\b(?:congress|u\.s\. senate|united states senate|\bus senate\b|faa|federal aviation|department of homeland security|capitol hill)\b/i;
const NEVADA_PLACE = /\b(?:nevada|carson city)\b/i;
const NEVADA_BODY = /\b(?:board of education|gaming control board|public utilities commission)\b/i;

const NEVADA_FEEDS = new Set([
  "thenevadaindependent.com",
  "nevadacurrent.com",
  "reviewjournal.com",
  "lasvegassun.com",
  "thisisreno.com",
  "knpr.org",
  "kunr.org",
  "ktnv.com",
  "8newsnow.com",
  "news3lv.com",
  "fox5vegas.com",
  "kolotv.com",
  "nevadaappeal.com",
  "elkodaily.com",
  "thenevadaglobe.com",
  "nevadaglobe.com",
  "rgj.com",
  "2news.com",
  "mynews4.com",
]);

const SOFT = [
  /\bassembly(?:member|man|woman|women)\b/i,
  /\bstate senate\b/i,
  /\bnevada senate\b/i,
  /\bgovernor\b/i,
  /\blombardo\b/i,
  /\bcapitol\b/i,
  /\bballot\b/i,
  /\belection\b/i,
  /\bsecretary of state\b/i,
  /\battorney general\b/i,
  /\bstate treasurer\b/i,
  /\bstate controller\b/i,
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

export function isNevadaPoliticsFeed(domain: string | null | undefined, sourceName: string | null | undefined): boolean {
  if (isNevadaIndependent(domain, sourceName)) return true;
  const host = (domain || "").toLowerCase().replace(/^www\./, "");
  if (!host || host === "news.google.com") return false;
  if (host.endsWith(".nv.gov") || host === "leg.state.nv.us") return true;
  return NEVADA_FEEDS.has(host);
}

function carsonPolitics(text: string): boolean {
  if (/serving carson city/i.test(text)) return false;
  return /\bcarson city\b/i.test(text) && /\b(republicans?|democrats?|gop|lawmakers?|legislat|governor|lombardo|bills?|session|capitol|assembly|senate|ballot|election)\b/i.test(text);
}

export function isLegislativeCoverage(text: string, options?: { names?: string[]; linked?: boolean; nevadaFeed?: boolean }): boolean {
  if (options?.linked) return true;
  const body = text || "";
  const names = options?.names ?? [];
  const named = legislatorMention(body, names);
  const governor = /\b(?:governor|lombardo)\b/i.test(body);
  const place = NEVADA_PLACE.test(body);
  const feed = options?.nevadaFeed === true;
  const context = place || named || governor || feed;
  const specific = hit(body, ANCHOR);
  const generic = hit(body, GENERIC) && context;
  const bodyInNevada = place && NEVADA_BODY.test(body);
  const anchor = specific || generic || bodyInNevada;
  const foreign = OTHER_STATE.test(body) || FEDERAL.test(body);
  if (foreign && !place && !named && !governor && !specific && !feed) return false;
  const soft = hit(body, SOFT) && !foreign;
  if (!(anchor || named || governor || carsonPolitics(body) || soft)) return false;
  if (FLUFF.test(body) && !anchor) return false;
  if (hit(body, SPORTS) && !anchor) return false;
  if (hit(body, ENTERTAINMENT) && !anchor) return false;
  if (hit(body, CRIME) && !anchor) return false;
  if (TRAFFIC.test(body) && !(anchor || governor || named)) return false;
  if (hit(body, NATIONAL) && !(anchor || named || governor || carsonPolitics(body))) return false;
  return true;
}
