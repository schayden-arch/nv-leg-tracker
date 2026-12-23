import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { search } from "@/lib/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const q = (new URL(request.url).searchParams.get("q") || "").slice(0, 80);
  if (!q.trim()) return Response.json({ bills: [], legislators: [], committees: [], notes: [], tasks: [], projects: [], pages: [], news: [], texts: [] });
  return Response.json(await search(q), { headers: { "cache-control": "private, no-store" } });
}
