import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fail, ok, run } from "@/lib/action-result";
import { PAGE_FADE_MS, popoverPlacement, shouldDismissPopover } from "@/lib/motion";
import { crumbsFor } from "@/lib/nav";

function pages(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) pages(path, out);
    else if (name === "page.tsx") out.push(dir);
  }
  return out;
}

describe("native feel", () => {
  it("returns a result instead of throwing", async () => {
    await expect(run(async () => { throw new Error("Name the list"); })).resolves.toEqual({ ok: false, error: "Name the list" });
    expect(fail("nope")).toEqual({ ok: false, error: "Not saved" });
    const saved = await run(async () => ({ version: { id: "1" }, plainText: "Call the sponsor" }));
    expect(saved).toMatchObject({ ok: true, plainText: "Call the sponsor" });
    expect(ok()).toEqual({ ok: true });
  });

  it("fades the page in 120ms", () => {
    expect(PAGE_FADE_MS).toBe(120);
  });

  it("closes a popover on Escape and outside, and sheets it on a phone", () => {
    expect(shouldDismissPopover({ key: "Escape", insideTrigger: true, insidePanel: true })).toBe(true);
    expect(shouldDismissPopover({ key: "Enter", insideTrigger: false, insidePanel: false })).toBe(false);
    expect(shouldDismissPopover({ insideTrigger: false, insidePanel: false })).toBe(true);
    expect(shouldDismissPopover({ insideTrigger: true, insidePanel: false })).toBe(false);
    expect(popoverPlacement(390)).toBe("sheet");
    expect(popoverPlacement(1200)).toBe("menu");
  });

  it("names the open record in the breadcrumb", () => {
    const member = crumbsFor("/legislators/abc", { title: "Dina Neal" });
    expect(member.at(-1)?.label).toBe("Dina Neal");
    expect(member[0]).toEqual({ label: "Legislators", href: "/legislators" });
    const page = crumbsFor("/pages/worksheet", { title: "Worksheet", parent: { label: "Fee project", href: "/projects/fee" } });
    expect(page.map((crumb) => crumb.label)).toEqual(["Projects", "Fee project", "Worksheet"]);
  });

  it("gives every route a skeleton, a retry, and a not-found page", () => {
    for (const dir of pages("app")) {
      for (const file of ["loading.tsx", "error.tsx", "not-found.tsx"]) {
        expect(statSync(join(dir, file)).isFile(), join(dir, file)).toBe(true);
      }
    }
  });
});
