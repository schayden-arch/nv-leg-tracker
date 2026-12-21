import { chromium } from "playwright-core";
import pg from "pg";
import { collectGutters, gutterFaults, startFault } from "./gutters.mjs";
import { lineCount } from "./single-line.mjs";

const base = process.env.OVERFLOW_BASE || "http://127.0.0.1:3010";
const widths = process.env.OVERFLOW_WIDTHS ? process.env.OVERFLOW_WIDTHS.split(",").map(Number) : [1440, 1024, 768, 390];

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

const paths = ["/", "/bills", "/bills/AB104", "/bills/AB104/text", "/bills/AB109", "/bills/SB105/text", "/calendar", "/legislators", "/committees", "/news", "/tasks", "/projects", "/changes", "/inbox", "/offline", ...(await extraPaths())].filter((path) => !process.env.OVERFLOW_ONLY || process.env.OVERFLOW_ONLY.split(",").includes(path));
const failures = [];

for (const width of widths) {
  for (const path of paths) {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let response;
    try {
      response = await page.goto(`${base}${path}`, { waitUntil: "networkidle", timeout: 60000 });
    } catch (error) {
      failures.push(`${width} ${path} ${error instanceof Error ? error.message.split("\n")[0] : "navigation failed"}`);
      await browser.close();
      continue;
    }
    const status = response ? response.status() : 0;
    if (status >= 400) {
      failures.push(`${width} ${path} HTTP ${status}`);
      await browser.close();
      continue;
    }
    await page.waitForSelector("h1", { timeout: 20000 }).catch(() => undefined);
    if (await page.locator(".recharts-wrapper").count()) await page.waitForTimeout(800);
    const problems = await page.evaluate((countLinesSource) => {
      const countLines = new Function(`return (${countLinesSource})`)();
      const vw = document.documentElement.clientWidth;
      const found = [];
      const textOf = (el) => (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 70);
      const shown = (el) => {
        if (!(el instanceof Element)) return false;
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
        if (el.closest(".sr-only, .sr, [hidden], [aria-hidden='true']")) return false;
        const rect = el.getBoundingClientRect();
        return rect.width >= 2 && rect.height >= 2;
      };
      const directText = (el) => [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim());
      const hits = (a, b) => {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return w > 3 && h > 3;
      };
      const clipped = (el) => {
        const style = getComputedStyle(el);
        if ((style.overflowX === "hidden" || style.overflowX === "clip") && el.scrollWidth > el.clientWidth + 2) return "its own box";
        if ((style.overflowY === "hidden" || style.overflowY === "clip") && el.scrollHeight > el.clientHeight + 2) return "its own box";
        const rect = el.getBoundingClientRect();
        let parent = el.parentElement;
        while (parent && parent !== document.documentElement) {
          const parentStyle = getComputedStyle(parent);
          const box = parent.getBoundingClientRect();
          const clipsX = parentStyle.overflowX === "hidden" || parentStyle.overflowX === "clip";
          const clipsY = parentStyle.overflowY === "hidden" || parentStyle.overflowY === "clip";
          if (clipsX && (rect.right > box.right + 2 || rect.left < box.left - 2)) return "an overflow hidden ancestor";
          if (clipsY && (rect.bottom > box.bottom + 2 || rect.top < box.top - 2)) return "an overflow hidden ancestor";
          parent = parent.parentElement;
        }
        return "";
      };
      if (document.documentElement.scrollWidth > vw + 2) {
        found.push(`page is ${document.documentElement.scrollWidth}px wide`);
      }
      const nodes = document.querySelectorAll("h1,h2,h3,p,li,a,span,strong,small,td,th,label,button,dd,dt");
      const textNodes = [];
      for (const el of nodes) {
        if (!shown(el) || !directText(el)) continue;
        textNodes.push(el);
        const rect = el.getBoundingClientRect();
        const text = textOf(el);
        const wider = el.scrollWidth > el.clientWidth + 2;
        const pastView = rect.right > vw + 2 || rect.left < -2;
        const card = el.closest(".card, .stat, .bill-hero, .task-column, .task-card, .project-card, .person-card, .board-col, .project-hero, .hero-frame");
        let pastCard = false;
        if (card) {
          const box = card.getBoundingClientRect();
          if (rect.right > box.right + 2 || rect.left < box.left - 2) pastCard = true;
        }
        let scroller = el.parentElement;
        let inScroller = false;
        while (scroller && scroller !== document.documentElement) {
          const overflow = getComputedStyle(scroller).overflowX;
          if (overflow === "auto" || overflow === "scroll") {
            const box = scroller.getBoundingClientRect();
            if (rect.right > box.right + 2 || rect.left < box.left - 2) inScroller = true;
            break;
          }
          scroller = scroller.parentElement;
        }
        const clip = clipped(el);
        if (!inScroller && (wider || pastView || pastCard)) found.push(`${text} wider=${wider} view=${pastView} card=${pastCard}`);
        if (clip && !inScroller) found.push(`${text} is clipped by ${clip}`);
        if (found.length > 12) break;
      }
      if (found.length < 12) {
        for (const parent of document.querySelectorAll("body *")) {
          const kids = [...parent.children].filter((el) => shown(el) && (directText(el) || el.matches("img, .credit, figcaption, .photo-credit")));
          for (let i = 0; i < kids.length; i += 1) {
            for (let j = i + 1; j < kids.length; j += 1) {
              if (kids[i].contains(kids[j]) || kids[j].contains(kids[i])) continue;
              if (kids[i].closest(".bill-lt") && kids[j].closest(".bill-lt")) continue;
              if (!hits(kids[i].getBoundingClientRect(), kids[j].getBoundingClientRect())) continue;
              found.push(`${textOf(kids[i])} overlaps ${textOf(kids[j]) || kids[j].tagName.toLowerCase()}`);
              if (found.length > 12) break;
            }
            if (found.length > 12) break;
          }
          if (found.length > 12) break;
        }
      }
      if (found.length < 12) {
        const captions = [...document.querySelectorAll(".credit, figcaption, .photo-credit")].filter(shown);
        const images = [...document.querySelectorAll("img:not(.hero-img)")].filter(shown);
        for (const el of textNodes) {
          const rect = el.getBoundingClientRect();
          for (const caption of captions) {
            if (caption.contains(el) || el.contains(caption)) continue;
            if (hits(rect, caption.getBoundingClientRect())) found.push(`${textOf(el)} overlaps caption ${textOf(caption)}`);
          }
          for (const image of images) {
            if (image.contains(el) || el.contains(image)) continue;
            if (hits(rect, image.getBoundingClientRect())) found.push(`${textOf(el)} overlaps an image`);
          }
          if (found.length > 12) break;
        }
      }
      for (const el of document.querySelectorAll(".pill, .chip, [data-single-line]")) {
        if (!shown(el)) continue;
        const text = textOf(el) || el.getAttribute("aria-label") || "single line";
        const kind = el.matches(".pill") ? "pill" : el.matches(".chip") ? "chip" : "single line";
        const texts = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          if (walker.currentNode.textContent.trim()) texts.push(walker.currentNode);
        }
        if (texts.length) {
          const range = document.createRange();
          range.setStart(texts[0], 0);
          const last = texts[texts.length - 1];
          range.setEnd(last, last.textContent.length);
          const rects = [...range.getClientRects()].map((rect) => ({ top: rect.top, width: rect.width, height: rect.height }));
          if (countLines(rects) > 1) found.push(`${kind} wraps: ${text}`);
        }
        if (kind === "pill") {
          const clip = clipped(el);
          if (clip) found.push(`pill clipped: ${text} by ${clip}`);
          const style = getComputedStyle(el);
          const cuts = style.overflowX === "hidden" || style.overflowX === "clip" || style.overflowY === "hidden" || style.overflowY === "clip";
          if (cuts && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)) found.push(`pill clipped: ${text}`);
        }
      }
      return found;
    }, lineCount.toString());
    const gutters = await page.evaluate(collectGutters);
    problems.push(...gutterFaults(gutters.blocks, gutters.contentLeft, gutters.contentRight));
    if (gutters.starts.length === 2) {
      const fault = startFault(gutters.starts[0].name, gutters.starts[0].left, gutters.starts[1].name, gutters.starts[1].left);
      if (fault) problems.push(fault);
    }
    if (path === "/bills/AB104") {
      problems.push(...await page.evaluate(() => {
        const line = document.querySelector("[data-position-state]");
        const text = (line?.textContent || "").replace(/\s+/g, " ").trim();
        if (!line) return ["bill page is missing its position line"];
        if (/\bNone\b/.test(text) || !text.startsWith("Position:")) return [`bill page position reads ${text}`];
        return [];
      }));
    }
    if (path === "/") {
      problems.push(...await page.evaluate(() => {
        const extra = [];
        const labels = [...document.querySelectorAll(".track-legend strong")].map((el) => (el.textContent || "").trim());
        const todayAt = labels.indexOf("Today");
        const sineAt = labels.findIndex((label) => label.startsWith("Sine die"));
        if (todayAt < 0) extra.push("road to sine die is missing Today");
        if (sineAt >= 0 && todayAt > sineAt) extra.push("Today is listed after Sine die");
        const foot = [...document.querySelectorAll(".track-foot span")].map((el) => (el.textContent || "").replace(/\s+/g, " ").trim());
        if (!foot.some((line) => line.startsWith("Started tracking "))) extra.push("session footer is missing when tracking started");
        if (!foot.some((line) => line.includes("until session convenes") || line.includes("until sine die"))) extra.push("session footer is missing the convene countdown");
        if (!foot.some((line) => line.startsWith("Sine die "))) extra.push("session footer is missing the sine die label");
        return extra;
      }));
    }
    if (width <= 700 && path === "/") {
      problems.push(...await page.evaluate(() => {
        const extra = [];
        const lead = document.querySelector(".hero.desk .lead");
        const credit = document.querySelector(".hero.desk .credit");
        const frame = document.querySelector(".hero-frame");
        if (!lead || !credit || !frame) extra.push("desk hero is missing its lead, credit, or photo");
        else {
          const leadBox = lead.getBoundingClientRect();
          const creditBox = credit.getBoundingClientRect();
          const frameBox = frame.getBoundingClientRect();
          const w = Math.min(leadBox.right, creditBox.right) - Math.max(leadBox.left, creditBox.left);
          const h = Math.min(leadBox.bottom, creditBox.bottom) - Math.max(leadBox.top, creditBox.top);
          if (w > 1 && h > 1) extra.push("hero lead overlaps the photo credit");
          if (frameBox.height > 161) extra.push(`hero photo is ${Math.round(frameBox.height)}px`);
          if (creditBox.top < frameBox.bottom - 1) extra.push("photo credit is still inside the hero photo");
        }
        for (const el of document.querySelectorAll(".track-legend strong, .track-legend small, .track-foot span")) {
          const rect = el.getBoundingClientRect();
          const text = (el.textContent || "").replace(/\s+/g, " ").trim();
          if (rect.right > document.documentElement.clientWidth - 1 || el.scrollWidth > el.clientWidth + 2) extra.push(`sine die label clipped: ${text}`);
        }
        return extra;
      }));
    }
    if (width <= 700 && path === "/bills/AB104") {
      problems.push(...await page.evaluate(() => {
        const extra = [];
        const row = document.querySelector("a.hearing-meta");
        if (!row) extra.push("hearing row is missing");
        else {
          let previous = -1;
          for (const child of row.querySelectorAll("strong, span, small")) {
            const box = child.getBoundingClientRect();
            if (box.height < 2) continue;
            if (previous >= 0 && box.top < previous - 1) extra.push("hearing date, committee, and note are still on one line");
            previous = box.bottom;
          }
        }
        const full = getComputedStyle(document.querySelector(".step-full")).display;
        const short = getComputedStyle(document.querySelector(".step-short")).display;
        if (full === "none" || short !== "none") extra.push("phone stepper is still using abbreviations");
        const labels = [...document.querySelectorAll(".stepper .step-full")].map((el) => el.textContent.trim()).join(" ");
        if (!labels.includes("Prefiled") || !labels.includes("Passed Committee")) extra.push("stepper is missing full status labels");
        return extra;
      }));
    }
    if (width === 390 && path === "/bills") {
      await page.waitForFunction(() => document.querySelector(".filterbar")?.getAttribute("data-slots") === "search filters", { timeout: 10000 }).catch(() => undefined);
    }
    if (width === 390) {
      problems.push(...await page.evaluate((current) => {
        const extra = [];
        const shown = (el) => {
          if (!(el instanceof Element)) return false;
          const style = getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
          const rect = el.getBoundingClientRect();
          return rect.width >= 2 && rect.height >= 2;
        };
        for (const el of document.querySelectorAll(".btn, .chip, .segmented button, .menu-btn, .search-trigger, .nav-link, .bill-card-number, .sort, .card-head .link")) {
          if (!shown(el)) continue;
          const height = el.getBoundingClientRect().height;
          if (height < 43.5) {
            extra.push(`tap target ${Math.round(height)}px: ${(el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 48)}`);
            break;
          }
        }
        if (current === "/") {
          const track = document.querySelector(".session-track");
          const legend = document.querySelector(".track-legend");
          if (!track || getComputedStyle(track).display !== "none") extra.push("sine die rail is still horizontal");
          if (!legend || getComputedStyle(legend).flexDirection !== "column") extra.push("sine die is not a vertical list");
        }
        if (current === "/bills") {
          const bar = document.querySelector(".filterbar");
          if (!bar) extra.push("filter bar is missing");
          else {
            if (bar.getBoundingClientRect().height > 80) extra.push(`filter bar is ${Math.round(bar.getBoundingClientRect().height)}px tall`);
            if (bar.getAttribute("data-slots") !== "search filters") extra.push(`filter slots are ${bar.getAttribute("data-slots")}`);
          }
          const card = document.querySelector(".bill-card");
          if (!card) extra.push("bills are not stacked cards");
          else {
            const text = card.textContent || "";
            if (!card.querySelector(".bill-card-number")) extra.push("card missing number");
            if (!card.querySelector(".bill-card-title")) extra.push("card missing title");
            if (!card.querySelector(".bill-card-status")) extra.push("card missing status");
            if (!text.includes("Next hearing")) extra.push("card missing next hearing");
            const position = card.querySelector(".bill-card-position");
            if (position && /\bNone\b/.test(position.textContent || "")) extra.push("empty position still says None");
          }
        }
        if (current === "/bills/AB104") {
          const controls = document.querySelector(".bill-controls");
          if (!controls) extra.push("bill controls missing");
          else {
            const box = controls.getBoundingClientRect();
            if (box.top < 0 || box.bottom > 844) extra.push(`bill controls sit below the fold (${Math.round(box.bottom)})`);
          }
        }
        return extra;
      }, path));
    }
    if (path === "/bills") {
      const filters = page.getByRole("button", { name: /^Filters/ });
      if (await filters.count()) {
        await filters.click();
        const box = await page.locator(".select-pop .popover").first().boundingBox();
        if (!box) problems.push("Filters menu did not open");
        else if (box.x < -1 || box.x + box.width > width + 1) problems.push(`Filters menu extends past the screen (${Math.round(box.x)}–${Math.round(box.x + box.width)})`);
        if (width === 390 && box) {
          const sheet = await page.evaluate(() => {
            const pop = document.querySelector(".select-pop .popover");
            if (!pop) return "Filters did not open a sheet";
            const style = getComputedStyle(pop);
            const rect = pop.getBoundingClientRect();
            if (style.position !== "fixed") return "Filters menu is not a bottom sheet";
            if (rect.bottom < window.innerHeight - 80) return "Filters sheet is not at the bottom";
            return "";
          });
          if (sheet) problems.push(sheet);
        }
        await filters.click({ force: true });
      }
    }
    console.log(`${width} ${path} ${problems.length ? "FAIL" : "ok"}`);
    if (problems.length) failures.push(`${width} ${path}\n  ${problems.join("\n  ")}`);
    await browser.close();
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`overflow: ${paths.length} pages at ${widths.join(", ")} stay inside their cards`);
