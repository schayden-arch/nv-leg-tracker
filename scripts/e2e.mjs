import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { chromium } from "playwright-core";
import config from "../playwright.config.mjs";
import { pgClientConfig } from "./pg-config.mjs";

process.loadEnvFile?.(".env.local");

const base = config.baseURL;
const taskTitle = "Phase 6 reminder";
const noteText = "Phase 6 checklist item";
const fileName = "phase6-e2e.pdf";
const reminder = "2027-03-15T09:30";

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("e2e: DATABASE_URL is not set");
  process.exit(1);
}

const db = new pg.Client(pgClientConfig(url));
await db.connect();

const bill = await db.query(
  `select b.id, b.bill_number, s.position, d.id as document_id, d.blocks, d.plain_text
   from bills b
   left join bill_stances s on s.bill_id = b.id
   left join documents d on d.bill_id = b.id
   where upper(b.bill_number) = 'AB104'`,
);
const row = bill.rows[0];
if (!row) {
  console.error("e2e: AB104 is not in the database");
  await db.end();
  process.exit(1);
}
const hearing = await db.query(
  `select h.id
   from hearings h
   join agenda_items a on a.hearing_id = h.id
   where a.bill_id = $1
   order by h.starts_at
   limit 1`,
  [row.id],
);
if (!hearing.rows[0]) {
  console.error("e2e: AB104 has no hearing");
  await db.end();
  process.exit(1);
}

const pdf = path.join(mkdtempSync(path.join(tmpdir(), "nvleg-e2e-")), fileName);
writeFileSync(pdf, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

const browser = await chromium.launch({ executablePath: config.executablePath, headless: config.headless });
const page = await browser.newPage({ viewport: config.viewport });
page.setDefaultTimeout(45000);

async function until(label, check, timeout = 45000) {
  const start = Date.now();
  let detail = "";
  while (Date.now() - start < timeout) {
    try {
      if (await check()) return;
    } catch (error) {
      detail = error instanceof Error ? error.message : String(error);
    }
    await page.waitForTimeout(200);
  }
  throw new Error(detail ? `${label}: ${detail}` : label);
}

try {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  const search = page.getByRole("button", { name: "Search bills, people and pages" });
  await search.waitFor();
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await until("command menu opened", async () => {
    if (await menu.getByRole("combobox").count()) return true;
    await search.click();
    return false;
  });
  await menu.getByRole("combobox").fill("AB104");
  const match = menu.locator("[cmdk-item]").filter({ hasText: "AB104" }).first();
  await match.waitFor();
  await match.click();
  await until("search opened AB104", () => page.url().includes("AB104"));

  const position = page.getByRole("group", { name: "Position" });
  const current = (await position.locator("button.on").textContent())?.trim() || "";
  const next = current === "Support" ? "Oppose" : "Support";
  await position.getByRole("button", { name: next, exact: true }).click();
  await until("position saved", async () => (await position.locator("button.on").textContent())?.trim() === next);

  const note = page.locator("#bill-note");
  await note.locator(".note-toolbar button").nth(3).click();
  await note.locator(".ProseMirror").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(noteText);
  await until("note saved", () => note.getByText("Saved", { exact: false }).count().then((n) => n > 0));

  await page.locator("input[type=file]").setInputFiles(pdf);
  await until("pdf attached", () => page.getByText(fileName).count().then((n) => n > 0));

  const taskForm = page.locator("form.quick-add");
  await taskForm.getByLabel("Task").fill(taskTitle);
  await taskForm.getByLabel("Due date").fill("2027-03-15");
  await taskForm.getByRole("button", { name: "Add" }).click();
  await until("task added on the bill", () => page.getByText(taskTitle).count().then((n) => n > 0));

  await page.goto(`${base}/tasks`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: taskTitle }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByLabel("Reminder").fill(reminder);
  await until("reminder stored", async () => {
    const saved = await db.query("select to_char(reminder_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD\"T\"HH24:MI') as local from tasks where title = $1", [taskTitle]);
    return saved.rows[0]?.local === reminder;
  });

  await page.goto(`${base}/bills/AB104`, { waitUntil: "domcontentloaded" });
  await page.locator("a.hearing-meta").first().click();
  await until("hearing opened", () => page.url().includes("/hearings/"));
  const hearingUrl = page.url();
  await page.reload({ waitUntil: "domcontentloaded" });
  await until("hearing still open after reload", () => page.url() === hearingUrl);

  await page.goto(`${base}/bills/AB104`, { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await until("position persisted", async () => (await page.getByRole("group", { name: "Position" }).locator("button.on").textContent())?.trim() === next);
  await until("note persisted", () => page.locator("#bill-note").getByText(noteText).count().then((n) => n > 0));
  await until("file persisted", () => page.getByText(fileName).count().then((n) => n > 0));
  await until("task persisted", () => page.getByText(taskTitle).count().then((n) => n > 0));

  await page.goto(`${base}/tasks`, { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: taskTitle }).click();
  await until("reminder persisted", async () => (await page.getByRole("dialog", { name: "Task" }).getByLabel("Reminder").inputValue()) === reminder);

  console.log(JSON.stringify({ ok: true, bill: "AB104", position: next, hearing: hearingUrl }));
} finally {
  await browser.close().catch(() => {});
  await db.query("delete from tasks where title = $1 and bill_id = $2", [taskTitle, row.id]);
  await db.query("delete from attachments where filename = $1 and bill_id = $2", [fileName, row.id]);
  await db.query("delete from document_versions where plain_text like $1", [`%${noteText}%`]);
  if (row.document_id) {
    await db.query("update documents set blocks = $2::jsonb, plain_text = $3 where id = $1", [row.document_id, row.blocks == null ? null : JSON.stringify(row.blocks), row.plain_text]);
  } else {
    await db.query("delete from documents where bill_id = $1", [row.id]);
  }
  await db.query(
    `insert into bill_stances (bill_id, position, human_edited, updated_at)
     values ($1, $2, true, now())
     on conflict (bill_id) do update set position = $2, updated_at = now()`,
    [row.id, row.position],
  );
  await db.end();
}
