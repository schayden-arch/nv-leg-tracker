import { compareBills, type FilterBill } from "@/lib/bill-filters";
import { recommendedPositions } from "@/lib/evaluations";
import { earlierVersions, KIND_LABEL } from "@/lib/past-bills";
import type { BillSpot } from "@/lib/bill-trail";
import { requirePerson } from "@/lib/auth";
import { BILL_ORDER_SQL } from "@/lib/constants";
import { getPool } from "@/lib/db";
import { billHref, billLabel, billTextHref, changeSentence, committeeSlug } from "@/lib/format";
import { bottomLine } from "@/lib/hearing";

export type ExplorerBill = {
  id: string;
  bdr: string;
  num: string | null;
  title: string | null;
  requester: string | null;
  house: string | null;
  rtype: string | null;
  status: string;
  fiscal: string | null;
  gov: boolean;
  text: boolean;
  requested: string | null;
  checked: string | null;
  changed: string | null;
  priority: string | null;
  position: string | null;
  rec: string | null;
  past: string | null;
  pastFrom: string | null;
  sponsorId: string | null;
  sponsor: string | null;
  party: string | null;
  photo: boolean;
  committee: string | null;
  committeeId: string | null;
  tags: string[];
  lists: string[];
  hearing: string | null;
  stage: string | null;
  hearings: string[];
};

export async function explorerBills(): Promise<ExplorerBill[]> {
  await requirePerson();
  const result = await getPool().query<ExplorerBill & { session: string | null }>(
    `select b.id, b.session, b.bdr_number as bdr, b.bill_number as num, b.title, b.requester, b.house,
            b.requester_type as rtype, b.status, fn.value as fiscal, b.governor_agenda as gov, b.text_posted as text,
            b.date_requested::text as requested, b.last_checked::text as checked,
            (select max(changed_at)::text from status_history sh where sh.bill_id = b.id) as changed,
            s.priority, s.position, s.stage,
            sp.id as "sponsorId", sp.name as sponsor, sp.party, (sp.photo_source_url is not null) as photo,
            cm.name as committee, cm.id as "committeeId",
            coalesce((select array_agg(t.name order by t.name) from bill_issue_tags bt join issue_tags t on t.id = bt.tag_id where bt.bill_id = b.id), '{}') as tags,
            coalesce((select array_agg(wb.watchlist_id::text) from watchlist_bills wb where wb.bill_id = b.id), '{}') as lists,
            (select min(h.starts_at)::text from agenda_items a join hearings h on h.id = a.hearing_id where a.bill_id = b.id and h.starts_at >= now() - interval '1 day') as hearing,
            coalesce((select array_agg(day order by day) from (
              select distinct to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day
              from agenda_items a join hearings h on h.id = a.hearing_id where a.bill_id = b.id
            ) days), '{}') as hearings
     from bills b
     left join bill_stances s on s.bill_id = b.id
     left join fiscal_notes fn on fn.bill_id = b.id and fn.is_current
     left join lateral (
       select l.id, l.name, l.party, l.photo_source_url from sponsorships x join legislators l on l.id = x.legislator_id
       where x.bill_id = b.id and x.role = 'sponsor' order by l.name limit 1
     ) sp on true
     left join lateral (
       select c.id, c.name from bill_committees bc join committees c on c.id = bc.committee_id
       where bc.bill_id = b.id and bc.is_current limit 1
     ) cm on true
     order by ${BILL_ORDER_SQL}`,
  );
  const recs = await recommendedPositions(result.rows.map((row) => ({ id: row.id, bill_number: row.num, title: row.title, session: row.session, requester: row.requester })));
  return result.rows.map(({ session, ...row }) => {
    const earlier = earlierVersions({ bill_number: row.num, title: row.title, session });
    return { ...row, rec: recs.get(row.id) ?? null, past: earlier ? KIND_LABEL[earlier.kind] : null, pastFrom: earlier ? `${earlier.past[0].bill} of ${earlier.past[0].year}` : null };
  });
}

export async function insights() {
  await requirePerson();
  const db = getPool();
  const [party, issues, rtypes, topSponsors, volume, sentiment, recent, chamber] = await Promise.all([
    db.query<{ party: string; n: number }>(
      `select coalesce(sp.party, 'No member sponsor') as party, count(*)::int as n
       from bills b
       left join lateral (select l.party from sponsorships x join legislators l on l.id = x.legislator_id
                          where x.bill_id = b.id and x.role = 'sponsor' limit 1) sp on true
       group by 1 order by 2 desc`,
    ),
    db.query<{ tag: string; n: number }>(
      `select t.name as tag, count(bt.bill_id)::int as n
       from issue_tags t left join bill_issue_tags bt on bt.tag_id = t.id
       group by t.name order by n desc, t.name`,
    ),
    db.query<{ rtype: string; n: number }>(
      `select coalesce(requester_type, 'Unknown') as rtype, count(*)::int as n from bills group by 1 order by 2 desc`,
    ),
    db.query<{ id: string; name: string; party: string | null; house: string | null; district: number | null; photo: boolean; n: number }>(
      `select l.id, l.name, l.party, l.house, l.district, (l.photo_source_url is not null) as photo, count(*)::int as n
       from sponsorships x join legislators l on l.id = x.legislator_id
       where x.role = 'sponsor'
       group by l.id order by n desc, l.name limit 8`,
    ),
    db.query<{ day: string; positive: number; negative: number; neutral: number; mixed: number; total: number }>(
      `select to_char(posted_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              count(*) filter (where sentiment = 'positive')::int as positive,
              count(*) filter (where sentiment = 'negative')::int as negative,
              count(*) filter (where sentiment = 'neutral' or sentiment is null)::int as neutral,
              count(*) filter (where sentiment = 'mixed')::int as mixed,
              count(*)::int as total
       from social_posts where posted_at > now() - interval '45 days'
       group by 1 order by 1`,
    ),
    db.query<{ sentiment: string; n: number }>(
      `select coalesce(sentiment, 'unset') as sentiment, count(*)::int as n from social_posts group by 1 order by 2 desc`,
    ),
    db.query(
      `select id, happened_at, source, entity_type, entity_label, action, field, summary
       from change_log where action <> 'import'
       order by happened_at desc limit 8`,
    ),
    db.query<{ house: string; party: string; n: number }>(
      `select house, party, count(*)::int as n from legislators where house is not null group by 1, 2 order by 1, 2`,
    ),
  ]);
  return {
    party: party.rows,
    issues: issues.rows,
    rtypes: rtypes.rows,
    topSponsors: topSponsors.rows,
    volume: volume.rows,
    sentiment: sentiment.rows,
    recent: recent.rows as Array<{ id: string; happened_at: Date; source: string; entity_type: string; entity_label: string | null; action: string; field: string | null; summary: string | null }>,
    chamber: chamber.rows,
  };
}

export async function search(q: string) {
  await requirePerson();
  const db = getPool();
  const term = q.trim();
  const like = `%${term.replace(/[%_]/g, "")}%`;
  const compact = term.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const [bills, people, committees, notes, tasks, projects, pages, news, texts] = await Promise.all([
    db.query(
      `select b.bill_number, b.bdr_number, b.title, b.status
       from bills b
       where upper(regexp_replace(coalesce(b.bill_number, ''), '[^A-Za-z0-9]', '', 'g')) like $2 || '%'
          or upper(regexp_replace(b.bdr_number, '[^A-Za-z0-9]', '', 'g')) like '%' || $2 || '%'
          or b.title ilike $1 or b.requester ilike $1
       order by case when upper(regexp_replace(coalesce(b.bill_number, ''), '[^A-Za-z0-9]', '', 'g')) = $2 then 0
                     when upper(regexp_replace(coalesce(b.bill_number, ''), '[^A-Za-z0-9]', '', 'g')) like $2 || '%' then 1 else 2 end,
                ${BILL_ORDER_SQL}
       limit 8`,
      [like, compact],
    ),
    db.query(
      `select id, name, house, district, party from legislators
       where name ilike $1 or counties ilike $1 order by name limit 5`,
      [like],
    ),
    db.query(`select name, house from committees where name ilike $1 order by name limit 4`, [like]),
    db.query(
      `select d.plain_text, b.bill_number, b.bdr_number, p.name as project_name, pg.title as page_title,
              d.bill_id, d.project_id, d.page_id
       from documents d
       left join bills b on b.id = d.bill_id
       left join projects p on p.id = d.project_id
       left join pages pg on pg.id = d.page_id
       where (d.plain_text ilike $1 or d.search_vector @@ plainto_tsquery('english', $2))
         and p.deleted_at is null
         and pg.deleted_at is null
       limit 5`,
      [like, term],
    ),
    db.query(
      `select id, title from tasks where title ilike $1 or coalesce(notes, '') ilike $1 order by due_date nulls last limit 5`,
      [like],
    ),
    db.query(`select id, name, summary from projects where deleted_at is null and (name ilike $1 or coalesce(summary, '') ilike $1) order by name limit 5`, [like]),
    db.query(`select id, title from pages where deleted_at is null and title ilike $1 order by title limit 5`, [like]),
    db.query(
      `select title, url, source_name from news_items
       where title ilike $1 or coalesce(excerpt, '') ilike $1
       order by published_at desc nulls last limit 5`,
      [like],
    ),
    db.query(
      `select b.bill_number, b.bdr_number, t.label,
              ts_headline('english', t.body, plainto_tsquery('english', $1),
                'StartSel=<<, StopSel=>>, MaxFragments=1, MaxWords=18, MinWords=6') as snippet,
              ts_rank(t.search_vector, plainto_tsquery('english', $1)) as rank,
              hit.page, hit.line
       from bill_texts t
       join bills b on b.id = t.bill_id
       left join lateral (
         select (item->>'page')::int as page, nullif(item->>'line', '')::int as line
         from jsonb_array_elements(t.lines) item
         where to_tsvector('english', coalesce(item->>'text', '')) @@ plainto_tsquery('english', $1)
         order by (item->>'page')::int, nullif(item->>'line', '')::int nulls last
         limit 1
       ) hit on true
       where t.search_vector @@ plainto_tsquery('english', $1)
       order by rank desc, t.fetched_at desc
       limit 5`,
      [term],
    ),
  ]);
  return {
    bills: bills.rows.map((row) => ({
      href: billHref(row),
      number: billLabel(row),
      title: row.title,
      status: row.status,
    })),
    legislators: people.rows.map((row) => ({
      href: `/legislators/${row.id}`,
      name: row.name,
      detail: [row.house, row.district ? `District ${row.district}` : null, row.party].filter(Boolean).join(" · "),
    })),
    committees: committees.rows.map((row) => ({ href: `/committees/${committeeSlug(row.name)}`, name: row.name, detail: row.house })),
    notes: notes.rows.map((row) => ({
      href: row.bill_id ? billHref(row) : row.project_id ? `/projects/${row.project_id}` : `/pages/${row.page_id}`,
      label: row.bill_id ? billLabel(row) : row.project_name || row.page_title || "Note",
      detail: String(row.plain_text || "").replace(/\s+/g, " ").trim().slice(0, 90),
    })),
    tasks: tasks.rows.map((row) => ({ href: `/tasks?task=${row.id}`, label: row.title as string, detail: "Task" })),
    projects: projects.rows.map((row) => ({ href: `/projects/${row.id}`, label: row.name as string, detail: row.summary || "Project" })),
    pages: pages.rows.map((row) => ({ href: `/pages/${row.id}`, label: row.title as string, detail: "Page" })),
    news: news.rows.map((row) => ({ href: row.url as string, label: (row.title as string) || row.url, detail: row.source_name as string })),
    texts: texts.rows.map((row) => ({
      href: billTextHref(row, row.page == null ? null : Number(row.page), row.line == null ? null : Number(row.line), term),
      label: billLabel(row),
      detail: `${row.label}: ${String(row.snippet || "").replace(/\s+/g, " ").trim()}`,
      rank: Number(row.rank) || 0,
    })),
  };
}

export async function nextHearing(slug: string | null) {
  await requirePerson();
  const db = getPool();
  const bill = slug
    ? (await db.query(
        `select id from bills where lower(bill_number) = lower($1) or lower(bdr_number) = lower($2) limit 1`,
        [slug, slug.startsWith("bdr-") ? slug.slice(4).replace(/~/g, " ") : slug],
      )).rows[0]
    : null;
  const result = await db.query(
    `select h.id
     from hearings h
     join agenda_items a on a.hearing_id = h.id
     join bills b on b.id = a.bill_id
     left join bill_stances s on s.bill_id = b.id
     where h.starts_at >= now() - interval '3 hours'
       and ($1::uuid is null or b.id = $1::uuid)
     order by case when $1::uuid is not null then 0 when ${YOURS} then 0 else 1 end, h.starts_at
     limit 1`,
    [bill?.id ?? null],
  );
  return result.rows[0] ? `/hearings/${result.rows[0].id}` : null;
}

export async function calendarAll() {
  await requirePerson();
  const db = getPool();
  const [hearings, deadlines] = await Promise.all([
    db.query(
      `select h.id, h.starts_at, to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              h.type, h.event, h.outcome, c.name as committee,
              coalesce(json_agg(json_build_object(
                'id', b.id, 'bill_number', b.bill_number, 'bdr_number', b.bdr_number, 'title', b.title,
                'yours', (s.priority is not null or s.position is not null or exists (select 1 from watchlist_bills w where w.bill_id = b.id))
              ) order by a.sort_order) filter (where b.id is not null), '[]') as agenda
       from hearings h
       join committees c on c.id = h.committee_id
       left join agenda_items a on a.hearing_id = h.id
       left join bills b on b.id = a.bill_id
       left join bill_stances s on s.bill_id = b.id
       group by h.id, c.name
       order by h.starts_at`,
    ),
    db.query(`select name, deadline_date::text, description from deadlines order by deadline_date`),
  ]);
  return {
    hearings: hearings.rows.map((row) => ({ ...row, starts_at: new Date(row.starts_at).toISOString(), day: String(row.day) })) as Array<{
      id: string; starts_at: string; day: string; type: string | null; event: string | null; outcome: string | null; committee: string;
      agenda: Array<{ id: string; bill_number: string | null; bdr_number: string; title: string | null; yours: boolean }>;
    }>,
    deadlines: deadlines.rows as Array<{ name: string; deadline_date: string; description: string | null }>,
  };
}

export type TimelineEvent = {
  id: string;
  kind: "deadline" | "hearing" | "vote" | "status";
  day: string;
  title: string;
  detail: string | null;
  href: string | null;
  billId: string | null;
};

export async function sessionTimeline(): Promise<TimelineEvent[]> {
  await requirePerson();
  const db = getPool();
  const [deadlines, hearings, statuses, votes] = await Promise.all([
    db.query<{ id: string; day: string; title: string; detail: string | null }>(
      `select id::text, deadline_date::text as day, name as title, description as detail
       from deadlines
       where deadline_date between '2027-02-01' and '2027-05-31'
       order by deadline_date`,
    ),
    db.query<{ id: string; day: string; type: string | null; event: string | null; committee: string; bill_id: string | null; bill_number: string | null; bdr_number: string | null; title: string | null }>(
      `select h.id::text, to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              h.type, h.event, c.name as committee, b.id::text as bill_id, b.bill_number, b.bdr_number, b.title
       from hearings h
       join committees c on c.id = h.committee_id
       left join agenda_items a on a.hearing_id = h.id
       left join bills b on b.id = a.bill_id
       where h.starts_at >= '2026-01-01'
       order by h.starts_at`,
    ),
    db.query<{ id: string; day: string; status: string; bill_id: string; bill_number: string | null; bdr_number: string; title: string | null }>(
      `select sh.id::text, to_char(sh.changed_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              sh.status, b.id::text as bill_id, b.bill_number, b.bdr_number, b.title
       from status_history sh
       join bills b on b.id = sh.bill_id
       where sh.status <> 'BDR' and sh.changed_at >= '2026-01-01'
       order by sh.changed_at desc`,
    ),
    db.query<{ id: string; day: string; outcome: string | null; bill_id: string; bill_number: string | null; bdr_number: string; title: string | null }>(
      `select v.id::text, to_char(coalesce(v.taken_at, v.created_at) at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              v.outcome, b.id::text as bill_id, b.bill_number, b.bdr_number, b.title
       from votes v
       join bills b on b.id = v.bill_id
       where coalesce(v.taken_at, v.created_at) >= '2026-01-01'`,
    ),
  ]);
  const events: TimelineEvent[] = deadlines.rows.map((row) => ({
    id: `deadline-${row.id}`,
    kind: "deadline",
    day: row.day.slice(0, 10),
    title: row.title,
    detail: row.detail,
    href: "/calendar",
    billId: null,
  }));
  for (const row of hearings.rows) {
    const numbered = row.bill_number || row.bdr_number;
    events.push({
      id: `hearing-${row.id}-${row.bill_id || "agenda"}`,
      kind: row.type === "Floor Vote" ? "vote" : "hearing",
      day: row.day,
      title: numbered ? `${billLabel(row)} · ${row.committee}` : row.event || row.committee,
      detail: [row.type, row.title].filter(Boolean).join(" · ") || null,
      href: numbered ? billHref({ bill_number: row.bill_number, bdr_number: row.bdr_number || "" }) : `/committees/${committeeSlug(row.committee)}`,
      billId: row.bill_id,
    });
  }
  for (const row of statuses.rows) {
    events.push({
      id: `status-${row.id}`,
      kind: "status",
      day: row.day,
      title: `${billLabel(row)} · ${row.status}`,
      detail: row.title,
      href: billHref({ bill_number: row.bill_number, bdr_number: row.bdr_number }),
      billId: row.bill_id,
    });
  }
  for (const row of votes.rows) {
    events.push({
      id: `vote-${row.id}`,
      kind: "vote",
      day: row.day,
      title: `${billLabel(row)} · ${row.outcome || "Floor vote"}`,
      detail: row.title,
      href: billHref({ bill_number: row.bill_number, bdr_number: row.bdr_number }),
      billId: row.bill_id,
    });
  }
  return events;
}

export type ActivityDay = { day: string; status: number; hearing: number; vote: number; news: number; notes: number };

export async function changeDays(): Promise<ActivityDay[]> {
  await requirePerson();
  const result = await getPool().query<ActivityDay>(
    `with ev as (
       select (changed_at at time zone 'America/Los_Angeles')::date as day, 'status'::text as kind
       from status_history
       where status <> 'BDR' and changed_at >= timestamptz '2026-01-01'
       union all
       select (starts_at at time zone 'America/Los_Angeles')::date,
              case when type = 'Floor Vote' then 'vote' else 'hearing' end
       from hearings
       where starts_at >= timestamptz '2026-01-01'
       union all
       select (coalesce(taken_at, created_at) at time zone 'America/Los_Angeles')::date, 'vote'
       from votes
       where coalesce(taken_at, created_at) >= timestamptz '2026-01-01'
       union all
       select (published_at at time zone 'America/Los_Angeles')::date, 'news'
       from news_items
       where published_at >= timestamptz '2026-01-01'
       union all
       select (updated_at at time zone 'America/Los_Angeles')::date, 'notes'
       from documents
       where length(btrim(plain_text)) > 0
     )
     select to_char(day, 'YYYY-MM-DD') as day,
            count(*) filter (where kind = 'status')::int as status,
            count(*) filter (where kind = 'hearing')::int as hearing,
            count(*) filter (where kind = 'vote')::int as vote,
            count(*) filter (where kind = 'news')::int as news,
            count(*) filter (where kind = 'notes')::int as notes
     from ev
     group by day
     order by day`,
  );
  return result.rows;
}

export type ActivityItem = {
  id: string;
  kind: "status" | "hearing" | "vote" | "news" | "notes";
  happenedAt: string;
  title: string;
  detail: string | null;
  href: string | null;
};

export async function changesForDay(day: string): Promise<ActivityItem[]> {
  await requirePerson();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
  const db = getPool();
  const [status, hearings, votes, news, notes] = await Promise.all([
    db.query(
      `select sh.id::text, sh.changed_at, sh.status, b.bill_number, b.bdr_number, b.title
       from status_history sh join bills b on b.id = sh.bill_id
       where sh.status <> 'BDR' and (sh.changed_at at time zone 'America/Los_Angeles')::date = $1::date
       order by sh.changed_at desc limit 60`,
      [day],
    ),
    db.query(
      `select h.id::text, h.starts_at, h.type, h.event, c.name as committee
       from hearings h join committees c on c.id = h.committee_id
       where h.type is distinct from 'Floor Vote'
         and (h.starts_at at time zone 'America/Los_Angeles')::date = $1::date
       order by h.starts_at desc limit 40`,
      [day],
    ),
    db.query(
      `select v.id::text, coalesce(v.taken_at, v.created_at) as happened_at, v.outcome, b.bill_number, b.bdr_number, b.title
       from votes v join bills b on b.id = v.bill_id
       where (coalesce(v.taken_at, v.created_at) at time zone 'America/Los_Angeles')::date = $1::date
       union all
       select h.id::text, h.starts_at, h.outcome, null, null, c.name
       from hearings h join committees c on c.id = h.committee_id
       where h.type = 'Floor Vote' and (h.starts_at at time zone 'America/Los_Angeles')::date = $1::date
       order by 2 desc limit 40`,
      [day],
    ),
    db.query(
      `select id::text, published_at, title, source_name, url
       from news_items
       where (published_at at time zone 'America/Los_Angeles')::date = $1::date
       order by published_at desc nulls last limit 40`,
      [day],
    ),
    db.query(
      `select d.id::text, d.updated_at,
              case when d.bill_id is not null then 'bill' when d.project_id is not null then 'project' else 'page' end as owner_type,
              d.plain_text, b.bill_number, b.bdr_number, p.name as project_name
       from documents d
       left join bills b on b.id = d.bill_id
       left join projects p on p.id = d.project_id
       where length(btrim(d.plain_text)) > 0
         and p.deleted_at is null
         and (d.updated_at at time zone 'America/Los_Angeles')::date = $1::date
       order by d.updated_at desc limit 20`,
      [day],
    ),
  ]);
  const items: ActivityItem[] = [];
  for (const row of status.rows) {
    items.push({
      id: `status-${row.id}`,
      kind: "status",
      happenedAt: new Date(row.changed_at).toISOString(),
      title: `${billLabel(row)} moved to ${row.status}`,
      detail: row.title,
      href: billHref({ bill_number: row.bill_number, bdr_number: row.bdr_number }),
    });
  }
  for (const row of hearings.rows) {
    items.push({
      id: `hearing-${row.id}`,
      kind: "hearing",
      happenedAt: new Date(row.starts_at).toISOString(),
      title: row.event || row.committee,
      detail: row.type,
      href: `/committees/${committeeSlug(row.committee)}`,
    });
  }
  for (const row of votes.rows) {
    const label = row.bill_number || row.bdr_number;
    items.push({
      id: `vote-${row.id}`,
      kind: "vote",
      happenedAt: new Date(row.happened_at).toISOString(),
      title: label ? `${billLabel({ bill_number: row.bill_number, bdr_number: row.bdr_number || "" })} · ${row.outcome || "Floor vote"}` : row.title || "Floor vote",
      detail: row.title,
      href: label ? billHref({ bill_number: row.bill_number, bdr_number: row.bdr_number || "" }) : null,
    });
  }
  for (const row of news.rows) {
    items.push({
      id: `news-${row.id}`,
      kind: "news",
      happenedAt: row.published_at ? new Date(row.published_at).toISOString() : `${day}T12:00:00Z`,
      title: row.title || "Untitled story",
      detail: row.source_name,
      href: row.url,
    });
  }
  for (const row of notes.rows) {
    const label = row.bill_number || row.bdr_number;
    items.push({
      id: `note-${row.id}`,
      kind: "notes",
      happenedAt: new Date(row.updated_at).toISOString(),
      title: label ? `Note on ${label}` : row.project_name ? `Note on ${row.project_name}` : "Note",
      detail: String(row.plain_text || "").slice(0, 160),
      href: label ? billHref({ bill_number: row.bill_number, bdr_number: row.bdr_number }) : row.owner_type === "project" ? "/projects" : null,
    });
  }
  items.sort((a, b) => b.happenedAt.localeCompare(a.happenedAt));
  return items;
}

export type ChangeFeedItem = {
  id: string;
  billId: string;
  label: string;
  title: string | null;
  href: string;
  sentence: string;
  happenedAt: string;
  tags: string[];
};

export async function readLastSeen(): Promise<string | null> {
  await requirePerson();
  const result = await getPool().query("select value->>'at' as at from app_state where key = 'last_seen_at'");
  return result.rows[0]?.at || null;
}

export async function markLastSeen(): Promise<void> {
  await requirePerson();
  await getPool().query(
    `insert into app_state (key, value, updated_at) values ('last_seen_at', jsonb_build_object('at', now()), now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
  );
}

export async function listTrackedChanges(since: string | null, all: boolean): Promise<ChangeFeedItem[]> {
  await requirePerson();
  const result = await getPool().query(
    `select c.id::text, c.happened_at, c.field, c.summary, b.id as bill_id, b.bill_number, b.bdr_number, b.title, coalesce((select array_agg(w.watchlist_id::text) from watchlist_bills w where w.bill_id = b.id), '{}') as tags
     from change_log c
     join bills b on b.id = c.entity_id
     left join bill_stances s on s.bill_id = b.id
     where c.entity_type = 'bill'
       and c.action <> 'import'
       and ($1::timestamptz is null or c.happened_at > $1::timestamptz)
       and (
         $2::boolean
         or s.priority is not null
         or s.position is not null
         or exists (select 1 from watchlist_bills w where w.bill_id = b.id)
       )
     order by c.happened_at desc
     limit 80`,
    [since, all],
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    billId: row.bill_id,
    label: billLabel(row),
    title: row.title,
    href: billHref(row),
    sentence: changeSentence(row.field, row.summary),
    happenedAt: new Date(row.happened_at).toISOString(),
    tags: row.tags as string[],
  }));
}

/** The Tracked list and the owner's own tags, with how many bills each holds. */
export async function billTags(): Promise<Array<{ id: string; name: string; n: number }>> {
  await requirePerson();
  const result = await getPool().query<{ id: string; name: string; n: number }>(
    "select w.id, w.name, count(wb.bill_id)::int as n from watchlists w left join watchlist_bills wb on wb.watchlist_id = w.id group by w.id order by w.name",
  );
  return result.rows;
}

const YOURS = `(s.priority is not null or s.position is not null or exists (select 1 from watchlist_bills w where w.bill_id = b.id))`;

export async function todayDesk() {
  await requirePerson();
  const db = getPool();
  const [hearings, tasks, deadlines] = await Promise.all([
    db.query(
      `select h.id, h.starts_at,
              to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              c.name as committee,
              b.id as bill_id, b.bill_number, b.bdr_number, b.title
       from hearings h
       join committees c on c.id = h.committee_id
       join agenda_items a on a.hearing_id = h.id
       join bills b on b.id = a.bill_id
       left join bill_stances s on s.bill_id = b.id
       where to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') in (
               to_char(now() at time zone 'America/Los_Angeles', 'YYYY-MM-DD'),
               to_char(((now() at time zone 'America/Los_Angeles')::date + 1), 'YYYY-MM-DD')
             )
         and ${YOURS}
       order by h.starts_at, b.bill_number nulls last`,
    ),
    db.query(
      `select id, title, due_date::text as due, status
       from tasks
       where due_date is not null
         and due_date <= (now() at time zone 'America/Los_Angeles')::date
         and status is distinct from 'Done'
       order by due_date, title
       limit 12`,
    ),
    db.query(
      `select name, deadline_date::text as deadline_date, description
       from deadlines
       where deadline_date between (now() at time zone 'America/Los_Angeles')::date
             and (now() at time zone 'America/Los_Angeles')::date + 7
       order by deadline_date`,
    ),
  ]);
  const grouped = new Map<string, { id: string; startsAt: string; day: string; committee: string; href: string; bills: Array<{ label: string; title: string | null }> }>();
  for (const row of hearings.rows) {
    const current = grouped.get(row.id) || {
      id: row.id as string,
      startsAt: new Date(row.starts_at).toISOString(),
      day: String(row.day),
      committee: row.committee as string,
      href: `/hearings/${row.id}`,
      bills: [],
    };
    current.bills.push({ label: billLabel(row), title: row.title });
    grouped.set(row.id, current);
  }
  return {
    hearings: [...grouped.values()],
    tasks: tasks.rows as Array<{ id: string; title: string; due: string; status: string | null }>,
    deadlines: deadlines.rows as Array<{ name: string; deadline_date: string; description: string | null }>,
  };
}

function fillDays(rows: Array<{ day: string; n: number }>) {
  if (rows.length === 0) return rows;
  const counts = new Map(rows.map((row) => [row.day, row.n]));
  const start = new Date(`${rows[0].day}T00:00:00Z`);
  const end = new Date(`${rows[rows.length - 1].day}T00:00:00Z`);
  const filled: Array<{ day: string; n: number }> = [];
  for (let cursor = start; cursor <= end; cursor = new Date(cursor.getTime() + 86400000)) {
    const day = cursor.toISOString().slice(0, 10);
    filled.push({ day, n: counts.get(day) ?? 0 });
  }
  return filled;
}

export async function dashboard() {
  await requirePerson();
  const db = getPool();
  const [status, priority, hearings, deadlines, totals, tasks, activity, history, recent] = await Promise.all([
    db.query<{ status: string; n: number }>("select status, count(*)::int as n from bills group by status"),
    db.query(
      `select b.id, b.bill_number, b.bdr_number, b.title, b.status, s.priority, s.position
       from bills b
       join bill_stances s on s.bill_id = b.id
       where s.priority in ('High', 'Medium')
       order by case s.priority when 'High' then 0 else 1 end, b.bill_number nulls last, b.bdr_number
       limit 8`,
    ),
    db.query(
      `select h.id, h.starts_at, h.type, h.event, c.name as committee
       from hearings h
       join committees c on c.id = h.committee_id
       where h.starts_at >= now() - interval '12 hours'
       order by h.starts_at
       limit 6`,
    ),
    db.query(
      `select name, deadline_date::text, description
       from deadlines
       order by deadline_date`,
    ),
    db.query<{ k: string; n: number }>(
      `select 'bills' as k, count(*)::int as n from bills
       union all select 'numbered', count(*)::int from bills where bill_number is not null
       union all select 'fiscal_yes', count(*)::int from fiscal_notes where is_current and value = 'Yes'
       union all select 'agenda', count(*)::int from bills where governor_agenda
       union all select 'signals', count(*)::int from signals
       union all select 'hearings', count(*)::int from hearings`,
    ),
    db.query<{ n: number }>("select count(*)::int as n from tasks where status is distinct from 'Done'"),
    db.query<{ day: string; n: number }>(
      `select to_char(happened_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              count(*)::int as n
       from change_log
       where happened_at > now() - interval '45 days' and action <> 'import'
       group by 1 order by 1`,
    ),
    db.query<{ day: string; n: number }>(
      `select to_char(changed_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day,
              count(*)::int as n
       from status_history
       where changed_at > now() - interval '45 days'
       group by 1 order by 1`,
    ),
    db.query(
      `select c.id::text, c.happened_at, c.entity_label, c.summary, c.field, c.action,
              b.id as bill_id, b.bill_number, b.bdr_number, b.title
       from change_log c
       left join bills b on b.id = c.entity_id and c.entity_type = 'bill'
       where c.action <> 'import'
       order by c.happened_at desc
       limit 8`,
    ),
  ]);
  const picked = history.rows.length > activity.rows.length ? history.rows : activity.rows;
  const series = fillDays(picked);
  return {
    status: status.rows,
    activity: series,
    recent: recent.rows as Array<{
      id: string;
      happened_at: Date;
      entity_label: string | null;
      summary: string | null;
      field: string | null;
      action: string;
      bill_id: string | null;
      bill_number: string | null;
      bdr_number: string | null;
      title: string | null;
    }>,
    priority: priority.rows as Array<{
      id: string;
      bill_number: string | null;
      bdr_number: string;
      title: string | null;
      status: string;
      priority: string;
      position: string | null;
    }>,
    hearings: hearings.rows as Array<{ id: string; starts_at: Date; type: string | null; event: string | null; committee: string }>,
    deadlines: deadlines.rows as Array<{ name: string; deadline_date: string; description: string | null }>,
    totals: Object.fromEntries(totals.rows.map((row) => [row.k, row.n])),
    openTasks: tasks.rows[0]?.n ?? 0,
  };
}

export async function filterOptions() {
  await requirePerson();
  const db = getPool();
  const [tags, sponsors, committees, watchlists] = await Promise.all([
    db.query<{ id: number; name: string }>("select id, name from issue_tags order by name"),
    db.query<{ id: string; name: string; house: string }>(
      "select id, name, house from legislators order by house, name",
    ),
    db.query<{ id: string; name: string }>("select id, name from committees order by house, name"),
    db.query<{ id: string; name: string; n: number }>(
      `select w.id, w.name, count(wb.bill_id)::int as n
       from watchlists w
       left join watchlist_bills wb on wb.watchlist_id = w.id
       group by w.id
       order by w.name`,
    ),
  ]);
  return { tags: tags.rows, sponsors: sponsors.rows, committees: committees.rows, watchlists: watchlists.rows };
}

/** Where a bill sits when every bill is in number order. The bill page uses it when no list was open. */
export async function billSpot(id: string): Promise<BillSpot> {
  await requirePerson();
  const result = await getPool().query<{ id: string; bill_number: string | null; bdr_number: string }>("select id, bill_number, bdr_number from bills");
  const order = result.rows
    .map((row) => ({ id: row.id, href: billHref(row), sort: { num: row.bill_number, bdr: row.bdr_number } as FilterBill }))
    .sort((a, b) => compareBills(a.sort, b.sort, "number"));
  const at = order.findIndex((row) => row.id === id);
  return { at: at + 1, total: order.length, prev: order[at - 1]?.href ?? null, next: order[at + 1]?.href ?? null };
}

export async function getBill(slug: string) {
  await requirePerson();
  const db = getPool();
  const byNumber = !slug.startsWith("bdr-");
  const key = byNumber ? slug : slug.slice(4).replace(/~/g, " ");
  const bill = await db.query(
    `select b.*, s.position, s.priority, s.notes, s.human_edited,
            fn.value as fiscal_value, fn.detail as fiscal_detail
     from bills b
     left join bill_stances s on s.bill_id = b.id
     left join fiscal_notes fn on fn.bill_id = b.id and fn.is_current
     where ${byNumber ? "lower(b.bill_number) = lower($1)" : "lower(b.bdr_number) = lower($1)"}
     order by case when ${byNumber ? "b.bill_number = $1" : "b.bdr_number = $1"} then 0 else 1 end
     limit 1`,
    [key],
  );
  const row = bill.rows[0];
  if (!row) return null;
  const id = row.id as string;
  const [history, sponsors, committees, tags, hearings, votes, posts, signals, watchlists, volume, sentiment, amendments, versions, texts, annotations] = await Promise.all([
    db.query(
      `select status, changed_at, source from status_history where bill_id = $1 order by changed_at, status`,
      [id],
    ),
    db.query(
      `select l.id, l.name, l.house, l.party, l.district, (l.photo_source_url is not null) as photo, sp.role
       from sponsorships sp join legislators l on l.id = sp.legislator_id
       where sp.bill_id = $1 order by sp.role, l.name`,
      [id],
    ),
    db.query(
      `select c.id, c.name, c.house, bc.is_current
       from bill_committees bc join committees c on c.id = bc.committee_id
       where bc.bill_id = $1 order by bc.is_current desc, c.name`,
      [id],
    ),
    db.query(
      `select t.name from bill_issue_tags bt join issue_tags t on t.id = bt.tag_id where bt.bill_id = $1 order by t.name`,
      [id],
    ),
    db.query(
      `select h.id, h.starts_at, h.type, h.outcome, h.vote_count, c.name as committee, a.note, a.sort_order
       from agenda_items a
       join hearings h on h.id = a.hearing_id
       join committees c on c.id = h.committee_id
       where a.bill_id = $1
       order by h.starts_at`,
      [id],
    ),
    db.query(
      `select v.id, v.outcome, v.yea, v.nay, v.excused, v.absent, v.vote_count, v.taken_at, v.scan_notes,
              coalesce(json_agg(json_build_object('name', l.name, 'vote', mv.vote) order by l.name)
                filter (where mv.id is not null), '[]') as members
       from votes v
       left join member_votes mv on mv.vote_id = v.id
       left join legislators l on l.id = mv.legislator_id
       where v.bill_id = $1
       group by v.id
       order by v.taken_at nulls last`,
      [id],
    ),
    db.query(
      `select p.id, p.url, p.author_handle, p.author_type, p.body, p.posted_at,
              p.likes, p.reposts, p.replies, p.quotes, p.sentiment, p.sentiment_score
       from social_post_bills sp
       join social_posts p on p.id = sp.post_id
       where sp.bill_id = $1
       order by p.posted_at desc nulls last`,
      [id],
    ),
    db.query(
      `select id, title, url, source, signal_date::text, matched, scan_notes
       from signals where bill_id = $1 order by signal_date desc nulls last`,
      [id],
    ),
    db.query<{ id: string; name: string; on_list: boolean }>(
      `select w.id, w.name, exists(select 1 from watchlist_bills wb where wb.watchlist_id = w.id and wb.bill_id = $1) as on_list
       from watchlists w order by w.name`,
      [id],
    ),
    db.query<{ day: string; n: number }>(
      `select to_char(p.posted_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day, count(*)::int as n
       from social_post_bills sp join social_posts p on p.id = sp.post_id
       where sp.bill_id = $1 and p.posted_at is not null
       group by 1 order by 1`,
      [id],
    ),
    db.query<{ sentiment: string; n: number; score: string | null }>(
      `select coalesce(p.sentiment, 'unset') as sentiment, count(*)::int as n,
              round(avg(p.sentiment_score), 2)::text as score
       from social_post_bills sp join social_posts p on p.id = sp.post_id
       where sp.bill_id = $1
       group by 1 order by 2 desc`,
      [id],
    ),
    db.query(
      `select id, number, house, proposed_by, adopted, adopted_at, url
       from amendments where bill_id = $1
       order by adopted_at desc nulls last, number desc`,
      [id],
    ),
    db.query(
      `select id, label, posted_at, url
       from bill_versions where bill_id = $1
       order by posted_at desc nulls last, label desc`,
      [id],
    ),
    db.query(
      `select id, label, kind, version_n, source_url, fetched_at, source_modified, byte_size, page_count, body, lines
       from bill_texts
       where bill_id = $1
       order by coalesce(source_modified, fetched_at) desc, version_n desc nulls last, label`,
      [id],
    ),
    db.query(
      `select id, version_id, color, page_start, line_start, page_end, line_end, char_start, char_end,
              quote, section_label, note, status, new_quote, created_at
       from bill_annotations where bill_id = $1
       order by page_start nulls last, line_start nulls last, created_at`,
      [id],
    ),
  ]);
  return {
    bill: row,
    history: history.rows,
    sponsors: sponsors.rows,
    committees: committees.rows.map((row) => ({ ...row, slug: committeeSlug(row.name as string) })),
    tags: tags.rows.map((row) => row.name as string),
    hearings: hearings.rows,
    votes: votes.rows,
    posts: posts.rows,
    signals: signals.rows,
    watchlists: watchlists.rows,
    volume: volume.rows,
    sentiment: sentiment.rows,
    amendments: amendments.rows,
    versions: versions.rows,
    texts: texts.rows.map((row) => ({
      id: row.id as string,
      label: row.label as string,
      kind: row.kind as string,
      versionN: row.version_n == null ? null : Number(row.version_n),
      sourceUrl: row.source_url as string,
      fetchedAt: new Date(row.fetched_at as string).toISOString(),
      sourceModified: row.source_modified ? new Date(row.source_modified as string).toISOString() : null,
      byteSize: Number(row.byte_size),
      pageCount: row.page_count == null ? null : Number(row.page_count),
      body: String(row.body || ""),
      lines: Array.isArray(row.lines) ? row.lines : [],
    })),
    annotations: annotations.rows.map((mark) => ({
      id: mark.id as string,
      versionId: (mark.version_id as string | null) ?? null,
      color: (mark.color as string | null) ?? null,
      pageStart: mark.page_start == null ? null : Number(mark.page_start),
      lineStart: mark.line_start == null ? null : Number(mark.line_start),
      pageEnd: mark.page_end == null ? null : Number(mark.page_end),
      lineEnd: mark.line_end == null ? null : Number(mark.line_end),
      charStart: mark.char_start == null ? null : Number(mark.char_start),
      charEnd: mark.char_end == null ? null : Number(mark.char_end),
      quote: String(mark.quote || ""),
      sectionLabel: (mark.section_label as string | null) ?? null,
      note: (mark.note as string | null) ?? null,
      status: String(mark.status || "anchored"),
      newQuote: (mark.new_quote as string | null) ?? null,
      createdAt: new Date(mark.created_at as string).toISOString(),
    })),
  };
}

export async function listLegislators() {
  await requirePerson();
  const db = getPool();
  const result = await db.query(
    `select l.id, l.name, l.house, l.district, l.party, l.leadership_role, l.counties, l.relationship,
            (l.photo_source_url is not null) as photo,
            (select count(*)::int from sponsorships sp where sp.legislator_id = l.id) as sponsored,
            (select count(*)::int from sponsorships sp join bill_stances s on s.bill_id = sp.bill_id where sp.legislator_id = l.id and s.position = 'Support') as support,
            (select count(*)::int from sponsorships sp join bill_stances s on s.bill_id = sp.bill_id where sp.legislator_id = l.id and s.position = 'Oppose') as oppose,
            (select count(*)::int from committee_memberships m where m.legislator_id = l.id) as seats,
            (select string_agg(c.name, ', ' order by c.name) from committee_memberships m join committees c on c.id = m.committee_id
              where m.legislator_id = l.id and m.role = 'chair') as chairs
     from legislators l
     order by l.house, l.district nulls last, l.name`,
  );
  return result.rows;
}

/** Everyone serving this session, to tell who from an old roll call is still here. */
export async function memberNames(): Promise<string[]> {
  await requirePerson();
  const result = await getPool().query<{ name: string }>("select name from legislators where party is distinct from 'Vacant' order by name");
  return result.rows.map((row) => row.name);
}

export async function getLegislator(id: string) {
  await requirePerson();
  const db = getPool();
  const person = await db.query("select * from legislators where id = $1", [id]);
  if (!person.rows[0]) return null;
  const [bills, seats, votes, interactions] = await Promise.all([
    db.query(
      `select b.id, b.bill_number, b.bdr_number, b.title, b.requester, b.status, b.session, sp.role, s.position,
              exists (select 1 from watchlist_bills w where w.bill_id = b.id) as on_list
       from sponsorships sp join bills b on b.id = sp.bill_id
       left join bill_stances s on s.bill_id = b.id
       where sp.legislator_id = $1
       order by exists (select 1 from watchlist_bills w where w.bill_id = b.id) desc,
              case when b.bill_number is null then 1 else 0 end,
              substring(b.bill_number from '^[A-Za-z]+'),
              coalesce(nullif(substring(b.bill_number from '[0-9]+$'), '')::int, 0),
              b.bdr_number`,
      [id],
    ),
    db.query(
      `select c.id, c.name, c.house, m.role
       from committee_memberships m join committees c on c.id = m.committee_id
       where m.legislator_id = $1
       order by case m.role when 'chair' then 0 when 'vice_chair' then 1 else 2 end, c.name`,
      [id],
    ),
    db.query(
      `select v.id, v.taken_at, mv.vote, b.bill_number, b.bdr_number, b.title, s.position
       from member_votes mv
       join votes v on v.id = mv.vote_id
       join bills b on b.id = v.bill_id
       left join bill_stances s on s.bill_id = b.id
       where mv.legislator_id = $1
         and (
           s.priority is not null or s.position is not null
           or exists (select 1 from watchlist_bills w where w.bill_id = b.id)
         )
       order by v.taken_at desc nulls last`,
      [id],
    ),
    db.query(
      `select i.id, i.happened_at, i.kind, i.summary, b.bill_number, b.bdr_number
       from legislator_interactions i
       left join bills b on b.id = i.bill_id
       where i.legislator_id = $1
       order by i.happened_at desc`,
      [id],
    ),
  ]);
  const recs = await recommendedPositions(bills.rows);
  return {
    person: person.rows[0],
    bills: bills.rows.map((row) => ({ ...row, rec: recs.get(row.id) ?? null })),
    seats: seats.rows.map((row) => ({ ...row, slug: committeeSlug(row.name as string) })),
    votes: votes.rows,
    interactions: interactions.rows,
  };
}

export async function listCommittees() {
  await requirePerson();
  const db = getPool();
  const result = await db.query(
    `select c.id, c.name, c.house, c.meeting_days, c.room,
            (select l.name from committee_memberships m join legislators l on l.id = m.legislator_id
              where m.committee_id = c.id and m.role = 'chair' limit 1) as chair,
            (select json_build_object('id', l.id, 'name', l.name, 'party', l.party, 'photo', l.photo_source_url is not null)
              from committee_memberships m join legislators l on l.id = m.legislator_id
              where m.committee_id = c.id and m.role = 'chair' limit 1) as chair_info,
            (select coalesce(json_agg(json_build_object('id', l.id, 'name', l.name, 'party', l.party, 'photo', l.photo_source_url is not null) order by l.name), '[]')
              from committee_memberships m join legislators l on l.id = m.legislator_id
              where m.committee_id = c.id) as roster,
            (select count(*)::int from committee_memberships m where m.committee_id = c.id) as members,
            (select count(*)::int from bill_committees bc where bc.committee_id = c.id and bc.is_current) as bills
     from committees c
     order by c.house, c.name`,
  );
  return result.rows.map((row) => ({ ...row, slug: committeeSlug(row.name as string) }));
}

export async function getCommittee(slug: string) {
  await requirePerson();
  const db = getPool();
  const found = await db.query(
    `select * from committees
     where lower(trim(both '-' from regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))) = $1`,
    [slug],
  );
  const committee = found.rows[0];
  if (!committee) return null;
  const [members, bills, hearings, issues] = await Promise.all([
    db.query(
      `select l.id, l.name, l.party, l.district, l.house, l.relationship, (l.photo_source_url is not null) as photo, m.role
       from committee_memberships m join legislators l on l.id = m.legislator_id
       where m.committee_id = $1
       order by case m.role when 'chair' then 0 when 'vice_chair' then 1 else 2 end, l.name`,
      [committee.id],
    ),
    db.query(
      `select b.id, b.bill_number, b.bdr_number, b.title, b.status, s.position, s.priority,
              (select to_char(min(h.starts_at) at time zone 'America/Los_Angeles', 'YYYY-MM-DD') from agenda_items a join hearings h on h.id = a.hearing_id where a.bill_id = b.id and h.starts_at >= now()) as next_hearing
       from bill_committees bc join bills b on b.id = bc.bill_id left join bill_stances s on s.bill_id = b.id
       where bc.committee_id = $1 and bc.is_current
       order by ${BILL_ORDER_SQL}`,
      [committee.id],
    ),
    db.query(
      `select h.id, h.starts_at, to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day, h.type, h.event, h.outcome, (select count(*) from agenda_items a where a.hearing_id = h.id)::int as agenda
       from hearings h where h.committee_id = $1 order by h.starts_at`,
      [committee.id],
    ),
    db.query<{ name: string; n: number }>(
      `select t.name, count(*)::int as n
       from bill_committees bc join bill_issue_tags bt on bt.bill_id = bc.bill_id join issue_tags t on t.id = bt.tag_id
       where bc.committee_id = $1 and bc.is_current group by t.name order by n desc, t.name limit 6`,
      [committee.id],
    ),
  ]);
  return { committee, members: members.rows, bills: bills.rows, hearings: hearings.rows, issues: issues.rows };
}

export async function getHearing(id: string) {
  await requirePerson();
  const db = getPool();
  const found = await db.query(
    `select h.id, h.starts_at, h.type, h.outcome, c.id as committee_id, c.name as committee, c.room, c.agenda_link
     from hearings h join committees c on c.id = h.committee_id
     where h.id = $1`,
    [id],
  );
  const hearing = found.rows[0];
  if (!hearing) return null;
  const [agenda, roster, votes, expected, tasks] = await Promise.all([
    db.query(
      `select b.id, b.bill_number, b.bdr_number, b.title, s.position, s.priority, d.plain_text, a.sort_order, a.note
       from agenda_items a
       join bills b on b.id = a.bill_id
       left join bill_stances s on s.bill_id = b.id
       left join documents d on d.bill_id = b.id
       where a.hearing_id = $1
       order by a.sort_order, b.bill_number`,
      [id],
    ),
    db.query(
      `select l.id, l.name, l.party, l.relationship, m.role
       from committee_memberships m
       join legislators l on l.id = m.legislator_id
       where m.committee_id = $1
       order by case m.role when 'chair' then 0 when 'vice_chair' then 1 else 2 end, l.name`,
      [hearing.committee_id],
    ),
    db.query(
      `select v.bill_id, mv.legislator_id, mv.vote
       from votes v
       join member_votes mv on mv.vote_id = v.id
       where v.hearing_id = $1`,
      [id],
    ),
    db.query(
      `select c.bill_id, c.legislator_id, c.expected_vote
       from bill_legislator_counts c
       join agenda_items a on a.bill_id = c.bill_id
       where a.hearing_id = $1`,
      [id],
    ),
    db.query(
      `select id, bill_id, title, checklist from tasks where hearing_id = $1 and type = 'Testimony'`,
      [id],
    ),
  ]);
  return {
    hearing: {
      id: hearing.id as string,
      startsAt: new Date(hearing.starts_at).toISOString(),
      type: hearing.type as string | null,
      outcome: hearing.outcome as string | null,
      committee: hearing.committee as string,
      room: hearing.room as string | null,
      agendaLink: hearing.agenda_link as string | null,
    },
    agenda: agenda.rows.map((row) => ({
      id: row.id as string,
      label: billLabel(row),
      href: billHref(row),
      title: row.title as string | null,
      position: row.position as string | null,
      priority: row.priority as string | null,
      bottomLine: bottomLine(row.plain_text as string | null),
      note: row.note as string | null,
    })),
    roster: roster.rows as Array<{ id: string; name: string; party: string | null; relationship: string | null; role: string }>,
    votes: votes.rows as Array<{ bill_id: string; legislator_id: string; vote: string }>,
    expected: expected.rows as Array<{ bill_id: string; legislator_id: string; expected_vote: string }>,
    tasks: tasks.rows.map((row) => ({
      id: row.id as string,
      billId: row.bill_id as string,
      title: row.title as string,
      checklist: Array.isArray(row.checklist) ? row.checklist as Array<{ text: string; done: boolean }> : [],
    })),
  };
}

export async function calendarExport() {
  await requirePerson();
  const db = getPool();
  const [hearings, deadlines, tasks] = await Promise.all([
    db.query(
      `select distinct h.id, h.starts_at, c.name as committee
       from hearings h
       join committees c on c.id = h.committee_id
       join agenda_items a on a.hearing_id = h.id
       join bills b on b.id = a.bill_id
       left join bill_stances s on s.bill_id = b.id
       where ${YOURS}
       order by h.starts_at`,
    ),
    db.query("select name, deadline_date::text as day, description from deadlines order by deadline_date"),
    db.query("select id, title, due_date::text as day from tasks where due_date is not null order by due_date"),
  ]);
  return {
    hearings: hearings.rows.map((row) => ({
      id: row.id as string,
      startsAt: new Date(row.starts_at).toISOString(),
      summary: row.committee as string,
    })),
    deadlines: deadlines.rows as Array<{ name: string; day: string; description: string | null }>,
    tasks: tasks.rows as Array<{ id: string; title: string; day: string }>,
  };
}
