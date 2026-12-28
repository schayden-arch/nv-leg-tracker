import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { outletLogo } from "@/lib/news/logos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ domain: string }> }) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return new Response(null, { status: error.status });
    throw error;
  }
  const logo = await outletLogo((await params).domain);
  if (!logo) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=3600" } });
  return new Response(new Uint8Array(logo.bytes), {
    headers: { "content-type": "image/png", "x-content-type-options": "nosniff", "cache-control": "private, max-age=604800, stale-while-revalidate=604800" },
  });
}
