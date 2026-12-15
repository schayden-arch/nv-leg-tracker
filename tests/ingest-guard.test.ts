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

  it("rejects notes on every ingest route and keeps scanner notes on scan_notes", async () => {
    const signals = await import("@/app/api/ingest/signals/route");
    const hearings = await import("@/app/api/ingest/hearings/route");
    const posts = await import("@/app/api/ingest/social-posts/route");
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const before = await db.query("select (select count(*)::int from signals) as signals, (select count(*)::int from hearings) as hearings");
    for (const [route, body] of [
      [signals, { url: "https://example.com/signal-private", notes: "private" }],
      [hearings, { committee: "Assembly Commerce and Labor", startsAt: "2027-02-05T16:30:00-08:00", notes: "private", agenda: [{ bdrNumber: "99-1" }] }],
      [hearings, { committee: "Assembly Commerce and Labor", startsAt: "2027-02-05T17:00:00-08:00", votes: [{ bdrNumber: "99-1", notes: "private" }] }],
      [posts, { url: "https://x.com/example/status/private", authorType: "reporter", text: "AB104", notes: "private" }],
    ] as const) {
      const denied = await route.POST(call("/api/ingest", body));
      expect(denied.status).toBe(400);
    }
    const after = await db.query("select (select count(*)::int from signals) as signals, (select count(*)::int from hearings) as hearings");
    expect(after.rows[0]).toEqual(before.rows[0]);
    const saved = await signals.POST(call("/api/ingest/signals", { url: "https://example.com/signal-scan", scanNotes: "BDR missing", source: "News" }));
    expect(saved.status).toBe(200);
    const note = await db.query("select scan_notes from signals where url = 'https://example.com/signal-scan'");
    expect(note.rows[0].scan_notes).toBe("BDR missing");
  });

  it("updates an existing story from a summary, and keeps one row per canonical url", async () => {
    const news = await import("@/app/api/ingest/news/route");
    const { getPool } = await import("@/lib/db");
    const created = await news.POST(call("/api/ingest/news", {
      url: "https://example.com/partial",
      title: "Nevada Legislature calendar",
      aiSummary: "The first summary.",
    }));
    expect(created.status).toBe(200);
    const partial = await news.POST(call("/api/ingest/news", {
      url: "https://example.com/partial",
      aiSummary: "A short update from the scan.",
    }));
    expect(partial.status).toBe(200);
    const row = await getPool().query("select title, ai_summary from news_items where url = 'https://example.com/partial'");
    expect(row.rows[0].title).toBe("Nevada Legislature calendar");
    expect(row.rows[0].ai_summary).toBe("A short update from the scan.");

    const first = await news.POST(call("/api/ingest/news", {
      url: "https://example.com/canon-a",
      canonicalUrl: "https://example.com/canon",
      title: "Nevada Legislature sets a date",
    }));
    const second = await news.POST(call("/api/ingest/news", {
      url: "https://example.com/canon-b",
      canonicalUrl: "https://example.com/canon",
      title: "The legislature meets in Nevada again",
    }));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const count = await getPool().query("select count(*)::int as n from news_items where canonical_url = 'https://example.com/canon'");
    expect(count.rows[0].n).toBe(1);
  });

  it("saves a hearing when one member name is unknown", async () => {
    const hearings = await import("@/app/api/ingest/hearings/route");
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const jane = await db.query("insert into legislators (name) values ('Jane Q. Public') returning id");
    await db.query("insert into legislator_aliases (legislator_id, alias) values ($1, 'J. Q. Public')", [jane.rows[0].id]);
    const saved = await hearings.POST(call("/api/ingest/hearings", {
      committee: "Assembly Commerce and Labor",
      startsAt: "2027-02-05T16:30:00-08:00",
      scanNotes: "Scanner agenda",
      agenda: [{ bdrNumber: "99-1", note: "First item" }],
      votes: [{
        bdrNumber: "99-1",
        yea: 1,
        nay: 0,
        members: [
          { legislator: "Jane Q. Public", vote: "yea" },
          { legislator: "Not A Member", vote: "nay" },
        ],
      }],
    }));
    expect(saved.status).toBe(200);
    const body = await saved.json();
    expect(body.warnings).toContain("unknown member: Not A Member");
    const hearing = await db.query(
      `select h.id, h.scan_notes,
              (select count(*)::int from agenda_items a where a.hearing_id = h.id) as agenda,
              (select count(*)::int from member_votes mv join votes v on v.id = mv.vote_id where v.hearing_id = h.id) as members
       from hearings h
       join committees c on c.id = h.committee_id
       where c.name = 'Assembly Commerce and Labor' and h.starts_at = '2027-02-05T16:30:00-08:00'`,
    );
    expect(hearing.rows[0].scan_notes).toBe("Scanner agenda");
    expect(hearing.rows[0].agenda).toBe(1);
    expect(hearing.rows[0].members).toBe(1);

    const alias = await hearings.POST(call("/api/ingest/hearings", {
      committee: "Assembly Commerce and Labor",
      startsAt: "2027-02-05T18:30:00-08:00",
      votes: [{ bdrNumber: "99-1", members: [{ legislator: "J. Q. Public", vote: "yea" }] }],
    }));
    expect(alias.status).toBe(200);
    expect((await alias.json()).warnings).toEqual([]);
  });

  it("rejects a batch of 201 items", async () => {
    const signals = await import("@/app/api/ingest/signals/route");
    const { getPool } = await import("@/lib/db");
    const before = await getPool().query("select count(*)::int as n from signals");
    const items = Array.from({ length: 201 }, (_, index) => ({ url: `https://example.com/batch-${index}` }));
    const denied = await signals.POST(call("/api/ingest/signals", { items }));
    expect(denied.status).toBe(400);
    expect((await denied.json()).error).toBe("batch is limited to 200 items");
    const after = await getPool().query("select count(*)::int as n from signals");
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });
});
