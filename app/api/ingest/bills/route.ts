import { NextResponse } from "next/server";
import { authorized, ingestBills } from "@/lib/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    const result = await ingestBills(body);
    const failed = result && typeof result === "object" && "ok" in result && result.ok === false && "error" in result;
    return NextResponse.json(result, { status: failed ? 400 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid json";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
