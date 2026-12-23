import { IdentityError } from "@/cursor/identity";
import { requireReader } from "@/lib/auth";
import { exportDesk } from "@/lib/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireReader();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const body = await exportDesk();
  return new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="bill-desk-export.json"',
      "cache-control": "private, no-store",
    },
  });
}
