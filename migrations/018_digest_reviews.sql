-- Reviews of the digest, with the subject and the version that was read, so every bill is judged the
-- same way and a new version sends the bill back for another read.
alter table bill_evaluations drop constraint if exists bill_evaluations_based_on_check;
alter table bill_evaluations add constraint bill_evaluations_based_on_check check (based_on in ('text', 'digest', 'title'));
alter table bill_evaluations add column if not exists subject text;
alter table bill_evaluations add column if not exists record_side text check (record_side in ('Support', 'Oppose'));
alter table bill_evaluations add column if not exists record_past jsonb not null default '[]'::jsonb;
alter table bill_evaluations add column if not exists read_version text;
