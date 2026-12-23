import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, readSession } from "@/lib/session";
import { safePath } from "@/lib/safe-path";
import { projectFor, PROJECTS } from "@/lib/suite";
import { NAV } from "@/lib/nav";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));

const NAMES = ["OWNER_EMAIL", "OWNER_PASSWORD_HASH", "SESSION_SECRET"] as const;
const before = Object.fromEntries(NAMES.map((name) => [name, process.env[name]]));
let hash = "";

beforeAll(async () => { hash = await hashPassword("a long test password"); });
beforeEach(() => {
  query.mockReset();
  process.env.OWNER_EMAIL = "Owner@Example.com, second@example.com";
  process.env.OWNER_PASSWORD_HASH = hash;
  process.env.SESSION_SECRET = "s".repeat(40);
});
afterAll(() => {
  for (const name of NAMES) {
    if (before[name] === undefined) delete process.env[name];
    else process.env[name] = before[name];
  }
});

describe("password", () => {
  it("accepts the right one and nothing else", async () => {
    expect(await verifyPassword("a long test password", hash)).toBe(true);
    expect(await verifyPassword("a long test Password", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
    expect(await verifyPassword("anything", "")).toBe(false);
    expect(await verifyPassword("anything", "scrypt:x:8:1:a:b")).toBe(false);
  });
});

describe("session", () => {
  const now = Date.parse("2027-02-01T18:00:00Z");
  it("reads back until it expires", () => {
    const token = createSession("owner@example.com", 60, now);
    expect(readSession(token, now)?.email).toBe("owner@example.com");
    expect(readSession(token, now + 61_000)).toBeNull();
  });
  it("refuses edits, other secrets and removed owners", () => {
    const token = createSession("owner@example.com", 60, now);
    const [, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ e: "owner@example.com", x: 9_999_999_999, v: "x" })).toString("base64url");
    expect(readSession(`${forged}.${signature}`, now)).toBeNull();
    expect(readSession("junk", now)).toBeNull();
    process.env.OWNER_EMAIL = "second@example.com";
    expect(readSession(token, now)).toBeNull();
    process.env.OWNER_EMAIL = "owner@example.com";
    process.env.SESSION_SECRET = "t".repeat(40);
    expect(readSession(token, now)).toBeNull();
  });
  it("ends when the password changes", async () => {
    const token = createSession("owner@example.com", 60, now);
    process.env.OWNER_PASSWORD_HASH = await hashPassword("a different password");
    expect(readSession(token, now)).toBeNull();
  });
  it("stays off with a short secret", () => {
    const token = createSession("owner@example.com", 60, now);
    process.env.SESSION_SECRET = "short";
    expect(readSession(token, now)).toBeNull();
  });
});

describe("password chosen in the app", () => {
  it("wins over the secret until the secret changes", async () => {
    const { activeHash, saveHash } = await import("@/lib/credentials");
    const { version } = await import("@/lib/session");
    query.mockResolvedValueOnce({ rows: [{ hash: "scrypt:chosen" }] });
    expect(await activeHash()).toBe("scrypt:chosen");
    expect(query.mock.calls[0][1]).toEqual([version(hash)]);
    query.mockResolvedValueOnce({ rows: [] });
    expect(await activeHash()).toBe(hash);
    query.mockResolvedValueOnce({ rows: [] });
    await saveHash("scrypt:next");
    expect(query.mock.calls[2][1]).toEqual(["scrypt:next", version(hash)]);
  });
  it("falls back before the table exists, and never when the database fails", async () => {
    const { activeHash } = await import("@/lib/credentials");
    query.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "42P01" }));
    expect(await activeHash()).toBe(hash);
    query.mockRejectedValueOnce(new Error("down"));
    await expect(activeHash()).rejects.toThrow("down");
  });
});

describe("return path", () => {
  it("keeps paths on this site", () => {
    expect(safePath("/bills/AB104?tab=text")).toBe("/bills/AB104?tab=text");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/api/export", "javascript:alert(1)", null, ""]) expect(safePath(bad)).toBe("/");
  });
});

describe("lockout", () => {
  it("reports the wait and counts both the address and the total", async () => {
    const { addressKey, lockedMinutes, recordFailure } = await import("@/lib/login-limit");
    const key = addressKey(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
    expect(key).not.toContain("203.0.113.9");
    query.mockResolvedValueOnce({ rows: [{ left: 14 }] });
    expect(await lockedMinutes(key)).toBe(14);
    query.mockResolvedValue({ rows: [] });
    await recordFailure(key);
    expect(query.mock.calls.slice(1).map((call) => call[1][0])).toEqual([key, "everywhere"]);
  });
});

describe("a database that missed a migration", () => {
  it("makes the table and goes on", async () => {
    const { lockedMinutes } = await import("@/lib/login-limit");
    query.mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "42P01" }));
    query.mockResolvedValue({ rows: [] });
    expect(await lockedMinutes("ip:x")).toBe(0);
    expect(query.mock.calls[1][0]).toContain("create table if not exists login_attempts");
  });
});

describe("projects", () => {
  it("knows which project a page belongs to", () => {
    expect(projectFor("/")).toBeNull();
    expect(projectFor("/bills/AB104")?.id).toBe("bill-desk");
    for (const item of NAV.flatMap((group) => group.items)) expect(projectFor(item.href)?.id, item.href).toBe("bill-desk");
    expect(new Set(PROJECTS.flatMap((project) => project.routes)).size).toBe(PROJECTS.flatMap((project) => project.routes).length);
  });
});
