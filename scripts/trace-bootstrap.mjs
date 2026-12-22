import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const extras = ["migrations", "scripts", "seed", "data", "lib", "config", "cursor"].flatMap((dir) => walk(dir));

patch(".next/server/instrumentation.js.nft.json");
patch(".next/next-server.js.nft.json");

function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) walk(file, acc);
    else acc.push(file);
  }
  return acc;
}

function patch(nftPath) {
  if (!existsSync(nftPath)) {
    console.log(`trace-bootstrap: ${nftPath} missing, skipped`);
    return;
  }
  const dir = path.dirname(nftPath);
  const data = JSON.parse(readFileSync(nftPath, "utf8"));
  const files = new Set(data.files);
  for (const file of extras) {
    files.add(path.relative(dir, path.resolve(file)).split(path.sep).join("/"));
  }
  data.files = [...files];
  writeFileSync(nftPath, JSON.stringify(data));
  console.log(`trace-bootstrap: ${nftPath} lists ${data.files.length} files`);
}
