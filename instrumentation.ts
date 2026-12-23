// The import has to sit inside this check. Next also compiles this file for the edge
// runtime, and only drops the Postgres code from that build when the condition wraps it.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { bootstrapProductionDatabase } = await import("./lib/bootstrap-db");
      await bootstrapProductionDatabase();
    } catch (error) {
      console.error("database bootstrap failed", error);
    }
  }
}
