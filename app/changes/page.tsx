import { ChangesView } from "@/components/changes-view";
import { PageHead } from "@/components/ui";
import { changeDays, changesForDay } from "@/lib/queries";

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const days = await changeDays();
  const selected = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : days.at(-1)?.day || null;
  const rows = selected ? await changesForDay(selected) : [];
  return (
    <>
      <PageHead eyebrow="Audit" title="What changed" sub="Every import, scan, and hand edit lands here." />
      <ChangesView days={days} selected={selected} rows={rows.map((row) => ({ ...row, happened_at: new Date(row.happened_at).toISOString() }))} />
    </>
  );
}
