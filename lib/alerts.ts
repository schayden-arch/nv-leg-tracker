import type pg from "pg";
import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { notify } from "@/lib/push";

export const ALERT_KINDS = ["hearing", "status", "vote", "amendment", "version", "fiscal", "annotation"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export async function recordAlert(
  client: pg.PoolClient,
  input: { kind: AlertKind; billId: string; title: string; body: string; href: string },
) {
  const pref = await client.query("select enabled from alert_prefs where kind = $1", [input.kind]);
  if (pref.rows[0] && pref.rows[0].enabled === false) return false;
  const watched = await client.query(
    `select 1
     from bills b
     left join bill_stances s on s.bill_id = b.id
     where b.id = $1
       and (
         s.priority is not null or s.position is not null
         or exists (select 1 from watchlist_bills w where w.bill_id = b.id)
       )`,
    [input.billId],
  );
  if (!watched.rows[0]) return false;
  await client.query(
    `insert into alerts (kind, bill_id, title, body, href) values ($1, $2, $3, $4, $5)`,
    [input.kind, input.billId, input.title, input.body, input.href],
  );
  return true;
}

export async function sendAlerts() {
  const pending = await getPool().query(
    `update alerts set pushed_at = now() where pushed_at is null returning id, title, body, href`,
  );
  for (const row of pending.rows) {
    await notify(row.title, row.body, row.href);
  }
  return pending.rows as Array<{ id: string; title: string; body: string; href: string }>;
}

export async function listAlerts() {
  await requirePerson();
  const result = await getPool().query(
    `select a.id, a.kind, a.title, a.body, a.href, a.read_at, a.created_at, coalesce((select array_agg(w.watchlist_id::text) from watchlist_bills w where w.bill_id = a.bill_id), '{}') as tags
     from alerts a order by a.created_at desc limit 200`,
  );
  return result.rows as Array<{ id: string; kind: string; title: string; body: string; href: string; read_at: string | null; created_at: string; tags: string[] }>;
}

export async function listAlertPrefs() {
  await requirePerson();
  const result = await getPool().query("select kind, enabled from alert_prefs");
  const off = new Set(result.rows.filter((row) => row.enabled === false).map((row) => row.kind as string));
  return ALERT_KINDS.map((kind) => ({ kind, enabled: !off.has(kind) }));
}
