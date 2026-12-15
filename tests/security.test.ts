import { execSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";
import { postgresConfig } from "../lib/pg-config";
import { publicUploadError } from "../lib/storage";
import { notificationsGranted } from "../components/pwa";
import { safeMentionHref } from "../lib/note-save";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_files";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_files", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_files", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_files", { stdio: "pipe" });
});

describe("response headers and uploads", () => {
  it("sends a locked-down policy on every route", async () => {
    const rules = await nextConfig.headers?.();
    const headers = Object.fromEntries((rules?.[0].headers || []).map((header) => [header.key, header.value]));
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    const worker = readFileSync("public/sw.js", "utf8");
    expect(worker.includes('"/"')).toBe(false);
    expect(worker.includes("'/'")).toBe(false);
  });

  it("verifies remote certificates and leaves local connections alone", () => {
    const ca = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n";
    expect(postgresConfig("postgres://nvleg:nvleg@localhost:5432/nvleg", ca).ssl).toBeUndefined();
    const remote = postgresConfig("postgres://user:pw@db.example.com/app?sslmode=require", ca);
    expect(remote.ssl).toEqual({ rejectUnauthorized: true, ca: ca.trim() });
    expect(String(remote.connectionString)).not.toContain("sslmode");
    expect(postgresConfig("postgres://user:pw@db.example.com/app", "").ssl).toEqual({ rejectUnauthorized: true });
    expect(scriptSsl("postgres://user:pw@db.example.com/app", ca)).toEqual({ rejectUnauthorized: true, ca: ca.trim() });
    expect(scriptSsl("postgres://nvleg:nvleg@127.0.0.1/nvleg", ca)).toBeNull();
  });

  it("rejects an oversized body before reading it", async () => {
    const { POST } = await import("@/app/api/files/route");
    const request = {
      headers: new Headers({ "content-length": String(26 * 1024 * 1024 + 1) }),
      formData: async () => {
        throw new Error("body was parsed");
      },
    } as unknown as Request;
    const response = await POST(request);
    expect(response.status).toBe(413);
  });

  it("hides database errors and rejects a bad owner, bad text, and a bad news id", async () => {
    expect(publicUploadError(new Error('invalid input syntax for type uuid: "no"'))).toBe("Upload failed.");
    const { POST } = await import("@/app/api/files/route");
    const { GET } = await import("@/app/api/files/[id]/route");
    const { getPool } = await import("@/lib/db");
    const bill = await getPool().query("insert into bills (bdr_number, status) values ('file-1', 'BDR') returning id");
    const billId = bill.rows[0].id as string;

    const missing = await POST(upload("not-a-uuid", new File(["hello"], "note.txt", { type: "text/plain" })));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: "Unknown record" });

    const unknown = await POST(upload("00000000-0000-4000-8000-000000000099", new File(["hello"], "note.txt", { type: "text/plain" })));
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: "Unknown record" });

    const binary = await POST(upload(billId, new File([Uint8Array.from([0xff, 0xfe, 0xfd])], "bad.txt", { type: "text/plain" })));
    expect(binary.status).toBe(400);
    expect((await binary.json()).error).toBe("That file is not valid text.");
    const leftover = await getPool().query("select count(*)::int as n from attachments");
    expect(leftover.rows[0].n).toBe(0);

    const saved = await POST(upload(billId, new File(["hello"], "mémo.txt", { type: "text/plain" })));
    expect(saved.status).toBe(200);
    const id = (await saved.json()).file.id as string;
    const download = await GET(new Request(`http://localhost/api/files/${id}`), { params: Promise.resolve({ id }) });
    expect(download.headers.get("content-security-policy")).toBe("sandbox");
    expect(download.headers.get("content-disposition")).toContain("filename*=UTF-8''m%C3%A9mo.txt");
    expect(download.headers.get("x-content-type-options")).toBe("nosniff");

    const news = await (await import("@/app/api/news/route")).GET(new Request("http://localhost/api/news?bill=not-a-uuid"));
    expect(news.status).toBe(400);
    expect(await news.json()).toEqual({ error: "Unknown record" });
  });

  it("does not read Notification when the browser has none, and drops outside mention links", () => {
    const previous = (globalThis as { Notification?: unknown }).Notification;
    delete (globalThis as { Notification?: unknown }).Notification;
    expect(notificationsGranted()).toBe(false);
    (globalThis as { Notification?: { permission: string } }).Notification = { permission: "granted" };
    expect(notificationsGranted()).toBe(true);
    if (previous === undefined) delete (globalThis as { Notification?: unknown }).Notification;
    else (globalThis as { Notification?: unknown }).Notification = previous;
    expect(safeMentionHref("https://evil.example")).toBeNull();
    expect(safeMentionHref("/bills/ab104")).toBe("/bills/ab104");
  });
});

function scriptSsl(connection: string, ca: string) {
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import { pgClientConfig } from "./scripts/pg-config.mjs";
    const ssl = pgClientConfig(process.argv[1], process.argv[2]).ssl ?? null;
    process.stdout.write(JSON.stringify(ssl));
  `, connection, ca], { cwd: process.cwd(), encoding: "utf8" });
  expect(run.status, run.stderr).toBe(0);
  return JSON.parse(run.stdout);
}

function upload(ownerId: string, file: File) {
  const form = new FormData();
  form.set("ownerType", "bill");
  form.set("ownerId", ownerId);
  form.set("file", file);
  return new Request("http://localhost/api/files", { method: "POST", body: form });
}
