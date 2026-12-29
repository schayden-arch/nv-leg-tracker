import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/credentials", () => ({ activeHash: async () => process.env.OWNER_PASSWORD_HASH || "", saveHash: async () => {} }));
let sent = new Headers();
vi.mock("next/headers", () => ({
  headers: async () => sent,
  cookies: async () => ({
    get(name: string) {
      const pair = (sent.get("cookie") || "").split("; ").find((part) => part.startsWith(`${name}=`));
      return pair ? { name, value: pair.slice(name.length + 1) } : undefined;
    },
  }),
}));

const props = {
  params: Promise.resolve({ slug: "ab1", id: "00000000-0000-4000-8000-000000000001" }),
  searchParams: Promise.resolve({}),
};

const pages = [
  "@/app/page",
  "@/app/desk/page",
  "@/app/bills/page",
  "@/app/bills/[slug]/page",
  "@/app/bills/[slug]/text/page",
  "@/app/calendar/page",
  "@/app/changes/page",
  "@/app/committees/page",
  "@/app/committees/[slug]/page",
  "@/app/legislators/page",
  "@/app/legislators/[id]/page",
  "@/app/news/page",
  "@/app/pages/[id]/page",
  "@/app/projects/page",
  "@/app/projects/[id]/page",
  "@/app/tasks/page",
  "@/app/hearings/[id]/page",
  "@/app/inbox/page",
  "@/app/offline/page",
];

const previous = {
  NODE_ENV: process.env.NODE_ENV,
  ALLOW_DEV_VIEWER: process.env.ALLOW_DEV_VIEWER,
  DATABASE_URL: process.env.DATABASE_URL,
  OWNER_EMAIL: process.env.OWNER_EMAIL,
  OWNER_PASSWORD_HASH: process.env.OWNER_PASSWORD_HASH,
  SESSION_SECRET: process.env.SESSION_SECRET,
  INTERRUPTS: process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS,
};

function setNodeEnv(value: string | undefined) {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
}

afterEach(() => {
  sent = new Headers();
  for (const name of ["OWNER_EMAIL", "OWNER_PASSWORD_HASH", "SESSION_SECRET"] as const) {
    if (previous[name] === undefined) delete process.env[name];
    else process.env[name] = previous[name];
  }
  setNodeEnv(previous.NODE_ENV);
  if (previous.ALLOW_DEV_VIEWER === undefined) delete process.env.ALLOW_DEV_VIEWER;
  else process.env.ALLOW_DEV_VIEWER = previous.ALLOW_DEV_VIEWER;
  if (previous.DATABASE_URL === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previous.DATABASE_URL;
  if (previous.INTERRUPTS === undefined) delete process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS;
  else process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = previous.INTERRUPTS;
});

function production() {
  setNodeEnv("production");
  delete process.env.ALLOW_DEV_VIEWER;
  delete process.env.DATABASE_URL;
  process.env.__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS = "1";
}

async function expectClosed(run: () => Promise<unknown>) {
  try {
    const result = await run();
    expect(result).toBeInstanceOf(Response);
    const response = result as Response;
    expect([401, 403]).toContain(response.status);
    const body = await response.text();
    expect(body.length).toBeLessThan(80);
  } catch (error) {
    const digest = String((error as { digest?: string }).digest || "");
    const status = (error as { status?: number }).status;
    expect(digest.endsWith(";401") || digest.endsWith(";403") || status === 401 || status === 403, digest || String(error)).toBe(true);
  }
}

describe("production access", () => {
  it("rejects the simulated viewer unless local preview is explicitly allowed", async () => {
    production();
    const { requirePerson } = await import("@/lib/auth");
    await expect(requirePerson()).rejects.toMatchObject({ status: 401 });
    process.env.ALLOW_DEV_VIEWER = "1";
    const person = await requirePerson();
    expect(person.simulated).toBe(true);
    expect(person.email).toBe("owner@localhost");
  });

  it("keeps the simulated viewer while developing", async () => {
    setNodeEnv("development");
    delete process.env.ALLOW_DEV_VIEWER;
    const { requirePerson } = await import("@/lib/auth");
    const person = await requirePerson();
    expect(person.simulated).toBe(true);
    expect(person.name).toBe("Local preview");
  });

  it.each(pages)("page %s is closed without a sign in", async (path) => {
    production();
    const page = await import(path);
    let digest = "";
    try {
      await page.default(props);
    } catch (error) {
      digest = String((error as { digest?: string }).digest || "");
    }
    expect(digest.endsWith(";401")).toBe(true);
  });

  it("opens with a signed session, and not with a changed one", async () => {
    production();
    const { hashPassword } = await import("@/lib/password");
    const { createSession, sessionCookieName } = await import("@/lib/session");
    process.env.OWNER_EMAIL = "owner@example.com";
    process.env.OWNER_PASSWORD_HASH = await hashPassword("a long test password");
    process.env.SESSION_SECRET = "x".repeat(40);
    const { requirePerson } = await import("@/lib/auth");
    const token = createSession("owner@example.com", 60);
    sent = new Headers({ cookie: `${sessionCookieName()}=${token}` });
    await expect(requirePerson()).resolves.toMatchObject({ via: "password", email: "owner@example.com" });
    sent = new Headers({ cookie: `${sessionCookieName()}=${token.slice(0, -2)}xx` });
    await expect(requirePerson()).rejects.toMatchObject({ status: 401 });
  });

  it("keeps writes, ingest, and jobs closed without a signed-in viewer", async () => {
    production();
    const request = new Request("http://localhost/api/news");
    const routes: Array<() => Promise<unknown>> = [
      async () => (await import("@/app/api/files/route")).POST(request),
      async () => (await import("@/app/api/push/key/route")).GET(),
      async () => (await import("@/app/api/push/subscribe/route")).POST(request),
      async () => (await import("@/app/api/ingest/bills/route")).POST(request),
      async () => (await import("@/app/api/ingest/legislators/route")).POST(request),
      async () => (await import("@/app/api/ingest/committees/route")).POST(request),
      async () => (await import("@/app/api/ingest/amendments/route")).POST(request),
      async () => (await import("@/app/api/ingest/hearings/route")).POST(request),
      async () => (await import("@/app/api/ingest/news/route")).POST(request),
      async () => (await import("@/app/api/ingest/signals/route")).POST(request),
      async () => (await import("@/app/api/ingest/evaluations/route")).POST(request),
      async () => (await import("@/app/api/ingest/evaluations/route")).GET(request),
      async () => (await import("@/app/api/ingest/social-posts/route")).POST(request),
      async () => (await import("@/app/api/jobs/fetch-news/route")).POST(request),
      async () => (await import("@/app/api/jobs/export/route")).POST(request),
      async () => (await import("@/app/api/jobs/reminders/route")).POST(request),
      async () => (await import("@/app/api/jobs/alerts/route")).POST(request),
      async () => (await import("@/app/api/jobs/bill-text/route")).POST(request),
      async () => (await import("@/app/api/bill-text/fill/route")).POST(),
      async () => (await import("@/app/api/news/fill/route")).POST(request),
      async () => (await import("@/app/api/bills/[id]/text/route")).POST(request, { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000000" }) }),
    ];
    for (const run of routes) await expectClosed(run);
    const { saveTask } = await import("@/lib/workspace-actions");
    const form = new FormData();
    form.set("title", "Guest task");
    await expect(saveTask(form)).resolves.toMatchObject({ ok: false });
  });

  it("keeps every read route closed without a sign in", async () => {
    production();
    const request = new Request("http://localhost/api/news");
    const reads: Array<() => Promise<Response>> = [
      async () => (await import("@/app/api/files/[id]/route")).GET(request, props),
      async () => (await import("@/app/api/news/route")).GET(request),
      async () => (await import("@/app/api/photos/[id]/route")).GET(request, props),
      async () => (await import("@/app/api/reminders/route")).GET(),
      async () => (await import("@/app/api/search/route")).GET(request),
      async () => (await import("@/app/api/calendar/route")).GET(),
      async () => (await import("@/app/api/offline/packet/route")).GET(),
      async () => (await import("@/app/api/next-hearing/route")).GET(request),
      async () => (await import("@/app/api/export/route")).GET(),
      async () => (await import("@/app/api/bill-text/[id]/route")).GET(request, props),
    ];
    for (const run of reads) await expectClosed(run);
  });
});
