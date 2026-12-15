-- Alerts for watched bills. Preferences default to on when a kind has no row.

create table alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('hearing', 'status', 'vote', 'amendment', 'version', 'fiscal')),
  bill_id uuid references bills (id) on delete cascade,
  title text not null,
  body text not null,
  href text not null,
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);

create index alerts_created_idx on alerts (created_at desc);

create table alert_prefs (
  kind text primary key,
  enabled boolean not null default true
);
