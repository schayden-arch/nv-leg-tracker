import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { fillBillTexts } from "@/lib/bill-text/auto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST() {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  return Response.json(await fillBillTexts(), { headers: { "cache-control": "private, no-store" } });
}
