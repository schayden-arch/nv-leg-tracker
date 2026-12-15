import { writeFile } from "node:fs/promises";
import { runNewsFetch } from "@/lib/news/fetch";

const report = await runNewsFetch({ budgetMs: 240000, includePerBill: false });
await writeFile("/tmp/news-report.json", JSON.stringify(report, null, 2));
for (const feed of report.feeds) {
  console.log([feed.http ?? "-", String(feed.items).padStart(3, " "), String(feed.linked).padStart(3, " "), feed.error || "ok", feed.name].join("  "));
}
console.log(report.stoppedEarly ? "stopped early" : "finished", report.feeds.length);
