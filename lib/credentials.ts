import { getPool } from "@/lib/db";
import { withTable } from "@/lib/login-limit";
import { loginConfig, version } from "@/lib/session";

/**
 * The password hash in force: the one chosen in the app, or OWNER_PASSWORD_HASH when there
 * is none. Replacing the secret drops the chosen one, which is how a lost password is reset.
 * Read fresh each time: a change has to count within the request that made it.
 */
export async function activeHash(): Promise<string> {
  const { passwordHash } = loginConfig();
  try {
    const found = await getPool().query<{ hash: string }>("select hash from owner_password where based_on = $1", [version(passwordHash)]);
    return found.rows[0]?.hash ?? passwordHash;
  } catch (error) {
    if ((error as { code?: string }).code === "42P01") return passwordHash; // Not migrated yet.
    throw error;
  }
}

// The same as migrations/015_owner_password.sql.
const TABLE = `create table if not exists owner_password (
  only_row boolean primary key default true check (only_row), hash text not null,
  based_on text not null, updated_at timestamptz not null default now())`;

export async function saveHash(hash: string): Promise<void> {
  await withTable(TABLE, () => getPool().query(
    `insert into owner_password (hash, based_on) values ($1, $2)
     on conflict (only_row) do update set hash = excluded.hash, based_on = excluded.based_on, updated_at = now()`,
    [hash, version(loginConfig().passwordHash)],
  ));
}
