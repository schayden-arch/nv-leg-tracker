import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_guard";
const token = "vitest-only-ingest-token";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_guard", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_guard", { stdio: "pipe" });
}

beforeAll(async () => {
  recreate();
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = token;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  if (process.env.DATABASE_URL === url) {
    const { getPool } = await import("@/lib/db");
    await getPool().end();
  }
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_guard", { stdio: "pipe" });
});

function call(path: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("ingest protection", () => {
  it("rejects human fields on bills, posts, and news, and still stores a scan summary", async () => {
    const bills = await import("@/app/api/ingest/bills/route");
    const posts = await import("@/app/api/ingest/social-posts/route");
    const news = await import("@/app/api/ingest/news/route");
    const created = await bills.POST(call("/api/ingest/bills", { bdrNumber: "99-1", status: "BDR", title: "Guard bill" }));
    expect(created.status).toBe(200);
    for (const field of ["position", "priority", "notes", "tasks", "files", "projects", "pages", "reminder"]) {
      const denied = await bills.POST(call("/api/ingest/bills", { bdrNumber: "99-1", [field]: "no" }));
      expect(denied.status, field).toBe(400);
    }
    const { getPool } = await import("@/lib/db");
    const stance = await getPool().query("select count(*)::int as n from bill_stances where position is not null or priority is not null or notes is not null");
    const tasks = await getPool().query("select count(*)::int as n from tasks");
    const files = await getPool().query("select count(*)::int as n from attachments");
    expect(stance.rows[0].n).toBe(0);
    expect(tasks.rows[0].n).toBe(0);
    expect(files.rows[0].n).toBe(0);

    const posted = await posts.POST(call("/api/ingest/social-posts", {
      url: "https://x.com/example/status/1",
      authorType: "reporter",
      text: "AB104 note",
      sentiment: "positive",
      aiSummary: "A reporter expects the bill to move.",
    }));
    expect(posted.status).toBe(200);
    const withNotes = await posts.POST(call("/api/ingest/social-posts", { url: "https://x.com/example/status/1", notes: "private" }));
    expect(withNotes.status).toBe(400);

    const story = await news.POST(call("/api/ingest/news", {
      url: "https://thenevadaindependent.com/article/guard",
      title: "Guard story",
      sourceType: "news",
      sentiment: "neutral",
      aiSummary: "A neutral two-sentence summary.",
      bdrNumbers: ["99-1"],
    }));
    expect(story.status).toBe(200);
    const blocked = await news.POST(call("/api/ingest/news", {
      url: "https://www.nevadaappeal.com/news/guard",
      canonicalUrl: "https://www.nevadaappeal.com/news/guard",
      title: "Nevada Legislature appeal headline",
      aiSummary: "This must not be stored.",
    }));
    expect(blocked.status).toBe(200);
    const body = await blocked.json();
    expect(body.summaryStored).toBe(false);
    const sports = await news.POST(call("/api/ingest/news", {
      url: "https://example.com/knights",
      title: "Golden Knights forward out indefinitely",
    }));
    expect(sports.status).toBe(400);
    const national = await news.POST(call("/api/ingest/news", {
      url: "https://example.com/comey",
      title: "Judge dismisses case against James Comey",
    }));
    expect(national.status).toBe(400);
    const stored = await getPool().query("select count(*)::int as n from news_items where url in ('https://example.com/knights', 'https://example.com/comey')");
    expect(stored.rows[0].n).toBe(0);
    const human = await news.POST(call("/api/ingest/news", { url: "https://example.com/x", tasks: [{ title: "no" }] }));
    expect(human.status).toBe(400);
  });
});
