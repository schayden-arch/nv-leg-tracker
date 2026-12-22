export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const stage = (process.env.APP_STAGE || "").trim();
  const vercel = (process.env.VERCEL_ENV || "").trim();
  if (stage === "preview" || vercel === "preview") return;
  if (!(process.env.DATABASE_URL || "").trim()) return;

  const { spawnSync } = await import("node:child_process");
  const migrate = spawnSync(process.execPath, ["scripts/migrate.mjs"], {
    stdio: "inherit",
    env: process.env,
  });
  if (migrate.status !== 0) throw new Error("database migrate failed");

  const post = spawnSync(process.execPath, ["scripts/post-migrate.mjs"], {
    stdio: "inherit",
    env: process.env,
  });
  if (post.status !== 0) throw new Error("database bootstrap failed");
}
