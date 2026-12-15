import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BillReader } from "@/components/bill-reader";
import { RecordCrumb } from "@/components/record-crumb";
import { requirePage } from "@/lib/auth";
import { billHref, billLabel, billSlug } from "@/lib/format";
import { getBill } from "@/lib/queries";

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
  return (
    <>
      <RecordCrumb title={`${label} text`} />
      <section className="card" id="bill-text">
        <p className="kicker"><Link href={billHref(bill)}>{label}</Link> · Text</p>
        <h1 className="bill-name">{bill.title || label}</h1>
        <p className="muted"><Link href={`${billHref(bill)}?view=pdf`}>Open the PDF view</Link></p>
        <BillReader billId={String(bill.id)} versions={data.texts} annotations={data.annotations} query={query.q || ""} />
      </section>
    </>
  );
}
