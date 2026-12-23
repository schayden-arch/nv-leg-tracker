import { createHash } from "node:crypto";
import { getPool } from "@/lib/db";

export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 15;
/** Every address counts toward this one, so rotating addresses does not help a guesser. */
export const MAX_FAILURES_EVERYWHERE = 60;

export function addressKey(headers: Headers): string {
  const address = headers.get("x-real-ip") || headers.get("x-forwarded-for")?.split(",")[0] || "local";
  return `ip:${createHash("sha256").update(address.trim()).digest("base64url").slice(0, 24)}`;
}

/** Runs a login query, first making the table if this database missed the migration. */
export async function withTable<T>(sql: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if ((error as { code?: string }).code !== "42P01") throw error;
    await getPool().query(sql);
    return run();
  }
}

// The same as migrations/014_login_attempts.sql.
const TABLE = `create table if not exists login_attempts (
  key text primary key, failures integer not null default 0,
  window_start timestamptz not null default now(), locked_until timestamptz)`;

const LIMITS = (key: string) => [[key, MAX_FAILURES], ["everywhere", MAX_FAILURES_EVERYWHERE]] as const;

export async function lockedMinutes(key: string): Promise<number> {
  const result = await withTable(TABLE, () => getPool().query<{ left: number }>(
    `select ceil(extract(epoch from max(locked_until) - now()) / 60)::int as left
     from login_attempts where key = any($1) and locked_until > now()`,
    [[key, "everywhere"]],
  ));
  return result.rows[0]?.left ?? 0;
}

export async function recordFailure(key: string): Promise<void> {
  for (const [name, limit] of LIMITS(key)) {
    await getPool().query(
      `insert into login_attempts (key, failures, window_start) values ($1, 1, now())
       on conflict (key) do update set
         failures = case when login_attempts.window_start < now() - make_interval(mins => $3) then 1 else login_attempts.failures + 1 end,
         window_start = case when login_attempts.window_start < now() - make_interval(mins => $3) then now() else login_attempts.window_start end,
         locked_until = case
           when login_attempts.window_start >= now() - make_interval(mins => $3) and login_attempts.failures + 1 >= $2
           then now() + make_interval(mins => $3) else login_attempts.locked_until end`,
      [name, limit, LOCK_MINUTES],
    );
  }
}

export async function clearFailures(key: string): Promise<void> {
  await getPool().query("delete from login_attempts where key = $1", [key]);
}
