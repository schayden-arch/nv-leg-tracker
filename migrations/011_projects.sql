alter table projects add column if not exists archived_at timestamptz;
alter table projects add column if not exists deleted_at timestamptz;
alter table pages add column if not exists archived_at timestamptz;
alter table pages add column if not exists deleted_at timestamptz;

create table if not exists project_bills (
  project_id uuid not null references projects (id) on delete cascade,
  bill_id uuid not null references bills (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, bill_id)
);

create index if not exists project_bills_bill_idx on project_bills (bill_id);
