import { requirePage } from "@/lib/auth";
import { NewsFeed } from "@/components/news-feed";
import { PageHead } from "@/components/ui";
import { newsFeed } from "@/lib/news/read";

export default async function NewsPage() {
  await requirePage();
  const items = await newsFeed({ limit: 80 });
  return (
    <>
      <PageHead eyebrow="Free sources" title="News" icon="news" sub="Nevada government and the bills on this desk. A Nevada Independent story leads for 36 hours, then it ranks with the rest. Sports, crime, and national stories stay out." />
      <section className="card"><NewsFeed initial={items} title="Latest ranked coverage" /></section>
    </>
  );
}
