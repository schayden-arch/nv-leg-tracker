export function migrateOnThisBuild() {
  // Direct migrate commands always run, including a developer machine.
  if (!process.argv.includes("--from-build")) return true;
  const stage = (process.env.APP_STAGE || "").trim();
  const vercel = (process.env.VERCEL_ENV || "").trim();
  // Preview deploys must not open or change the production database.
  if (stage === "preview" || vercel === "preview") return false;
  // Grok Build production builds set neither APP_STAGE nor VERCEL_ENV.
  // Skipping here left the live database empty and crashed the dashboard.
  return true;
}
