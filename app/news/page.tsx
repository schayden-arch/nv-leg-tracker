import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { NewsFeed } from "@/components/news-feed";
import { PageHead } from "@/components/ui";
import { newsFeed } from "@/lib/news/read";

export default async function NewsPage() {
  await requirePage();
  const items = await newsFeed({ limit: 80 });
  return (
    <>
      <PageHead eyebrow="Coverage" title="News" icon="news" sub="Nevada government and the bills on this desk." actions={<><Link className="btn btn-primary" href="/bills">Bills</Link><Link className="btn" href="/changes">What changed</Link></>} />
      <section className="card"><NewsFeed initial={items} title="Latest ranked coverage" /></section>
    </>
  );
}
