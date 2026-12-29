import { NextResponse } from "next/server";
import { ingestEvaluations } from "@/lib/evaluations";
import { authorized } from "@/lib/ingest";
import { reviewQueue } from "@/lib/review-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const maxDuration = 120;

/** The bills that need a read, with their digests, the rules and the playbook. Call it until done is true. */
export async function GET(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await reviewQueue(), { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await ingestEvaluations(await request.json());
    const failed = Boolean(result.error);
    return NextResponse.json(result, { status: failed ? 400 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid json";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
