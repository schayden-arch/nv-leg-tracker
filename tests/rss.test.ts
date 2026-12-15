import { describe, expect, it } from "vitest";
import { parseFeed } from "@/lib/news/rss";

const rss = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title>AB 104 clears committee</title>
    <link>https://thenevadaindependent.com/article/ab-104</link>
    <pubDate>Tue, 02 Dec 2026 15:00:00 GMT</pubDate>
    <dc:creator>Jane Reporter</dc:creator>
    <description>&lt;p&gt;The bill moved.&lt;/p&gt;</description>
  </item>
  <item>
    <title>Roundup - The Nevada Independent</title>
    <link>https://news.google.com/rss/articles/abc</link>
    <pubDate>Wed, 03 Dec 2026 15:00:00 GMT</pubDate>
    <source url="https://thenevadaindependent.com">The Nevada Independent</source>
    <description>A roundup.</description>
  </item>
</channel></rss>`;

describe("rss parser", () => {
  it("reads titles, dates, authors, and a Google News publisher", () => {
    const items = parseFeed(rss);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ url: "https://thenevadaindependent.com/article/ab-104", title: "AB 104 clears committee", excerpt: "The bill moved.", author: "Jane Reporter" });
    expect(items[0].publishedAt).toBe("2026-12-02T15:00:00.000Z");
    expect(items[1].publisherUrl).toBe("https://thenevadaindependent.com");
    expect(items[1].publisherName).toBe("The Nevada Independent");
  });
});
