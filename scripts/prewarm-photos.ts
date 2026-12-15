import { getPool } from "../lib/db.ts";
import { prewarmLegislatorPhotos } from "../lib/photos.ts";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log(JSON.stringify({ stored: 0, missed: 0, skipped: true }));
  process.exit(0);
}

try {
  console.log(JSON.stringify(await prewarmLegislatorPhotos()));
} catch (error) {
  console.error(error instanceof Error ? error.message : "photo prewarm failed");
  process.exitCode = 1;
} finally {
  await getPool().end();
}
