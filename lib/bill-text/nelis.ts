import { allowedNelisHost, allowedNelisPdf } from "@/lib/bill-text/parse";

export const NELIS_USER_AGENT = "BillDesk/1.0 (private legislative desk; sequential fetch)";

const MAX_BYTES = 25 * 1024 * 1024;

export type FetchResult =
  | { status: "missing" }
  | { status: "not-modified" }
  | { status: "ok"; bytes: Buffer; etag: string | null; lastModified: string | null }
  | { status: "error"; message: string };

type FetchOptions = {
  etag?: string | null;
  lastModified?: string | null;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  attempts?: number;
};

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function headers(options: FetchOptions): Record<string, string> {
  const out: Record<string, string> = { "user-agent": NELIS_USER_AGENT, accept: "application/pdf,*/*" };
  if (options.etag) out["if-none-match"] = options.etag;
  if (options.lastModified) out["if-modified-since"] = options.lastModified;
  return out;
}

async function send(url: string, method: "GET" | "HEAD", header: Record<string, string>, fetchImpl: typeof fetch): Promise<Response> {
  let current = url;
  for (let hop = 0; hop < 4; hop += 1) {
    const response = await fetchImpl(current, { method, redirect: "manual", headers: header, signal: AbortSignal.timeout(25000) });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => undefined);
    if (!location) return response;
    const next = allowedNelisHost(new URL(location, current).toString());
    if (!next) throw new Error("redirect left the legislature site");
    current = next;
  }
  throw new Error("too many redirects");
}

function retryable(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

export function httpDate(value: string | null): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const date = new Date(`${trimmed}T12:00:00-08:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function fetchNelisPdf(rawUrl: string, options: FetchOptions = {}): Promise<FetchResult> {
  const url = allowedNelisPdf(rawUrl);
  if (!url) return { status: "error", message: "url must be an https PDF on leg.state.nv.us" };
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const attempts = options.attempts ?? 3;
  const header = headers(options);
  let lastError = "fetch failed";
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const head = await send(url, "HEAD", header, fetchImpl);
      if (head.status === 304) {
        await head.body?.cancel().catch(() => undefined);
        return { status: "not-modified" };
      }
      if (head.status === 404 || head.status === 410) {
        await head.body?.cancel().catch(() => undefined);
        return { status: "missing" };
      }
      if (retryable(head.status)) {
        await head.body?.cancel().catch(() => undefined);
        lastError = `HTTP ${head.status}`;
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      const type = (head.headers.get("content-type") || "").toLowerCase();
      const etag = head.headers.get("etag");
      const lastModified = head.headers.get("last-modified");
      await head.body?.cancel().catch(() => undefined);
      if (head.status === 200 && type.includes("text/html")) return { status: "missing" };
      if (head.status === 200 && options.etag && etag && etag === options.etag) return { status: "not-modified" };
      if (head.status === 200 && !etag && options.lastModified && lastModified && lastModified === options.lastModified) return { status: "not-modified" };
      if (head.status !== 200 && head.status !== 405 && head.status !== 501) {
        return { status: "error", message: `HTTP ${head.status}` };
      }
      const got = await send(url, "GET", header, fetchImpl);
      if (got.status === 304) {
        await got.body?.cancel().catch(() => undefined);
        return { status: "not-modified" };
      }
      if (got.status === 404 || got.status === 410) {
        await got.body?.cancel().catch(() => undefined);
        return { status: "missing" };
      }
      if (retryable(got.status)) {
        await got.body?.cancel().catch(() => undefined);
        lastError = `HTTP ${got.status}`;
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (got.status !== 200) {
        await got.body?.cancel().catch(() => undefined);
        return { status: "error", message: `HTTP ${got.status}` };
      }
      const bytes = Buffer.from(await got.arrayBuffer());
      if (bytes.length > MAX_BYTES) return { status: "error", message: "PDF is larger than 25MB" };
      if (bytes.length < 5 || bytes.subarray(0, 5).toString() !== "%PDF-") return { status: "missing" };
      return { status: "ok", bytes, etag: got.headers.get("etag"), lastModified: got.headers.get("last-modified") };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "fetch failed";
      if (/redirect left|too many redirects/.test(lastError)) return { status: "error", message: lastError };
      await sleep(1000 * 2 ** attempt);
    }
  }
  return { status: "error", message: lastError.slice(0, 180) };
}
