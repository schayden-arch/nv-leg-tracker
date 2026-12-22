import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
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

  const migrateScript = path.join(root, "scripts", "migrate.mjs");
  if (existsSync(migrateScript)) {
    runNode(root, [migrateScript], "database migrate");
  } else {
    await migrateInProcess(root);
  }

  const postScript = path.join(root, "scripts", "post-migrate.mjs");
  if (existsSync(postScript)) {
    runNode(root, [postScript], "database seed");
  } else {
    console.error("database bootstrap: post-migrate script is not on this runtime");
  }
}

function runNode(cwd: string, args: string[], label: string): void {
  const result = spawnSync(process.execPath, args, {
    cwd,
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) {
    console.error(`${label} failed`, result.error);
    return;
  }
  if (result.status !== 0) {
    console.error(`${label} failed with status ${result.status ?? "unknown"}`);
  }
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
