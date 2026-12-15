import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LAYOUT = /\b(margin|marginTop|marginBottom|marginLeft|marginRight|fontSize|gap|display|position|placeItems|width|height|borderRadius)\s*:/;

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

function styleBlocks(source: string): string[] {
  const blocks: string[] = [];
  const token = "style={{";
  let from = 0;
  while (from < source.length) {
    const start = source.indexOf(token, from);
    if (start < 0) break;
    let depth = 0;
    let end = start + token.length - 2;
    for (; end < source.length; end += 1) {
      if (source[end] === "{") depth += 1;
      else if (source[end] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    blocks.push(source.slice(start, end + 1));
    from = end + 1;
  }
  return blocks;
}

describe("inline layout styles", () => {
  it("keeps spacing, radius, and layout on classes, with only data variables left inline", () => {
    const hits: string[] = [];
    for (const path of [...files("app"), ...files("components")]) {
      for (const block of styleBlocks(readFileSync(path, "utf8"))) {
        if (LAYOUT.test(block)) hits.push(`${path}: ${block.replace(/\s+/g, " ")}`);
      }
    }
    expect(hits).toEqual([]);
  });
});