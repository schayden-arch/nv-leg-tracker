import pg from "pg";
import { postgresConfig } from "@/lib/pg-config";

pg.types.setTypeParser(1082, (value) => value);

const globalForPg = globalThis as unknown as { pool?: pg.Pool };

export function getPool(): pg.Pool {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!globalForPg.pool) globalForPg.pool = new pg.Pool(postgresConfig(url));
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
