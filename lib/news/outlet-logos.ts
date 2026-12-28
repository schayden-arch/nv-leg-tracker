/** Logos that ship with the app, in public/outlets. Any other outlet's icon is fetched once by lib/news/logos.ts. */
const BUNDLED = new Set([
  "2news.com", "8newsnow.com", "abcnews.go.com", "aclunv.org", "apnews.com", "axios.com",
  "ballotpedia.org", "bbc.com", "bloomberg.com", "breitbart.com", "businessinsider.com", "c-span.org",
  "carsonnow.org", "cbsnews.com", "cnbc.com", "cnn.com", "commondreams.org", "courthousenews.com",
  "culinaryunion226.org", "dailycaller.com", "dailykos.com", "dailysignal.com", "dailywire.com", "deseret.com",
  "elkodaily.com", "forbes.com", "fox5vegas.com", "foxbusiness.com", "foxnews.com", "foxreno.com",
  "freebeacon.com", "governing.com", "huffpost.com", "insideclimatenews.org", "justthenews.com", "kffhealthnews.org",
  "kkoh.com", "knpr.org", "kolotv.com", "ktnv.com", "kunr.org", "lasvegassun.com",
  "lasvegasweekly.com", "latimes.com", "law360.com", "leg.state.nv.us", "marketwatch.com", "mesquitelocalnews.com",
  "motherjones.com", "ms.now", "msn.com", "mynews4.com", "nationalreview.com", "nbcnews.com",
  "nevadaappeal.com", "nevadacurrent.com", "nevadanewsandviews.com", "nevadapolicy.org", "newrepublic.com", "news3lv.com",
  "newsmax.com", "newsnationnow.com", "newsweek.com", "newyorker.com", "npr.org", "nv.gov",
  "nvsenatedems.com", "nypost.com", "nytimes.com", "pbs.org", "pluribusnews.com", "politico.com",
  "propublica.org", "pvtimes.com", "realclearpolitics.com", "reason.com", "recordcourier.com", "renonr.com",
  "reuters.com", "reviewjournal.com", "rgj.com", "rollcall.com", "rollingstone.com", "route-fifty.com",
  "salon.com", "slate.com", "stateline.org", "theatlantic.com", "thecentersquare.com", "thedailybeast.com",
  "theepochtimes.com", "theguardian.com", "thehill.com", "thenation.com", "thenevadaglobe.com", "thenevadaindependent.com",
  "thenevadannews.com", "thisisreno.com", "time.com", "upi.com", "usatoday.com", "vox.com",
  "washingtonexaminer.com", "washingtonpost.com", "washingtontimes.com", "wsj.com", "x.com", "yahoo.com",
]);

/** Second addresses for the same outlet. */
const SAME: Record<string, string> = { "bbc.co.uk": "bbc.com", "abcnews.com": "abcnews.go.com", "msnbc.com": "ms.now" };

export function bundledLogo(host: string): string | null {
  const domain = SAME[host] ?? host;
  return BUNDLED.has(domain) ? `/outlets/${domain}.webp` : null;
}
