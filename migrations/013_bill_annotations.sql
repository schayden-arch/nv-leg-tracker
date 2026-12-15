alter table bill_texts add column lines jsonb not null default '[]'::jsonb;

create table bill_annotations (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  version_id uuid references bill_texts (id) on delete set null,
  owner text not null,
  color text check (color is null or color in ('yellow', 'green', 'blue', 'pink')),
  page_start int,
  line_start int,
  page_end int,
  line_end int,
  char_start int,
  char_end int,
  quote text not null default '',
  prefix text not null default '',
  suffix text not null default '',
  section_label text,
  note text,
  status text not null default 'anchored' check (status in ('anchored', 'changed', 'orphaned')),
  new_quote text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (color is not null or (note is not null and btrim(note) <> ''))
);

create index bill_annotations_bill_idx on bill_annotations (bill_id, page_start, line_start);

do $$
declare constraint_name text;
begin
  select conname into constraint_name
  from pg_constraint
  where conrelid = 'alerts'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%hearing%';
  if constraint_name is not null then
    execute format('alter table alerts drop constraint %I', constraint_name);
  end if;
end $$;

alter table alerts add constraint alerts_kind_check
  check (kind in ('hearing', 'status', 'vote', 'amendment', 'version', 'fiscal', 'annotation'));
