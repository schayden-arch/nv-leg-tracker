import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { migrateOnThisBuild } from "./deploy-stage.mjs";
import { pgClientConfig } from "./pg-config.mjs";

if (!migrateOnThisBuild()) {
  console.log("migrate skipped");
  process.exit(0);
}

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log("post-migrate: no DATABASE_URL, nothing to do");
  process.exit(0);
}

const client = new pg.Client(pgClientConfig(process.env.DATABASE_URL_UNPOOLED?.trim() || url));
await client.connect();
let bills = 0;
try {
  bills = (await client.query("select count(*)::int as n from bills")).rows[0].n;
} finally {
  await client.end();
}

// The import resets seed-owned bill fields, so it only runs on an empty database.
if (bills === 0) {
  console.log("post-migrate: empty database, importing seed/");
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/import-seed.mjs"], { stdio: "inherit", env: process.env });
  if (run.status !== 0) process.exit(run.status ?? 1);
} else {
  console.log(`post-migrate: ${bills} bills present, seed import skipped`);
}

let photos = { legislators: [] };
try {
  photos = JSON.parse(await readFile("data/legislator-photos.json", "utf8"));
} catch {
  console.log("post-migrate: photo map missing, skipped");
}
const db = new pg.Client(pgClientConfig(process.env.DATABASE_URL_UNPOOLED?.trim() || url));
await db.connect();
try {
  let filled = 0;
  for (const row of photos.legislators ?? []) {
    if (!row.photo_source_url || !row.airtable_id) continue;
    const result = await db.query(
      "update legislators set photo_source_url = $2 where airtable_id = $1 and photo_source_url is null",
      [row.airtable_id, row.photo_source_url],
    );
    filled += result.rowCount ?? 0;
  }
  console.log(`post-migrate: photo sources filled for ${filled} legislators`);
} finally {
  await db.end();
}

runOptional("scripts/apply-catchup.ts", ["--experimental-strip-types", "--import", "./scripts/register-catchup.mjs", "scripts/apply-catchup.ts"]);
runOptional("scripts/purge-irrelevant-news.ts", ["--experimental-strip-types", "--import", "./scripts/register-news.mjs", "scripts/purge-irrelevant-news.ts"]);
runOptional("scripts/prewarm-photos.ts", ["--experimental-strip-types", "--import", "./scripts/register-catchup.mjs", "scripts/prewarm-photos.ts"]);

function runOptional(file, args) {
  if (!existsSync(file)) {
    console.log(`post-migrate: ${file} missing, skipped`);
    return;
  }
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
