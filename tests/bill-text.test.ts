import { execSync } from "node:child_process";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { contentHash, sameContent } from "@/lib/bill-text/hash";
import { NELIS_USER_AGENT, fetchNelisPdf, httpDate } from "@/lib/bill-text/nelis";
import { allowedNelisPdf, billPdfUrl, parseVersion, plannedVersions } from "@/lib/bill-text/parse";
import { itemsToText, stripLineNumbers } from "@/lib/bill-text/text";
import { formatVersionWhen, versionPostedLabel } from "@/lib/format";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = databaseUrl("nvleg_billtext");
const token = "vitest-only-bill-text-token";

beforeAll(async () => {
  await recreateDatabase("nvleg_billtext");
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = token;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  await dropDatabase("nvleg_billtext");
});

function pdf(text: string): Buffer {
  const safe = text.replace(/[()\\]/g, "");
  const stream = `BT /F1 12 Tf 72 720 Td (${safe}) Tj ET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(body));
    body += object;
  }
  const xref = Buffer.byteLength(body);
  let out = `${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) out += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  out += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

describe("bill text versions", () => {
  it("parses NELIS filenames and labels", () => {
    expect(billPdfUrl("SB 105")).toBe("https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf");
    expect(parseVersion("https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf")).toEqual({ label: "Introduced", kind: "introduced", versionN: null });
    expect(parseVersion("As Introduced")).toEqual({ label: "As Introduced", kind: "introduced", versionN: 0 });
    expect(parseVersion("1st Reprint")).toEqual({ label: "1st Reprint", kind: "reprint", versionN: 1 });
    expect(parseVersion("SB105_R1.pdf")).toEqual({ label: "Reprint 1", kind: "reprint", versionN: 1 });
    expect(parseVersion("Reprint 2")).toEqual({ label: "Reprint 2", kind: "reprint", versionN: 2 });
    expect(parseVersion("Amendment 1")).toEqual({ label: "Amendment 1", kind: "amendment", versionN: 1 });
    expect(parseVersion("SB105_EN.pdf")).toEqual({ label: "Enrolled", kind: "enrolled", versionN: null });
    expect(parseVersion("not a version")).toBeNull();
    const plan = plannedVersions("AB1", 2).map((item) => item.url);
    expect(plan).toEqual([
      "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1.pdf",
      "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1_R1.pdf",
      "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1_R2.pdf",
      "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB1_EN.pdf",
    ]);
    expect(allowedNelisPdf("https://archive.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf")).toContain("archive.leg.state.nv.us");
    expect(allowedNelisPdf("http://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf")).toBeNull();
    expect(allowedNelisPdf("https://example.com/SB105.pdf")).toBeNull();
  });

  it("treats an identical sha256 as the same file", () => {
    const first = pdf("Section 1. Telehealth.");
    const second = pdf("Section 1. Telehealth.");
    const third = pdf("Section 2. Something else.");
    expect(sameContent([contentHash(first)], contentHash(second))).toBe(true);
    expect(sameContent([contentHash(first)], contentHash(third))).toBe(false);
  });

  it("keeps line breaks and drops NELIS line numbers", () => {
    const raw = [
      "1  Section 1. Chapter 598 of NRS is hereby amended by adding",
      "2  thereto a new section to read as follows:",
      "3  1. A person shall not sell a plan.",
      "",
      "12",
    ].join("\n");
    expect(stripLineNumbers(raw)).toBe([
      "Section 1. Chapter 598 of NRS is hereby amended by adding",
      "thereto a new section to read as follows:",
      "1. A person shall not sell a plan.",
    ].join("\n"));
    const margin = [
      "PREFILED DECEMBER 14, 2026",
      "Existing law provides for special license plates without1",
      "distinguishing marks for governmental vehicles, including one2",
      "vehicle of the Department of Corrections. Section 1 of this bill3",
      "makes various changes to those plates.4",
      "THE PEOPLE OF THE STATE OF NEVADA, REPRESENTED IN5",
      "(BDR 43-156)",
    ].join("\n");
    expect(stripLineNumbers(margin)).toBe([
      "PREFILED DECEMBER 14, 2026",
      "Existing law provides for special license plates without",
      "distinguishing marks for governmental vehicles, including one",
      "vehicle of the Department of Corrections. Section 1 of this bill",
      "makes various changes to those plates.",
      "THE PEOPLE OF THE STATE OF NEVADA, REPRESENTED IN",
      "(BDR 43-156)",
    ].join("\n"));
    const joined = itemsToText([
      { str: "Section", transform: [1, 0, 0, 1, 72, 700], width: 48 },
      { str: "1.", transform: [1, 0, 0, 1, 130, 700], width: 12 },
      { str: "A", transform: [1, 0, 0, 1, 132, 680], width: 8 },
      { str: "SSEMBLY", transform: [1, 0, 0, 1, 140, 680], width: 42 },
      { str: "Next line", transform: [1, 0, 0, 1, 72, 660], width: 40 },
    ]);
    expect(joined).toBe("Section 1.\nASSEMBLY\nNext line");
  });

  it("extracts text from a PDF", async () => {
    const { extractPdf } = await import("@/lib/bill-text/extract");
    const parsed = await extractPdf(pdf("Section 1. Telehealth licensure."));
    expect(parsed.pageCount).toBe(1);
    expect(parsed.text).toContain("Telehealth licensure");
  });

  it("skips a matching etag and refuses a redirect off NELIS", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(init?.method || "GET");
      const headers = new Headers(init?.headers);
      expect(headers.get("user-agent")).toBe(NELIS_USER_AGENT);
      if (calls.length === 1) {
        return new Response(null, { status: 200, headers: { etag: '"same"', "content-type": "application/pdf" } });
      }
      return new Response(new Uint8Array(pdf("nope")), { status: 200, headers: { "content-type": "application/pdf" } });
    });
    const skipped = await fetchNelisPdf("https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf", {
      etag: '"same"',
      fetchImpl: fetchImpl as typeof fetch,
      sleep: async () => {},
    });
    expect(skipped.status).toBe("not-modified");
    expect(calls).toEqual(["HEAD"]);

    const blocked = await fetchNelisPdf("https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf", {
      fetchImpl: (async () => new Response(null, { status: 302, headers: { location: "https://example.com/SB105.pdf" } })) as typeof fetch,
      sleep: async () => {},
    });
    expect(blocked.status).toBe("error");
  });

  it("stores one row per hash, alerts a watched bill, and ranks the text in search", async () => {
    const { getPool } = await import("@/lib/db");
    const { storeVersion } = await import("@/lib/bill-text/store");
    const { search } = await import("@/lib/queries");
    const db = getPool();
    const bill = (await db.query(
      "insert into bills (bdr_number, bill_number, status, title) values ('84-105', 'SB105', 'Prefiled', 'Telehealth') returning id, bill_number, bdr_number",
    )).rows[0];
    await db.query("insert into bill_stances (bill_id, position) values ($1, 'Watch')", [bill.id]);
    const bytes = pdf("This measure revises telehealth licensure for rural clinics across Nevada.");
    const input = {
      bill,
      label: "Introduced",
      kind: "introduced" as const,
      versionN: null,
      sourceUrl: "https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB105.pdf",
      bytes,
      etag: '"v1"',
      lastModified: "Tue, 15 Dec 2026 16:47:14 GMT",
      sourceModified: new Date("2026-12-15T16:47:14Z"),
      text: "This measure revises telehealth licensure for rural clinics across Nevada.",
      pageCount: 1,
    };
    expect(await storeVersion(input)).toBe("stored");
    expect(await storeVersion({ ...input, label: "As Introduced", versionN: 0 })).toBe("unchanged");
    expect((await db.query("select label from bill_texts where bill_id = $1", [bill.id])).rows[0].label).toBe("As Introduced");
    const rows = await db.query("select count(*)::int as n from bill_texts where bill_id = $1", [bill.id]);
    expect(rows.rows[0].n).toBe(1);
    const alerts = await db.query("select count(*)::int as n from alerts where bill_id = $1 and kind = 'version'", [bill.id]);
    expect(alerts.rows[0].n).toBe(1);
    const changes = await db.query("select summary from change_log where entity_id = $1 and field = 'bill_text'", [bill.id]);
    expect(changes.rows[0].summary).toBe("SB105: Introduced text posted");
    expect(await storeVersion({ ...input, bytes: pdf("A reprint with different bytes."), text: "A reprint with different bytes.", label: "Reprint 1", kind: "reprint", versionN: 1, etag: '"v2"' })).toBe("stored");
    expect((await db.query("select count(*)::int as n from bill_texts where bill_id = $1", [bill.id])).rows[0].n).toBe(2);

    const found = await search("telehealth");
    expect(found.texts[0].label).toBe("SB105");
    expect(found.texts[0].detail.toLowerCase()).toContain("telehealth");
    expect(found.texts[0].detail).toContain("<<");
    expect(found.texts[0].href).toContain("/bills/SB105/text");
    expect(found.texts[0].href).toContain("q=telehealth");
    expect(found.texts[0].rank).toBeGreaterThan(0);
    const quiet = await search("xylophone");
    expect(quiet.texts).toEqual([]);
  });
});

describe("bill text job", () => {
  it("rejects a missing or empty token and does not echo it", async () => {
    const { POST } = await import("@/app/api/jobs/bill-text/route");
    const denied = await POST(new Request("http://localhost/api/jobs/bill-text", { method: "POST", body: "{}" }));
    expect(denied.status).toBe(401);
    expect(JSON.stringify(await denied.json())).not.toContain(token);
    const previous = process.env.INGEST_TOKEN;
    delete process.env.INGEST_TOKEN;
    try {
      const closed = await POST(new Request("http://localhost/api/jobs/bill-text", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: "{}",
      }));
      expect(closed.status).toBe(401);
    } finally {
      process.env.INGEST_TOKEN = previous;
    }
  });

  it("accepts the token, skips the network for an empty push, and rejects a foreign URL", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { POST } = await import("@/app/api/jobs/bill-text/route");
    const ok = await POST(new Request("http://localhost/api/jobs/bill-text", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ scan: false, items: [] }),
    }));
    expect(ok.status).toBe(200);
    const payload = await ok.json();
    expect(payload.ok).toBe(true);
    expect(payload.fetched).toBe(0);
    const foreign = await POST(new Request("http://localhost/api/jobs/bill-text", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ scan: false, items: [{ bill: "SB105", version_label: "Introduced", url: "https://example.com/SB105.pdf" }] }),
    }));
    expect(foreign.status).toBe(200);
    const rejected = await foreign.json();
    expect(rejected.results[0].ok).toBe(false);
    expect(rejected.results[0].error).toMatch(/leg\.state\.nv\.us/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("accepts the NELIS feed array and creates a bill that is not in the desk", async () => {
    const { readFileSync } = await import("node:fs");
    const { POST } = await import("@/app/api/jobs/bill-text/route");
    const { getPool } = await import("@/lib/db");
    const seed = JSON.parse(readFileSync("data/bill-pdf-backfill-2026-12-15.json", "utf8")) as Array<Record<string, unknown>>;
    expect(seed).toHaveLength(214);
    expect(seed.every((entry) => typeof entry.bill_raw === "string" && typeof entry.pdf_url === "string" && typeof entry.version === "string")).toBe(true);
    expect(seed.every((entry) => Array.isArray(entry.versions) && entry.versions.every((version) => typeof version === "object" && version != null && /^\d{4}-\d{2}-\d{2}$/.test(String((version as { posted_date?: string }).posted_date))))).toBe(true);
    expect(JSON.stringify(seed)).not.toMatch(/password|secret|api[_-]?key|postgres:\/\//i);

    const response = await POST(new Request("http://localhost/api/jobs/bill-text", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify([{
        bill: "SB 96",
        bill_raw: "SB96",
        bdr: "17 40",
        bill_key: "13296",
        nelis_url: "https://www.leg.state.nv.us/App/NELIS/REL/84th2027/Bill/13296/Overview",
        pdf_url: "https://example.com/SB96.pdf",
        version: "As Introduced",
        versions: [{ version: "As Introduced", pdf_url: "https://example.com/SB96.pdf", posted_date: null, http_status: 200, pdf_ok: true }],
        text_posted: true,
        checked_at: "2026-12-15T14:31:58-08:00",
        airtable_record_id: "rec-vitest-only",
        on_prefiled_list: false,
        notes: [],
      }]),
    }));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.created).toEqual([expect.objectContaining({ bill: "SB96", bdr: "17 40" })]);
    expect(payload.results[0].ok).toBe(false);
    expect(payload.results[0].error).toMatch(/leg\.state\.nv\.us/);
    const saved = await getPool().query("select bill_number, status, house from bills where bdr_number = '17 40'");
    expect(saved.rows[0]).toEqual({ bill_number: "SB96", status: "Introduced", house: "Senate" });
  });

  it("stores a feed posted_date and shows it on the version picker", async () => {
    expect(formatVersionWhen(httpDate("2026-10-26"))).toBe("Oct 26, 2026");
    expect(versionPostedLabel("As Introduced", httpDate("2026-10-26")?.toISOString(), "2026-12-15T22:44:00.000Z")).toBe("As Introduced · Oct 26, 2026");

    const { syncBillTexts } = await import("@/lib/bill-text/sync");
    const { getPool } = await import("@/lib/db");
    const bytes = pdf("Section 1. This measure was posted on October 26.");
    const url = "https://www.leg.state.nv.us/Session/84th2027/Bills/AB/AB830.pdf";
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (headers.get("if-none-match") === '"posted"') return new Response(null, { status: 304 });
      return new Response(new Uint8Array(bytes), {
        status: 200,
        headers: { "content-type": "application/pdf", etag: '"posted"', "last-modified": "Wed, 28 Oct 2026 15:36:00 GMT" },
      });
    });
    const feed = (posted: string) => [{
      bill: "AB 830",
      bill_raw: "AB830",
      bdr: "99 830",
      bill_key: "19999",
      nelis_url: "https://www.leg.state.nv.us/App/NELIS/REL/84th2027/Bill/19999/Overview",
      pdf_url: url,
      version: "As Introduced",
      versions: [{ version: "As Introduced", pdf_url: url, posted_date: posted, http_status: 200, pdf_ok: true }],
      text_posted: true,
      checked_at: "2026-12-15T14:54:19-08:00",
      airtable_record_id: "rec-posted-date",
      on_prefiled_list: true,
      notes: [],
    }];
    const first = await syncBillTexts({
      scan: false,
      feed: feed("2026-10-26"),
      pauseMs: 0,
      sleep: async () => {},
      fetchImpl: fetchImpl as typeof fetch,
    });
    expect(first.failed).toEqual([]);
    expect(first.results[0].action).toBe("stored");
    const db = getPool();
    const stored = await db.query<{ label: string; source_modified: Date }>(
      "select t.label, t.source_modified from bill_texts t join bills b on b.id = t.bill_id where b.bill_number = 'AB830'",
    );
    expect(stored.rows[0].label).toBe("As Introduced");
    expect(formatVersionWhen(stored.rows[0].source_modified)).toBe("Oct 26, 2026");
    expect(versionPostedLabel("As Introduced", stored.rows[0].source_modified.toISOString(), "2026-12-15T22:44:00.000Z")).toBe("As Introduced · Oct 26, 2026");

    const second = await syncBillTexts({
      scan: false,
      feed: feed("2026-12-14"),
      pauseMs: 0,
      sleep: async () => {},
      fetchImpl: fetchImpl as typeof fetch,
    });
    expect(second.results[0].action).toBe("unchanged");
    const updated = await db.query<{ source_modified: Date }>(
      "select t.source_modified from bill_texts t join bills b on b.id = t.bill_id where b.bill_number = 'AB830'",
    );
    expect(formatVersionWhen(updated.rows[0].source_modified)).toBe("Dec 14, 2026");
    expect(versionPostedLabel(stored.rows[0].label, updated.rows[0].source_modified.toISOString())).toBe("As Introduced · Dec 14, 2026");
  });

  it("brings text in by itself, once per bill, and stays quiet about old text", async () => {
    const { getPool } = await import("@/lib/db");
    const { fetchBillText, fillBillTexts, textCheck } = await import("@/lib/bill-text/auto");
    const db = getPool();
    const add = async (number: string | null, bdr: string) => (await db.query("insert into bills (bdr_number, bill_number, status, title) values ($1, $2, 'Prefiled', 'Test') returning id", [bdr, number])).rows[0].id as string;
    const posted = await add("AB701", "84-701");
    const waiting = await add("AB702", "84-702");
    const request = await add(null, "84-703");
    await db.query("insert into bill_stances (bill_id, position) values ($1, 'Watch')", [posted]);
    const seen: string[] = [];
    let up = true;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const at = String(input);
      seen.push(`${init?.method} ${at.split("/").pop()}`);
      if (!up) throw new Error("no route");
      if (!at.endsWith("/AB701.pdf")) return new Response(null, { status: 404 });
      return new Response(init?.method === "HEAD" ? null : new Uint8Array(pdf("Section 1. Old and posted.")), { status: 200, headers: { "content-type": "application/pdf", "last-modified": "Tue, 01 Dec 2026 16:00:00 GMT" } });
    }) as typeof fetch;
    const options = { fetchImpl, sleep: async () => {}, pauseMs: 0 };
    const textDue = async (id: string) => (await textCheck(id)).due;

    expect(await textDue(posted)).toBe(true);
    expect(await textDue(request)).toBe(false);
    expect(await fetchBillText(request, options)).toBe("not-numbered");
    // Two pages open the same bill: one fetches, the other waits.
    const both = await Promise.all([fetchBillText(posted, options), fetchBillText(posted, options)]);
    expect(both.sort()).toEqual(["stored", "waiting"]);
    expect(seen).toEqual(["HEAD AB701.pdf", "GET AB701.pdf", "HEAD AB701_R1.pdf", "HEAD AB701_EN.pdf"]);
    expect((await db.query("select body from bill_texts where bill_id = $1", [posted])).rows[0].body).toContain("Old and posted");
    expect((await db.query("select count(*)::int as n from alerts where bill_id = $1", [posted])).rows[0].n).toBe(0);
    expect((await db.query("select count(*)::int as n from change_log where entity_id = $1", [posted])).rows[0].n).toBe(0);
    expect(await textCheck(posted)).toEqual({ due: false, last: "stored" });

    await fillBillTexts(options);
    expect(await textDue(waiting)).toBe(false);
    expect((await fillBillTexts(options)).left).toBe(0);

    // When the site cannot be reached, a round stops at the first bill.
    await db.query("delete from app_state where key like 'bill_text_check:%'");
    up = false;
    seen.length = 0;
    expect(await fillBillTexts(options)).toMatchObject({ unreachable: true, stored: 0 });
    expect(new Set(seen.map((line) => line.split(" ")[1])).size).toBe(1);
  });
});
