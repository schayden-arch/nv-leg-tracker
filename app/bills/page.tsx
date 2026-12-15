import { BillsExplorer } from "@/components/bills-explorer";
import { PageHead } from "@/components/ui";
import { parseFilters } from "@/lib/bill-filters";
import { explorerBills, filterOptions } from "@/lib/queries";
import { listViews } from "@/lib/workspace";

export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const [bills, options, views] = await Promise.all([explorerBills(), filterOptions(), listViews("bills")]);
  return (
    <>
      <PageHead eyebrow="84th Session" title="Bills" sub={`${bills.length.toLocaleString()} requests and bills. Filters stay on this page.`} />
      <BillsExplorer bills={bills} tags={options.tags} sponsors={options.sponsors} committees={options.committees} watchlists={options.watchlists} views={views} initial={parseFilters(params)} />
    </>
  );
}
