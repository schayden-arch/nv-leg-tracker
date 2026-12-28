import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { getPool } from "@/lib/db";
import { mapLimited } from "@/lib/news/pool";
import { bundledLogo } from "@/lib/news/outlet-logos";
import { cleanDomain, knownOutlet } from "@/lib/news/outlets";
import { CONFIG } from "@/lib/news/sources";

/**
 * Logos for outlets that do not ship with the app. The server takes the outlet's own site icon once, keeps a small copy in
 * app_state, and serves that. The browser never contacts an outlet or an icon service.
 */
export type Logo = { bytes: Buffer; fetchedAt: Date };
type Saved = { png: string | null; at: string };

const DAY = 24 * 60 * 60 * 1000;
const KEEP = 60 * DAY;
const RETRY = DAY;
const SIZE = 96;
const MAX_BYTES = 3 * 1024 * 1024;
const HOST = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const key = (domain: string) => `outlet_logo:${domain}`;

type Options = { fetchImpl?: typeof fetch; resolve?: (host: string) => Promise<string[]> };
/** The longest one outlet may take, over all of its requests. */
const PATIENCE = 12_000;

export function privateAddress(ip: string): boolean {
  const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  const address = mapped || ip.toLowerCase();
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
  }
  // Public IPv6 is 2000::/3. Everything else is local, mapped or reserved.
  return isIP(address) !== 6 || !/^[23]/.test(address);
}

const resolveAll = async (host: string) => (await lookup(host, { all: true })).map((row) => row.address);

/** Follows redirects by hand, so every hop is https and on the public internet. */
async function get(url: string, accept: string, options: Options, until: number, limit = MAX_BYTES): Promise<{ bytes: Buffer; type: string; url: string } | null> {
  const doFetch = options.fetchImpl ?? fetch;
  const resolve = options.resolve ?? resolveAll;
  let current = url;
  try {
    for (let hop = 0; hop < 5; hop += 1) {
      const left = until - Date.now();
      if (left <= 0) return null;
      const target = new URL(current);
      if (target.protocol !== "https:" || target.port || !HOST.test(target.hostname)) return null;
      const found = await resolve(target.hostname);
      if (!found.length || found.some(privateAddress)) return null;
      const response = await doFetch(target.href, { redirect: "manual", signal: AbortSignal.timeout(Math.min(5000, left)), headers: { accept, "user-agent": CONFIG.settings.userAgent } });
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        current = new URL(response.headers.get("location") || "", current).href;
        continue;
      }
      if (!response.ok || !response.body) return null;
      const chunks: Uint8Array[] = [];
      let size = 0;
      const reader = response.body.getReader();
      while (size < limit) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        size += value.length;
      }
      await reader.cancel().catch(() => undefined);
      return { bytes: Buffer.concat(chunks).subarray(0, limit), type: response.headers.get("content-type") || "", url: current };
    }
  } catch {
    /* an outlet that does not answer shows its name alone */
  }
  return null;
}

/** Icon links in a page, best first. Phone icons are square and solid, so they come before tab icons. */
export function iconLinks(html: string, base: string): string[] {
  const found: Array<{ href: string; score: number }> = [];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    const attr = (name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(1).find((part) => part != null) ?? "";
    const rel = attr("rel").toLowerCase().split(/\s+/);
    const touch = rel.some((part) => part.startsWith("apple-touch-icon"));
    if (!touch && !rel.includes("icon")) continue;
    const href = attr("href").replace(/&amp;/g, "&");
    if (!href || href.startsWith("data:")) continue;
    const size = Number(attr("sizes").match(/\d+/)?.[0]) || (touch ? 180 : /\.svg(\?|$)/i.test(href) ? 128 : 32);
    try {
      found.push({ href: new URL(href, base).href, score: Math.min(size, 256) + (touch ? 200 : 0) });
    } catch {
      /* not a link */
    }
  }
  return [...new Set(found.sort((a, b) => b.score - a.score).map((item) => item.href))];
}

/** One size, on white, so every logo sits the same way in the feed. */
async function square(bytes: Buffer): Promise<Buffer | null> {
  try {
    const sharp = (await import("sharp")).default;
    const image = sharp(bytes, { limitInputPixels: 4096 * 4096 });
    const { width = 0, height = 0, format } = await image.metadata();
    if (format !== "svg" && Math.min(width, height) < 32) return null;
    return await image.resize(SIZE, SIZE, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).png({ compressionLevel: 9, palette: true }).toBuffer();
  } catch {
    return null;
  }
}

async function collect(domain: string, options: Options): Promise<Buffer | null> {
  const until = Date.now() + PATIENCE;
  const tryAll = async (urls: string[]) => {
    for (const url of urls) {
      const image = await get(url, "image/*", options, until);
      const done = image ? await square(image.bytes) : null;
      if (done) return done;
    }
    return null;
  };
  const page = (await get(`https://${domain}/`, "text/html", options, until - 5000, 700_000)) ?? (await get(`https://www.${domain}/`, "text/html", options, until - 5000, 700_000));
  const own = page ? iconLinks(page.bytes.toString("utf8"), page.url).slice(0, 4) : [];
  return tryAll([
    ...own,
    `https://${page ? new URL(page.url).hostname : domain}/apple-touch-icon.png`,
    // Some outlets turn servers away. Google's icon service then has the same site icon. It is sent the outlet's address and nothing else.
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
  ]);
}

/** Only outlets the feed already carries, so the route cannot be pointed at some other site. */
async function allowed(domain: string): Promise<boolean> {
  if (!HOST.test(domain)) return false;
  if (knownOutlet(domain) || domain === "x.com" || CONFIG.sources.some((source) => source.domain === domain)) return true;
  const row = await getPool().query("select 1 from news_items where source_domain in ($1, 'www.' || $1) limit 1", [domain]);
  return (row.rowCount ?? 0) > 0;
}

const working = new Map<string, Promise<Logo | null>>();

export async function outletLogo(raw: string, options: Options = {}): Promise<Logo | null> {
  const domain = cleanDomain(raw);
  if (!domain || !(await allowed(domain))) return null;
  const saved = await getPool().query<{ value: Saved }>("select value from app_state where key = $1", [key(domain)]);
  const row = saved.rows[0]?.value;
  const kept = row?.png ? { bytes: Buffer.from(row.png, "base64"), fetchedAt: new Date(row.at) } : null;
  if (row && Date.now() - new Date(row.at).getTime() < (kept ? KEEP : RETRY)) return kept;
  const running = working.get(domain);
  if (running) return running;
  const job = (async () => {
    const fresh = await collect(domain, options);
    const bytes = fresh ?? kept?.bytes ?? null;
    const at = new Date();
    await getPool().query(
      `insert into app_state (key, value, updated_at) values ($1, $2::jsonb, now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key(domain), JSON.stringify({ png: bytes?.toString("base64") ?? null, at: at.toISOString() } satisfies Saved)],
    );
    return bytes ? { bytes, fetchedAt: at } : null;
  })().finally(() => working.delete(domain));
  working.set(domain, job);
  return job;
}

/** After a news round, picks up logos for outlets seen for the first time. */
export async function warmLogos(limit = 8, options: Options = {}): Promise<number> {
  const missing = await getPool().query<{ domain: string }>(
    `select regexp_replace(source_domain, '^www\\.', '') as domain from news_items
     where relevant and source_domain is not null
       and not exists (select 1 from app_state s where s.key = 'outlet_logo:' || regexp_replace(source_domain, '^www\\.', ''))
     group by 1 order by max(published_at) desc nulls last limit 200`,
  );
  const due = missing.rows.filter((row) => !bundledLogo(row.domain)).slice(0, limit);
  await mapLimited(due, 4, async (row) => { await outletLogo(row.domain, options).catch(() => null); });
  return due.length;
}
