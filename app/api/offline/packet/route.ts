import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { todayPacket } from "@/lib/packet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  return Response.json(await todayPacket(), { headers: { "cache-control": "private, no-store" } });
}
