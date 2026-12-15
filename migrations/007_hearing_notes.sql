-- A hearing can own one note. Tasks already have hearing_id for the testimony checklist.

alter table documents add column hearing_id uuid references hearings (id) on delete cascade;
alter table documents drop constraint documents_one_owner;
alter table documents add constraint documents_one_owner check (num_nonnulls(bill_id, project_id, page_id, hearing_id) = 1);
create unique index documents_hearing_uidx on documents (hearing_id) where hearing_id is not null;
