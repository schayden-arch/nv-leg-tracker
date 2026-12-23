import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { BillsExplorer } from "@/components/bills-explorer";
import { PageHead } from "@/components/ui";
import { parseExplorerView, parseFilters } from "@/lib/bill-filters";
import { explorerBills, filterOptions, sessionTimeline } from "@/lib/queries";
import { listViews } from "@/lib/workspace";

export default async function BillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePage();
  const params = await searchParams;
  const query = parseExplorerView(params);
  const [bills, options, views] = await Promise.all([explorerBills(), filterOptions(), listViews("bills")]);
  const events = query.view === "timeline" ? await sessionTimeline() : null;
  return (
    <>
      <PageHead eyebrow="84th Session" title="Bills" icon="scroll" sub={`${bills.length.toLocaleString()} requests and bills. Filters stay on this page.`} actions={<><Link className="btn btn-primary" href="/changes">What changed</Link><Link className="btn" href="/calendar">Calendar</Link></>} />
      <BillsExplorer bills={bills} tags={options.tags} sponsors={options.sponsors} committees={options.committees} watchlists={options.watchlists} views={views} initial={parseFilters(params)} query={query} events={events} />
    </>
  );
}
