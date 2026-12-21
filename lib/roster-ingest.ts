import type pg from "pg";
import { withTx } from "@/lib/db";
import { humanFieldsIn } from "@/lib/human";
import { matchLegislator } from "@/lib/names";

type Row = Record<string, unknown>;

const HOUSES = new Set(["Assembly", "Senate"]);
const COMMITTEE_HOUSES = new Set(["Assembly", "Senate", "Joint"]);
const PARTIES = new Set(["Democratic", "Republican", "Nonpartisan", "Vacant"]);
const ROLES = new Set(["chair", "vice_chair", "member"]);

type LegislatorRow = {
  id: string;
  airtable_id: string | null;
  name: string;
  house: string | null;
  district: number | null;
  party: string | null;
  leadership_role: string | null;
  counties: string | null;
  nelis_profile: string | null;
  photo_source_url: string | null;
};

function record(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("expected an object");
  return value as Row;
}

function itemsOf(body: unknown): { items: Row[]; single: boolean } {
  if (Array.isArray(body)) return { items: body.map(record), single: false };
  const row = record(body);
  if (Array.isArray(row.items)) return { items: row.items.map(record), single: false };
  return { items: [row], single: true };
}

function has(row: Row, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(row, key);
}

function rejectHuman(row: Row) {
  const found = humanFieldsIn(row);
  if (found.length) throw new Error(`human-only fields cannot be ingested: ${found.join(", ")}`);
}

function text(row: Row, key: string): string | null {
  const value = row[key];
  if (value == null) return null;
  if (typeof value !== "string") throw new Error(`${key} must be a string`);
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function requiredText(row: Row, key: string): string {
  const value = text(row, key);
  if (!value) throw new Error(`${key} is required`);
  return value;
}

function districtOf(row: Row): number {
  const value = row.district;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) throw new Error("district must be a positive integer");
  return value;
}

function isVacant(row: { name: string; party: string | null }): boolean {
  return row.party === "Vacant" || /^vacant\b/i.test(row.name);
}

function cleanError(error: unknown): string {
  const message = error instanceof Error ? error.message : "failed";
  if (/duplicate key|violates|syntax error|relation "|column "/i.test(message)) return "could not store that item";
  return message;
}

async function runBatch(body: unknown, ingest: (row: Row) => Promise<Row>) {
  const { items, single } = itemsOf(body);
  if (items.length > 200) throw new Error("batch is limited to 200 items");
  const results = [];
  for (const item of items) {
    try {
      results.push(await ingest(item));
    } catch (error) {
      results.push({ ok: false, error: cleanError(error) });
    }
  }
  if (single) return results[0];
  return { ok: results.every((item) => item.ok), results };
}

async function logChange(client: pg.PoolClient, entityType: string, entityId: string, label: string, action: string, summary: string) {
  await client.query(
    `insert into change_log (source, entity_type, entity_id, entity_label, action, field, summary)
     values ('ingest', $1, $2, $3, $4, null, $5)`,
    [entityType, entityId, label, action, summary],
  );
}

async function linkCount(client: pg.PoolClient, legislatorId: string): Promise<number> {
  const result = await client.query<{ n: number }>(
    `select (
       (select count(*) from sponsorships where legislator_id = $1)
       + (select count(*) from committee_memberships where legislator_id = $1)
     )::int as n`,
    [legislatorId],
  );
  return result.rows[0]?.n ?? 0;
}

async function mergeAliases(client: pg.PoolClient, legislatorId: string, aliases: string[], warnings: string[]): Promise<boolean> {
  let changed = false;
  for (const alias of aliases) {
    const owner = await client.query<{ legislator_id: string }>(
      "select legislator_id from legislator_aliases where lower(alias) = lower($1)",
      [alias],
    );
    if (owner.rows[0] && owner.rows[0].legislator_id !== legislatorId) {
      warnings.push(`alias already used: ${alias}`);
      continue;
    }
    if (owner.rows[0]) continue;
    await client.query(
      "insert into legislator_aliases (legislator_id, alias) values ($1, $2) on conflict do nothing",
      [legislatorId, alias],
    );
    changed = true;
  }
  return changed;
}

function aliasesOf(row: Row): string[] {
  if (!has(row, "aliases")) return [];
  if (!Array.isArray(row.aliases) || row.aliases.some((alias) => typeof alias !== "string" || !alias.trim())) {
    throw new Error("aliases must be an array of strings");
  }
  return row.aliases.map((alias) => String(alias).trim());
}

async function ingestOneLegislator(row: Row) {
  rejectHuman(row);
  const name = requiredText(row, "name");
  const house = requiredText(row, "house");
  if (!HOUSES.has(house)) throw new Error("house is not an allowed value");
  const district = districtOf(row);
  if (has(row, "party") && row.party != null && (typeof row.party !== "string" || !PARTIES.has(row.party))) {
    throw new Error("party is not an allowed value");
  }
  const aliases = aliasesOf(row);
  const airtableId = has(row, "airtableId") ? text(row, "airtableId") : undefined;
  const changeDate = has(row, "changeDate") ? text(row, "changeDate") : null;
  const sourceNote = has(row, "sourceNote") ? text(row, "sourceNote") : null;

  return withTx(async (client) => {
    const warnings: string[] = [];
    const byAirtable = airtableId
      ? (await client.query<LegislatorRow>("select * from legislators where airtable_id = $1", [airtableId])).rows[0]
      : undefined;
    const byName = (await client.query<LegislatorRow>(
      `select * from legislators
       where lower(name) = lower($1)
         and party is distinct from 'Vacant'
         and name not ilike 'Vacant%'`,
      [name],
    )).rows;
    if (byName.length > 1) throw new Error(`name matched ${byName.length} legislators`);

    let target: LegislatorRow | undefined;
    if (byAirtable && !isVacant(byAirtable)) target = byAirtable;
    else if (byName[0]) target = byName[0];
    else if (byAirtable) target = byAirtable;

    const seatRows = (await client.query<LegislatorRow>(
      "select * from legislators where house = $1 and district = $2",
      [house, district],
    )).rows;
    const vacantSeat = seatRows.find((seat) => isVacant(seat) && seat.id !== target?.id);
    const occupied = seatRows.filter((seat) => !isVacant(seat) && seat.id !== target?.id);

    if (!target) {
      const vacantHere = seatRows.filter((seat) => isVacant(seat));
      const realHere = seatRows.filter((seat) => !isVacant(seat));
      if (vacantHere.length === 1 && realHere.length === 0) target = vacantHere[0];
      else if (realHere.length) {
        warnings.push(`${house} District ${district} is still held by ${realHere.map((seat) => seat.name).join(", ")}`);
      }
    }

    if (vacantSeat && target && vacantSeat.id !== target.id) {
      const links = await linkCount(client, vacantSeat.id);
      if (links === 0) {
        await client.query("delete from legislators where id = $1", [vacantSeat.id]);
      } else {
        warnings.push(`${vacantSeat.name} still has sponsorships or memberships and was left in place`);
      }
    }

    const next = {
      name,
      house,
      district,
      party: has(row, "party") ? (row.party == null ? null : String(row.party)) : target?.party ?? null,
      leadership_role: has(row, "leadershipRole") ? text(row, "leadershipRole") : target?.leadership_role ?? null,
      counties: has(row, "counties") ? text(row, "counties") : target?.counties ?? null,
      nelis_profile: has(row, "nelisProfile") ? text(row, "nelisProfile") : target?.nelis_profile ?? null,
      photo_source_url: has(row, "photoSourceUrl") ? text(row, "photoSourceUrl") : target?.photo_source_url ?? null,
      airtable_id: airtableId === undefined ? target?.airtable_id ?? null : airtableId,
    };

    if (next.airtable_id) {
      const holder = await client.query<{ id: string }>("select id from legislators where airtable_id = $1", [next.airtable_id]);
      if (holder.rows[0] && holder.rows[0].id !== target?.id) {
        throw new Error("airtableId belongs to another legislator");
      }
    }

    let id: string;
    let action: "created" | "updated" | "unchanged";
    const changed: string[] = [];
    if (!target) {
      const inserted = await client.query<{ id: string }>(
        `insert into legislators (airtable_id, name, house, district, party, leadership_role, counties, nelis_profile, photo_source_url)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [next.airtable_id, next.name, next.house, next.district, next.party, next.leadership_role, next.counties, next.nelis_profile, next.photo_source_url],
      );
      id = inserted.rows[0].id;
      action = "created";
      changed.push("name");
    } else {
      id = target.id;
      const fields: Array<keyof typeof next> = ["name", "house", "district", "party", "leadership_role", "counties", "nelis_profile", "photo_source_url", "airtable_id"];
      for (const field of fields) {
        const before = target[field] ?? null;
        const after = next[field] ?? null;
        if (String(before ?? "") !== String(after ?? "")) changed.push(field);
      }
      if (changed.length) {
        await client.query(
          `update legislators
           set name = $2, house = $3, district = $4, party = $5, leadership_role = $6, counties = $7,
               nelis_profile = $8, photo_source_url = $9, airtable_id = $10, updated_at = now()
           where id = $1`,
          [id, next.name, next.house, next.district, next.party, next.leadership_role, next.counties, next.nelis_profile, next.photo_source_url, next.airtable_id],
        );
      }
      action = changed.length ? "updated" : "unchanged";
    }

    if (aliases.length && await mergeAliases(client, id, aliases, warnings)) {
      if (action === "unchanged") action = "updated";
      changed.push("aliases");
    }
    if (vacantSeat && !(await client.query("select 1 from legislators where id = $1", [vacantSeat.id])).rows[0]) {
      if (action === "unchanged") action = "updated";
      changed.push("vacant_seat");
    }
    if (occupied.length && target) {
      warnings.push(`${house} District ${district} is still held by ${occupied.map((seat) => seat.name).join(", ")}`);
    }
    if (action !== "unchanged") {
      const bits = [changeDate, sourceNote].filter(Boolean).join(" · ");
      await logChange(client, "legislator", id, name, action === "created" ? "create" : "update", bits ? `${name}: ${action}. ${bits}` : `${name}: ${action}`);
    }
    return { ok: true, id, action, changed, warnings };
  });
}

type CommitteeRow = {
  id: string;
  airtable_id: string | null;
  name: string;
  house: string | null;
  meeting_days: string | null;
  room: string | null;
  agenda_link: string | null;
};

async function resolveMember(client: pg.PoolClient, member: Row): Promise<string | null> {
  if (has(member, "legislatorId") && member.legislatorId) {
    const id = text(member, "legislatorId");
    if (!id) return null;
    const found = await client.query("select id from legislators where id = $1::uuid", [id]);
    return found.rows[0]?.id ?? null;
  }
  const name = has(member, "legislatorName") ? text(member, "legislatorName") : null;
  if (!name) return null;
  const people = await client.query<{ id: string; name: string; aliases: string[] }>(
    `select l.id, l.name, coalesce(array_agg(a.alias) filter (where a.alias is not null), '{}') as aliases
     from legislators l
     left join legislator_aliases a on a.legislator_id = l.id
     group by l.id`,
  );
  return matchLegislator(name, people.rows);
}

async function ingestOneCommittee(row: Row) {
  rejectHuman(row);
  const name = requiredText(row, "name");
  if (has(row, "house") && row.house != null) {
    const house = text(row, "house");
    if (!house || !COMMITTEE_HOUSES.has(house)) throw new Error("house is not an allowed value");
  }
  if (has(row, "members") && !Array.isArray(row.members)) throw new Error("members must be an array");
  if (has(row, "replaceMembers") && typeof row.replaceMembers !== "boolean") throw new Error("replaceMembers must be a boolean");
  const replaceMembers = row.replaceMembers === true;
  if (replaceMembers && !has(row, "members")) throw new Error("replaceMembers requires members");
  const airtableId = has(row, "airtableId") ? text(row, "airtableId") : undefined;

  return withTx(async (client) => {
    const warnings: string[] = [];
    const byAirtable = airtableId
      ? (await client.query<CommitteeRow>("select * from committees where airtable_id = $1", [airtableId])).rows[0]
      : undefined;
    const byName = (await client.query<CommitteeRow>("select * from committees where lower(name) = lower($1)", [name])).rows;
    if (byName.length > 1) throw new Error(`name matched ${byName.length} committees`);
    if (byAirtable && byName[0] && byAirtable.id !== byName[0].id) throw new Error("airtableId and name point at different committees");
    const target = byAirtable ?? byName[0];

    const next = {
      name,
      house: has(row, "house") ? text(row, "house") : target?.house ?? null,
      meeting_days: has(row, "meetingDays") ? text(row, "meetingDays") : target?.meeting_days ?? null,
      room: has(row, "room") ? text(row, "room") : target?.room ?? null,
      agenda_link: has(row, "agendaLink") ? text(row, "agendaLink") : target?.agenda_link ?? null,
      airtable_id: airtableId === undefined ? target?.airtable_id ?? null : airtableId,
    };

    let id: string;
    let action: "created" | "updated" | "unchanged" = "unchanged";
    const changed: string[] = [];
    if (!target) {
      const inserted = await client.query<{ id: string }>(
        `insert into committees (airtable_id, name, house, meeting_days, room, agenda_link)
         values ($1,$2,$3,$4,$5,$6) returning id`,
        [next.airtable_id, next.name, next.house, next.meeting_days, next.room, next.agenda_link],
      );
      id = inserted.rows[0].id;
      action = "created";
      changed.push("name");
    } else {
      id = target.id;
      for (const field of ["name", "house", "meeting_days", "room", "agenda_link", "airtable_id"] as const) {
        if (String(target[field] ?? "") !== String(next[field] ?? "")) changed.push(field);
      }
      if (changed.length) {
        await client.query(
          `update committees
           set name = $2, house = $3, meeting_days = $4, room = $5, agenda_link = $6, airtable_id = $7, updated_at = now()
           where id = $1`,
          [id, next.name, next.house, next.meeting_days, next.room, next.agenda_link, next.airtable_id],
        );
        action = "updated";
      }
    }

    if (has(row, "members")) {
      const kept: string[] = [];
      let unresolved = false;
      for (const raw of row.members as unknown[]) {
        const member = record(raw);
        rejectHuman(member);
        const role = requiredText(member, "role");
        if (!ROLES.has(role)) throw new Error("role is not an allowed value");
        const legislatorId = await resolveMember(client, member);
        const label = (has(member, "legislatorName") ? text(member, "legislatorName") : null) || (has(member, "legislatorId") ? text(member, "legislatorId") : null) || "member";
        if (!legislatorId) {
          unresolved = true;
          warnings.push(`unknown member: ${label}`);
          continue;
        }
        kept.push(legislatorId);
        const existing = await client.query<{ id: string; role: string; source: string }>(
          "select id, role, source from committee_memberships where committee_id = $1 and legislator_id = $2",
          [id, legislatorId],
        );
        if (!existing.rows[0]) {
          await client.query(
            "insert into committee_memberships (committee_id, legislator_id, role, source) values ($1,$2,$3,'ingest')",
            [id, legislatorId, role],
          );
          if (action === "unchanged") action = "updated";
          changed.push("members");
        } else if (existing.rows[0].role !== role || existing.rows[0].source !== "ingest") {
          await client.query(
            "update committee_memberships set role = $2, source = 'ingest' where id = $1",
            [existing.rows[0].id, role],
          );
          if (action === "unchanged") action = "updated";
          if (!changed.includes("members")) changed.push("members");
        }
      }
      if (replaceMembers && !unresolved) {
        const removed = await client.query(
          `delete from committee_memberships
           where committee_id = $1 and not (legislator_id = any($2::uuid[]))`,
          [id, kept],
        );
        if ((removed.rowCount ?? 0) > 0) {
          if (action === "unchanged") action = "updated";
          if (!changed.includes("members")) changed.push("members");
        }
      } else if (replaceMembers && unresolved) {
        warnings.push("replaceMembers skipped because a member name did not match");
      }
    }

    if (action !== "unchanged") {
      await logChange(client, "committee", id, name, action === "created" ? "create" : "update", `${name}: ${action}`);
    }
    return { ok: true, id, action, changed, warnings };
  });
}

export const ingestLegislators = (body: unknown) => runBatch(body, ingestOneLegislator);
export const ingestCommittees = (body: unknown) => runBatch(body, ingestOneCommittee);
