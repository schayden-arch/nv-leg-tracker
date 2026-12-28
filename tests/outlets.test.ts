import { execSync } from "node:child_process";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPool } from "@/lib/db";
import { iconLinks, outletLogo, privateAddress } from "@/lib/news/logos";
import { knownOutlet, outletFor } from "@/lib/news/outlets";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { enabledSources } from "@/lib/news/sources";
import { visibleCards } from "@/lib/news/view";

describe("outlet labels", () => {
  it("copies published ratings and names who made them", () => {
    expect(outletFor("www.reviewjournal.com", "Las Vegas Review-Journal")).toMatchObject({ scope: "Local", lean: "R", leanText: "Leans R" });
    expect(outletFor("nevadacurrent.com", "Nevada Current")).toMatchObject({ scope: "Local", lean: "D", leanNote: "Rated Left by Media Bias/Fact Check. AllSides says Center." });
    expect(outletFor("thenevadaindependent.com", "The Nevada Independent")).toMatchObject({ scope: "Local", lean: "Center", leanText: "Center" });
    expect(outletFor("apnews.com", "Associated Press")).toMatchObject({ scope: "National", lean: "D" });
    expect(outletFor("foxnews.com", "Fox News")).toMatchObject({ scope: "National", lean: "R" });
  });

  it("gives an unrated outlet no lean, and a stranger no label at all", () => {
    expect(outletFor("thisisreno.com", "This Is Reno")).toMatchObject({ scope: "Local", lean: null });
    expect(outletFor("gov.nv.gov", "Office of the Governor")).toMatchObject({ scope: "Local", lean: null });
    expect(outletFor("carsonvalleytimes.example", "Nevada Valley Times")).toMatchObject({ scope: "Local", lean: null });
    expect(outletFor("idahostatesman.com", "Idaho Statesman")).toMatchObject({ scope: null, lean: null });
    expect(outletFor("x.com", "@nevadareporter", "social")).toMatchObject({ scope: null, lean: null });
    expect(outletFor("notapnews.com", "Not AP")).toMatchObject({ scope: null });
  });

  it("knows whether every outlet this desk reads is local", () => {
    for (const source of enabledSources()) if (!source.aggregator || source.domain) expect(outletFor(source.domain, source.name).scope, source.name).toBe("Local");
  });

  it("ships a real logo for every outlet this desk reads", () => {
    for (const source of enabledSources()) {
      if (source.aggregator && !source.domain) continue;
      const { logo } = outletFor(source.domain, source.name);
      expect(logo, source.name).not.toBeNull();
    }
    for (const file of readdirSync("public/outlets")) expect(outletFor(file.replace(/\.webp$/, ""), "").logo).toBe(`/outlets/${file}`);
    expect(outletFor("www.gov.nv.gov", "Governor").logo).toBe("/outlets/nv.gov.webp");
    expect(outletFor("x.com", "@reporter", "social").logo).toBe("/outlets/x.com.webp");
    expect(existsSync(`public${outletFor("msnbc.com", "MSNBC").logo}`)).toBe(true);
    expect(outletFor("idahostatesman.com", "Idaho Statesman").logo).toBeNull();
    expect(readFileSync("components/news-feed.tsx", "utf8")).not.toMatch(/slice\(0, 1\)/);
  });

  it("filters by scope or lean", () => {
    const card = (id: string, domain: string) => ({ id, sourceType: "news", sourceName: id, title: id, excerpt: null, summary: null, sentiment: null, outlet: outletFor(domain, id) });
    const cards = [card("rj", "reviewjournal.com"), card("ap", "apnews.com"), card("indy", "thenevadaindependent.com")];
    const base = { type: "", source: "", query: "", sentiment: "", unreadOnly: false, readIds: [] as string[] };
    expect(visibleCards(cards, { ...base, outlet: "Local" }).map((item) => item.id)).toEqual(["rj", "indy"]);
    expect(visibleCards(cards, { ...base, outlet: "National" }).map((item) => item.id)).toEqual(["ap"]);
    expect(visibleCards(cards, { ...base, outlet: "R" }).map((item) => item.id)).toEqual(["rj"]);
    expect(visibleCards(cards, { ...base, outlet: "" })).toHaveLength(3);
  });
});

describe("outlet logos", () => {
  beforeAll(async () => {
    await recreateDatabase("nvleg_outlets");
    process.env.DATABASE_URL = databaseUrl("nvleg_outlets");
    execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: process.env, stdio: "pipe" });
  }, 60000);
  afterAll(async () => {
    await getPool().end();
    await dropDatabase("nvleg_outlets");
  });

  const png = async (size: number) => (await import("sharp")).default({ create: { width: size, height: size, channels: 3, background: "#cc2200" } }).png().toBuffer();
  const body = (bytes: Buffer) => new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png" } });
  const resolve = async () => ["93.184.216.34"];

  it("puts the outlet's phone icon ahead of its tab icon", () => {
    const html = `<link rel="icon" href="/fav.png" sizes="32x32"><link rel='shortcut icon' href='/old.ico'><link href="https://cdn.example.com/t.png?a=1&amp;b=2" rel="apple-touch-icon" sizes="180x180"><link rel="stylesheet" href="/a.css"><link rel="mask-icon" href="/m.svg">`;
    expect(iconLinks(html, "https://example.com/")).toEqual(["https://cdn.example.com/t.png?a=1&b=2", "https://example.com/fav.png", "https://example.com/old.ico"]);
  });

  it("stays off private networks", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "nonsense"]) expect(privateAddress(ip), ip).toBe(true);
    for (const ip of ["93.184.216.34", "2606:4700::1111"]) expect(privateAddress(ip), ip).toBe(false);
  });

  it("fetches once, keeps a small copy, and never visits a site the feed does not carry", async () => {
    const seen: string[] = [];
    const icon = await png(180);
    const fetchImpl = (async (url: string) => {
      seen.push(url);
      if (url === "https://knpr.org/") return new Response(null, { status: 301, headers: { location: "https://www.knpr.org/" } });
      if (url === "https://www.knpr.org/") return new Response(`<head><link rel="apple-touch-icon" href="/touch.png"></head>`);
      if (url === "https://www.knpr.org/touch.png") return body(icon);
      return new Response(null, { status: 404 });
    }) as unknown as typeof fetch;
    const logo = await outletLogo("www.knpr.org", { fetchImpl, resolve });
    const meta = await (await import("sharp")).default(logo!.bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", 96, 96]);
    expect(seen).toEqual(["https://knpr.org/", "https://www.knpr.org/", "https://www.knpr.org/touch.png"]);
    expect((await outletLogo("knpr.org", { fetchImpl, resolve }))?.bytes.equals(logo!.bytes)).toBe(true);
    expect(seen).toHaveLength(3);
    for (const bad of ["evil.example", "localhost", "127.0.0.1", "knpr.org/../x", "knpr.org:8080"]) expect(await outletLogo(bad, { fetchImpl, resolve })).toBeNull();
    expect(seen).toHaveLength(3);
  });

  it("falls back when the outlet refuses, and remembers a miss for a day", async () => {
    const seen: string[] = [];
    const icon = await png(64);
    const fetchImpl = (async (url: string) => {
      seen.push(url);
      return url.startsWith("https://www.google.com/s2/favicons?domain=rgj.com") ? body(icon) : new Response(null, { status: 403 });
    }) as unknown as typeof fetch;
    expect(await outletLogo("rgj.com", { fetchImpl, resolve })).not.toBeNull();
    expect(await outletLogo("ktnv.com", { fetchImpl, resolve })).toBeNull();
    const count = seen.length;
    expect(await outletLogo("ktnv.com", { fetchImpl, resolve })).toBeNull();
    expect(seen).toHaveLength(count);
    expect(await outletLogo("kunr.org", { fetchImpl, resolve: async () => ["10.0.0.5"] })).toBeNull();
    expect(seen).toHaveLength(count);
    expect(knownOutlet("kunr.org")).toBe(true);
  });
});
