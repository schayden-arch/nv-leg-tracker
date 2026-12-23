-- The password chosen inside the app. It counts only while OWNER_PASSWORD_HASH is the one
-- it was chosen under, so a new secret always wins and works as the reset.
create table if not exists owner_password (
  only_row boolean primary key default true check (only_row),
  hash text not null,
  based_on text not null,
  updated_at timestamptz not null default now()
);
