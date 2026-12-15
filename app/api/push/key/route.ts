import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  return Response.json({ publicKey: process.env.VAPID_PUBLIC_KEY || null });
}
