import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BillReader } from "@/components/bill-reader";
import { RecordCrumb } from "@/components/record-crumb";
import { requirePage } from "@/lib/auth";
import { billHref, billLabel, billSlug } from "@/lib/format";
import { BillTextFetch } from "@/components/bill-text-fetch";
import { textCheck } from "@/lib/bill-text/auto";
import { billSpot, getBill } from "@/lib/queries";

export default async function BillTextPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<{ q?: string }> }) {
  await requirePage();
  const { slug } = await params;
  const query = searchParams ? await searchParams : {};
  const data = await getBill(slug);
  if (!data) notFound();
  const bill = data.bill;
  const canonical = billSlug(bill);
  if (slug !== canonical) redirect(`${billHref(bill)}/text`);
  const label = billLabel(bill);
  const [spot, check] = await Promise.all([billSpot(bill.id), textCheck(bill.id)]);
  return (
    <>
      <RecordCrumb title="Text" parentLabel={label} parentHref={billHref(bill)} bill={{ here: billHref(bill), spot, text: true }} />
      <section className="card" id="bill-text">
        <p className="kicker"><Link href={billHref(bill)}>{label}</Link></p>
        <h1 className="bill-name">{bill.title || label}</h1>
        {data.texts.length ? <p><Link className="btn btn-sm" href={`${billHref(bill)}?view=pdf`}>Open the PDF</Link></p> : null}
        <BillTextFetch key={`fetch-${bill.id}`} billId={String(bill.id)} due={check.due} last={check.last} stored={data.texts.length > 0} numbered={Boolean(bill.bill_number)} nelisUrl={bill.nelis_link || null} />
        {data.texts.length ? <BillReader key={bill.id} name={label} billId={String(bill.id)} versions={data.texts} annotations={data.annotations} query={query.q || ""} /> : null}
      </section>
    </>
  );
}
