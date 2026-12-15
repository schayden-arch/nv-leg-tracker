import { chromium } from "playwright-core";
import pg from "pg";

const base = process.env.OVERFLOW_BASE || "http://127.0.0.1:3010";
const widths = [1440, 1024, 768, 390];

async function extraPaths() {
  const paths = [];
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL || "postgres://nvleg:nvleg@localhost:5432/nvleg" });
  try {
    await client.connect();
    const legislator = await client.query("select id from legislators order by name limit 1");
    const committee = await client.query("select name from committees order by name limit 1");
    const project = await client.query("select id from projects limit 1");
    const page = await client.query("select id from pages limit 1");
    const hearing = await client.query("select id from hearings order by starts_at limit 1");
    if (legislator.rows[0]) paths.push(`/legislators/${legislator.rows[0].id}`);
    if (committee.rows[0]) paths.push(`/committees/${committee.rows[0].name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`);
    if (project.rows[0]) paths.push(`/projects/${project.rows[0].id}`);
    if (page.rows[0]) paths.push(`/pages/${page.rows[0].id}`);
    if (hearing.rows[0]) paths.push(`/hearings/${hearing.rows[0].id}`);
  } catch (error) {
    console.error(`overflow: could not look up detail pages (${error.message})`);
  } finally {
    await client.end().catch(() => undefined);
  }
  return paths;
}

const paths = ["/", "/bills", "/bills/AB104", "/calendar", "/legislators", "/committees", "/news", "/tasks", "/projects", "/changes", "/inbox", "/offline", ...(await extraPaths())];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const failures = [];

for (const width of widths) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  for (const path of paths) {
    const response = await page.goto(`${base}${path}`, { waitUntil: "networkidle", timeout: 60000 });
    const status = response ? response.status() : 0;
    if (status >= 400) {
      failures.push(`${width} ${path} HTTP ${status}`);
      continue;
    }
    await page.waitForSelector("h1", { timeout: 20000 }).catch(() => undefined);
    const problems = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const found = [];
      if (document.documentElement.scrollWidth > vw + 2) {
        found.push(`page is ${document.documentElement.scrollWidth}px wide`);
      }
      const nodes = document.querySelectorAll("h1,h2,h3,p,li,a,span,strong,small,td,th,label,button,dd,dt");
      for (const el of nodes) {
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        if (el.closest(".sr-only, .sr")) continue;
        const direct = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim());
        if (!direct) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) continue;
        const text = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 70);
        const wider = el.scrollWidth > el.clientWidth + 2;
        const pastView = rect.right > vw + 2 || rect.left < -2;
        const card = el.closest(".card, .stat, .bill-hero, .task-column, .task-card, .project-card, .person-card, .board-col, .project-hero");
        let pastCard = false;
        if (card) {
          const box = card.getBoundingClientRect();
          if (rect.right > box.right + 2 || rect.left < box.left - 2) pastCard = true;
        }
        if (wider || pastView || pastCard) found.push(`${text} wider=${wider} view=${pastView} card=${pastCard}`);
        if (found.length > 8) break;
      }
      return found;
    });
    if (path === "/bills") {
      const filters = page.getByRole("button", { name: /^Filters/ });
      if (await filters.count()) {
        await filters.click();
        const box = await page.locator(".select-pop .popover").first().boundingBox();
        if (!box) problems.push("Filters menu did not open");
        else if (box.x < -1 || box.x + box.width > width + 1) problems.push(`Filters menu extends past the screen (${Math.round(box.x)}–${Math.round(box.x + box.width)})`);
        await filters.click({ force: true });
      }
    }
    console.log(`${width} ${path} ${problems.length ? "FAIL" : "ok"}`);
    if (problems.length) failures.push(`${width} ${path}\n  ${problems.join("\n  ")}`);
  }
  await page.close();
}

await browser.close();
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`overflow: ${paths.length} pages at ${widths.join(", ")} stay inside their cards`);
