import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function aliasUrl(specifier) {
  const base = new URL(`../${specifier.slice(2)}`, import.meta.url);
  if (/\.[a-z0-9]+$/i.test(specifier)) return base;
  for (const ext of [".ts", ".tsx", ".json", ".mjs", ".js"]) {
    const candidate = new URL(base.href + ext);
    if (existsSync(fileURLToPath(candidate))) return candidate;
  }
  return new URL(base.href + ".ts");
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return { url: aliasUrl(specifier).href, shortCircuit: true };
  }
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    const relative = specifier.startsWith(".");
    const bare = !relative && !specifier.startsWith("node:") && !specifier.includes(":");
    if ((relative || bare) && !/\.(?:[cm]?[jt]sx?|json)$/i.test(specifier)) {
      for (const ext of [".ts", ".tsx", ".js", ".mjs"]) {
        try {
          return await nextResolve(`${specifier}${ext}`, context);
        } catch {
          // Try the next extension. Node's ESM loader requires one.
        }
      }
    }
    throw error;
  }
}

export async function load(url, context, nextLoad) {
  if (url.endsWith(".json")) {
    return { format: "json", shortCircuit: true, source: readFileSync(fileURLToPath(url), "utf8") };
  }
  return nextLoad(url, context);
}
