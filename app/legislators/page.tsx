import { requirePage } from "@/lib/auth";
import { PeopleGrid } from "@/components/people";
import { PageHead } from "@/components/ui";
import { listLegislators } from "@/lib/queries";

export default async function LegislatorsPage() {
  await requirePage();
  const people = await listLegislators();
  return (
    <>
      <PageHead eyebrow="84th roster" title="Legislators" icon="users" sub="Official portraits from the Nevada Legislature, with initials where a seat has no photo." />
      <PeopleGrid people={people} />
    </>
  );
}
