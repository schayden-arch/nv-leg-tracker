import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { legislatorPhoto } from "@/lib/photos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return new Response(null, { status: error.status });
    throw error;
  }
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const photo = await legislatorPhoto(id);
  if (!photo) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=3600" } });
  const etag = `"${id.slice(0, 8)}-${photo.fetchedAt.getTime()}"`;
  const headers = {
    "content-type": photo.contentType,
    "cache-control": "private, max-age=604800, stale-while-revalidate=86400",
    etag,
  };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(photo.bytes), { headers });
}
