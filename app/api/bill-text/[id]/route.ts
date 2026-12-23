import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { contentDisposition } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return new Response(null, { status: error.status });
    throw error;
  }
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const result = await getPool().query<{ pdf: Buffer; byte_size: number; label: string; bill_number: string }>(
    `select t.pdf, t.byte_size, t.label, b.bill_number
     from bill_texts t
     join bills b on b.id = t.bill_id
     where t.id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return new Response(null, { status: 404 });
  const filename = `${row.bill_number}-${row.label}`.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-") + ".pdf";
  return new Response(new Uint8Array(row.pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-length": String(row.byte_size),
      "content-disposition": contentDisposition(filename, false),
      "content-security-policy": "sandbox",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
