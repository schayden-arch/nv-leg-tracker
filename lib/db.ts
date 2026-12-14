import pg from "pg";

pg.types.setTypeParser(1082, (value) => value);

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function clientConfig(connectionString: string): pg.PoolConfig {
  const connection = connectionString.trim();
  let host = "";
  try {
    host = new URL(connection).hostname.replace(/^\[|\]$/g, "").toLowerCase();
  } catch {
    host = "";
  }
  if (host === "" || LOCAL_HOSTS.has(host) || host.startsWith("/")) {
    return { connectionString: connection, max: 8 };
  }
  const url = new URL(connection);
  for (const key of ["sslmode", "ssl", "sslcert", "sslkey", "sslrootcert"]) {
    url.searchParams.delete(key);
  }
  return { connectionString: url.href, ssl: { rejectUnauthorized: false }, max: 8 };
}

const globalForPg = globalThis as unknown as { pool?: pg.Pool };

export function getPool(): pg.Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!globalForPg.pool) globalForPg.pool = new pg.Pool(clientConfig(url));
  return globalForPg.pool;
}

export async function withTx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const value = await fn(client);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
