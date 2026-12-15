alter table legislators add column if not exists photo_source_url text;
alter table legislators add column if not exists photo_checked_at timestamptz;

create table if not exists legislator_photos (
  legislator_id uuid primary key references legislators (id) on delete cascade,
  source_url text not null,
  content_type text not null,
  bytes bytea not null,
  width integer,
  height integer,
  fetched_at timestamptz not null default now()
);
