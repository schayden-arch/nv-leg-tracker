import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BILL_ORDER_SQL, POSITIONS, PRIORITIES, STATUSES } from "@/lib/constants";
import { STATUS_ORDER } from "@/lib/format";

describe("cleanup", () => {
  it("keeps statuses, positions, priorities, and bill order in one module", () => {
    expect([...STATUS_ORDER]).toEqual([...STATUSES]);
    expect(POSITIONS).toContain("Support");
    expect(PRIORITIES).toContain("High");
    expect(BILL_ORDER_SQL).toContain("bill_number");
    const copies = ["lib/ingest.ts", "lib/actions.ts", "lib/workspace-actions.ts", "lib/queries.ts", "lib/format.ts", "scripts/import-seed.mjs"]
      .map((path) => readFileSync(path, "utf8"))
      .filter((source) => source.includes('"BDR", "Prefiled"') || source.includes('"BDR",\n  "Prefiled"'));
    expect(copies).toEqual([]);
    expect(readFileSync("lib/ingest.ts", "utf8")).toContain("STATUSES_LIST");
    expect(readFileSync("scripts/import-seed.mjs", "utf8")).toContain('from "../lib/constants.ts"');
  });

  it("drops the unused shell, digest, and the old list queries", () => {
    expect(existsSync("components/shell.tsx")).toBe(false);
    expect(existsSync("components/nav.tsx")).toBe(false);
    expect(existsSync("lib/digest.ts")).toBe(false);
    const queries = readFileSync("lib/queries.ts", "utf8");
    expect(queries).not.toContain("export async function listBills");
    expect(queries).not.toContain("export async function calendar(");
    expect(queries).not.toContain("export async function changes(");
    expect(readFileSync("components/charts.tsx", "utf8")).not.toContain("function StatusBars");
    expect(readFileSync("lib/news/read.ts", "utf8")).not.toContain("importanceOf");
    expect(readFileSync("lib/news/sources.ts", "utf8")).not.toContain("sourceById");
    expect(readFileSync("app/globals.css", "utf8")).not.toContain(".mast");
  });

  it("writes related rows in one transaction and refreshes every page that shows them", () => {
    const actions = readFileSync("lib/actions.ts", "utf8");
    const workspace = readFileSync("lib/workspace-actions.ts", "utf8");
    expect(actions).toContain("withTx");
    expect(workspace).toContain("withTx");
    expect(actions).toContain('revalidatePath("/changes")');
    expect(actions).toContain('revalidatePath("/tasks")');
    expect(workspace).toContain("revalidateOwner");
    expect(workspace).toContain("revalidateTask");
  });

  it("serves legislator photos from cache and prewarms them after migrate", () => {
    const photos = readFileSync("lib/photos.ts", "utf8");
    const page = photos.slice(photos.indexOf("export async function legislatorPhoto"), photos.indexOf("export async function prewarmLegislatorPhotos"));
    expect(page).not.toContain("fetch(");
    expect(page).not.toContain("fetchLimited");
    expect(photos).toContain("refreshLegislatorPhoto");
    expect(readFileSync("scripts/post-migrate.mjs", "utf8")).toContain("scripts/prewarm-photos.ts");
  });
});
