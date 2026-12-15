import { requirePage } from "@/lib/auth";
import { NewsFeed } from "@/components/news-feed";
import { PageHead } from "@/components/ui";
import { newsFeed } from "@/lib/news/read";

export default async function NewsPage() {
  await requirePage();
  const items = await newsFeed({ limit: 80 });
  return (
    <>
      <PageHead eyebrow="Free sources" title="News" sub="Nevada government and the bills on this desk. The Nevada Independent leads. Sports, crime, and national stories stay out. Summaries come from the scan; otherwise you see the excerpt." />
      <section className="card"><NewsFeed initial={items} title="Latest ranked coverage" /></section>
    </>
  );
}
