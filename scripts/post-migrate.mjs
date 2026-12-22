import { spawnSync } from "node:child_process";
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

const photos = JSON.parse(await readFile("data/legislator-photos.json", "utf8"));
const db = new pg.Client(pgClientConfig(process.env.DATABASE_URL_UNPOOLED?.trim() || url));
await db.connect();
try {
  let filled = 0;
  for (const row of photos.legislators) {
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

const catchup = spawnSync(process.execPath, ["--experimental-strip-types", "--import", "./scripts/register-catchup.mjs", "scripts/apply-catchup.ts"], {
  stdio: "inherit",
  env: { ...process.env, NODE_NO_WARNINGS: "1" },
});
if (catchup.status !== 0) process.exit(catchup.status ?? 1);

const purge = spawnSync(process.execPath, ["--experimental-strip-types", "--import", "./scripts/register-news.mjs", "scripts/purge-irrelevant-news.ts"], {
  stdio: "inherit",
  env: { ...process.env, NODE_NO_WARNINGS: "1" },
});
if (purge.status !== 0) process.exit(purge.status ?? 1);

const prewarm = spawnSync(process.execPath, ["--experimental-strip-types", "--import", "./scripts/register-catchup.mjs", "scripts/prewarm-photos.ts"], {
  stdio: "inherit",
  env: { ...process.env, NODE_NO_WARNINGS: "1" },
});
if (prewarm.status !== 0) process.exit(prewarm.status ?? 1);
