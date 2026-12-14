import { getPool } from "@/lib/db";
import { committeeSlug } from "@/lib/format";

export type BillRow = {
  id: string;
  bdr_number: string;
  bill_number: string | null;
  title: string | null;
  requester: string | null;
  house: string | null;
  requester_type: string | null;
  status: string;
  text_posted: boolean;
  governor_agenda: boolean;
  date_requested: string | null;
  last_checked: string | null;
  priority: string | null;
  position: string | null;
  sponsor: string | null;
  committee: string | null;
  fiscal: string | null;
  tags: string[] | null;
};

export type Filters = {
  q?: string;
  tag?: string;
  sponsor?: string;
  committee?: string;
  status?: string;
  house?: string;
  priority?: string;
  position?: string;
  fiscal?: string;
  governor?: string;
  watchlist?: string;
  page?: number;
};

const PAGE_SIZE = 40;

export async function dashboard() {
  const db = getPool();
  const [status, priority, hearings, deadlines, totals, tasks] = await Promise.all([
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
  ]);
  return {
    status: status.rows,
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

export async function listBills(filters: Filters) {
  const db = getPool();
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace("$?", `$${params.length}`));
  };
  if (filters.q) add("(b.bdr_number ilike $? or b.bill_number ilike $? or b.title ilike $? or b.requester ilike $?)", `%${filters.q}%`);
  if (filters.q) {
    const idx = params.length;
    where[where.length - 1] = `(b.bdr_number ilike $${idx} or b.bill_number ilike $${idx} or b.title ilike $${idx} or b.requester ilike $${idx})`;
  }
  if (filters.tag) add("exists (select 1 from bill_issue_tags bt join issue_tags t on t.id = bt.tag_id where bt.bill_id = b.id and t.name = $?)", filters.tag);
  if (filters.sponsor) add("exists (select 1 from sponsorships sp where sp.bill_id = b.id and sp.legislator_id = $?::uuid)", filters.sponsor);
  if (filters.committee) add("exists (select 1 from bill_committees bc where bc.bill_id = b.id and bc.is_current and bc.committee_id = $?::uuid)", filters.committee);
  if (filters.status) add("b.status = $?", filters.status);
  if (filters.house) add("b.house = $?", filters.house);
  if (filters.priority) add("s.priority = $?", filters.priority);
  if (filters.position) add("s.position = $?", filters.position);
  if (filters.fiscal) add("fn.value = $?", filters.fiscal);
  if (filters.governor === "yes") where.push("b.governor_agenda");
  if (filters.governor === "no") where.push("not b.governor_agenda");
  if (filters.watchlist) add("exists (select 1 from watchlist_bills wb where wb.bill_id = b.id and wb.watchlist_id = $?::uuid)", filters.watchlist);

  const clause = where.length ? `where ${where.join(" and ")}` : "";
  const page = Math.max(1, filters.page || 1);
  const count = await db.query<{ n: number }>(
    `select count(*)::int as n
     from bills b
     left join bill_stances s on s.bill_id = b.id
     left join fiscal_notes fn on fn.bill_id = b.id and fn.is_current
     ${clause}`,
    params,
  );
  const rows = await db.query<BillRow>(
    `select b.id, b.bdr_number, b.bill_number, b.title, b.requester, b.house, b.requester_type,
            b.status, b.text_posted, b.governor_agenda,
            b.date_requested::text, b.last_checked::text,
            s.priority, s.position, fn.value as fiscal,
            (select l.name from sponsorships sp join legislators l on l.id = sp.legislator_id
              where sp.bill_id = b.id and sp.role = 'sponsor' order by l.name limit 1) as sponsor,
            (select c.name from bill_committees bc join committees c on c.id = bc.committee_id
              where bc.bill_id = b.id and bc.is_current limit 1) as committee,
            (select array_agg(t.name order by t.name) from bill_issue_tags bt join issue_tags t on t.id = bt.tag_id
              where bt.bill_id = b.id) as tags
     from bills b
     left join bill_stances s on s.bill_id = b.id
     left join fiscal_notes fn on fn.bill_id = b.id and fn.is_current
     ${clause}
     order by case when b.bill_number is null then 1 else 0 end,
              substring(b.bill_number from '^[A-Za-z]+'),
              coalesce(nullif(substring(b.bill_number from '[0-9]+$'), '')::int, 0),
              b.bdr_number
     limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
    params,
  );
  return { rows: rows.rows, total: count.rows[0]?.n ?? 0, page, pages: Math.max(1, Math.ceil((count.rows[0]?.n ?? 0) / PAGE_SIZE)) };
}

export async function getBill(slug: string) {
  const db = getPool();
  const byNumber = !slug.startsWith("bdr-");
  const key = byNumber ? slug : slug.slice(4).replace(/~/g, " ");
  const bill = await db.query(
    `select b.*, s.position, s.priority, s.notes, s.human_edited,
            fn.value as fiscal_value, fn.detail as fiscal_detail
     from bills b
     left join bill_stances s on s.bill_id = b.id
     left join fiscal_notes fn on fn.bill_id = b.id and fn.is_current
     where ${byNumber ? "b.bill_number = $1" : "b.bdr_number = $1"}`,
    [key],
  );
  const row = bill.rows[0];
  if (!row) return null;
  const id = row.id as string;
  const [history, sponsors, committees, tags, hearings, votes, posts, signals, watchlists, volume, sentiment] = await Promise.all([
    db.query(
      `select status, changed_at, source from status_history where bill_id = $1 order by changed_at, status`,
      [id],
    ),
    db.query(
      `select l.id, l.name, l.house, l.party, sp.role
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
      `select h.id, h.starts_at, h.type, h.outcome, h.vote_count, c.name as committee, a.note
       from agenda_items a
       join hearings h on h.id = a.hearing_id
       join committees c on c.id = h.committee_id
       where a.bill_id = $1
       order by h.starts_at`,
      [id],
    ),
    db.query(
      `select v.id, v.outcome, v.yea, v.nay, v.excused, v.absent, v.vote_count, v.taken_at, v.notes,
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
      `select id, title, url, source, signal_date::text, matched, notes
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
  };
}

export async function listLegislators() {
  const db = getPool();
  const result = await db.query(
    `select l.id, l.name, l.house, l.district, l.party, l.leadership_role, l.counties, l.relationship,
            (select count(*)::int from sponsorships sp where sp.legislator_id = l.id) as sponsored
     from legislators l
     order by l.house, l.district nulls last, l.name`,
  );
  return result.rows;
}

export async function getLegislator(id: string) {
  const db = getPool();
  const person = await db.query("select * from legislators where id = $1", [id]);
  if (!person.rows[0]) return null;
  const [bills, seats] = await Promise.all([
    db.query(
      `select b.id, b.bill_number, b.bdr_number, b.title, b.status, sp.role
       from sponsorships sp join bills b on b.id = sp.bill_id
       where sp.legislator_id = $1
       order by case when b.bill_number is null then 1 else 0 end,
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
  ]);
  return {
    person: person.rows[0],
    bills: bills.rows,
    seats: seats.rows.map((row) => ({ ...row, slug: committeeSlug(row.name as string) })),
  };
}

export async function listCommittees() {
  const db = getPool();
  const result = await db.query(
    `select c.id, c.name, c.house, c.meeting_days, c.room,
            (select l.name from committee_memberships m join legislators l on l.id = m.legislator_id
              where m.committee_id = c.id and m.role = 'chair' limit 1) as chair,
            (select count(*)::int from committee_memberships m where m.committee_id = c.id) as members,
            (select count(*)::int from bill_committees bc where bc.committee_id = c.id and bc.is_current) as bills
     from committees c
     order by c.house, c.name`,
  );
  return result.rows.map((row) => ({ ...row, slug: committeeSlug(row.name as string) }));
}

export async function getCommittee(slug: string) {
  const db = getPool();
  const found = await db.query(
    `select * from committees
     where lower(trim(both '-' from regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g'))) = $1`,
    [slug],
  );
  const committee = found.rows[0];
  if (!committee) return null;
  const [members, bills, hearings] = await Promise.all([
    db.query(
      `select l.id, l.name, l.party, l.district, m.role
       from committee_memberships m join legislators l on l.id = m.legislator_id
       where m.committee_id = $1
       order by case m.role when 'chair' then 0 when 'vice_chair' then 1 else 2 end, l.name`,
      [committee.id],
    ),
    db.query(
      `select b.id, b.bill_number, b.bdr_number, b.title, b.status
       from bill_committees bc join bills b on b.id = bc.bill_id
       where bc.committee_id = $1 and bc.is_current
       order by case when b.bill_number is null then 1 else 0 end,
              substring(b.bill_number from '^[A-Za-z]+'),
              coalesce(nullif(substring(b.bill_number from '[0-9]+$'), '')::int, 0),
              b.bdr_number`,
      [committee.id],
    ),
    db.query(
      `select id, starts_at, type, event, outcome from hearings where committee_id = $1 order by starts_at`,
      [committee.id],
    ),
  ]);
  return { committee, members: members.rows, bills: bills.rows, hearings: hearings.rows };
}

export async function calendar(month: string) {
  const db = getPool();
  const [hearings, deadlines] = await Promise.all([
    db.query(
      `select h.id, h.starts_at, h.type, h.event, h.outcome, c.name as committee,
              coalesce(json_agg(json_build_object(
                'bill_number', b.bill_number, 'bdr_number', b.bdr_number, 'title', b.title
              ) order by a.sort_order) filter (where b.id is not null), '[]') as agenda
       from hearings h
       join committees c on c.id = h.committee_id
       left join agenda_items a on a.hearing_id = h.id
       left join bills b on b.id = a.bill_id
       where to_char(h.starts_at at time zone 'America/Los_Angeles', 'YYYY-MM') = $1
       group by h.id, c.name
       order by h.starts_at`,
      [month],
    ),
    db.query(
      `select name, deadline_date::text, description
       from deadlines
       where to_char(deadline_date, 'YYYY-MM') = $1
       order by deadline_date`,
      [month],
    ),
  ]);
  return { hearings: hearings.rows, deadlines: deadlines.rows };
}

export async function changes(day: string | null) {
  const db = getPool();
  const days = await db.query<{ day: string; n: number }>(
    `select to_char(happened_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as day, count(*)::int as n
     from change_log
     group by 1
     order by 1 desc
     limit 21`,
  );
  const selected = day || days.rows[0]?.day || null;
  if (!selected) return { days: [], selected: null, summary: [], rows: [] };
  const [summary, rows] = await Promise.all([
    db.query(
      `select entity_type, action, count(*)::int as n
       from change_log
       where (happened_at at time zone 'America/Los_Angeles')::date = $1::date
       group by 1, 2
       order by n desc`,
      [selected],
    ),
    db.query(
      `select id, happened_at, source, entity_type, entity_label, action, field, old_value, new_value, summary
       from change_log
       where (happened_at at time zone 'America/Los_Angeles')::date = $1::date
       order by case when action = 'import' then 1 else 0 end, happened_at desc
       limit 80`,
      [selected],
    ),
  ]);
  return { days: days.rows, selected, summary: summary.rows, rows: rows.rows };
}
