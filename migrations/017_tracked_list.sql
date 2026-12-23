-- The Track button uses one list with a fixed name. Every other list is a tag of the owner's.
insert into watchlists (name, description) values ('Tracked', 'Bills tracked with one tap') on conflict (name) do nothing;
