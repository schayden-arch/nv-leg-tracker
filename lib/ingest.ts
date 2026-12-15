import { timingSafeEqual } from "node:crypto";
import type pg from "pg";
import { withTx } from "@/lib/db";
import { humanFieldsIn } from "@/lib/human";
import { matchLegislator } from "@/lib/names";
import { recordAlert } from "@/lib/alerts";
import { billHref } from "@/lib/format";
import { dedupeKey } from "@/lib/news/dedupe";
import { isLegislativeCoverage, isNevadaPoliticsFeed } from "@/lib/news/relevance";
import { CONFIG, hostOf, noAiDomain, weightForDomain } from "@/lib/news/sources";
const STATUSES = new Set([
  "BDR", "Prefiled", "Introduced", "In Committee", "Passed Committee",
  "Passed House of Origin", "In Second House", "Passed Both", "Enrolled",
  "Signed", "Vetoed", "Died", "Withdrawn",
]);
const HOUSES = new Set(["Assembly", "Senate", "Other"]);
const REQUESTER_TYPES = new Set(["Legislator", "Committee", "Governor", "Agency", "Local Government", "Other"]);
const FISCAL = new Set(["Yes", "No", "Unknown"]);
const SOURCES = new Set(["X", "News", "Press Release", "Other"]);
const HEARING_TYPES = new Set(["Hearing", "Work Session", "Floor Vote"]);
const AUTHOR_TYPES = new Set(["reporter", "legislator", "org", "other"]);
const SENTIMENTS = new Set(["positive", "negative", "neutral"]);
const NEWS_SENTIMENTS = new Set(["support", "oppose", "neutral", "mixed"]);
const NEWS_TYPES = new Set(["news", "press_release", "op_ed", "social"]);
const MEMBER_VOTES = new Set(["yea", "nay", "excused", "absent", "not_voting"]);
const TAGS = new Set([
  "Taxes", "Business Regulation", "Insurance and Liability", "Labor", "Elections and Voting",
  "Energy and Data Centers", "Guns", "Education", "Health Care", "Immigration", "Other",
]);

type Row = Record<string, unknown>;

export function authorized(request: Request): boolean {
  const expected = process.env.INGEST_TOKEN ?? "";
  if (!expected) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const left = Buffer.from(token);
  const right = Buffer.from(expected);
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function record(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("expected an object");
  }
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
  if (found.length) {
    throw new Error(`human-only fields cannot be ingested: ${found.join(", ")}`);
  }
}

function text(row: Row, key: string): string | null {
  const value = row[key];
  if (value == null) return null;
  if (typeof value !== "string") throw new Error(`${key} must be a string`);
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function bool(row: Row, key: string): boolean {
  if (typeof row[key] !== "boolean") throw new Error(`${key} must be a boolean`);
  return row[key] as boolean;
}

function oneOf(row: Row, key: string, allowed: Set<string>): string {
  const value = text(row, key);
  if (!value || !allowed.has(value)) throw new Error(`${key} is not an allowed value`);
  return value;
}

function day(row: Row, key: string): string | null {
  const value = text(row, key);
  if (value == null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${key} must be YYYY-MM-DD`);
  return value;
}

function when(row: Row, key: string): string {
  const value = text(row, key);
  if (!value || Number.isNaN(Date.parse(value))) throw new Error(`${key} must be an ISO timestamp`);
  return new Date(value).toISOString();
}

function integer(value: unknown, key: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(`${key} must be a non-negative integer`);
  }
  return value;
}

async function logChange(
  client: pg.PoolClient,
  entityType: string,
  entityId: string,
  label: string,
  action: string,
  field: string | null,
  oldValue: unknown,
  newValue: unknown,
) {
  await client.query(
    `insert into change_log (source, entity_type, entity_id, entity_label, action, field, old_value, new_value, summary)
     values ('ingest', $1, $2, $3, $4, $5, to_jsonb($6::text), to_jsonb($7::text), $8)`,
    [
      entityType,
      entityId,
      label,
      action,
      field,
      oldValue == null ? null : String(oldValue),
      newValue == null ? null : String(newValue),
      field ? `${label}: ${field} changed` : `${action} ${label}`,
    ],
  );
}

async function findBill(client: pg.PoolClient, bdr: string | null, billNumber: string | null) {
  const byBdr = bdr
    ? (await client.query("select * from bills where bdr_number = $1", [bdr])).rows[0]
    : null;
  const byBill = billNumber
    ? (await client.query("select * from bills where bill_number = $1", [billNumber])).rows[0]
    : null;
  if (byBdr && byBill && byBdr.id !== byBill.id) {
    throw new Error(`conflict: BDR ${bdr} and bill ${billNumber} are different rows`);
  }
  return byBdr || byBill || null;
}

function billPatch(row: Row): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (has(row, "bdrRaw")) patch.bdr_raw = text(row, "bdrRaw");
  if (has(row, "billNumber")) patch.bill_number = text(row, "billNumber");
  if (has(row, "title")) patch.title = text(row, "title");
  if (has(row, "requester")) patch.requester = text(row, "requester");
  if (has(row, "house")) patch.house = row.house == null ? null : oneOf(row, "house", HOUSES);
  if (has(row, "requesterType")) {
    patch.requester_type = row.requesterType == null ? null : oneOf(row, "requesterType", REQUESTER_TYPES);
  }
  if (has(row, "status")) patch.status = oneOf(row, "status", STATUSES);
  if (has(row, "textPosted")) patch.text_posted = bool(row, "textPosted");
  if (has(row, "plainEnglishSummary")) patch.plain_english_summary = text(row, "plainEnglishSummary");
  if (has(row, "proBusinessLens")) patch.pro_business_lens = text(row, "proBusinessLens");
  if (has(row, "nelisLink")) patch.nelis_link = text(row, "nelisLink");
  if (has(row, "dateRequested")) patch.date_requested = day(row, "dateRequested");
  if (has(row, "lastChecked")) patch.last_checked = day(row, "lastChecked");
  if (has(row, "governorAgenda")) patch.governor_agenda = bool(row, "governorAgenda");
  return patch;
}

async function applyPatch(
  client: pg.PoolClient,
  id: string,
  label: string,
  current: Row,
  patch: Record<string, unknown>,
) {
  const changed: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    const before = current[key] ?? null;
    const after = value ?? null;
    if (before instanceof Date) {
      if (before.toISOString().slice(0, 10) === after) continue;
    } else if (before === after || String(before ?? "") === String(after ?? "")) {
      continue;
    }
    changed.push(key);
    await logChange(client, "bill", id, label, "update", key, before, after);
  }
  if (!changed.length) return changed;
  const sets = changed.map((key, index) => `${key} = $${index + 2}`);
  await client.query(
    `update bills set ${sets.join(", ")}, updated_at = now() where id = $1`,
    [id, ...changed.map((key) => patch[key])],
  );
    if (changed.includes("status")) {
    await client.query(
      `insert into status_history (bill_id, status, changed_at, source) values ($1, $2, now(), 'ingest')`,
      [id, patch.status],
    );
    await recordAlert(client, {
      kind: "status",
      billId: id,
      title: "Status changed",
      body: `${label} is now ${patch.status}`,
      href: billHref({ bill_number: (patch.bill_number as string) || (current.bill_number as string) || null, bdr_number: (current.bdr_number as string) || label }),
    });
  }
  return changed;
}

async function resolveLegislator(client: pg.PoolClient, row: Row): Promise<string | null> {
  if (has(row, "sponsorLegislatorId") && row.sponsorLegislatorId) {
    const id = text(row, "sponsorLegislatorId");
    const found = await client.query("select id from legislators where id = $1::uuid", [id]);
    if (!found.rows[0]) throw new Error("sponsorLegislatorId was not found");
    return found.rows[0].id as string;
  }
  if (!has(row, "sponsorName")) return null;
  const name = text(row, "sponsorName");
  if (!name) return null;
  const found = await client.query("select id from legislators where lower(name) = lower($1)", [name]);
  if (found.rows.length !== 1) throw new Error(`sponsorName matched ${found.rows.length} legislators`);
  return found.rows[0].id as string;
}

async function setSponsor(client: pg.PoolClient, billId: string, legislatorId: string) {
  await client.query("delete from sponsorships where bill_id = $1 and role = 'sponsor'", [billId]);
  await client.query(
    `insert into sponsorships (bill_id, legislator_id, role, source) values ($1, $2, 'sponsor', 'ingest')`,
    [billId, legislatorId],
  );
}

async function setCommittee(client: pg.PoolClient, billId: string, name: string | null) {
  if (!name) {
    await client.query("update bill_committees set is_current = false where bill_id = $1", [billId]);
    return;
  }
  let committee = await client.query("select id from committees where name = $1", [name]);
  if (!committee.rows[0]) {
    const house = name.startsWith("Senate") ? "Senate" : name.startsWith("Assembly") ? "Assembly" : name.startsWith("Joint") ? "Joint" : null;
    committee = await client.query(
      "insert into committees (name, house) values ($1, $2) returning id",
      [name, house],
    );
  }
  const committeeId = committee.rows[0].id as string;
  await client.query("update bill_committees set is_current = false where bill_id = $1 and committee_id <> $2", [billId, committeeId]);
  await client.query(
    `insert into bill_committees (bill_id, committee_id, is_current, source)
     values ($1, $2, true, 'ingest')
     on conflict (bill_id, committee_id) do update set is_current = true, source = 'ingest'`,
    [billId, committeeId],
  );
}

async function setTags(client: pg.PoolClient, billId: string, names: unknown) {
  if (!Array.isArray(names) || names.some((name) => typeof name !== "string" || !TAGS.has(name))) {
    throw new Error("issueTags must be an array of known tags");
  }
  await client.query("delete from bill_issue_tags where bill_id = $1", [billId]);
  if (!names.length) return;
  await client.query(
    `insert into bill_issue_tags (bill_id, tag_id)
     select $1, id from issue_tags where name = any($2::text[])`,
    [billId, names],
  );
}

async function setFiscal(client: pg.PoolClient, billId: string, row: Row) {
  const current = await client.query("select value, detail from fiscal_notes where bill_id = $1 and is_current", [billId]);
  const value = has(row, "fiscalNote") ? oneOf(row, "fiscalNote", FISCAL) : (current.rows[0]?.value as string | undefined) ?? "Unknown";
  const detail = has(row, "fiscalNoteDetail") ? text(row, "fiscalNoteDetail") : (current.rows[0]?.detail as string | null | undefined) ?? null;
  if (current.rows[0] && current.rows[0].value === value && (current.rows[0].detail ?? null) === detail) return false;
  await client.query("update fiscal_notes set is_current = false where bill_id = $1 and is_current", [billId]);
  await client.query(
    `insert into fiscal_notes (bill_id, value, detail, is_current, source) values ($1, $2, $3, true, 'ingest')`,
    [billId, value, detail],
  );
  return true;
}

async function ingestOneBill(row: Row) {
  rejectHuman(row);
  const bdr = has(row, "bdrNumber") ? text(row, "bdrNumber") : null;
  const billNumber = has(row, "billNumber") ? text(row, "billNumber") : null;
  if (!bdr && !billNumber) throw new Error("bdrNumber or billNumber is required");
  return withTx(async (client) => {
    const existing = await findBill(client, bdr, billNumber);
    const patch = billPatch(row);
    if (!existing) {
      if (!bdr) throw new Error("bdrNumber is required to create a bill");
      const status = (patch.status as string) || "BDR";
      const inserted = await client.query(
        `insert into bills (bdr_number, bdr_raw, bill_number, title, requester, house, requester_type, status,
           text_posted, plain_english_summary, pro_business_lens, nelis_link, date_requested, last_checked, governor_agenda)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         returning id`,
        [
          bdr,
          patch.bdr_raw ?? null,
          patch.bill_number ?? null,
          patch.title ?? null,
          patch.requester ?? null,
          patch.house ?? null,
          patch.requester_type ?? null,
          status,
          patch.text_posted ?? false,
          patch.plain_english_summary ?? null,
          patch.pro_business_lens ?? null,
          patch.nelis_link ?? null,
          patch.date_requested ?? null,
          patch.last_checked ?? null,
          patch.governor_agenda ?? false,
        ],
      );
      const id = inserted.rows[0].id as string;
      await client.query("insert into bill_stances (bill_id) values ($1) on conflict do nothing", [id]);
      await client.query(
        `insert into status_history (bill_id, status, changed_at, source) values ($1, $2, now(), 'ingest')`,
        [id, status],
      );
      if (has(row, "fiscalNote") || has(row, "fiscalNoteDetail")) await setFiscal(client, id, row);
      else {
        await client.query(
          `insert into fiscal_notes (bill_id, value, is_current, source) values ($1, 'Unknown', true, 'ingest')`,
          [id],
        );
      }
      if (has(row, "issueTags")) await setTags(client, id, row.issueTags);
      const sponsor = await resolveLegislator(client, row);
      if (sponsor) await setSponsor(client, id, sponsor);
      if (has(row, "committeeName")) await setCommittee(client, id, text(row, "committeeName"));
      const label = (patch.bill_number as string) || bdr;
      await logChange(client, "bill", id, label, "create", null, null, label);
      return { ok: true, id, action: "created", changed: Object.keys(patch), warnings: [] as string[] };
    }
    const id = existing.id as string;
    const label = (existing.bill_number as string) || (existing.bdr_number as string);
    if (bdr && existing.bdr_number !== bdr) {
      patch.bdr_number = bdr;
    }
    const changed = await applyPatch(client, id, (patch.bill_number as string) || label, existing, patch);
    const warnings: string[] = [];
    if (has(row, "fiscalNote") || has(row, "fiscalNoteDetail")) {
      if (await setFiscal(client, id, row)) {
        changed.push("fiscalNote");
        await recordAlert(client, {
          kind: "fiscal",
          billId: id,
          title: "Fiscal note changed",
          body: `${label} has a new fiscal note`,
          href: billHref({ bill_number: (existing.bill_number as string) || null, bdr_number: existing.bdr_number as string }),
        });
      }
    }
    if (has(row, "issueTags")) {
      await setTags(client, id, row.issueTags);
      changed.push("issueTags");
    }
    if (has(row, "sponsorName") || has(row, "sponsorLegislatorId")) {
      const sponsor = await resolveLegislator(client, row);
      if (sponsor) {
        await setSponsor(client, id, sponsor);
        changed.push("sponsor");
      } else warnings.push("sponsor was not changed");
    }
    if (has(row, "committeeName")) {
      await setCommittee(client, id, text(row, "committeeName"));
      changed.push("committee");
    }
    return { ok: true, id, action: changed.length ? "updated" : "unchanged", changed, warnings };
  });
}

async function linkBill(client: pg.PoolClient, row: Row) {
  const bdr = has(row, "bdrNumber") ? text(row, "bdrNumber") : null;
  const billNumber = has(row, "billNumber") ? text(row, "billNumber") : null;
  if (!has(row, "bdrNumber") && !has(row, "billNumber")) return undefined;
  if (!bdr && !billNumber) return null;
  const bill = await findBill(client, bdr, billNumber);
  if (!bill) throw new Error(`bill not found for ${bdr || billNumber}`);
  return bill.id as string;
}

async function ingestOneSignal(row: Row) {
  rejectHuman(row);
  const url = text(row, "url");
  if (!url) throw new Error("url is required");
  return withTx(async (client) => {
    const existing = (await client.query("select * from signals where url = $1", [url])).rows[0];
    const billId = await linkBill(client, row);
    if (!existing) {
      const inserted = await client.query(
        `insert into signals (url, title, source, signal_date, matched, scan_notes, bill_id)
         values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [
          url,
          has(row, "signal") ? text(row, "signal") : null,
          has(row, "source") ? oneOf(row, "source", SOURCES) : null,
          has(row, "date") ? day(row, "date") : null,
          has(row, "matched") ? bool(row, "matched") : false,
          has(row, "scanNotes") ? text(row, "scanNotes") : null,
          billId ?? null,
        ],
      );
      const id = inserted.rows[0].id as string;
      await logChange(client, "signal", id, url, "create", null, null, url);
      return { ok: true, id, action: "created", changed: ["url"] };
    }
    const patch: Record<string, unknown> = {};
    if (has(row, "signal")) patch.title = text(row, "signal");
    if (has(row, "source")) patch.source = row.source == null ? null : oneOf(row, "source", SOURCES);
    if (has(row, "date")) patch.signal_date = day(row, "date");
    if (has(row, "matched")) patch.matched = bool(row, "matched");
    if (has(row, "scanNotes")) patch.scan_notes = text(row, "scanNotes");
    if (billId !== undefined) patch.bill_id = billId;
    const changed = Object.keys(patch).filter((key) => String(existing[key] ?? "") !== String(patch[key] ?? ""));
    if (changed.length) {
      const sets = changed.map((key, index) => `${key} = $${index + 2}`);
      await client.query(`update signals set ${sets.join(", ")}, updated_at = now() where id = $1`, [
        existing.id,
        ...changed.map((key) => patch[key]),
      ]);
      for (const key of changed) await logChange(client, "signal", existing.id, url, "update", key, existing[key], patch[key]);
    }
    return { ok: true, id: existing.id, action: changed.length ? "updated" : "unchanged", changed };
  });
}

async function billsFromLists(client: pg.PoolClient, row: Row) {
  const ids = new Set<string>();
  const bdrs = has(row, "bdrNumbers") ? row.bdrNumbers : undefined;
  const numbers = has(row, "billNumbers") ? row.billNumbers : undefined;
  if (bdrs === undefined && numbers === undefined) return undefined;
  const list = [
    ...(Array.isArray(bdrs) ? bdrs.map((value) => ({ bdrNumber: value })) : []),
    ...(Array.isArray(numbers) ? numbers.map((value) => ({ billNumber: value })) : []),
  ];
  for (const item of list) {
    const found = await findBill(
      client,
      "bdrNumber" in item ? String(item.bdrNumber) : null,
      "billNumber" in item ? String(item.billNumber) : null,
    );
    if (!found) throw new Error(`linked bill not found: ${JSON.stringify(item)}`);
    ids.add(found.id as string);
  }
  return [...ids];
}

async function ingestOnePost(row: Row) {
  rejectHuman(row);
  const url = text(row, "url");
  if (!url) throw new Error("url is required");
  if (has(row, "sentiment") && row.sentiment != null && !SENTIMENTS.has(String(row.sentiment))) {
    throw new Error("sentiment must be positive, negative, or neutral");
  }
  if (has(row, "sentimentScore") && row.sentimentScore != null) {
    const score = Number(row.sentimentScore);
    if (Number.isNaN(score) || score < -1 || score > 1) throw new Error("sentimentScore must be between -1 and 1");
  }
  return withTx(async (client) => {
    const existing = (await client.query("select * from social_posts where url = $1", [url])).rows[0];
    const engagement = (has(row, "engagement") ? record(row.engagement) : null);
    const patch: Record<string, unknown> = {};
    if (has(row, "authorHandle")) patch.author_handle = text(row, "authorHandle");
    if (has(row, "authorType")) patch.author_type = oneOf(row, "authorType", AUTHOR_TYPES);
    if (has(row, "text")) patch.body = text(row, "text");
    if (has(row, "postedAt")) patch.posted_at = row.postedAt == null ? null : when(row, "postedAt");
    if (has(row, "sentiment")) patch.sentiment = row.sentiment == null ? null : oneOf(row, "sentiment", SENTIMENTS);
    if (has(row, "sentimentScore")) patch.sentiment_score = row.sentimentScore == null ? null : Number(row.sentimentScore);
    if (has(row, "aiSummary")) patch.ai_summary = text(row, "aiSummary");
    if (engagement) {
      if (has(engagement, "likes")) patch.likes = integer(engagement.likes, "likes");
      if (has(engagement, "reposts")) patch.reposts = integer(engagement.reposts, "reposts");
      if (has(engagement, "replies")) patch.replies = integer(engagement.replies, "replies");
      if (has(engagement, "quotes")) patch.quotes = integer(engagement.quotes, "quotes");
    }
    let id: string;
    let action: string;
    const changed: string[] = [];
    if (!existing) {
      if (!patch.author_type) throw new Error("authorType is required to create a post");
      const inserted = await client.query(
        `insert into social_posts (
           url, author_handle, author_type, body, posted_at, likes, reposts, replies, quotes, sentiment, sentiment_score, ai_summary
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
        [
          url,
          patch.author_handle ?? null,
          patch.author_type,
          patch.body ?? null,
          patch.posted_at ?? null,
          patch.likes ?? 0,
          patch.reposts ?? 0,
          patch.replies ?? 0,
          patch.quotes ?? 0,
          patch.sentiment ?? null,
          patch.sentiment_score ?? null,
          patch.ai_summary ?? null,
        ],
      );
      id = inserted.rows[0].id as string;
      action = "created";
      changed.push("url");
      await logChange(client, "social_post", id, url, "create", null, null, url);
    } else {
      id = existing.id as string;
      const keys = Object.keys(patch).filter((key) => String(existing[key] ?? "") !== String(patch[key] ?? ""));
      if (keys.length) {
        const sets = keys.map((key, index) => `${key} = $${index + 2}`);
        await client.query(`update social_posts set ${sets.join(", ")}, updated_at = now() where id = $1`, [
          id,
          ...keys.map((key) => patch[key]),
        ]);
        for (const key of keys) await logChange(client, "social_post", id, url, "update", key, existing[key], patch[key]);
      }
      changed.push(...keys);
      action = keys.length ? "updated" : "unchanged";
    }
    const links = await billsFromLists(client, row);
    if (links) {
      await client.query("delete from social_post_bills where post_id = $1", [id]);
      for (const billId of links) {
        await client.query("insert into social_post_bills (post_id, bill_id) values ($1, $2)", [id, billId]);
      }
      changed.push("bills");
      if (action === "unchanged") action = "updated";
    }
    return { ok: true, id, action, changed };
  });
}

async function ensureCommittee(client: pg.PoolClient, name: string) {
  const existing = await client.query("select id from committees where name = $1", [name]);
  if (existing.rows[0]) return existing.rows[0].id as string;
  const house = name.startsWith("Senate") ? "Senate" : name.startsWith("Assembly") ? "Assembly" : name.startsWith("Joint") ? "Joint" : null;
  const inserted = await client.query("insert into committees (name, house) values ($1, $2) returning id", [name, house]);
  return inserted.rows[0].id as string;
}

async function findLegislatorByName(client: pg.PoolClient, name: string): Promise<string | null> {
  const people = await client.query<{ id: string; name: string; aliases: string[] | null }>(
    `select l.id, l.name,
            coalesce(json_agg(a.alias) filter (where a.alias is not null), '[]'::json) as aliases
     from legislators l
     left join legislator_aliases a on a.legislator_id = l.id
     group by l.id, l.name`,
  );
  return matchLegislator(name, people.rows.map((person) => ({
    id: person.id,
    name: person.name,
    aliases: Array.isArray(person.aliases) ? person.aliases : [],
  })));
}

async function ingestOneHearing(row: Row) {
  rejectHuman(row);
  if (Array.isArray(row.agenda)) {
    for (const item of row.agenda) rejectHuman(record(item));
  }
  if (Array.isArray(row.votes)) {
    for (const item of row.votes) {
      const vote = record(item);
      rejectHuman(vote);
      if (Array.isArray(vote.members)) {
        for (const member of vote.members) rejectHuman(record(member));
      }
    }
  }
  const committeeName = text(row, "committee");
  if (!committeeName) throw new Error("committee is required");
  const startsAt = when(row, "startsAt");
  return withTx(async (client) => {
    const committeeId = await ensureCommittee(client, committeeName);
    const existing = (
      await client.query("select * from hearings where committee_id = $1 and starts_at = $2", [committeeId, startsAt])
    ).rows[0];
    const patch: Record<string, unknown> = {};
    if (has(row, "type")) patch.type = row.type == null ? null : oneOf(row, "type", HEARING_TYPES);
    if (has(row, "event")) patch.event = text(row, "event");
    if (has(row, "outcome")) patch.outcome = text(row, "outcome");
    if (has(row, "voteCount")) patch.vote_count = text(row, "voteCount");
    if (has(row, "scanNotes")) patch.scan_notes = text(row, "scanNotes");
    let id: string;
    let action: string;
    const changed: string[] = [];
    const label = `${committeeName} · ${new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(startsAt))}`;
    if (!existing) {
      const inserted = await client.query(
        `insert into hearings (committee_id, starts_at, type, event, outcome, vote_count, scan_notes)
         values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        [committeeId, startsAt, patch.type ?? null, patch.event ?? null, patch.outcome ?? null, patch.vote_count ?? null, patch.scan_notes ?? null],
      );
      id = inserted.rows[0].id as string;
      action = "created";
      await logChange(client, "hearing", id, label, "create", null, null, label);
    } else {
      id = existing.id as string;
      const keys = Object.keys(patch).filter((key) => String(existing[key] ?? "") !== String(patch[key] ?? ""));
      if (keys.length) {
        const sets = keys.map((key, index) => `${key} = $${index + 2}`);
        await client.query(`update hearings set ${sets.join(", ")}, updated_at = now() where id = $1`, [
          id,
          ...keys.map((key) => patch[key]),
        ]);
        for (const key of keys) await logChange(client, "hearing", id, label, "update", key, existing[key], patch[key]);
      }
      changed.push(...keys);
      action = keys.length ? "updated" : "unchanged";
    }
    if (has(row, "agenda")) {
      if (!Array.isArray(row.agenda)) throw new Error("agenda must be an array");
      await client.query("delete from agenda_items where hearing_id = $1", [id]);
      let order = 0;
      const agendaBills: Array<{ id: string; bill_number: string | null; bdr_number: string }> = [];
      for (const item of row.agenda) {
        const agenda = record(item);
        const bill = await findBill(
          client,
          has(agenda, "bdrNumber") ? text(agenda, "bdrNumber") : null,
          has(agenda, "billNumber") ? text(agenda, "billNumber") : null,
        );
        if (!bill) throw new Error("agenda item did not match a bill");
        order += 1;
        await client.query(
          `insert into agenda_items (hearing_id, bill_id, sort_order, note) values ($1,$2,$3,$4)`,
          [id, bill.id, has(agenda, "sortOrder") ? integer(agenda.sortOrder, "sortOrder") : order, text(agenda, "note")],
        );
        agendaBills.push(bill);
      }
      if (!existing) {
        for (const bill of agendaBills) {
          await recordAlert(client, {
            kind: "hearing",
            billId: bill.id,
            title: "Hearing scheduled",
            body: `${label} includes ${bill.bill_number || bill.bdr_number}`,
            href: `/hearings/${id}`,
          });
        }
      }
      changed.push("agenda");
      if (action === "unchanged") action = "updated";
    }
    const warnings: string[] = [];
    if (has(row, "votes")) {
      if (!Array.isArray(row.votes)) throw new Error("votes must be an array");
      for (const item of row.votes) {
        const vote = record(item);
        const bill = await findBill(
          client,
          has(vote, "bdrNumber") ? text(vote, "bdrNumber") : null,
          has(vote, "billNumber") ? text(vote, "billNumber") : null,
        );
        if (!bill) throw new Error("vote did not match a bill");
        const votePatch: Record<string, unknown> = {};
        if (has(vote, "takenAt")) votePatch.taken_at = when(vote, "takenAt");
        if (has(vote, "outcome")) votePatch.outcome = text(vote, "outcome");
        if (has(vote, "yea")) votePatch.yea = integer(vote.yea, "yea");
        if (has(vote, "nay")) votePatch.nay = integer(vote.nay, "nay");
        if (has(vote, "excused")) votePatch.excused = integer(vote.excused, "excused");
        if (has(vote, "absent")) votePatch.absent = integer(vote.absent, "absent");
        if (has(vote, "voteCount")) votePatch.vote_count = text(vote, "voteCount");
        if (has(vote, "scanNotes")) votePatch.scan_notes = text(vote, "scanNotes");
        const saved = await client.query(
          `insert into votes (bill_id, hearing_id, taken_at, outcome, yea, nay, excused, absent, vote_count, scan_notes)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           on conflict (hearing_id, bill_id) do update set
             taken_at = coalesce($3, votes.taken_at),
             outcome = coalesce($4, votes.outcome),
             yea = coalesce($5, votes.yea),
             nay = coalesce($6, votes.nay),
             excused = coalesce($7, votes.excused),
             absent = coalesce($8, votes.absent),
             vote_count = coalesce($9, votes.vote_count),
             scan_notes = coalesce($10, votes.scan_notes)
           returning id`,
          [
            bill.id,
            id,
            votePatch.taken_at ?? null,
            votePatch.outcome ?? null,
            votePatch.yea ?? null,
            votePatch.nay ?? null,
            votePatch.excused ?? null,
            votePatch.absent ?? null,
            votePatch.vote_count ?? null,
            votePatch.scan_notes ?? null,
          ],
        );
        const voteId = saved.rows[0].id as string;
        await recordAlert(client, {
          kind: "vote",
          billId: bill.id,
          title: "Vote recorded",
          body: `${bill.bill_number || bill.bdr_number}: ${votePatch.outcome || "vote recorded"}`,
          href: billHref(bill),
        });
        if (has(vote, "members")) {
          if (!Array.isArray(vote.members)) throw new Error("members must be an array");
          await client.query("delete from member_votes where vote_id = $1", [voteId]);
          for (const member of vote.members) {
            const person = record(member);
            const name = text(person, "legislator");
            if (!name) throw new Error("member legislator is required");
            const choice = text(person, "vote");
            if (!choice || !MEMBER_VOTES.has(choice)) throw new Error("member vote is not allowed");
            const legislatorId = await findLegislatorByName(client, name);
            if (!legislatorId) {
              warnings.push(`unknown member: ${name}`);
              continue;
            }
            await client.query(
              `insert into member_votes (vote_id, legislator_id, vote) values ($1,$2,$3)`,
              [voteId, legislatorId, choice],
            );
          }
        }
      }
      changed.push("votes");
      if (action === "unchanged") action = "updated";
    }
    return { ok: true, id, action, changed, warnings };
  });
}

async function ingestOneNews(row: Row) {
  rejectHuman(row);
  const url = text(row, "url");
  if (!url) throw new Error("url is required");
  if (has(row, "sentiment") && row.sentiment != null && !NEWS_SENTIMENTS.has(String(row.sentiment))) {
    throw new Error("sentiment must be support, oppose, neutral, or mixed");
  }
  const sourceType = has(row, "sourceType") && row.sourceType != null ? oneOf(row, "sourceType", NEWS_TYPES) : "news";
  const canonical = has(row, "canonicalUrl") ? text(row, "canonicalUrl") : null;
  const domain = hostOf(canonical || url);
  const blocked = noAiDomain(domain);
  return withTx(async (client) => {
    const byUrl = (await client.query("select * from news_items where url = $1", [url])).rows[0];
    const byCanon = canonical
      ? (await client.query("select * from news_items where canonical_url = $1", [canonical])).rows[0]
      : undefined;
    let existing = byCanon || byUrl;
    if (byCanon && byUrl && byCanon.id !== byUrl.id) {
      await client.query(
        `insert into news_item_bills (news_item_id, bill_id, match)
         select $1, bill_id, match from news_item_bills where news_item_id = $2
         on conflict (news_item_id, bill_id) do nothing`,
        [byCanon.id, byUrl.id],
      );
      await client.query("delete from news_items where id = $1", [byUrl.id]);
      existing = (await client.query("select * from news_items where id = $1", [byCanon.id])).rows[0];
    }
    const payloadLinks = (Array.isArray(row.billNumbers) ? row.billNumbers : []).length + (Array.isArray(row.bdrNumbers) ? row.bdrNumbers : []).length;
    const storedLinks = existing
      ? (await client.query("select 1 from news_item_bills where news_item_id = $1 limit 1", [existing.id])).rowCount ?? 0
      : 0;
    const title = has(row, "title") ? text(row, "title") : ((existing?.title as string | null) ?? "");
    const excerpt = has(row, "excerpt") ? text(row, "excerpt") : ((existing?.excerpt as string | null) ?? "");
    const summary = has(row, "aiSummary") ? text(row, "aiSummary") : ((existing?.ai_summary as string | null) ?? "");
    const haystack = [title, excerpt, summary].filter(Boolean).join(" ");
    if (!isLegislativeCoverage(haystack, { linked: payloadLinks + storedLinks > 0, nevadaFeed: isNevadaPoliticsFeed(domain, has(row, "source") ? text(row, "source") : null) })) {
      throw new Error("not Nevada legislative or political coverage");
    }
    const publishedAt = has(row, "publishedAt")
      ? (row.publishedAt == null ? null : when(row, "publishedAt"))
      : (existing?.published_at ? new Date(existing.published_at as string).toISOString() : null);
    const storyKey = dedupeKey(title, domain, publishedAt);
    if (!existing && storyKey) {
      const byKey = (await client.query("select * from news_items where dedupe_key = $1", [storyKey])).rows[0];
      if (byKey) existing = byKey;
    }
    if (existing && existing.url !== url) {
      const taken = await client.query("select id from news_items where url = $1 and id <> $2", [url, existing.id]);
      if ((taken.rowCount ?? 0) > 0) throw new Error("that story is already stored");
    }
    const patch: Record<string, unknown> = {};
    if (existing && existing.url !== url) patch.url = url;
    if (has(row, "source")) patch.source_name = text(row, "source");
    if (has(row, "canonicalUrl")) patch.canonical_url = text(row, "canonicalUrl");
    if (has(row, "author")) patch.author = text(row, "author");
    if (has(row, "publishedAt")) patch.published_at = row.publishedAt == null ? null : when(row, "publishedAt");
    if (has(row, "title")) patch.title = text(row, "title");
    if (has(row, "excerpt")) patch.excerpt = text(row, "excerpt");
    if (has(row, "sentiment")) patch.sentiment = row.sentiment == null ? null : String(row.sentiment);
    if (has(row, "aiSummary")) patch.ai_summary = blocked ? null : text(row, "aiSummary");
    patch.source_domain = domain;
    if (storyKey) patch.dedupe_key = storyKey;
    patch.relevant = true;
    patch.source_type = sourceType;
    patch.no_ai = blocked;
    patch.source_weight = weightForDomain(domain) ?? CONFIG.settings.ingestDefaultWeight;
    if (has(row, "engagement")) patch.engagement = JSON.stringify(record(row.engagement));
    let id: string;
    let action: string;
    const changed: string[] = [];
    if (!existing) {
      const inserted = await client.query(
        `insert into news_items (
           url, canonical_url, source_name, source_domain, source_type, author, published_at, title, excerpt,
           sentiment, ai_summary, no_ai, source_weight, engagement, dedupe_key, relevant
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,true) returning id`,
        [
          url,
          patch.canonical_url ?? null,
          patch.source_name ?? domain ?? "Outside scan",
          domain,
          sourceType,
          patch.author ?? null,
          patch.published_at ?? null,
          patch.title ?? null,
          patch.excerpt ?? null,
          patch.sentiment ?? null,
          patch.ai_summary ?? null,
          blocked,
          patch.source_weight,
          patch.engagement ?? null,
          storyKey,
        ],
      );
      id = inserted.rows[0].id as string;
      action = "created";
      changed.push("url");
      await logChange(client, "news_item", id, url, "create", null, null, url);
    } else {
      id = existing.id as string;
      const keys = Object.keys(patch).filter((key) => key !== "engagement" && String(existing[key] ?? "") !== String(patch[key] ?? ""));
      if (patch.engagement && JSON.stringify(existing.engagement ?? null) !== String(patch.engagement)) keys.push("engagement");
      if (keys.length) {
        const sets = keys.map((key, index) => (key === "engagement" ? `engagement = $${index + 2}::jsonb` : `${key} = $${index + 2}`));
        await client.query(`update news_items set ${sets.join(", ")}, fetched_at = now() where id = $1`, [id, ...keys.map((key) => patch[key])]);
        for (const key of keys) await logChange(client, "news_item", id, url, "update", key, existing[key], patch[key]);
      }
      changed.push(...keys);
      action = keys.length ? "updated" : "unchanged";
    }
    if (has(row, "billNumbers") || has(row, "bdrNumbers")) {
      await client.query("delete from news_item_bills where news_item_id = $1", [id]);
      const linked = new Map<string, string>();
      for (const number of Array.isArray(row.billNumbers) ? row.billNumbers : []) {
        const bill = await findBill(client, null, String(number));
        if (!bill) throw new Error(`linked bill not found: ${number}`);
        linked.set(bill.id as string, "bill_number");
      }
      for (const bdr of Array.isArray(row.bdrNumbers) ? row.bdrNumbers : []) {
        const bill = await findBill(client, String(bdr), null);
        if (!bill) throw new Error(`linked bill not found: ${bdr}`);
        if (!linked.has(bill.id as string)) linked.set(bill.id as string, "bdr_number");
      }
      for (const [billId, match] of linked) {
        await client.query("insert into news_item_bills (news_item_id, bill_id, match) values ($1, $2, $3)", [id, billId, match]);
      }
      changed.push("bills");
      if (action === "unchanged") action = "updated";
    }
    return { ok: true, id, action, changed, summaryStored: !blocked && Boolean(patch.ai_summary) };
  });
}

async function ingestOneAmendment(row: Row) {
  rejectHuman(row);
  const bdr = has(row, "bdrNumber") ? text(row, "bdrNumber") : null;
  const billNumber = has(row, "billNumber") ? text(row, "billNumber") : null;
  if (!bdr && !billNumber) throw new Error("bdrNumber or billNumber is required");
  const amendments = has(row, "amendments") ? row.amendments : [];
  const versions = has(row, "versions") ? row.versions : [];
  if (!Array.isArray(amendments) || !Array.isArray(versions)) throw new Error("amendments and versions must be arrays");
  for (const item of amendments) rejectHuman(record(item));
  for (const item of versions) rejectHuman(record(item));
  return withTx(async (client) => {
    const bill = await findBill(client, bdr, billNumber);
    if (!bill) throw new Error("bill not found");
    const href = billHref(bill);
    const label = (bill.bill_number as string) || (bill.bdr_number as string);
    for (const item of amendments) {
      const amendment = record(item);
      const number = text(amendment, "number");
      if (!number) throw new Error("amendment number is required");
      const adopted = has(amendment, "adopted") ? bool(amendment, "adopted") : false;
      const adoptedAt = has(amendment, "adoptedAt") && amendment.adoptedAt != null ? when(amendment, "adoptedAt") : null;
      await client.query(
        `insert into amendments (bill_id, number, house, proposed_by, adopted, adopted_at, url)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (bill_id, number) do update set
           house = excluded.house,
           proposed_by = excluded.proposed_by,
           adopted = excluded.adopted,
           adopted_at = excluded.adopted_at,
           url = excluded.url`,
        [bill.id, number, text(amendment, "house"), text(amendment, "proposedBy"), adopted, adoptedAt, text(amendment, "url")],
      );
      await recordAlert(client, {
        kind: "amendment",
        billId: bill.id,
        title: adopted ? "Amendment adopted" : "Amendment posted",
        body: `${label} amendment ${number}`,
        href,
      });
    }
    for (const item of versions) {
      const version = record(item);
      const versionLabel = text(version, "label");
      if (!versionLabel) throw new Error("version label is required");
      const postedAt = has(version, "postedAt") && version.postedAt != null ? when(version, "postedAt") : null;
      const url = text(version, "url");
      const existing = await client.query("select id from bill_versions where bill_id = $1 and label = $2", [bill.id, versionLabel]);
      if (existing.rows[0]) {
        await client.query("update bill_versions set posted_at = $2, url = $3 where id = $1", [existing.rows[0].id, postedAt, url]);
      } else {
        await client.query(
          "insert into bill_versions (bill_id, label, posted_at, url) values ($1,$2,$3,$4)",
          [bill.id, versionLabel, postedAt, url],
        );
      }
      await recordAlert(client, {
        kind: "version",
        billId: bill.id,
        title: "Version posted",
        body: `${label} ${versionLabel}`,
        href,
      });
    }
    return { ok: true, id: bill.id, amendments: amendments.length, versions: versions.length };
  });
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

export const ingestBills = (body: unknown) => runBatch(body, ingestOneBill);
export const ingestSignals = (body: unknown) => runBatch(body, ingestOneSignal);
export const ingestPosts = (body: unknown) => runBatch(body, ingestOnePost);
export const ingestHearings = (body: unknown) => runBatch(body, ingestOneHearing);
export const ingestNews = (body: unknown) => runBatch(body, ingestOneNews);
export const ingestAmendments = (body: unknown) => runBatch(body, ingestOneAmendment);
