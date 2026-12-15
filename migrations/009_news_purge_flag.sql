create table if not exists app_flags (
  key text primary key,
  ran_at timestamptz not null default now()
);
