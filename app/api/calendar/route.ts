import { IdentityError } from "@/cursor/identity";
import { requirePerson } from "@/lib/auth";
import { buildIcs } from "@/lib/ics";
import { calendarExport } from "@/lib/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requirePerson();
  } catch (error) {
    if (error instanceof IdentityError) return Response.json({ error: "unauthorized" }, { status: error.status });
    throw error;
  }
  const feed = await calendarExport();
  const body = buildIcs(feed.hearings, [
    ...feed.deadlines.map((item) => ({ id: `deadline-${item.name}`, day: item.day, summary: item.name })),
    ...feed.tasks.map((item) => ({ id: `task-${item.id}`, day: item.day, summary: item.title })),
  ]);
  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": "attachment; filename=\"bill-desk.ics\"",
      "cache-control": "private, no-store",
    },
  });
}
