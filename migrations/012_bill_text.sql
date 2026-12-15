create table bill_texts (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references bills (id) on delete cascade,
  label text not null,
  kind text not null check (kind in ('introduced', 'reprint', 'amendment', 'enrolled')),
  version_n int,
  source_url text not null,
  fetched_at timestamptz not null default now(),
  content_hash text not null,
  byte_size int not null check (byte_size >= 0),
  page_count int,
  etag text,
  last_modified text,
  source_modified timestamptz,
  pdf bytea not null,
  body text not null default '',
  search_vector tsvector generated always as (to_tsvector('english', coalesce(body, ''))) stored,
  unique (bill_id, content_hash)
);

create index bill_texts_bill_idx on bill_texts (bill_id, fetched_at desc);
create index bill_texts_source_idx on bill_texts (bill_id, source_url);
create index bill_texts_search_idx on bill_texts using gin (search_vector);
