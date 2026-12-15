import { NextResponse } from "next/server";
import { sendAlerts } from "@/lib/alerts";
import { authorized } from "@/lib/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const alerts = await sendAlerts();
  return NextResponse.json({ ok: true, alerts }, { headers: { "cache-control": "private, no-store" } });
}
