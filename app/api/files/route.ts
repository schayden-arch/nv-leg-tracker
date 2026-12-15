import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { fileStore, MAX_FILE_BYTES } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OWNERS = new Set(["bill", "project", "page"]);

export async function POST(request: Request) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const form = await request.formData();
  const ownerType = String(form.get("ownerType") || "");
  const ownerId = String(form.get("ownerId") || "");
  const file = form.get("file");
  if (!OWNERS.has(ownerType) || !ownerId || !(file instanceof File)) {
    return Response.json({ error: "Choose a file." }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) return Response.json({ error: "Files are limited to 25 MB." }, { status: 400 });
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
    return Response.json({ error: error instanceof Error ? error.message : "upload failed" }, { status: 400 });
  }
}
