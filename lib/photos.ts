import { getPool } from "@/lib/db";

const ALLOWED_HOSTS = new Set(["www.leg.state.nv.us", "leg.state.nv.us", "archive.leg.state.nv.us"]);
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
const DISCOVER_MS = 24 * 60 * 60 * 1000;

export type Photo = { bytes: Buffer; contentType: string; fetchedAt: Date };

export function allowedPhotoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.replace(/^http:\/\//i, "https://"));
    if (url.protocol !== "https:" || !ALLOWED_HOSTS.has(url.hostname)) return null;
    if (/GenericPhoto/i.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function photoFromProfileHtml(html: string): string | null {
  const block = html.replace(/\s+/g, " ").match(/legislatorPhotoDIV.{0,600}/i)?.[0];
  const src = block?.match(/<img[^>]+src="([^"]+)"/i)?.[1];
  if (!src) return null;
  return allowedPhotoUrl(new URL(src, "https://www.leg.state.nv.us/").href);
}

async function fetchLimited(url: string, accept: string): Promise<{ bytes: Buffer; type: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    let current = url;
    for (let hop = 0; hop < 4; hop += 1) {
      const response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: { accept, "user-agent": "nvleg-desk/1.0 (private legislative tracker)" },
      });
      if (response.status >= 300 && response.status < 400) {
        const target = new URL(response.headers.get("location") || "", current);
        if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname)) return null;
        current = target.href;
        continue;
      }
      if (!response.ok) return null;
      const length = Number(response.headers.get("content-length") || 0);
      if (length > MAX_SOURCE_BYTES) return null;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > MAX_SOURCE_BYTES) return null;
      return { bytes, type: response.headers.get("content-type") || "" };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function shrink(bytes: Buffer): Promise<{ bytes: Buffer; type: string; width: number | null; height: number | null }> {
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(bytes).rotate().resize({ width: 360, height: 450, fit: "cover", position: "attention" }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
    return { bytes: out.data, type: "image/webp", width: out.info.width, height: out.info.height };
  } catch {
    return { bytes, type: "image/jpeg", width: null, height: null };
  }
}

async function discover(id: string, profile: string | null): Promise<string | null> {
  const db = getPool();
  await db.query("update legislators set photo_checked_at = now() where id = $1", [id]);
  if (!profile) return null;
  let page: URL;
  try {
    page = new URL(profile.replace(/^http:\/\//i, "https://"));
  } catch {
    return null;
  }
  if (!ALLOWED_HOSTS.has(page.hostname)) return null;
  const html = await fetchLimited(page.href, "text/html");
  if (!html) return null;
  const found = photoFromProfileHtml(html.bytes.toString("utf8"));
  if (found) await db.query("update legislators set photo_source_url = $2 where id = $1", [id, found]);
  return found;
}

export async function legislatorPhoto(id: string): Promise<Photo | null> {
  const found = await getPool().query(
    `select bytes, content_type, fetched_at from legislator_photos where legislator_id = $1`,
    [id],
  );
  const row = found.rows[0];
  if (!row?.bytes) return null;
  return { bytes: row.bytes as Buffer, contentType: row.content_type as string, fetchedAt: row.fetched_at as Date };
}

export async function prewarmLegislatorPhotos(): Promise<{ stored: number; missed: number }> {
  const due = await getPool().query<{ id: string }>(
    `select l.id
     from legislators l
     left join legislator_photos p on p.legislator_id = l.id
     where (l.photo_source_url is not null or l.nelis_profile is not null)
       and (p.fetched_at is null or p.fetched_at < now() - interval '30 days')
     order by l.name`,
  );
  let stored = 0;
  let missed = 0;
  for (const row of due.rows) {
    const saved = await refreshLegislatorPhoto(row.id);
    if (saved && saved.bytes.length > 0) stored += 1;
    else missed += 1;
  }
  return { stored, missed };
}

async function refreshLegislatorPhoto(id: string): Promise<Photo | null> {
  const db = getPool();
  const found = await db.query(
    `select l.photo_source_url, l.photo_checked_at, l.nelis_profile,
            p.bytes, p.content_type, p.fetched_at, p.source_url as cached_source
     from legislators l
     left join legislator_photos p on p.legislator_id = l.id
     where l.id = $1`,
    [id],
  );
  const row = found.rows[0];
  if (!row) return null;
  const cached: Photo | null = row.bytes
    ? { bytes: row.bytes as Buffer, contentType: row.content_type as string, fetchedAt: row.fetched_at as Date }
    : null;
  let source = allowedPhotoUrl(row.photo_source_url as string | null);
  if (!source) {
    const checked = row.photo_checked_at ? new Date(row.photo_checked_at as string).getTime() : 0;
    if (Date.now() - checked > DISCOVER_MS) source = await discover(id, row.nelis_profile as string | null);
  }
  if (!source) return cached;
  const fresh = cached && row.cached_source === source && Date.now() - cached.fetchedAt.getTime() < REFRESH_MS;
  if (fresh) return cached;
  const original = await fetchLimited(source, "image/*");
  if (!original || !original.type.startsWith("image/")) return cached;
  const small = await shrink(original.bytes);
  await db.query(
    `insert into legislator_photos (legislator_id, source_url, content_type, bytes, width, height, fetched_at)
     values ($1, $2, $3, $4, $5, $6, now())
     on conflict (legislator_id) do update set
       source_url = excluded.source_url, content_type = excluded.content_type, bytes = excluded.bytes,
       width = excluded.width, height = excluded.height, fetched_at = now()`,
    [id, source, small.type, small.bytes, small.width, small.height],
  );
  return { bytes: small.bytes, contentType: small.type, fetchedAt: new Date() };
}
