alter table news_items add column if not exists dedupe_key text;
alter table news_items add column if not exists relevant boolean not null default true;

create unique index if not exists news_items_dedupe_key_idx on news_items (dedupe_key);

alter table news_items drop constraint if exists news_items_match_kind_check;
alter table news_items add constraint news_items_match_kind_check
  check (match_kind is null or match_kind in ('bill_number', 'bdr_number', 'keyword', 'pinned'));

alter table news_item_bills drop constraint if exists news_item_bills_match_check;
alter table news_item_bills add constraint news_item_bills_match_check
  check (match in ('bill_number', 'bdr_number', 'keyword', 'pinned'));
