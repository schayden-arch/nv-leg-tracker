import { NewsFeed } from "@/components/news-feed";
import { PageHead } from "@/components/ui";
import { newsFeed } from "@/lib/news/read";

export default async function NewsPage() {
  const items = await newsFeed({ limit: 80 });
  return (
    <>
      <PageHead eyebrow="Free sources" title="News" sub="The Nevada Independent is weighted highest. Summaries come from the scan. This app shows the excerpt when there is no summary." />
      <section className="card"><NewsFeed initial={items} title="Latest ranked coverage" /></section>
    </>
  );
}
