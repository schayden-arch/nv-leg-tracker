import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { contentDisposition, fileStore } from "@/lib/storage";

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
  const file = await fileStore().get(id);
  if (!file) return new Response(null, { status: 404 });
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "content-type": file.contentType,
      "content-length": String(file.byteSize),
      "content-disposition": contentDisposition(file.filename, download),
      "content-security-policy": "sandbox",
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
