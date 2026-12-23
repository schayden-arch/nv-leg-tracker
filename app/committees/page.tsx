import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { CommitteeGrid } from "@/components/committee-grid";
import { PageHead } from "@/components/ui";
import { listCommittees } from "@/lib/queries";

export default async function CommitteesPage() {
  await requirePage();
  const committees = await listCommittees();
  return (
    <>
      <PageHead eyebrow="84th Session" title="Committees" icon="landmark" sub={`${committees.length} standing and interim committees.`} actions={<><Link className="btn btn-primary" href="/calendar">Calendar</Link><Link className="btn" href="/legislators">Legislators</Link></>} />
      <CommitteeGrid committees={committees} />
    </>
  );
}
