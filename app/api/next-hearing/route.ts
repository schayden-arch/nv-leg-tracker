import { IdentityError } from "@/cursor/identity";
import { requireReader } from "@/lib/auth";
import { nextHearing } from "@/lib/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireReader();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const bill = new URL(request.url).searchParams.get("bill");
  return Response.json({ href: await nextHearing(bill) }, { headers: { "cache-control": "private, no-store" } });
}
