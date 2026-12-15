import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const body = await request.json();
  const endpoint = String(body.endpoint || "");
  const p256dh = String(body.keys?.p256dh || "");
  const auth = String(body.keys?.auth || "");
  if (!endpoint || !p256dh || !auth) return Response.json({ error: "incomplete subscription" }, { status: 400 });
  await getPool().query(
    `insert into push_subscriptions (endpoint, p256dh, auth) values ($1, $2, $3)
     on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
    [endpoint, p256dh, auth],
  );
  return Response.json({ ok: true });
}
