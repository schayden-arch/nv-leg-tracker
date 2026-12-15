import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { fileStore, MAX_FILE_BYTES, publicUploadError } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OWNERS = new Set(["bill", "project", "page"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOO_LARGE = 26 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > TOO_LARGE) {
    return Response.json({ error: "Files are limited to 25 MB." }, { status: 413 });
  }
  const form = await request.formData();
  const ownerType = String(form.get("ownerType") || "");
  const ownerId = String(form.get("ownerId") || "");
  const file = form.get("file");
  if (!OWNERS.has(ownerType) || !(file instanceof File)) {
    return Response.json({ error: "Choose a file." }, { status: 400 });
  }
  if (!UUID.test(ownerId)) return Response.json({ error: "Unknown record" }, { status: 400 });
  if (file.size > MAX_FILE_BYTES) return Response.json({ error: "Files are limited to 25 MB." }, { status: 400 });
  const owner = await getPool().query(ownerQuery(ownerType), [ownerId]);
  if ((owner.rowCount ?? 0) === 0) return Response.json({ error: "Unknown record" }, { status: 400 });
  try {
    const stored = await fileStore().put({
      ownerType,
      ownerId,
      filename: file.name,
      contentType: file.type || "application/octet-stream",
      bytes: Buffer.from(await file.arrayBuffer()),
    });
    return Response.json({ ok: true, file: { id: stored.id, filename: stored.filename, contentType: stored.contentType, byteSize: stored.byteSize } });
  } catch (error) {
    return Response.json({ error: publicUploadError(error) }, { status: 400 });
  }
}

function ownerQuery(ownerType: string): string {
  if (ownerType === "bill") return "select 1 from bills where id = $1";
  if (ownerType === "project") return "select 1 from projects where id = $1";
  return "select 1 from pages where id = $1";
}
