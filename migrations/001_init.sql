-- Nevada 84th Session tracker. Org-neutral: no client or firm columns.
-- Position, priority, and bill notes live only on bill_stances.
-- Ingest is not allowed to write that table.

create extension if not exists pgcrypto;

create table legislators (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  name text not null,
  house text check (house is null or house in ('Assembly', 'Senate')),
  district integer,
  party text check (party is null or party in ('Democratic', 'Republican', 'Nonpartisan', 'Vacant')),
  leadership_role text,
  counties text,
  relationship text check (relationship is null or relationship in ('Ally', 'Persuadable', 'Opposed', 'Unknown')),
  staff_contact text,
  nelis_profile text,
  notes text,
  human_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table committees (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  name text not null unique,
  house text check (house is null or house in ('Assembly', 'Senate', 'Joint')),
  meeting_days text,
  room text,
  agenda_link text,
  notes text,
  human_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table committee_memberships (
  id uuid primary key default gen_random_uuid(),
  committee_id uuid not null references committees (id) on delete cascade,
  legislator_id uuid not null references legislators (id) on delete cascade,
  role text not null check (role in ('chair', 'vice_chair', 'member')),
  source text not null default 'import',
  unique (committee_id, legislator_id, role)
);

create index committee_memberships_legislator_idx on committee_memberships (legislator_id);

create table bills (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  bdr_number text not null unique,
  bdr_raw text,
  bill_number text unique,
  title text,
  requester text,
  house text check (house is null or house in ('Assembly', 'Senate', 'Other')),
  requester_type text check (
    requester_type is null or requester_type in (
      'Legislator', 'Committee', 'Governor', 'Agency', 'Local Government', 'Other'
    )
  ),
  status text not null check (
    status in (
      'BDR', 'Prefiled', 'Introduced', 'In Committee', 'Passed Committee',
      'Passed House of Origin', 'In Second House', 'Passed Both', 'Enrolled',
      'Signed', 'Vetoed', 'Died', 'Withdrawn'
    )
  ),
  text_posted boolean not null default false,
  plain_english_summary text,
  pro_business_lens text,
  nelis_link text,
  date_requested date,
  last_checked date,
  governor_agenda boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index bills_status_idx on bills (status);
create index bills_house_idx on bills (house);
create index bills_last_checked_idx on bills (last_checked);

-- Human only. The ingest API has no writer for this table.
create table bill_stances (
  bill_id uuid primary key references bills (id) on delete cascade,
  position text check (
    position is null or position in ('Support', 'Oppose', 'Watch', 'Neutral', 'Undecided')
  ),
  priority text check (
    priority is null or priority in ('High', 'Medium', 'Low', 'None')
  ),
  notes text,
  human_edited boolean not null default false,
  updated_at timestamptz not null default now()
);

create table issue_tags (
  id smallserial primary key,
  name text not null unique
);

insert into issue_tags (name) values
  ('Taxes'),
  ('Business Regulation'),
  ('Insurance and Liability'),
  ('Labor'),
  ('Elections and Voting'),
  ('Energy and Data Centers'),
  ('Guns'),
  ('Education'),
  ('Health Care'),
  ('Immigration'),
  ('Other');

create table bill_issue_tags (
  bill_id uuid not null references bills (id) on delete cascade,
  tag_id smallint not null references issue_tags (id) on delete cascade,
  primary key (bill_id, tag_id)
);

create table fiscal_notes (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  value text not null check (value in ('Yes', 'No', 'Unknown')),
  detail text,
  is_current boolean not null default true,
  source text not null,
  created_at timestamptz not null default now()
);

create unique index fiscal_notes_one_current on fiscal_notes (bill_id) where is_current;

create table sponsorships (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  legislator_id uuid not null references legislators (id) on delete cascade,
  role text not null check (role in ('sponsor', 'cosponsor', 'joint')),
  source text not null default 'import',
  unique (bill_id, legislator_id, role)
);

create index sponsorships_legislator_idx on sponsorships (legislator_id);

create table bill_committees (
  bill_id uuid not null references bills (id) on delete cascade,
  committee_id uuid not null references committees (id) on delete cascade,
  is_current boolean not null default false,
  source text not null default 'import',
  primary key (bill_id, committee_id)
);

create index bill_committees_current_idx on bill_committees (committee_id) where is_current;

create table status_history (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  status text not null,
  changed_at timestamptz not null,
  source text not null,
  unique (bill_id, status, changed_at)
);

create index status_history_bill_idx on status_history (bill_id, changed_at);

create table hearings (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  committee_id uuid not null references committees (id),
  starts_at timestamptz not null,
  type text check (type is null or type in ('Hearing', 'Work Session', 'Floor Vote')),
  event text,
  outcome text,
  vote_count text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (committee_id, starts_at)
);

create index hearings_starts_idx on hearings (starts_at);

create table agenda_items (
  id uuid primary key default gen_random_uuid(),
  hearing_id uuid not null references hearings (id) on delete cascade,
  bill_id uuid not null references bills (id) on delete cascade,
  sort_order integer not null default 0,
  note text,
  unique (hearing_id, bill_id)
);

create table votes (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  hearing_id uuid references hearings (id) on delete set null,
  taken_at timestamptz,
  outcome text,
  yea integer,
  nay integer,
  excused integer,
  absent integer,
  vote_count text,
  notes text,
  created_at timestamptz not null default now(),
  unique (hearing_id, bill_id)
);

create table member_votes (
  id uuid primary key default gen_random_uuid(),
  vote_id uuid not null references votes (id) on delete cascade,
  legislator_id uuid not null references legislators (id),
  vote text not null check (vote in ('yea', 'nay', 'excused', 'absent', 'not_voting')),
  unique (vote_id, legislator_id)
);

create table stakeholders (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  name text not null unique,
  type text check (
    type is null or type in (
      'Business Group', 'Trade Association', 'Advocacy Group', 'Client',
      'Ally', 'Opponent', 'Agency', 'Local Government', 'Other'
    )
  ),
  contact_person text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bill_stakeholders (
  bill_id uuid not null references bills (id) on delete cascade,
  stakeholder_id uuid not null references stakeholders (id) on delete cascade,
  primary key (bill_id, stakeholder_id)
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  title text not null,
  type text check (
    type is null or type in (
      'Testimony', 'Written Testimony', 'Call Member', 'Alert', 'One Pager', 'Other'
    )
  ),
  due_date date,
  owner text,
  status text check (status is null or status in ('To Do', 'In Progress', 'Done')),
  attachment_url text,
  bill_id uuid references bills (id) on delete set null,
  hearing_id uuid references hearings (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table signals (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  url text not null unique,
  title text,
  source text check (source is null or source in ('X', 'News', 'Press Release', 'Other')),
  signal_date date,
  matched boolean not null default false,
  notes text,
  bill_id uuid references bills (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table social_posts (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  author_handle text,
  author_type text not null check (author_type in ('reporter', 'legislator', 'org', 'other')),
  body text,
  posted_at timestamptz,
  likes integer not null default 0,
  reposts integer not null default 0,
  replies integer not null default 0,
  quotes integer not null default 0,
  sentiment text check (sentiment is null or sentiment in ('positive', 'negative', 'neutral')),
  sentiment_score numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index social_posts_posted_idx on social_posts (posted_at);

create table social_post_bills (
  post_id uuid not null references social_posts (id) on delete cascade,
  bill_id uuid not null references bills (id) on delete cascade,
  primary key (post_id, bill_id)
);

create table watchlists (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table watchlist_bills (
  watchlist_id uuid not null references watchlists (id) on delete cascade,
  bill_id uuid not null references bills (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (watchlist_id, bill_id)
);

create table deadlines (
  id uuid primary key default gen_random_uuid(),
  airtable_id text unique,
  name text not null unique,
  deadline_date date not null,
  description text
);

create table change_log (
  id bigserial primary key,
  happened_at timestamptz not null default now(),
  source text not null,
  entity_type text not null,
  entity_id uuid,
  entity_label text,
  action text not null,
  field text,
  old_value jsonb,
  new_value jsonb,
  summary text
);

create index change_log_happened_idx on change_log (happened_at desc);
create index change_log_entity_idx on change_log (entity_type, entity_id);

create unique index change_log_import_once
  on change_log (entity_type, entity_id)
  where source = 'import' and action = 'import';
