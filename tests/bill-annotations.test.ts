import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { databaseUrl, dropDatabase, recreateDatabase } from "./db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { anchorSelection, flattenLines, reanchor } from "@/lib/bill-text/anchor";
import { wordDiff } from "@/lib/bill-text/diff";
import { linesFromItems } from "@/lib/bill-text/text";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = databaseUrl("nvleg_ann");

beforeAll(async () => {
  await recreateDatabase("nvleg_ann");
  process.env.DATABASE_URL = url;
  process.env.INGEST_TOKEN = "vitest-only-ingest-token";
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  await dropDatabase("nvleg_ann");
});

const introduced = [
  { page: 3, line: 1, text: "Section 2. Counties may appoint a full-time county commissioner." },
  { page: 3, line: 4, text: "The board shall publish the salary each year." },
  { page: 3, line: 9, text: "This section is effective on passage and approval." },
];

const reprint = [
  { page: 4, line: 2, text: "Section 2. Counties may appoint a full-time county commissioner." },
  { page: 4, line: 6, text: "The board shall publish the income each year." },
  { page: 4, line: 8, text: "This section is effective on passage and approval." },
];

function at(lines: typeof introduced, phrase: string) {
  const flat = flattenLines(lines);
  const start = flat.text.indexOf(phrase);
  return anchorSelection(lines, start, start + phrase.length);
}

describe("bill text anchoring", () => {
  it("keeps page and line numbers and section headings from the PDF items", () => {
    const items = [];
    for (let line = 1; line <= 6; line += 1) {
      const y = 700 - line * 16;
      const text = line === 2 ? "Section 2. The fee is ten dollars in 2026." : `Line ${line} stays.`;
      items.push({ str: text, transform: [1, 0, 0, 1, 72, y], width: text.length * 5 });
      items.push({ str: String(line), transform: [1, 0, 0, 1, 540, y], width: 8 });
    }
    items.push({ str: "- 3 -", transform: [1, 0, 0, 1, 280, 40], width: 24 });
    const lines = linesFromItems(items, 1);
    expect(lines.find((line) => line.text.includes("Section 2"))).toMatchObject({ page: 3, line: 2, text: "Section 2. The fee is ten dollars in 2026." });
    expect(lines.every((line) => line.line != null)).toBe(true);
    expect(lines.some((line) => line.text.includes("- 3 -"))).toBe(false);
  });

  it("re anchors a quote on a reprint and orphans one that disappeared", () => {
    const salary = at(introduced, "salary");
    expect(salary.pageStart).toBe(3);
    expect(salary.lineStart).toBe(4);
    expect(salary.sectionLabel).toBe("Sec. 2");
    const moved = reanchor(reprint, salary);
    expect(moved.status).toBe("changed");
    expect(moved.anchor.pageStart).toBe(4);
    expect(moved.newQuote).toContain("income");
    const same = reanchor(reprint, at(reprint, "full-time county commissioner"));
    expect(same.status).toBe("anchored");
    expect(same.anchor.lineStart).toBe(2);
    const gone = reanchor([{ page: 1, line: 1, text: "This reprint is about water rights only." }], salary);
    expect(gone.status).toBe("orphaned");
  });

  it("diffs added and removed words", () => {
    const tokens = wordDiff("The fee is ten dollars.", "The fee is twenty dollars.");
    expect(tokens.some((token) => token.op === "del" && token.text === "ten")).toBe(true);
    expect(tokens.some((token) => token.op === "add" && token.text === "twenty")).toBe(true);
    expect(tokens.some((token) => token.op === "same" && token.text.includes("fee"))).toBe(true);
    const prefix = Array.from({ length: 800 }, (_, index) => `Line ${index} stays untouched.`).join("\n");
    const long = wordDiff(`${prefix}\nThe fee is ten dollars.`, `${prefix}\nThe fee is twenty dollars.`);
    expect(long.some((token) => token.op === "del" && token.text === "ten")).toBe(true);
    expect(long.some((token) => token.op === "add" && token.text === "twenty")).toBe(true);
    expect(long.filter((token) => token.op !== "same")).toHaveLength(2);
  });

  it("saves, edits, and deletes a highlight without letting a scan touch it", async () => {
    const { getPool } = await import("@/lib/db");
    const { insertAnnotation, updateAnnotationNote, deleteAnnotation } = await import("@/lib/annotations");
    const { reanchorBill } = await import("@/lib/bill-text/reanchor");
    const { search } = await import("@/lib/queries");
    const db = getPool();
    const bill = await db.query(
      `insert into bills (bdr_number, bill_number, status, house, title) values ('20 901', 'SB901', 'Prefiled', 'Senate', 'Annotation bill') returning id`,
    );
    const billId = bill.rows[0].id as string;
    const body = introduced.map((line) => line.text).join("\n");
    const first = await db.query(
      `insert into bill_texts (bill_id, label, kind, version_n, source_url, content_hash, byte_size, page_count, pdf, body, lines)
       values ($1, 'As Introduced', 'introduced', 0, 'https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB901.pdf', 'hash-introduced', 12, 3, '\\x25504446', $2, $3::jsonb)
       returning id`,
      [billId, body, JSON.stringify(introduced)],
    );
    const phrase = "salary";
    const { flattenLines } = await import("@/lib/bill-text/anchor");
    const flat = flattenLines(introduced);
    const start = flat.text.indexOf(phrase);
    const id = await insertAnnotation({
      billId,
      versionId: first.rows[0].id as string,
      owner: "owner@localhost",
      color: "yellow",
      charStart: start,
      charEnd: start + phrase.length,
      note: "Check the salary.",
    });
    const saved = await db.query("select quote, page_start, line_start, section_label, note from bill_annotations where id = $1", [id]);
    expect(saved.rows[0].quote).toContain("salary");
    expect(saved.rows[0].page_start).toBe(3);
    expect(saved.rows[0].line_start).toBe(4);
    expect(saved.rows[0].section_label).toBe("Sec. 2");
    expect(await updateAnnotationNote(id, "owner@localhost", "Revised salary note.")).toBe(true);
    expect(await updateAnnotationNote(id, "someone-else@localhost", "nope")).toBe(false);

    const second = await db.query(
      `insert into bill_texts (bill_id, label, kind, version_n, source_url, content_hash, byte_size, page_count, pdf, body, lines)
       values ($1, '1st Reprint', 'reprint', 1, 'https://www.leg.state.nv.us/Session/84th2027/Bills/SB/SB901_R1.pdf', 'hash-reprint', 12, 4, '\\x25504446', $2, $3::jsonb)
       returning id`,
      [billId, reprint.map((line) => line.text).join("\n"), JSON.stringify(reprint)],
    );
    await reanchorBill(billId, "SB901", second.rows[0].id as string, reprint);
    const moved = await db.query("select status, page_start, line_start, quote, new_quote from bill_annotations where id = $1", [id]);
    expect(moved.rows[0].status).toBe("changed");
    expect(moved.rows[0].page_start).toBe(4);
    expect(moved.rows[0].quote).toContain("salary");
    expect(moved.rows[0].new_quote).toContain("income");
    const alerts = await db.query("select title from alerts where bill_id = $1 and kind = 'annotation'", [billId]);
    expect(alerts.rows).toHaveLength(1);
    await reanchorBill(billId, "SB901", second.rows[0].id as string, reprint);
    const again = await db.query("select count(*)::int as n from alerts where bill_id = $1 and kind = 'annotation'", [billId]);
    expect(again.rows[0].n).toBe(1);

    await reanchorBill(billId, "SB901", second.rows[0].id as string, [{ page: 1, line: 1, text: "This reprint is about water rights only." }]);
    const orphan = await db.query("select status, page_start, line_start, quote, note from bill_annotations where id = $1", [id]);
    expect(orphan.rows[0].status).toBe("orphaned");
    expect(orphan.rows[0].page_start).toBe(4);
    expect(orphan.rows[0].quote).toContain("salary");
    expect(orphan.rows[0].note).toBe("Revised salary note.");

    const found = await search("commissioner");
    const hit = found.texts.find((item) => item.href.includes("#p3-l1"));
    expect(hit?.href).toContain("/bills/SB901/text");
    expect(hit?.href).toContain("q=commissioner");

    const ingest = readFileSync("lib/ingest.ts", "utf8");
    expect(ingest).not.toContain("bill_annotations");
    const bills = await import("@/app/api/ingest/bills/route");
    const updated = await bills.POST(new Request("http://localhost/api/ingest/bills", {
      method: "POST",
      headers: { authorization: "Bearer vitest-only-ingest-token", "content-type": "application/json" },
      body: JSON.stringify({ bdrNumber: "20 901", title: "Annotation bill revised" }),
    }));
    expect(updated.status).toBe(200);
    const denied = await bills.POST(new Request("http://localhost/api/ingest/bills", {
      method: "POST",
      headers: { authorization: "Bearer vitest-only-ingest-token", "content-type": "application/json" },
      body: JSON.stringify({ bdrNumber: "20 901", highlights: [{ color: "pink" }] }),
    }));
    expect(denied.status).toBe(400);
    const kept = await db.query("select count(*)::int as n from bill_annotations where bill_id = $1", [billId]);
    expect(kept.rows[0].n).toBe(1);

    const { saveHighlight, saveAnnotationNote, removeAnnotation } = await import("@/lib/annotation-actions");
    delete process.env.CURSOR_APP_ID;
    delete process.env.VERCEL;
    const line = flat.text.indexOf("effective on passage");
    const created = await saveHighlight({
      billId,
      versionId: first.rows[0].id as string,
      color: "blue",
      charStart: line,
      charEnd: line + "effective on passage".length,
      note: "Line note",
    });
    expect(created).toMatchObject({ ok: true });
    const rows = await db.query("select id from bill_annotations where bill_id = $1 and color = 'blue'", [billId]);
    expect(await saveAnnotationNote(rows.rows[0].id as string, billId, "Updated line note")).toMatchObject({ ok: true });
    expect(await removeAnnotation(id, billId)).toMatchObject({ ok: true });
    const left = await db.query("select count(*)::int as n from bill_annotations where id = $1", [id]);
    expect(left.rows[0].n).toBe(0);
    expect(await deleteAnnotation(rows.rows[0].id as string, "owner@localhost")).toBe(true);
  });
});
