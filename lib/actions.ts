"use server";

import { run } from "@/lib/action-result";
import { POSITIONS as POSITION_VALUES, PRIORITIES as PRIORITY_VALUES } from "@/lib/constants";

import { revalidatePath } from "next/cache";
import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { getPool, withTx } from "@/lib/db";
import type pg from "pg";
import { billHref } from "@/lib/format";
import { sessionTimeline } from "@/lib/queries";
import { ALERT_KINDS } from "@/lib/alerts";
import { testimonyChecklist } from "@/lib/hearing";

const POSITIONS = new Set<string>([...POSITION_VALUES, ""]);
const PRIORITIES = new Set<string>([...PRIORITY_VALUES, ""]);

function blank(value: FormDataEntryValue | null): string | null {
  const text = String(value ?? "").trim();
  return text === "" ? null : text;
}

async function logHuman(
  client: pg.PoolClient,
  billId: string,
  label: string,
  field: string,
  oldValue: unknown,
  newValue: unknown,
) {
  if ((oldValue ?? null) === (newValue ?? null)) return;
  await client.query(
    `insert into change_log (source, entity_type, entity_id, entity_label, action, field, old_value, new_value, summary)
     values ('human', 'bill', $1, $2, 'update', $3, to_jsonb($4::text), to_jsonb($5::text), $6)`,
    [
      billId,
      label,
      field,
      oldValue == null ? null : String(oldValue),
      newValue == null ? null : String(newValue),
      `${label}: ${field} updated by hand`,
    ],
  );
}

export async function loadTimeline() {
  return run(async () => {
    await requirePerson();
    return { events: await sessionTimeline() };
  });
}

export async function saveStance(formData: FormData) {
  return run(async () => {
  await requirePerson();
  const billId = String(formData.get("billId") || "");
  const position = blank(formData.get("position"));
  const priority = blank(formData.get("priority"));
  const notes = blank(formData.get("notes"));
  if ((position && !POSITIONS.has(position)) || (priority && !PRIORITIES.has(priority))) {
    throw new IdentityError(403, "forbidden");
  }
  const row = await withTx(async (client) => {
    const current = await client.query(
      `select b.bill_number, b.bdr_number, s.position, s.priority, s.notes
       from bills b left join bill_stances s on s.bill_id = b.id
       where b.id = $1`,
      [billId],
    );
    const found = current.rows[0];
    if (!found) return null;
    await client.query(
      `insert into bill_stances (bill_id, position, priority, notes, human_edited, updated_at)
       values ($1, $2, $3, $4, true, now())
       on conflict (bill_id) do update set
         position = excluded.position,
         priority = excluded.priority,
         notes = excluded.notes,
         human_edited = true,
         updated_at = now()`,
      [billId, position, priority, notes],
    );
    const label = found.bill_number || found.bdr_number;
    await logHuman(client, billId, label, "position", found.position, position);
    await logHuman(client, billId, label, "priority", found.priority, priority);
    await logHuman(client, billId, label, "notes", found.notes, notes);
    return found;
  });
  if (!row) return;
  revalidatePath(billHref(row));
  revalidatePath("/desk");
  revalidatePath("/bills");
  revalidatePath("/changes");
  });
}

export async function saveWatchlist(formData: FormData) {
  return run(async () => {
  await requirePerson();
  const name = blank(formData.get("name"));
  const description = blank(formData.get("description"));
  if (!name) return;
  await getPool().query(
    `insert into watchlists (name, description) values ($1, $2)
     on conflict (name) do update set description = excluded.description`,
    [name, description],
  );
  revalidatePath("/bills");
  });
}

export async function setStanceField(billId: string, field: "position" | "priority", value: string | null) {
  return run(async () => {
  await requirePerson();
  const next = value && (field === "position" ? POSITIONS : PRIORITIES).has(value) ? value : null;
  if (value && !next) return;
  const row = await withTx(async (client) => {
    const current = await client.query(
      `select b.bill_number, b.bdr_number, s.position, s.priority
       from bills b left join bill_stances s on s.bill_id = b.id where b.id = $1`,
      [billId],
    );
    const found = current.rows[0];
    if (!found) return null;
    if (field === "position") {
      await client.query(
        `insert into bill_stances (bill_id, position, human_edited, updated_at) values ($1, $2, true, now())
         on conflict (bill_id) do update set position = excluded.position, human_edited = true, updated_at = now()`,
        [billId, next],
      );
    } else {
      await client.query(
        `insert into bill_stances (bill_id, priority, human_edited, updated_at) values ($1, $2, true, now())
         on conflict (bill_id) do update set priority = excluded.priority, human_edited = true, updated_at = now()`,
        [billId, next],
      );
    }
    await logHuman(client, billId, found.bill_number || found.bdr_number, field, found[field], next);
    return found;
  });
  if (!row) return;
  revalidatePath(billHref(row));
  revalidatePath("/desk");
  revalidatePath("/bills");
  revalidatePath("/changes");
  });
}

const EXPECTED = new Set(["yea", "nay", "undecided", ""]);
const RELATIONSHIPS = new Set(["Ally", "Persuadable", "Opposed", "Unknown", ""]);
const INTERACTION_KINDS = new Set(["Call", "Meeting", "Email", "Note"]);

export async function setExpectedVote(hearingId: string, billId: string, legislatorId: string, value: string) {
  return run(async () => {
  await requirePerson();
  if (!EXPECTED.has(value)) return;
  const db = getPool();
  if (!value) {
    await db.query("delete from bill_legislator_counts where bill_id = $1 and legislator_id = $2", [billId, legislatorId]);
  } else {
    await db.query(
      `insert into bill_legislator_counts (bill_id, legislator_id, expected_vote)
       values ($1, $2, $3)
       on conflict (bill_id, legislator_id) do update set expected_vote = excluded.expected_vote`,
      [billId, legislatorId, value],
    );
  }
  revalidatePath(`/hearings/${hearingId}`);
  });
}

export async function markAlertRead(id: string) {
  return run(async () => {
  await requirePerson();
  await getPool().query("update alerts set read_at = now() where id = $1 and read_at is null", [id]);
  revalidatePath("/inbox");
  });
}

export async function setAlertPref(kind: string, enabled: boolean) {
  return run(async () => {
  await requirePerson();
  if (!(ALERT_KINDS as readonly string[]).includes(kind)) return;
  await getPool().query(
    `insert into alert_prefs (kind, enabled) values ($1, $2)
     on conflict (kind) do update set enabled = excluded.enabled`,
    [kind, enabled],
  );
  revalidatePath("/inbox");
  });
}

export async function saveLegislator(id: string, relationship: string, staffContact: string, notes: string) {
  return run(async () => {
  await requirePerson();
  if (!RELATIONSHIPS.has(relationship)) return;
  await getPool().query(
    `update legislators
     set relationship = $2, staff_contact = $3, notes = $4, human_edited = true, updated_at = now()
     where id = $1`,
    [id, relationship || null, staffContact.trim() || null, notes.trim() || null],
  );
  revalidatePath(`/legislators/${id}`);
  revalidatePath("/legislators");
  });
}

export async function addInteraction(legislatorId: string, happenedOn: string, kind: string, summary: string, billId: string) {
  return run(async () => {
  await requirePerson();
  const text = summary.trim();
  if (!text || !INTERACTION_KINDS.has(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(happenedOn)) return;
  await getPool().query(
    `insert into legislator_interactions (legislator_id, bill_id, happened_at, kind, summary)
     values ($1, $2, ($3::date + time '12:00') at time zone 'America/Los_Angeles', $4, $5)`,
    [legislatorId, billId || null, happenedOn, kind, text],
  );
  revalidatePath(`/legislators/${legislatorId}`);
  });
}

export async function ensureTestimony(hearingId: string) {
  return run(async () => {
  await requirePerson();
  const checklist = JSON.stringify(testimonyChecklist());
  const bills = await getPool().query(
    `with inserted as (
       insert into tasks (title, type, status, bill_id, hearing_id, checklist)
       select 'Testimony · ' || coalesce(b.bill_number, 'BDR ' || b.bdr_number), 'Testimony', 'To Do', b.id, a.hearing_id, $2::jsonb
       from agenda_items a
       join bills b on b.id = a.bill_id
       where a.hearing_id = $1
         and not exists (
           select 1 from tasks t where t.hearing_id = a.hearing_id and t.bill_id = b.id and t.type = 'Testimony'
         )
       returning bill_id
     )
     select distinct b.bill_number, b.bdr_number
     from bills b
     join agenda_items a on a.bill_id = b.id
     where a.hearing_id = $1`,
    [hearingId, checklist],
  );
  revalidatePath(`/hearings/${hearingId}`);
  revalidatePath("/tasks");
  for (const bill of bills.rows) revalidatePath(billHref(bill));
  });
}

export async function addBillSlugToList(slug: string, name: string) {
  return run(async () => {
  await requirePerson();
  const key = slug.startsWith("bdr-") ? slug.slice(4).replace(/~/g, " ") : slug;
  const bill = await getPool().query(
    `select id from bills where lower(bill_number) = lower($1) or lower(bdr_number) = lower($1) limit 1`,
    [key],
  );
  const id = bill.rows[0]?.id as string | undefined;
  if (!id) throw new Error("No bill with that number");
  const created = await createList(name, id);
  if (!created.ok) throw new Error(created.error);
  return { id: created.id };
  });
}

/** A tagged bill is a tracked bill, so both show up under Tracked. */
async function track(client: Pick<pg.PoolClient, "query">, billId: string) {
  const list = await client.query("insert into watchlists (name) values ('Tracked') on conflict (name) do update set name = watchlists.name returning id");
  await client.query("insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2) on conflict do nothing", [list.rows[0].id, billId]);
}

/** One tap tracking. Turning it off also takes the bill out of the owner's tags, and returns them for Undo. */
export async function setTracked(billId: string, on: boolean, restore: string[] = []) {
  return run(async () => {
  await requirePerson();
  const removed = await withTx(async (client) => {
    if (on) {
      await track(client, billId);
      for (const id of restore) await client.query("insert into watchlist_bills (watchlist_id, bill_id) select id, $2 from watchlists where id = $1 on conflict do nothing", [id, billId]);
      return [];
    }
    const gone = await client.query("delete from watchlist_bills where bill_id = $1 returning watchlist_id", [billId]);
    return gone.rows.map((row) => row.watchlist_id as string);
  });
  const bill = await getPool().query("select bill_number, bdr_number from bills where id = $1", [billId]);
  if (bill.rows[0]) revalidatePath(billHref(bill.rows[0]));
  revalidatePath("/bills");
  return { removed };
  });
}

export async function createList(name: string, billId: string) {
  return run(async () => {
  await requirePerson();
  const label = name.trim();
  if (!label || !billId) throw new Error("Name the tag");
  const saved = await withTx(async (client) => {
    const created = await client.query(
      `insert into watchlists (name) values ($1)
       on conflict (name) do update set name = watchlists.name
       returning id`,
      [label],
    );
    await client.query(
      "insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2) on conflict do nothing",
      [created.rows[0].id, billId],
    );
    await track(client, billId);
    return created.rows[0];
  });
  const bill = await getPool().query("select bill_number, bdr_number from bills where id = $1", [billId]);
  if (bill.rows[0]) revalidatePath(billHref(bill.rows[0]));
  revalidatePath("/bills");
  return { id: saved.id as string };
  });
}

export async function setWatch(billId: string, watchlistId: string, on: boolean) {
  return run(async () => {
  await requirePerson();
  const db = getPool();
  if (on) {
    await db.query(
      "insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2) on conflict do nothing",
      [watchlistId, billId],
    );
    await track(db, billId);
  } else {
    await db.query("delete from watchlist_bills where watchlist_id = $1 and bill_id = $2", [watchlistId, billId]);
  }
  const bill = await db.query("select bill_number, bdr_number from bills where id = $1", [billId]);
  if (bill.rows[0]) revalidatePath(billHref(bill.rows[0]));
  revalidatePath("/bills");
  });
}

export async function toggleWatch(formData: FormData) {
  return run(async () => {
  await requirePerson();
  const billId = String(formData.get("billId") || "");
  const watchlistId = String(formData.get("watchlistId") || "");
  const on = String(formData.get("on") || "") === "1";
  const db = getPool();
  if (on) {
    await db.query("delete from watchlist_bills where watchlist_id = $1 and bill_id = $2", [watchlistId, billId]);
  } else {
    await db.query(
      `insert into watchlist_bills (watchlist_id, bill_id) values ($1, $2)
       on conflict do nothing`,
      [watchlistId, billId],
    );
  }
  const bill = await db.query("select bill_number, bdr_number from bills where id = $1", [billId]);
  if (bill.rows[0]) revalidatePath(billHref(bill.rows[0]));
  revalidatePath("/bills");
  });
}
