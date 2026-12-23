import { requirePage } from "@/lib/auth";
import { Installer } from "@/components/pwa";
import { TaskBoard } from "@/components/task-board";
import { PageHead } from "@/components/ui";
import { listBillChoices, listProjects, listTasks } from "@/lib/workspace";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ new?: string; task?: string }> }) {
  await requirePage();
  const query = await searchParams;
  const [tasks, projects, bills] = await Promise.all([listTasks(), listProjects(), listBillChoices()]);
  return (
    <>
      <PageHead eyebrow="Workspace" title="My tasks" icon="check" sub="Today, upcoming, and overdue. A reminder time asks the browser to notify you while this app is open, and via push once notification keys are set." actions={<><a className="btn btn-primary" href="/tasks?new=1">New task</a><Installer /></>} />
      <TaskBoard tasks={tasks} bills={bills} projects={projects.map((project) => ({ id: project.id, name: project.name }))} compose={query.new === "1"} focusId={query.task || null} />
    </>
  );
}
