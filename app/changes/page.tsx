import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { ChangesView } from "@/components/changes-view";
import { PageHead } from "@/components/ui";
import { clampDay, groupFeed } from "@/lib/changes";
import { pacificToday } from "@/lib/format";
import { changeDays, changesForDay, listTrackedChanges, markLastSeen, readLastSeen } from "@/lib/queries";

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ day?: string; all?: string }> }) {
  await requirePage();
  const params = await searchParams;
  const today = pacificToday();
  const selected = clampDay(params.day, today);
  const since = await readLastSeen();
  const [days, rows, feed] = await Promise.all([
    changeDays(),
    changesForDay(selected),
    listTrackedChanges(since, params.all === "1"),
  ]);
  await markLastSeen();
  return (
    <>
      <PageHead eyebrow="Audit" title="What changed" icon="history" sub="Since your last visit, for bills you have a position, a priority, or a list. The chart never opens on a future day." actions={<><Link className="btn btn-primary" href="/inbox">Inbox</Link><Link className="btn" href="/bills">Bills</Link></>} />
      <ChangesView days={days} selected={selected} rows={rows} feed={groupFeed(feed)} all={params.all === "1"} today={today} />
    </>
  );
}
