import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { audit, definedClasses, usedClasses } from "../scripts/check-css.mjs";

describe("css check", () => {
  it("fails when a class is defined twice or a used class has no rule", () => {
    const bad = audit(".card {}\n.card {}\n.btn {}", [{ path: "a.tsx", text: '<div className="card missing" />' }]);
    expect(bad.duplicates).toEqual([".card"]);
    expect(bad.missing).toEqual(["a.tsx: missing"]);
    expect(definedClasses(".chip.on {}").known.has("on")).toBe(true);
    expect([...usedClasses("className={`row ${open ? \"on\" : \"\"}`}")]).toContain("on");
  });

  it("accepts the app stylesheet", () => {
    const css = readFileSync("app/globals.css", "utf8");
    const sources = ["app", "components"].flatMap((dir) => {
      const { readdirSync, statSync } = require("node:fs") as typeof import("node:fs");
      const { join } = require("node:path") as typeof import("node:path");
      const out: Array<{ path: string; text: string }> = [];
      const walk = (folder: string) => {
        for (const name of readdirSync(folder)) {
          const path = join(folder, name);
          if (statSync(path).isDirectory()) walk(path);
          else if (name.endsWith(".tsx")) out.push({ path, text: readFileSync(path, "utf8") });
        }
      };
      walk(dir);
      return out;
    });
    const result = audit(css, sources);
    expect(result.duplicates).toEqual([]);
    expect(result.missing).toEqual([]);
    const build = JSON.parse(readFileSync("package.json", "utf8")).scripts.build as string;
    expect(build.startsWith("node scripts/check-css.mjs")).toBe(true);
  });
});