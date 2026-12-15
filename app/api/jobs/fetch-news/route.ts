import { NextResponse } from "next/server";
import { authorized } from "@/lib/ingest";
import { runNewsFetch } from "@/lib/news/fetch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// The Apps platform has no scheduler for an app. An outside scheduler calls this
// with the ingest token. A run stops at the time budget and continues next time.
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const perBill = url.searchParams.get("perBill") !== "0";
  const report = await runNewsFetch({ includePerBill: perBill });
  return NextResponse.json({ ok: true, scheduler: "external", ...report });
}
