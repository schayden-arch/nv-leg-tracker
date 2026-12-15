import { execSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const url = "postgres://nvleg:nvleg@localhost:5432/nvleg_projects";

function recreate() {
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_projects", { stdio: "pipe" });
  execSync("sudo -n -u postgres createdb -O nvleg nvleg_projects", { stdio: "pipe" });
}

beforeAll(() => {
  recreate();
  process.env.DATABASE_URL = url;
  execSync("node scripts/migrate.mjs", { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}, 60000);

afterAll(async () => {
  const { getPool } = await import("@/lib/db");
  await getPool().end();
  execSync("sudo -n -u postgres dropdb --if-exists --force nvleg_projects", { stdio: "pipe" });
});

describe("projects and pages", () => {
  it("renames, archives, deletes with undo, and keeps a bill list", async () => {
    const {
      addProjectBill,
      deletePage,
      deleteProject,
      removeProjectBill,
      renamePage,
      restorePage,
      restoreProject,
      savePage,
      saveProject,
      setPageArchived,
      setProjectArchived,
    } = await import("@/lib/workspace-actions");
    const { getPage, getProject, listProjects } = await import("@/lib/workspace");
    const { getPool } = await import("@/lib/db");
    const db = getPool();
    const bill = (await db.query(
      "insert into bills (bdr_number, bill_number, status, title) values ('proj-1', 'AB901', 'Introduced', 'Fee bill') returning id",
    )).rows[0].id as string;

    const created = new FormData();
    created.set("name", "Fee project");
    created.set("summary", "Session work");
    expect((await saveProject(created)).ok).toBe(true);
    const id = (await listProjects())[0].id as string;

    const blank = new FormData();
    blank.set("id", id);
    blank.set("name", "  ");
    const rejected = await saveProject(blank);
    expect(rejected.ok).toBe(false);

    const renamed = new FormData();
    renamed.set("id", id);
    renamed.set("name", "Fee work");
    renamed.set("summary", "Updated");
    renamed.set("status", "Paused");
    expect((await saveProject(renamed)).ok).toBe(true);
    expect((await getProject(id))?.project).toMatchObject({ name: "Fee work", summary: "Updated", status: "Paused" });

    expect((await setProjectArchived(id, true)).ok).toBe(true);
    expect((await getProject(id))?.project.archived_at).toBeTruthy();
    expect((await setProjectArchived(id, false)).ok).toBe(true);
    expect((await getProject(id))?.project.archived_at).toBeNull();

    expect((await addProjectBill(id, bill)).ok).toBe(true);
    expect((await getProject(id))?.bills.map((row) => row.label)).toEqual(["AB901"]);
    expect((await removeProjectBill(id, bill)).ok).toBe(true);
    expect((await getProject(id))?.bills).toEqual([]);

    expect((await deleteProject(id)).ok).toBe(true);
    expect(await getProject(id)).toBeNull();
    expect((await listProjects()).some((row) => row.id === id)).toBe(false);
    expect((await restoreProject(id)).ok).toBe(true);
    expect(await getProject(id)).not.toBeNull();

    const page = new FormData();
    page.set("projectId", id);
    page.set("title", "Worksheet");
    expect((await savePage(page)).ok).toBe(true);
    const pageId = (await getProject(id))?.pages[0].id as string;
    expect((await renamePage(pageId, "One pager")).ok).toBe(true);
    expect((await getPage(pageId)).title).toBe("One pager");
    expect((await setPageArchived(pageId, true)).ok).toBe(true);
    expect((await getPage(pageId)).archived_at).toBeTruthy();
    expect((await deletePage(pageId)).ok).toBe(true);
    expect(await getPage(pageId)).toBeNull();
    expect((await getProject(id))?.pages).toEqual([]);
    expect((await restorePage(pageId)).ok).toBe(true);
    expect((await getPage(pageId)).title).toBe("One pager");
  });
});
