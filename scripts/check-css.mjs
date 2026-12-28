import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];

export function definedClasses(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const exact = new Map();
  const known = new Set();
  let depth = 0;
  let atRule = 0;
  let buffer = "";
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (char === "{") {
      const header = buffer.trim();
      buffer = "";
      if (depth === 0 && header.startsWith("@")) atRule += 1;
      for (const name of header.matchAll(/\.([A-Za-z_][\w-]*)/g)) known.add(name[1]);
      if (atRule === 0 && header && !header.startsWith("@")) {
        const key = header.replace(/\s+/g, " ");
        exact.set(key, (exact.get(key) || 0) + 1);
      }
      depth += 1;
      continue;
    }
    if (char === "}") {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && atRule > 0) atRule -= 1;
      buffer = "";
      continue;
    }
    if (depth === 0 || atRule > 0) buffer += char;
    else if (depth === atRule) buffer += char;
  }
  return { exact, known };
}

function addWords(found, text) {
  for (const token of text.split(/\s+/)) {
    if (/^[A-Za-z_][\w-]*[A-Za-z0-9]$/.test(token)) found.add(token);
  }
}

function harvestStrings(found, text) {
  for (const match of text.matchAll(/(["'])([^"']*)\1/g)) {
    const before = text.slice(0, match.index);
    if (/[=!]=\s*$/.test(before)) continue;
    addWords(found, match[2]);
  }
}

export function usedClasses(source) {
  const found = new Set();
  const re = /className\s*=\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\{(?:[^{}]|\{[^{}]*\})*\})/g;
  for (const match of source.matchAll(re)) {
    const raw = match[1];
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      addWords(found, raw.slice(1, -1));
      continue;
    }
    if (raw.startsWith("`")) {
      const plain = raw.slice(1, -1).replace(/\$\{([^{}]*)\}/g, (_, inner) => {
        harvestStrings(found, inner);
        return " ";
      });
      addWords(found, plain.replace(/(["'])[^"']*\1/g, " "));
      continue;
    }
    if (raw.startsWith("{")) {
      harvestStrings(found, raw.slice(1, -1));
      continue;
    }
  }
  return found;
}

function filesIn(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesIn(path, out);
    else if (/\.(tsx|jsx)$/.test(name)) out.push(path);
  }
  return out;
}

/** Takes one stylesheet or several. A selector may repeat across sheets, but not inside one. */
export function audit(css, sources) {
  const sheets = [css].flat().map(definedClasses);
  const known = new Set(sheets.flatMap((sheet) => [...sheet.known]));
  const duplicates = sheets.flatMap((sheet) => [...sheet.exact.entries()].filter(([, count]) => count > 1).map(([name]) => name));
  const missing = [];
  for (const source of sources) {
    for (const name of usedClasses(source.text)) {
      if (!known.has(name)) missing.push(`${source.path}: ${name}`);
    }
  }
  return { duplicates, missing };
}

if (process.argv.includes("--self-test")) {
  const bad = audit(".card {}\n.card {}\n.btn {}", [{ path: "a.tsx", text: '<div className="card missing" />' }]);
  if (bad.duplicates.join(",") !== ".card" || bad.missing.join(",") !== "a.tsx: missing") {
    console.error(bad);
    process.exit(1);
  }
  const used = [...usedClasses("className={`row ${open ? \"on\" : \"\"}`}")];
  if (!used.includes("on") || used.includes("open")) {
    console.error(used);
    process.exit(1);
  }
  console.log("css self-test ok");
  process.exit(0);
}

if (process.argv[1] && process.argv[1].endsWith("check-css.mjs")) {
  const css = ["app/globals.css", "app/liquid.css", "app/plane.css"].map((path) => readFileSync(path, "utf8"));
  const sources = ROOTS.flatMap((dir) => filesIn(dir)).map((path) => ({ path, text: readFileSync(path, "utf8") }));
  const result = audit(css, sources);
  if (result.duplicates.length || result.missing.length) {
    if (result.duplicates.length) console.error(`defined twice: ${result.duplicates.join(", ")}`);
    if (result.missing.length) console.error(result.missing.join("\n"));
    process.exit(1);
  }
  console.log("css ok");
}
