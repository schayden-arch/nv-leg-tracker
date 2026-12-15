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
  if (bill && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bill)) {
    return Response.json({ error: "Unknown record" }, { status: 400 });
  }
  return Response.json(await newsFeed({ billId: bill || undefined }), { headers: { "cache-control": "private, no-store" } });
}
