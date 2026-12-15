import { NextResponse } from "next/server";
import { authorized } from "@/lib/ingest";
import { dueReminders } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const tasks = await dueReminders();
  return NextResponse.json({ ok: true, tasks }, { headers: { "cache-control": "private, no-store" } });
}
