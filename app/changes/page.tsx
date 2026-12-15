import { requirePage } from "@/lib/auth";
import { ChangesView } from "@/components/changes-view";
import { PageHead } from "@/components/ui";
import { changeDays, changesForDay } from "@/lib/queries";

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requirePage();
  const { day } = await searchParams;
  const days = await changeDays();
  const selected = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : days.at(-1)?.day || null;
  const rows = selected ? await changesForDay(selected) : [];
  return (
    <>
      <PageHead eyebrow="Audit" title="What changed" sub="Movement that matters: status, hearings, floor votes, news, and notes. The one-time import is not on this chart." />
      <ChangesView days={days} selected={selected} rows={rows} />
    </>
  );
}
