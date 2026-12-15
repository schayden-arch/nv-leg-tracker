import pg from "pg";
import { purgeIrrelevantNews } from "../lib/news/purge.ts";
import { pgClientConfig } from "./pg-config.mjs";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log(JSON.stringify({ checked: 0, removed: 0, kept: 0, skipped: true }));
  process.exit(0);
}

const client = new pg.Client(pgClientConfig(process.env.DATABASE_URL_UNPOOLED?.trim() || url));
await client.connect();
try {
  const names = (await client.query<{ name: string }>("select name from legislators where name not ilike 'vacant%'")).rows.map((row) => row.name);
  console.log(JSON.stringify(await purgeIrrelevantNews(client, names)));
} finally {
  await client.end();
}
