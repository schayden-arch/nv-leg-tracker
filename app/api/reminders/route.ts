import { IdentityError } from "@/cursor/identity";
import { requireReader } from "@/lib/auth";
import { dueReminders } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireReader();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const tasks = await dueReminders();
  return Response.json({ tasks }, { headers: { "cache-control": "private, no-store" } });
}
