import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { pgClientConfig } from "./pg-config.mjs";

pg.types.setTypeParser(1082, (value) => value);

const dir = path.resolve(process.argv[2] || "seed");
const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("import: DATABASE_URL is not set");
  process.exit(1);
}

const README = {
  airtableBills: 897,
  pendingBdrs: 183,
  bills: 1080,
  legislators: 63,
  committees: 22,
  signals: 5,
  deadlines: 4,
  hearings: 0,
  stakeholders: 0,
  tasks: 0,
  sponsorships: 534,
  statusBdr: 688,
  statusPrefiled: 204,
  statusWithdrawn: 5,
  numbered: 204,
  notes: 36,
  fiscalYes: 144,
  fiscalNo: 60,
  fiscalUnknown: 693,
};

const STATUSES = new Set([
  "BDR", "Prefiled", "Introduced", "In Committee", "Passed Committee",
  "Passed House of Origin", "In Second House", "Passed Both", "Enrolled",
  "Signed", "Vetoed", "Died", "Withdrawn",
]);

function opt(value) {
  if (value == null || value === "") return null;
  if (typeof value === "object" && value && "name" in value) return value.name;
  return value;
}

function tagsOf(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => opt(item)).filter(Boolean);
}

function checked(value) {
  return value === true;
}

async function loadRecords(file) {
  const raw = JSON.parse(await readFile(path.join(dir, file), "utf8"));
  if (!raw || !Array.isArray(raw.records)) {
    throw new Error(`${file} is missing a records array`);
  }
  return raw.records;
}

function norm(value) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function parsePendingDate(value) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value || "");
  if (!match) return null;
  const month = match[1].padStart(2, "0");
  const day = match[2].padStart(2, "0");
  return `${match[3]}-${month}-${day}`;
}

function classifyRequester(requester) {
  const text = requester || "";
  if (text === "Nevada Youth Legislature") {
    return { house: "Other", requesterType: "Other", sponsor: false };
  }
  if (text === "Speaker of the Assembly") {
    return { house: "Assembly", requesterType: "Legislator", sponsor: false };
  }
  if (text.startsWith("Assemblymember ")) {
    return { house: "Assembly", requesterType: "Legislator", sponsor: true, who: text.slice("Assemblymember ".length) };
  }
  if (text.startsWith("Senator ")) {
    return { house: "Senate", requesterType: "Legislator", sponsor: true, who: text.slice("Senator ".length) };
  }
  if (text.startsWith("Assembly Committee")) {
    return { house: "Assembly", requesterType: "Committee", sponsor: false };
  }
  if (text.startsWith("Senate Committee")) {
    return { house: "Senate", requesterType: "Committee", sponsor: false };
  }
  return { house: null, requesterType: "Other", sponsor: false };
}

function noon(day) {
  if (!day) return new Date().toISOString();
  return `${day}T12:00:00-08:00`;
}

const client = new pg.Client(pgClientConfig(url));
await client.connect();

const stats = {
  billsInserted: 0,
  billsUpdated: 0,
  billsUnchanged: 0,
  pendingInserted: 0,
  pendingUpdated: 0,
  sponsorsLinked: 0,
  sponsorsUnmatched: 0,
};

try {
  await client.query("begin");
  const legislators = await loadRecords("Legislators.json");
  const committees = await loadRecords("Committees.json");
  const bills = await loadRecords("Bills and BDRs.json");
  const signals = await loadRecords("Signals.json");
  const deadlines = await loadRecords("Deadlines.json");
  const hearings = await loadRecords("Hearings and Votes.json");
  const stakeholders = await loadRecords("Stakeholders.json");
  const tasks = await loadRecords("Tasks and Testimony.json");
  const pending = JSON.parse(await readFile(path.join(dir, "nvleg_pending/skipped_bdrs_for_new_db.json"), "utf8"));

  if (legislators.length !== README.legislators) throw new Error(`seed legislators ${legislators.length}`);
  if (committees.length !== README.committees) throw new Error(`seed committees ${committees.length}`);
  if (bills.length !== README.airtableBills) throw new Error(`seed bills ${bills.length}`);
  if (signals.length !== README.signals) throw new Error(`seed signals ${signals.length}`);
  if (deadlines.length !== README.deadlines) throw new Error(`seed deadlines ${deadlines.length}`);
  if (hearings.length !== 0 || stakeholders.length !== 0 || tasks.length !== 0) {
    throw new Error("seed hearings, stakeholders, or tasks were not empty");
  }
  if (!Array.isArray(pending) || pending.length !== README.pendingBdrs) {
    throw new Error(`pending BDRs ${Array.isArray(pending) ? pending.length : "not a list"}`);
  }

  const legByAirtable = new Map();
  const legsByHouseLast = new Map();

  for (const record of legislators) {
    const fields = record.fields;
    const name = fields.Name;
    const house = opt(fields.House);
    const party = opt(fields.Party);
    const existing = await client.query("select id, human_edited from legislators where airtable_id = $1", [record.id]);
    let id;
    if (!existing.rows[0]) {
      const inserted = await client.query(
        `insert into legislators (
           airtable_id, name, house, district, party, leadership_role, counties,
           relationship, staff_contact, nelis_profile, notes
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         returning id`,
        [
          record.id, name, house, fields.District ?? null, party, fields["Leadership Role"] ?? null,
          fields.Counties ?? null, opt(fields.Relationship), fields["Staff Contact"] ?? null,
          fields["NELIS Profile"] ?? null, fields.Notes ?? null,
        ],
      );
      id = inserted.rows[0].id;
      await logImport(client, "legislator", id, name, `Imported ${name}`);
    } else {
      id = existing.rows[0].id;
      const human = existing.rows[0].human_edited;
      await client.query(
        `update legislators set
           name = $2, house = $3, district = $4, party = $5, leadership_role = $6,
           counties = $7, nelis_profile = $8, updated_at = now(),
           relationship = case when $9 then relationship else $10 end,
           staff_contact = case when $9 then staff_contact else $11 end,
           notes = case when $9 then notes else $12 end
         where id = $1`,
        [
          id, name, house, fields.District ?? null, party, fields["Leadership Role"] ?? null,
          fields.Counties ?? null, fields["NELIS Profile"] ?? null, human,
          opt(fields.Relationship), fields["Staff Contact"] ?? null, fields.Notes ?? null,
        ],
      );
    }
    legByAirtable.set(record.id, id);
    const last = norm(name).split(" ").pop();
    const key = `${house}|${last}`;
    const list = legsByHouseLast.get(key) || [];
    list.push({ id, name });
    legsByHouseLast.set(key, list);
  }

  const commByAirtable = new Map();
  let expectedMemberships = 0;
  for (const record of committees) {
    const fields = record.fields;
    const name = fields.Name;
    const house = opt(fields.House);
    const existing = await client.query("select id, human_edited from committees where airtable_id = $1", [record.id]);
    let id;
    if (!existing.rows[0]) {
      const inserted = await client.query(
        `insert into committees (airtable_id, name, house, meeting_days, room, agenda_link, notes)
         values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [
          record.id, name, house, fields["Meeting Days"] ?? null, fields.Room ?? null,
          fields["Agenda Link"] ?? null, fields.Notes ?? null,
        ],
      );
      id = inserted.rows[0].id;
      await logImport(client, "committee", id, name, `Imported ${name}`);
    } else {
      id = existing.rows[0].id;
      await client.query(
        `update committees set
           name = $2, house = $3, meeting_days = $4, room = $5, agenda_link = $6, updated_at = now(),
           notes = case when $7 then notes else $8 end
         where id = $1`,
        [
          id, name, house, fields["Meeting Days"] ?? null, fields.Room ?? null,
          fields["Agenda Link"] ?? null, existing.rows[0].human_edited, fields.Notes ?? null,
        ],
      );
    }
    commByAirtable.set(record.id, id);

    const chairIds = new Set(record.linkedRecordIds.Chair || []);
    const viceIds = new Set(record.linkedRecordIds["Vice Chair"] || []);
    const memberIds = record.linkedRecordIds.Members || [];
    const wanted = [];
    for (const airtableId of chairIds) wanted.push([airtableId, "chair"]);
    for (const airtableId of viceIds) wanted.push([airtableId, "vice_chair"]);
    for (const airtableId of memberIds) {
      if (chairIds.has(airtableId) || viceIds.has(airtableId)) continue;
      wanted.push([airtableId, "member"]);
    }
    expectedMemberships += wanted.length;
    await client.query(
      "delete from committee_memberships where committee_id = $1 and source = 'import'",
      [id],
    );
    for (const [airtableId, role] of wanted) {
      const legislatorId = legByAirtable.get(airtableId);
      if (!legislatorId) throw new Error(`committee ${name} missing legislator ${airtableId}`);
      await client.query(
        `insert into committee_memberships (committee_id, legislator_id, role, source)
         values ($1,$2,$3,'import')
         on conflict (committee_id, legislator_id, role) do nothing`,
        [id, legislatorId, role],
      );
    }
  }

  const billByAirtable = new Map();
  let sponsorLinks = 0;
  for (const record of bills) {
    const saved = await upsertAirtableBill(client, record);
    billByAirtable.set(record.id, saved.id);
    const sponsorAirtable = (record.linkedRecordIds.Sponsor || [])[0];
    const committeeAirtable = (record.linkedRecordIds["Current Committee"] || [])[0];
    if (sponsorAirtable) {
      sponsorLinks += 1;
      const legislatorId = legByAirtable.get(sponsorAirtable);
      if (!legislatorId) throw new Error(`bill ${record.fields["BDR Number"]} missing sponsor ${sponsorAirtable}`);
      await replaceSponsor(client, saved.id, legislatorId);
    } else {
      await client.query("delete from sponsorships where bill_id = $1 and role = 'sponsor' and source = 'import'", [saved.id]);
    }
    if (committeeAirtable) {
      const committeeId = commByAirtable.get(committeeAirtable);
      if (!committeeId) throw new Error(`bill ${record.fields["BDR Number"]} missing committee ${committeeAirtable}`);
      await replaceCurrentCommittee(client, saved.id, committeeId);
    } else {
      await client.query("update bill_committees set is_current = false where bill_id = $1 and source = 'import'", [saved.id]);
    }
    await replaceTags(client, saved.id, tagsOf(record.fields["Issue Tags"]));
  }
  if (sponsorLinks !== README.sponsorships) throw new Error(`sponsor links ${sponsorLinks}`);

  for (const item of pending) {
    const bdr = item.bdr;
    if (!bdr || !STATUSES.has(item.status)) throw new Error(`bad pending row ${JSON.stringify(item)}`);
    const kind = classifyRequester(item.requester);
    const existing = await client.query("select id, airtable_id from bills where bdr_number = $1", [bdr]);
    if (existing.rows[0]?.airtable_id) continue;
    const dateRequested = parsePendingDate(item.date_requested);
    if (!existing.rows[0]) {
      const inserted = await client.query(
        `insert into bills (
           bdr_number, bdr_raw, title, requester, house, requester_type, status, date_requested, text_posted
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,false)
         returning id`,
        [bdr, item.bdr_raw || null, item.title || null, item.requester || null, kind.house, kind.requesterType, item.status, dateRequested],
      );
      const id = inserted.rows[0].id;
      await client.query(
        `insert into fiscal_notes (bill_id, value, detail, is_current, source) values ($1,'Unknown',null,true,'import')`,
        [id],
      );
      await client.query("insert into bill_stances (bill_id) values ($1) on conflict do nothing", [id]);
      await client.query(
        `insert into status_history (bill_id, status, changed_at, source) values ($1,$2,$3,'import')
         on conflict do nothing`,
        [id, item.status, noon(dateRequested)],
      );
      await logImport(client, "bill", id, bdr, `Imported pending BDR ${bdr}`);
      stats.pendingInserted += 1;
      stats.billsInserted += 1;
      await linkPendingSponsor(client, id, kind, legsByHouseLast);
    } else {
      const id = existing.rows[0].id;
      const updated = await client.query(
        `update bills set
           bdr_raw = $2, title = $3, requester = $4, house = $5, requester_type = $6,
           status = $7, date_requested = $8, updated_at = now()
         where id = $1
           and (
             bdr_raw is distinct from $2 or title is distinct from $3 or requester is distinct from $4
             or house is distinct from $5 or requester_type is distinct from $6
             or status is distinct from $7 or date_requested is distinct from $8
           )
         returning id`,
        [id, item.bdr_raw || null, item.title || null, item.requester || null, kind.house, kind.requesterType, item.status, dateRequested],
      );
      if (updated.rows[0]) stats.pendingUpdated += 1;
      await linkPendingSponsor(client, id, kind, legsByHouseLast);
    }
  }

  for (const record of signals) {
    const fields = record.fields;
    const urlValue = fields.URL;
    if (!urlValue) throw new Error(`signal ${record.id} has no URL`);
    const billAirtable = (record.linkedRecordIds.Bill || [])[0] || null;
    const billId = billAirtable ? billByAirtable.get(billAirtable) : null;
    if (billAirtable && !billId) throw new Error(`signal ${urlValue} dangling bill ${billAirtable}`);
    const existing = await client.query("select id from signals where url = $1 or airtable_id = $2", [urlValue, record.id]);
    if (!existing.rows[0]) {
      const inserted = await client.query(
        `insert into signals (airtable_id, url, title, source, signal_date, matched, scan_notes, bill_id)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
        [
          record.id, urlValue, fields.Signal ?? null, opt(fields.Source), fields.Date ?? null,
          checked(fields.Matched), fields.Notes ?? null, billId,
        ],
      );
      await logImport(client, "signal", inserted.rows[0].id, fields.Signal || urlValue, `Imported signal ${fields.Signal || urlValue}`);
    } else {
      await client.query(
        `update signals set
           airtable_id = $2, url = $3, title = $4, source = $5, signal_date = $6,
           matched = $7, scan_notes = $8, bill_id = $9, updated_at = now()
         where id = $1`,
        [
          existing.rows[0].id, record.id, urlValue, fields.Signal ?? null, opt(fields.Source),
          fields.Date ?? null, checked(fields.Matched), fields.Notes ?? null, billId,
        ],
      );
    }
  }

  for (const record of deadlines) {
    const fields = record.fields;
    const existing = await client.query("select id from deadlines where airtable_id = $1 or name = $2", [record.id, fields.Deadline]);
    if (!existing.rows[0]) {
      const inserted = await client.query(
        `insert into deadlines (airtable_id, name, deadline_date, description) values ($1,$2,$3,$4) returning id`,
        [record.id, fields.Deadline, fields.Date, fields.Description ?? null],
      );
      await logImport(client, "deadline", inserted.rows[0].id, fields.Deadline, `Imported deadline ${fields.Deadline}`);
    } else {
      await client.query(
        `update deadlines set airtable_id = $2, name = $3, deadline_date = $4, description = $5 where id = $1`,
        [existing.rows[0].id, record.id, fields.Deadline, fields.Date, fields.Description ?? null],
      );
    }
  }

  await assertCounts(client, {
    expectedMemberships,
    sponsorLinks,
  });
  await client.query("commit");
  console.log(JSON.stringify({ ok: true, ...stats }, null, 2));
} catch (error) {
  await client.query("rollback");
  console.error(error);
  process.exitCode = 1;
} finally {
  await client.end();
}

async function upsertAirtableBill(db, record) {
  const fields = record.fields;
  const bdr = fields["BDR Number"];
  const status = opt(fields.Status);
  if (!bdr || !STATUSES.has(status)) throw new Error(`bad bill ${record.id}`);
  const next = {
    airtable_id: record.id,
    bdr_number: bdr,
    bdr_raw: null,
    bill_number: fields["Bill Number"] || null,
    title: fields["Title or Summary"] || null,
    requester: fields.Requester || null,
    house: opt(fields.House),
    requester_type: opt(fields["Requester Type"]),
    status,
    text_posted: checked(fields["Text Posted"]),
    plain_english_summary: fields["Plain English Summary"] || null,
    pro_business_lens: fields["Pro Business Lens"] || null,
    nelis_link: fields["NELIS Link"] || null,
    date_requested: fields["Date Requested"] || null,
    last_checked: fields["Last Checked"] || null,
    governor_agenda: checked(fields["Governor Agenda"]),
  };
  const fiscalValue = opt(fields["Fiscal Note"]) || "Unknown";
  const fiscalDetail = fields["Fiscal Note Detail"] || null;
  const existing = await db.query(
    `select id, airtable_id, bdr_number, bill_number, title, requester, house, requester_type,
            status, text_posted, plain_english_summary, pro_business_lens, nelis_link,
            to_char(date_requested, 'YYYY-MM-DD') as date_requested,
            to_char(last_checked, 'YYYY-MM-DD') as last_checked,
            governor_agenda
     from bills where bdr_number = $1 or airtable_id = $2`,
    [bdr, record.id],
  );
  let id;
  if (!existing.rows[0]) {
    const inserted = await db.query(
      `insert into bills (
         airtable_id, bdr_number, bdr_raw, bill_number, title, requester, house, requester_type,
         status, text_posted, plain_english_summary, pro_business_lens, nelis_link,
         date_requested, last_checked, governor_agenda
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       returning id`,
      [
        next.airtable_id, next.bdr_number, next.bdr_raw, next.bill_number, next.title, next.requester,
        next.house, next.requester_type, next.status, next.text_posted, next.plain_english_summary,
        next.pro_business_lens, next.nelis_link, next.date_requested, next.last_checked, next.governor_agenda,
      ],
    );
    id = inserted.rows[0].id;
    stats.billsInserted += 1;
    await db.query("insert into bill_stances (bill_id, position, priority, notes) values ($1,$2,$3,$4)", [
      id, opt(fields.Position), opt(fields.Priority), fields.Notes || null,
    ]);
    await logImport(db, "bill", id, next.bill_number || bdr, `Imported ${next.bill_number || bdr}`);
    await db.query(
      `insert into status_history (bill_id, status, changed_at, source) values ($1,$2,$3,'import')
       on conflict do nothing`,
      [id, status, noon(next.date_requested)],
    );
  } else {
    id = existing.rows[0].id;
    const previous = existing.rows[0];
    const changed = [];
    for (const key of Object.keys(next)) {
      const before = previous[key];
      const after = next[key];
      const left = before instanceof Date ? before.toISOString().slice(0, 10) : before;
      const right = after;
      if ((left ?? null) !== (right ?? null) && String(left ?? "") !== String(right ?? "")) {
        if (typeof left === "boolean" || typeof right === "boolean") {
          if (Boolean(left) === Boolean(right)) continue;
        }
        changed.push(key);
      }
    }
    if (changed.length) {
      await db.query(
        `update bills set
           airtable_id = $2, bdr_raw = $3, bill_number = $4, title = $5, requester = $6, house = $7,
           requester_type = $8, status = $9, text_posted = $10, plain_english_summary = $11,
           pro_business_lens = $12, nelis_link = $13, date_requested = $14, last_checked = $15,
           governor_agenda = $16, updated_at = now()
         where id = $1`,
        [
          id, next.airtable_id, next.bdr_raw, next.bill_number, next.title, next.requester, next.house,
          next.requester_type, next.status, next.text_posted, next.plain_english_summary,
          next.pro_business_lens, next.nelis_link, next.date_requested, next.last_checked, next.governor_agenda,
        ],
      );
      for (const key of changed) {
        await logField(db, "bill", id, next.bill_number || bdr, key, previous[key], next[key]);
      }
      stats.billsUpdated += 1;
      if (changed.includes("status")) {
        await db.query(
          `insert into status_history (bill_id, status, changed_at, source) values ($1,$2,$3,'import')
           on conflict do nothing`,
          [id, status, noon(next.last_checked)],
        );
      }
    } else {
      stats.billsUnchanged += 1;
    }
    await db.query(
      `insert into bill_stances (bill_id, position, priority, notes) values ($1,$2,$3,$4)
       on conflict (bill_id) do update set
         position = excluded.position,
         priority = excluded.priority,
         notes = excluded.notes,
         updated_at = now()
       where bill_stances.human_edited = false
         and (
           bill_stances.position is distinct from excluded.position
           or bill_stances.priority is distinct from excluded.priority
           or bill_stances.notes is distinct from excluded.notes
         )`,
      [id, opt(fields.Position), opt(fields.Priority), fields.Notes || null],
    );
  }
  await writeFiscal(db, id, fiscalValue, fiscalDetail);
  return { id };
}

async function writeFiscal(db, billId, value, detail) {
  const current = await db.query(
    "select id, value, detail from fiscal_notes where bill_id = $1 and is_current",
    [billId],
  );
  if (!current.rows[0]) {
    await db.query(
      `insert into fiscal_notes (bill_id, value, detail, is_current, source) values ($1,$2,$3,true,'import')`,
      [billId, value, detail],
    );
    return;
  }
  if (current.rows[0].value === value && (current.rows[0].detail || null) === (detail || null)) return;
  await db.query("update fiscal_notes set is_current = false where id = $1", [current.rows[0].id]);
  await db.query(
    `insert into fiscal_notes (bill_id, value, detail, is_current, source) values ($1,$2,$3,true,'import')`,
    [billId, value, detail],
  );
}

async function linkPendingSponsor(db, billId, kind, legsByHouseLast) {
  if (!kind.sponsor || !kind.who) return;
  const key = `${kind.house}|${norm(kind.who).split(" ").pop()}`;
  const matches = legsByHouseLast.get(key) || [];
  const unique = matches.filter((row) => norm(row.name).endsWith(norm(kind.who)));
  const picked = unique.length === 1 ? unique : matches.length === 1 ? matches : [];
  if (picked.length === 1) {
    await replaceSponsor(db, billId, picked[0].id);
    stats.sponsorsLinked += 1;
  } else {
    stats.sponsorsUnmatched += 1;
  }
}

async function replaceSponsor(db, billId, legislatorId) {
  await db.query("delete from sponsorships where bill_id = $1 and role = 'sponsor' and source = 'import' and legislator_id <> $2", [billId, legislatorId]);
  await db.query(
    `insert into sponsorships (bill_id, legislator_id, role, source) values ($1,$2,'sponsor','import')
     on conflict (bill_id, legislator_id, role) do nothing`,
    [billId, legislatorId],
  );
}

async function replaceCurrentCommittee(db, billId, committeeId) {
  await db.query(
    "update bill_committees set is_current = false where bill_id = $1 and committee_id <> $2",
    [billId, committeeId],
  );
  await db.query(
    `insert into bill_committees (bill_id, committee_id, is_current, source) values ($1,$2,true,'import')
     on conflict (bill_id, committee_id) do update set is_current = true, source = 'import'`,
    [billId, committeeId],
  );
}

async function replaceTags(db, billId, names) {
  await db.query(
    `delete from bill_issue_tags
     where bill_id = $1
       and tag_id not in (select id from issue_tags where name = any($2::text[]))`,
    [billId, names],
  );
  if (names.length === 0) return;
  await db.query(
    `insert into bill_issue_tags (bill_id, tag_id)
     select $1, id from issue_tags where name = any($2::text[])
     on conflict do nothing`,
    [billId, names],
  );
}

async function logImport(db, entityType, entityId, label, summary) {
  await db.query(
    `insert into change_log (source, entity_type, entity_id, entity_label, action, summary)
     values ('import', $1, $2, $3, 'import', $4)
     on conflict (entity_type, entity_id) where source = 'import' and action = 'import' do nothing`,
    [entityType, entityId, label, summary],
  );
}

async function logField(db, entityType, entityId, label, field, oldValue, newValue) {
  await db.query(
    `insert into change_log (source, entity_type, entity_id, entity_label, action, field, old_value, new_value, summary)
     values ('import', $1, $2, $3, 'update', $4, to_jsonb($5::text), to_jsonb($6::text), $7)`,
    [entityType, entityId, label, field, oldValue == null ? null : String(oldValue), newValue == null ? null : String(newValue), `${label}: ${field} changed`],
  );
}

async function assertCounts(db, extra) {
  const counts = Object.fromEntries(
    (await db.query(`
      select 'bills' as t, count(*)::int as n from bills
      union all select 'airtable_bills', count(*)::int from bills where airtable_id is not null
      union all select 'pending_bills', count(*)::int from bills where airtable_id is null
      union all select 'legislators', count(*)::int from legislators
      union all select 'committees', count(*)::int from committees
      union all select 'memberships', count(*)::int from committee_memberships
      union all select 'sponsorships', count(*)::int from sponsorships where role = 'sponsor'
      union all select 'signals', count(*)::int from signals
      union all select 'deadlines', count(*)::int from deadlines
      union all select 'hearings', count(*)::int from hearings
      union all select 'stakeholders', count(*)::int from stakeholders
      union all select 'tasks', count(*)::int from tasks
      union all select 'status_bdr', count(*)::int from bills where status = 'BDR'
      union all select 'status_prefiled', count(*)::int from bills where status = 'Prefiled'
      union all select 'status_withdrawn', count(*)::int from bills where status = 'Withdrawn'
      union all select 'numbered', count(*)::int from bills where bill_number is not null
      union all select 'notes', count(*)::int from bill_stances where notes is not null and notes <> ''
      union all select 'fiscal_yes', count(*)::int from fiscal_notes where is_current and value = 'Yes'
      union all select 'fiscal_no', count(*)::int from fiscal_notes where is_current and value = 'No'
      union all select 'fiscal_unknown', count(*)::int from fiscal_notes where is_current and value = 'Unknown'
      union all select 'governor_agenda', count(*)::int from bills where governor_agenda
      union all select 'priority_set', count(*)::int from bill_stances where priority is not null
      union all select 'position_set', count(*)::int from bill_stances where position is not null
    `)).rows.map((row) => [row.t, row.n]),
  );

  const expect = {
    bills: README.bills,
    airtable_bills: README.airtableBills,
    pending_bills: README.pendingBdrs,
    legislators: README.legislators,
    committees: README.committees,
    memberships: extra.expectedMemberships,
    sponsorships: extra.sponsorLinks + stats.sponsorsLinked,
    signals: README.signals,
    deadlines: README.deadlines,
    hearings: README.hearings,
    stakeholders: README.stakeholders,
    tasks: README.tasks,
    status_bdr: README.statusBdr + README.pendingBdrs,
    status_prefiled: README.statusPrefiled,
    status_withdrawn: README.statusWithdrawn,
    numbered: README.numbered,
    notes: README.notes,
    fiscal_yes: README.fiscalYes,
    fiscal_no: README.fiscalNo,
    fiscal_unknown: README.fiscalUnknown + README.pendingBdrs,
    governor_agenda: 0,
    priority_set: 0,
    position_set: 0,
  };

  const mismatches = [];
  for (const [key, value] of Object.entries(expect)) {
    if (counts[key] !== value) mismatches.push(`${key}: got ${counts[key]}, expected ${value}`);
  }
  console.log("counts", counts);
  if (mismatches.length) {
    throw new Error(`count check failed\n${mismatches.join("\n")}`);
  }
}
