import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

function runBootstrap(script) {
  if (!existsSync(script)) {
    console.error(`start: ${script} is missing, continuing`);
    return;
  }
  const result = spawnSync(process.execPath, [script], { stdio: "inherit", env: process.env });
  if (result.error) console.error(`start: ${script} failed`, result.error);
  else if (result.status !== 0) console.error(`start: ${script} failed with status ${result.status ?? "unknown"}`);
}

runBootstrap("scripts/migrate.mjs");
runBootstrap("scripts/post-migrate.mjs");

const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextBin, "start", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
