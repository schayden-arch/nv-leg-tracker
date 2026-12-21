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
    if (!specifier.startsWith(".") && !specifier.startsWith("node:") && !specifier.includes(":")) {
      try {
        return await nextResolve(`${specifier}.js`, context);
      } catch {
        throw error;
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
