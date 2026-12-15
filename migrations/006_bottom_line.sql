-- Move each short stance note into the top of that bill's rich note.
-- The text is whatever the person already saved. This does not insert sample bills.

update documents d
set blocks = jsonb_build_array(
      jsonb_build_object(
        'type', 'paragraph',
        'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Bottom line: ' || btrim(s.notes)))
      )
    ) || coalesce(d.blocks, '[]'::jsonb),
    plain_text = 'Bottom line: ' || btrim(s.notes) || E'\n' || coalesce(d.plain_text, '')
from bill_stances s
where d.bill_id = s.bill_id
  and s.notes is not null
  and btrim(s.notes) <> ''
  and position('Bottom line:' in d.plain_text) = 0;

insert into documents (bill_id, blocks, plain_text)
select s.bill_id,
       jsonb_build_array(jsonb_build_object(
         'type', 'paragraph',
         'content', jsonb_build_array(jsonb_build_object('type', 'text', 'text', 'Bottom line: ' || btrim(s.notes)))
       )),
       'Bottom line: ' || btrim(s.notes)
from bill_stances s
where s.notes is not null
  and btrim(s.notes) <> ''
  and not exists (select 1 from documents d where d.bill_id = s.bill_id);

update bill_stances set notes = null where notes is not null and btrim(notes) <> '';
