import { NextResponse } from "next/server";
import { exportDesk } from "@/lib/export";
import { authorized } from "@/lib/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await exportDesk(), { headers: { "cache-control": "private, no-store" } });
}
