import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { fillNews } from "@/lib/news/auto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** One short round of the free feeds that are due. `asked=1` is the Refresh button. */
export async function POST(request: Request) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const asked = new URL(request.url).searchParams.get("asked") === "1";
  return Response.json(await fillNews({ asked }), { headers: { "cache-control": "private, no-store" } });
}
