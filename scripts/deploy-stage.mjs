export function migrateOnThisBuild() {
  if (!process.argv.includes("--from-build")) return true;
  const stage = (process.env.APP_STAGE || "").trim();
  const vercel = (process.env.VERCEL_ENV || "").trim();
  return stage === "production" || vercel === "production";
}
