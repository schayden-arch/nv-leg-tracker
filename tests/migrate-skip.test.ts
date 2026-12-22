import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

function run(script: string, args: string[], env: Record<string, string>) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    timeout: 8000,
    env: { ...process.env, ...env },
  });
}

describe("preview builds", () => {
  it("logs migrate skipped and does not open the database", () => {
    const preview = run("scripts/migrate.mjs", ["--from-build"], {
      APP_STAGE: "preview",
      VERCEL_ENV: "preview",
      DATABASE_URL: "postgres://127.0.0.1:1/closed",
    });
    expect(preview.status).toBe(0);
    expect(preview.stdout.trim()).toBe("migrate skipped");
    expect(preview.stderr).toBe("");

    const post = run("scripts/post-migrate.mjs", ["--from-build"], {
      APP_STAGE: "preview",
      VERCEL_ENV: "",
      DATABASE_URL: "postgres://127.0.0.1:1/closed",
    });
    expect(post.status).toBe(0);
    expect(post.stdout.trim()).toBe("migrate skipped");
  });

  it("migrates a production build and a direct command", () => {
    const built = run("scripts/migrate.mjs", ["--from-build"], {
      APP_STAGE: "production",
      VERCEL_ENV: "",
      DATABASE_URL: "postgres://127.0.0.1:1/closed",
    });
    expect(built.stdout).not.toContain("migrate skipped");
    expect(built.status).not.toBe(0);

    const grokBuild = run("scripts/migrate.mjs", ["--from-build"], {
      APP_STAGE: "",
      VERCEL_ENV: "",
      DATABASE_URL: "postgres://127.0.0.1:1/closed",
    });
    expect(grokBuild.stdout).not.toContain("migrate skipped");
    expect(grokBuild.status).not.toBe(0);

    const direct = run("scripts/migrate.mjs", [], {
      APP_STAGE: "preview",
      DATABASE_URL: "postgres://127.0.0.1:1/closed",
    });
    expect(direct.stdout).not.toContain("migrate skipped");
    expect(direct.status).not.toBe(0);
  });
});
