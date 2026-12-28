import { bundledLogo } from "@/lib/news/outlet-logos";

/**
 * What the news feed says about an outlet: whether it is local or national, and which way it leans.
 *
 * A lean is never this app's opinion. Each one is copied from a published rating, and the label
 * names who rated it. Media Bias/Fact Check comes first because it covers most Nevada outlets.
 * AllSides fills the gaps. An outlet neither one rates gets no lean label.
 * Ratings read December 28, 2026. To change one, edit its line here.
 */
export type Lean = "D" | "R" | "Center";
export type Scope = "Local" | "National";
export type Outlet = { scope: Scope | null; lean: Lean | null; leanText: string | null; leanNote: string | null };
/** `logo` is a file that ships with the app, or null when the outlet's icon has to be fetched. */
export type LabeledOutlet = Outlet & { logo: string | null };

const RATERS = { M: "Media Bias/Fact Check", A: "AllSides" } as const;
type Rater = keyof typeof RATERS;
type Line = [domain: string, rating?: string, rater?: Rater, also?: string];

const LOCAL: Line[] = [
  ["thenevadaindependent.com", "Least Biased", "M"],
  ["nevadacurrent.com", "Left", "M", "AllSides says Center"],
  ["reviewjournal.com", "Right-Center", "M"],
  ["lasvegassun.com", "Left-Center", "M"],
  ["rgj.com", "Left-Center", "M"],
  ["knpr.org", "Left-Center", "M"],
  ["kunr.org", "Left-Center", "M"],
  ["ktnv.com", "Least Biased", "M"],
  ["8newsnow.com", "Least Biased", "M"],
  ["news3lv.com", "Right-Center", "M"],
  ["fox5vegas.com", "Least Biased", "M"],
  ["kolotv.com", "Least Biased", "M"],
  ["mynews4.com", "Right-Center", "M"],
  ["kkoh.com", "Right", "M"],
  ["elkodaily.com", "Least Biased", "M"],
  ["nevadaappeal.com", "Center", "A"],
  ["renonr.com", "Center", "A"],
  ["thenevadaglobe.com", "Lean Right", "A"],
  ["lasvegasweekly.com", "Left-Center", "M"],
  ["nevadapolicy.org", "Right", "M"],
  ["thenevadannews.com", "Left", "M"],
  ["northnevadanews.com", "Right-Center", "M"],
  ["thisisreno.com"], ["culinaryunion226.org"], ["aclunv.org"], ["battlebornprogress.org"],
  ["2news.com"], ["foxreno.com"], ["carsonnow.org"], ["recordcourier.com"], ["pvtimes.com"], ["mesquitelocalnews.com"],
  ["nv.gov"], ["leg.state.nv.us"], ["state.nv.us"],
];

const NATIONAL: Line[] = [
  ["apnews.com", "Left-Center", "M"], ["reuters.com", "Least Biased", "M"], ["thehill.com", "Least Biased", "M"],
  ["nytimes.com", "Left-Center", "M"], ["washingtonpost.com", "Left-Center", "M"], ["usatoday.com", "Left-Center", "M"],
  ["politico.com", "Left-Center", "M"], ["npr.org", "Left-Center", "M"], ["cnn.com", "Left-Center", "M"],
  ["abcnews.go.com", "Left-Center", "M"], ["abcnews.com", "Left-Center", "M"], ["axios.com", "Left-Center", "M"], ["bloomberg.com", "Left-Center", "M"],
  ["latimes.com", "Least Biased", "M", "AllSides says Lean Left"], ["stateline.org", "Left", "M"],
  ["newsweek.com", "Right-Center", "M", "AllSides says Center"],
  ["ms.now", "Left", "M"], ["msnbc.com", "Left", "M"], ["huffpost.com", "Left", "M"], ["thedailybeast.com", "Left", "M"],
  ["newrepublic.com", "Left", "M"], ["newyorker.com", "Left", "M"], ["rollingstone.com", "Left", "M"], ["commondreams.org", "Left", "M"], ["dailykos.com", "Left", "M"],
  ["wsj.com", "Right-Center", "M"], ["nypost.com", "Right-Center", "M"], ["washingtonexaminer.com", "Right-Center", "M"],
  ["thecentersquare.com", "Right-Center", "M"], ["realclearpolitics.com", "Right-Center", "M"], ["reason.com", "Right-Center", "M"],
  ["marketwatch.com", "Right-Center", "M"], ["newsnationnow.com", "Right-Center", "M"], ["deseret.com", "Right-Center", "M"],
  ["foxnews.com", "Right", "M"], ["nationalreview.com", "Right", "M"], ["dailycaller.com", "Right", "M"], ["dailywire.com", "Right", "M"],
  ["newsmax.com", "Right", "M"], ["freebeacon.com", "Right", "M"], ["dailysignal.com", "Right", "M"], ["breitbart.com", "Right", "A"],
  ["nbcnews.com", "Lean Left", "A"], ["cbsnews.com", "Lean Left", "A"], ["businessinsider.com", "Lean Left", "A"], ["thenation.com", "Left", "A"],
  ["bbc.com", "Center", "A"], ["bbc.co.uk", "Center", "A"], ["upi.com", "Center", "A"],
  ["foxbusiness.com"], ["cnbc.com"], ["forbes.com"], ["time.com"], ["pbs.org"], ["propublica.org"], ["theguardian.com"], ["yahoo.com"], ["msn.com"],
  ["washingtontimes.com"], ["theepochtimes.com"], ["justthenews.com"], ["c-span.org"], ["rollcall.com"], ["governing.com"], ["route-fifty.com"],
  ["pluribusnews.com"], ["law360.com"], ["courthousenews.com"], ["theatlantic.com"], ["vox.com"], ["slate.com"], ["salon.com"], ["motherjones.com"],
  ["ballotpedia.org"], ["kffhealthnews.org"], ["insideclimatenews.org"],
];

/** A caucus site is a party speaking for itself, so no outside rating is needed. */
const CAUCUS: Record<string, Lean> = { "nvsenatedems.com": "D", "nvasmdems.com": "D", "nvsenaterepublicans.com": "R", "nvasmgop.com": "R" };

/** An outlet that states its own side in its masthead. */
const STATED: Record<string, { lean: Lean; note: string }> = {
  "nevadanewsandviews.com": { lean: "R", note: "Its logo reads: Nevada's #1 conservative news source." },
};

/** Local outlets that are not on the list still say so in their name. */
const NEVADA_NAME = /nevada|vegas|henderson|\breno\b|carson city|\belko\b|tahoe|mesquite|pahrump/i;

function leanOf(rating: string): Lean {
  if (/left/i.test(rating)) return "D";
  if (/right/i.test(rating)) return "R";
  return "Center";
}

function entry([, rating, rater, also]: Line, scope: Scope): Outlet {
  if (!rating || !rater) return { scope, lean: null, leanText: null, leanNote: null };
  const lean = leanOf(rating);
  return { scope, lean, leanText: lean === "Center" ? "Center" : `Leans ${lean}`, leanNote: `Rated ${rating} by ${RATERS[rater]}.${also ? ` ${also}.` : ""}` };
}

const KNOWN = new Map<string, Outlet>([
  ...LOCAL.map((line): [string, Outlet] => [line[0], entry(line, "Local")]),
  ...NATIONAL.map((line): [string, Outlet] => [line[0], entry(line, "National")]),
  ...Object.entries(CAUCUS).map(([domain, lean]): [string, Outlet] => [domain, { scope: "Local", lean, leanText: lean === "D" ? "Democrats" : "Republicans", leanNote: "This is a party caucus site." }]),
  ...Object.entries(STATED).map(([domain, own]): [string, Outlet] => [domain, { scope: "Local", lean: own.lean, leanText: `Leans ${own.lean}`, leanNote: own.note }]),
]);

export function cleanDomain(raw: string | null | undefined): string | null {
  const host = (raw || "").trim().toLowerCase().replace(/^www\./, "");
  return host || null;
}

export function outletFor(raw: string | null | undefined, name: string | null | undefined, sourceType = "news"): LabeledOutlet {
  const domain = cleanDomain(raw);
  const none: LabeledOutlet = { scope: null, lean: null, leanText: null, leanNote: null, logo: domain ? bundledLogo(domain) : null };
  if (sourceType === "social") return none;
  // An outlet's subdomains count as the outlet: news.example.com is example.com.
  for (let host = domain; host && host.includes("."); host = host.slice(host.indexOf(".") + 1)) {
    const found = KNOWN.get(host);
    if (found) return { ...found, logo: none.logo ?? bundledLogo(host) };
  }
  if (NEVADA_NAME.test(`${(domain || "").replace(/nevada|vegas/g, " $& ")} ${name || ""}`)) return { ...none, scope: "Local" };
  return none;
}

/** Every outlet on the lists, so the logo route only ever visits news sites. */
export function knownOutlet(raw: string): boolean {
  const domain = cleanDomain(raw);
  return domain != null && KNOWN.has(domain);
}
