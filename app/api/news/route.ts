import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { newsFeed } from "@/lib/news/read";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const bill = new URL(request.url).searchParams.get("bill");
  return Response.json(await newsFeed({ billId: bill || undefined }), { headers: { "cache-control": "private, no-store" } });
}
