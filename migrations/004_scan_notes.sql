alter table hearings rename column notes to scan_notes;
alter table votes rename column notes to scan_notes;
alter table signals rename column notes to scan_notes;

create table if not exists legislator_aliases (
  legislator_id uuid not null references legislators (id) on delete cascade,
  alias text not null,
  primary key (legislator_id, alias)
);

create unique index if not exists legislator_aliases_alias_idx on legislator_aliases (lower(alias));
