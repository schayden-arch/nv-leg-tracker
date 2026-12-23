import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { fetchBillText } from "@/lib/bill-text/auto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gets one bill's PDF. A plain request, not a server action, so a slow download never holds up a note. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const { id } = await params;
  const status = UUID.test(id) ? await fetchBillText(id, { force: new URL(request.url).searchParams.get("again") === "1" }) : null;
  if (!status) return Response.json({ error: "unknown bill" }, { status: 404 });
  return Response.json({ status }, { headers: { "cache-control": "private, no-store" } });
}
