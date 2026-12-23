-- Failed sign ins, so a guesser is locked out. Holds a hash of the address, never the address.
create table if not exists login_attempts (
  key text primary key,
  failures integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);
