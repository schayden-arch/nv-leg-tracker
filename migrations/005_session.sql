-- Session key, hearing-prep tables, owned notes and files, and the indexes the desk queries use.
-- No fixture rows. Existing documents and attachments are backfilled onto the new foreign keys.

create extension if not exists pg_trgm;

alter table bills add column session text not null default '84';
alter table bills drop constraint if exists bills_bill_number_key;
alter table bills drop constraint if exists bills_bdr_number_key;
create unique index bills_session_number_idx on bills (session, bill_number);
create unique index bills_session_bdr_idx on bills (session, bdr_number);

create table amendments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  number text not null,
  house text,
  proposed_by text,
  adopted boolean not null default false,
  adopted_at timestamptz,
  url text,
  unique (bill_id, number)
);

create table bill_versions (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  label text not null,
  posted_at timestamptz,
  url text
);

alter table documents add column bill_id uuid;
alter table documents add column project_id uuid;
alter table documents add column page_id uuid;

update documents set bill_id = owner_id
where owner_type = 'bill' and exists (select 1 from bills b where b.id = documents.owner_id);
update documents set project_id = owner_id
where owner_type = 'project' and exists (select 1 from projects p where p.id = documents.owner_id);
update documents set page_id = owner_id
where owner_type = 'page' and exists (select 1 from pages p where p.id = documents.owner_id);
delete from documents where bill_id is null and project_id is null and page_id is null;

alter table documents
  add constraint documents_bill_fk foreign key (bill_id) references bills (id) on delete cascade,
  add constraint documents_project_fk foreign key (project_id) references projects (id) on delete cascade,
  add constraint documents_page_fk foreign key (page_id) references pages (id) on delete cascade,
  add constraint documents_one_owner check (num_nonnulls(bill_id, project_id, page_id) = 1);
alter table documents drop constraint documents_owner_type_owner_id_key;
alter table documents drop column owner_type;
alter table documents drop column owner_id;
create unique index documents_bill_uidx on documents (bill_id) where bill_id is not null;
create unique index documents_project_uidx on documents (project_id) where project_id is not null;
create unique index documents_page_uidx on documents (page_id) where page_id is not null;

alter table documents add column search_vector tsvector
  generated always as (to_tsvector('english', coalesce(plain_text, ''))) stored;
create index documents_search_idx on documents using gin (search_vector);

alter table attachments add column bill_id uuid;
alter table attachments add column project_id uuid;
alter table attachments add column page_id uuid;

update attachments set bill_id = owner_id
where owner_type = 'bill' and exists (select 1 from bills b where b.id = attachments.owner_id);
update attachments set project_id = owner_id
where owner_type = 'project' and exists (select 1 from projects p where p.id = attachments.owner_id);
update attachments set page_id = owner_id
where owner_type = 'page' and exists (select 1 from pages p where p.id = attachments.owner_id);
delete from attachments where bill_id is null and project_id is null and page_id is null;

alter table attachments
  add constraint attachments_bill_fk foreign key (bill_id) references bills (id) on delete cascade,
  add constraint attachments_project_fk foreign key (project_id) references projects (id) on delete cascade,
  add constraint attachments_page_fk foreign key (page_id) references pages (id) on delete cascade,
  add constraint attachments_one_owner check (num_nonnulls(bill_id, project_id, page_id) = 1);
alter table attachments drop column owner_type;
alter table attachments drop column owner_id;
drop index if exists attachments_owner_idx;
create index attachments_bill_idx on attachments (bill_id, created_at desc);
create index attachments_project_idx on attachments (project_id, created_at desc);
create index attachments_page_idx on attachments (page_id, created_at desc);

alter table bill_stances add column stage text
  check (stage is null or stage in ('Watching', 'Working', 'Ready', 'Done'));

create table legislator_interactions (
  id uuid primary key default gen_random_uuid(),
  legislator_id uuid not null references legislators (id) on delete cascade,
  bill_id uuid references bills (id) on delete set null,
  happened_at timestamptz not null default now(),
  kind text not null,
  summary text not null,
  created_at timestamptz not null default now()
);
create index legislator_interactions_person_idx on legislator_interactions (legislator_id, happened_at desc);

create table bill_legislator_counts (
  bill_id uuid not null references bills (id) on delete cascade,
  legislator_id uuid not null references legislators (id) on delete cascade,
  expected_vote text not null,
  primary key (bill_id, legislator_id)
);

create table app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists news_item_bills_bill_idx on news_item_bills (bill_id);
create index if not exists social_post_bills_bill_idx on social_post_bills (bill_id);
create index if not exists agenda_items_bill_idx on agenda_items (bill_id);
create index if not exists votes_bill_idx on votes (bill_id);
create index if not exists member_votes_legislator_idx on member_votes (legislator_id);
create index if not exists tasks_bill_idx on tasks (bill_id);
create index if not exists tasks_project_idx on tasks (project_id);
create index if not exists signals_bill_idx on signals (bill_id);
create index if not exists watchlist_bills_bill_idx on watchlist_bills (bill_id);
create index if not exists tasks_reminder_due_idx on tasks (reminder_at) where reminder_sent = false;

create index bills_title_trgm_idx on bills using gin (title gin_trgm_ops);
create index bills_requester_trgm_idx on bills using gin (requester gin_trgm_ops);
