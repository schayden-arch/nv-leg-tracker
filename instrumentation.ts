export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { bootstrapProductionDatabase } = await import("./lib/bootstrap-db");
    await bootstrapProductionDatabase();
  } catch (error) {
    console.error("database bootstrap failed", error);
  }
}
