-- What the daily review recommends for a bill. It never touches bill_stances, which only a person sets.
create table if not exists bill_evaluations (
  bill_id uuid primary key references bills (id) on delete cascade,
  ai_position text check (ai_position in ('Support', 'Oppose', 'Watch', 'Neutral')),
  confidence text check (confidence in ('High', 'Medium', 'Low')),
  based_on text not null default 'title' check (based_on in ('text', 'title')),
  why text,
  points_for jsonb not null default '[]'::jsonb,
  points_against jsonb not null default '[]'::jsonb,
  npri_position text check (npri_position in ('Support', 'Oppose', 'Neutral')),
  npri_url text,
  npri_note text,
  evaluated_at timestamptz not null default now(),
  check (npri_position is null or npri_url is not null)
);
