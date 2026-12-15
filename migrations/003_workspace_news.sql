-- Human workspace (notes, files, views, tasks, projects) and the news feed.
-- Ingest never writes these tables. Tasks already existed; the new columns are additive.

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('bill', 'project', 'page')),
  owner_id uuid not null,
  blocks jsonb not null default '[]'::jsonb,
  plain_text text not null default '',
  updated_at timestamptz not null default now(),
  unique (owner_type, owner_id)
);

create table if not exists document_versions (
  id bigserial primary key,
  document_id uuid not null references documents (id) on delete cascade,
  blocks jsonb not null,
  plain_text text not null default '',
  saved_at timestamptz not null default now()
);

create index if not exists document_versions_doc_idx on document_versions (document_id, saved_at desc);

create table if not exists attachments (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('bill', 'project', 'page')),
  owner_id uuid not null,
  filename text not null,
  content_type text not null,
  byte_size integer not null check (byte_size > 0 and byte_size <= 26214400),
  storage text not null default 'postgres' check (storage in ('postgres')),
  bytes bytea,
  created_at timestamptz not null default now()
);

create index if not exists attachments_owner_idx on attachments (owner_type, owner_id, created_at desc);

create table if not exists saved_views (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  entity text not null check (entity in ('bills', 'tasks', 'projects')),
  view_type text not null check (view_type in ('table', 'kanban', 'calendar', 'timeline')),
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (entity, name)
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  summary text,
  status text not null default 'Active' check (status in ('Active', 'Paused', 'Done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists pages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects (id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table tasks drop constraint if exists tasks_status_check;
alter table tasks add constraint tasks_status_check check (status is null or status in ('To Do', 'In Progress', 'Blocked', 'Done'));
alter table tasks add column if not exists priority text check (priority is null or priority in ('High', 'Medium', 'Low', 'None'));
alter table tasks add column if not exists reminder_at timestamptz;
alter table tasks add column if not exists notes text;
alter table tasks add column if not exists checklist jsonb not null default '[]'::jsonb;
alter table tasks add column if not exists project_id uuid references projects (id) on delete set null;
alter table tasks add column if not exists sort_order integer not null default 0;
alter table tasks add column if not exists reminder_sent boolean not null default false;

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table social_posts add column if not exists ai_summary text;

create table if not exists news_items (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  canonical_url text,
  source_id text,
  source_name text not null,
  source_domain text,
  source_type text not null check (source_type in ('news', 'press_release', 'op_ed', 'social')),
  author text,
  published_at timestamptz,
  title text,
  excerpt text,
  sentiment text check (sentiment is null or sentiment in ('support', 'oppose', 'neutral', 'mixed')),
  ai_summary text,
  no_ai boolean not null default false,
  source_weight numeric not null default 5,
  engagement jsonb,
  match_kind text check (match_kind is null or match_kind in ('bill_number', 'bdr_number', 'keyword')),
  fetched_at timestamptz not null default now()
);

create unique index if not exists news_items_canonical_idx on news_items (canonical_url) where canonical_url is not null;
create index if not exists news_items_published_idx on news_items (published_at desc nulls last);

create table if not exists news_item_bills (
  news_item_id uuid not null references news_items (id) on delete cascade,
  bill_id uuid not null references bills (id) on delete cascade,
  match text not null check (match in ('bill_number', 'bdr_number', 'keyword')),
  primary key (news_item_id, bill_id)
);

create table if not exists feed_cursors (
  source_id text not null,
  query text not null default '',
  etag text,
  last_modified text,
  fetched_at timestamptz,
  next_due_at timestamptz,
  http_status integer,
  item_count integer,
  error text,
  primary key (source_id, query)
);
