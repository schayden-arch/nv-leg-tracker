import type pg from "pg";
import { withTx } from "@/lib/db";
import type { FeedEntry } from "@/lib/bill-text/feed";
import { allowedNelisHost, parseBillNumber } from "@/lib/bill-text/parse";
import type { BillRow } from "@/lib/bill-text/store";

export type EnsuredBill = { bill: BillRow; created: boolean };

type Found = BillRow & { airtable_id: string | null; nelis_link: string | null; text_posted: boolean };

function houseFor(compact: string): "Assembly" | "Senate" | "Other" {
  if (/^(AB|AJR|ACR|AR)/.test(compact)) return "Assembly";
  if (/^(SB|SJR|SCR|SR)/.test(compact)) return "Senate";
  return "Other";
}

async function findMatches(client: pg.Pool | pg.PoolClient, entry: FeedEntry, compact: string): Promise<Found[]> {
  const billKey = /^\d+$/.test(entry.billKey) ? entry.billKey : "";
  const result = await client.query<Found>(
    `select id, coalesce(bill_number, '') as bill_number, bdr_number, airtable_id, nelis_link, text_posted
     from bills
     where upper(regexp_replace(coalesce(bill_number, ''), '[^A-Za-z0-9]', '', 'g')) = $1
        or ($2 <> '' and bdr_number = $2)
        or ($3 <> '' and airtable_id = $3)
        or ($4 <> '' and nelis_link like '%/Bill/' || $4 || '/%')
     limit 5`,
    [compact, entry.bdr, entry.airtableRecordId, billKey],
  );
  return result.rows;
}

function choose(rows: Found[], compact: string, entry: FeedEntry): Found | null {
  return rows.find((row) => row.bill_number.replace(/[^A-Za-z0-9]/g, "").toUpperCase() === compact)
    ?? rows.find((row) => entry.bdr && row.bdr_number === entry.bdr)
    ?? rows.find((row) => entry.airtableRecordId && row.airtable_id === entry.airtableRecordId)
    ?? rows[0]
    ?? null;
}

export async function ensureBill(client: pg.Pool | pg.PoolClient, entry: FeedEntry): Promise<EnsuredBill | { error: string }> {
  const parsed = parseBillNumber(entry.billRaw);
  if (!parsed) return { error: `bill_raw ${entry.billRaw} is not a bill number` };
  const matches = await findMatches(client, entry, parsed.compact);
  const current = choose(matches, parsed.compact, entry);
  const nelis = entry.nelisUrl && allowedNelisHost(entry.nelisUrl) ? entry.nelisUrl : null;
  if (current) {
    await client.query(
      `update bills
       set bill_number = case when bill_number is null or btrim(bill_number) = '' then $2 else bill_number end,
           airtable_id = coalesce(airtable_id, $3),
           nelis_link = coalesce(nelis_link, $4),
           text_posted = text_posted or $5,
           updated_at = now()
       where id = $1`,
      [current.id, parsed.compact, entry.airtableRecordId || null, nelis, entry.textPosted],
    );
    return { bill: { id: current.id, bill_number: current.bill_number || parsed.compact, bdr_number: current.bdr_number }, created: false };
  }
  if (!entry.bdr) return { error: `${parsed.compact} is not in the desk and the feed has no bdr` };
  const taken = await client.query("select 1 from bills where bdr_number = $1 or bill_number = $2 or ($3 <> '' and airtable_id = $3) limit 1", [entry.bdr, parsed.compact, entry.airtableRecordId]);
  if (taken.rows[0]) return { error: `${parsed.compact} matches a different desk row` };
  const status = entry.onPrefiledList ? "Prefiled" : "Introduced";
  const inserted = await withTx(async (tx) => {
    const created = await tx.query<{ id: string }>(
      `insert into bills (airtable_id, bdr_number, bill_number, house, status, text_posted, nelis_link)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning id`,
      [entry.airtableRecordId || null, entry.bdr, parsed.compact, houseFor(parsed.compact), status, entry.textPosted, nelis],
    );
    const id = created.rows[0].id;
    await tx.query("insert into bill_stances (bill_id) values ($1) on conflict do nothing", [id]);
    await tx.query("insert into status_history (bill_id, status, changed_at, source) values ($1, $2, now(), 'bill-text')", [id, status]);
    await tx.query("insert into fiscal_notes (bill_id, value, is_current, source) values ($1, 'Unknown', true, 'bill-text')", [id]);
    await tx.query(
      `insert into change_log (source, entity_type, entity_id, entity_label, action, field, summary)
       values ('bill-text', 'bill', $1, $2, 'create', null, $3)`,
      [id, parsed.compact, `${parsed.compact} added from the NELIS text feed`],
    );
    return id;
  });
  return { bill: { id: inserted, bill_number: parsed.compact, bdr_number: entry.bdr }, created: true };
}
