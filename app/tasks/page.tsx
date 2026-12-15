import { requirePage } from "@/lib/auth";
import { Installer } from "@/components/pwa";
import { TaskBoard } from "@/components/task-board";
import { PageHead } from "@/components/ui";
import { listBillChoices, listProjects, listTasks } from "@/lib/workspace";

export default async function TasksPage() {
  await requirePage();
  const [tasks, projects, bills] = await Promise.all([listTasks(), listProjects(), listBillChoices()]);
  return (
    <>
      <PageHead eyebrow="Workspace" title="My tasks" sub="Today, upcoming, and overdue. A reminder time asks the browser to notify you while this app is open, and via push once notification keys are set." actions={<Installer />} />
      <TaskBoard tasks={tasks} bills={bills} projects={projects.map((project) => ({ id: project.id, name: project.name }))} />
    </>
  );
}
