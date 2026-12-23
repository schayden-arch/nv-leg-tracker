import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { postgresConfig } from "@/lib/pg-config";

const LOCK_ID = 84012027;

export function bootstrapPreview(): boolean {
  const stage = (process.env.APP_STAGE || "").trim();
  const vercel = (process.env.VERCEL_ENV || "").trim();
  return stage === "preview" || vercel === "preview";
}

export function findBootstrapRoot(start = process.cwd()): string | null {
  const seen = new Set<string>();
  let dir = path.resolve(start);
  for (let i = 0; i < 6; i += 1) {
    if (seen.has(dir)) break;
    seen.add(dir);
    if (existsSync(path.join(dir, "scripts", "migrate.mjs")) || existsSync(path.join(dir, "migrations"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export async function bootstrapProductionDatabase(): Promise<void> {
  if ((process.env.NEXT_RUNTIME || "nodejs") !== "nodejs") return;
  if (bootstrapPreview()) return;
  if (!(process.env.DATABASE_URL || "").trim()) return;

  const root = findBootstrapRoot();
  if (!root) {
    console.error("database bootstrap: migrations and scripts are not on this runtime");
    return;
  }

  // The seed scripts take most of a minute. Once a release has run them, later starts skip them.
  const release = releaseMark(root);
  if (await alreadyPrepared(root, release)) return;

  const migrateScript = path.join(root, "scripts", "migrate.mjs");
  if (existsSync(migrateScript)) {
    runNode(root, [migrateScript], "database migrate");
  } else {
    await migrateInProcess(root);
  }

  const postScript = path.join(root, "scripts", "post-migrate.mjs");
  if (existsSync(postScript)) {
    if (runNode(root, [postScript], "database seed")) await withClient((client) => client.query("insert into schema_migrations (name) values ($1) on conflict do nothing", [release]));
  } else {
    console.error("database bootstrap: post-migrate script is not on this runtime");
  }
}

const SEED_INPUTS = ["migrations", "seed", "data", "scripts"];

/** Changes when any migration, seed file or script does, so a new release always runs once. */
export function releaseMark(root: string): string {
  const hash = createHash("sha256");
  const add = (file: string) => {
    if (statSync(file).isDirectory()) for (const name of readdirSync(file).sort()) add(path.join(file, name));
    else hash.update(path.relative(root, file)).update(readFileSync(file));
  };
  for (const name of SEED_INPUTS) if (existsSync(path.join(root, name))) add(path.join(root, name));
  return `release:${hash.digest("hex").slice(0, 32)}`;
}

async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim() || "";
  const { connectionString, ssl } = postgresConfig(url);
  const client = new pg.Client({ connectionString, ssl });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function alreadyPrepared(root: string, release: string): Promise<boolean> {
  const dir = path.join(root, "migrations");
  const files = existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith(".sql")) : [];
  try {
    return await withClient(async (client) => {
      const done = new Set((await client.query("select name from schema_migrations")).rows.map((row) => row.name as string));
      if (!done.has(release) || files.some((file) => !done.has(file))) return false;
      return (await client.query("select 1 from bills limit 1")).rows.length > 0;
    });
  } catch {
    return false; // A new database has no tables yet.
  }
}

function runNode(cwd: string, args: string[], label: string): boolean {
  const result = spawnSync(process.execPath, args, {
    cwd,
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) {
    console.error(`${label} failed`, result.error);
    return false;
  }
  if (result.status !== 0) {
    console.error(`${label} failed with status ${result.status ?? "unknown"}`);
    return false;
  }
  return true;
}

async function migrateInProcess(root: string): Promise<void> {
  const dir = path.join(root, "migrations");
  const files = existsSync(dir)
    ? readdirSync(dir).filter((file) => file.endsWith(".sql")).sort()
    : [];
  if (files.length === 0) {
    console.error("database migrate: no SQL files found");
    return;
  }

  const url = process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim() || "";
  const pool = postgresConfig(url);
  const client = new pg.Client({
    connectionString: pool.connectionString,
    ssl: pool.ssl,
  });
  await client.connect();
  try {
    await client.query("set lock_timeout = '60s'");
    await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set((await client.query("select name from schema_migrations")).rows.map((row) => row.name as string));
    for (const file of files.filter((name) => !done.has(name))) {
      await client.query("begin");
      try {
        await client.query(readFileSync(path.join(dir, file), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
        console.log(`migrate: applied ${file}`);
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
    console.log("migrate: up to date");
  } finally {
    await client.end();
  }
}
