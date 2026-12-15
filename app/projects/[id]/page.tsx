import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteEditor } from "@/components/editor";
import { TaskBoard } from "@/components/task-board";
import { RecordCrumb } from "@/components/record-crumb";
import { ProjectBills, ProjectHeader, ProjectPages } from "@/components/project-desk";
import { getDocument, getProject, listBillChoices, listProjects, listTasks } from "@/lib/workspace";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage();
  const { id } = await params;
  const found = await getProject(id);
  if (!found) notFound();
  const [doc, tasks, projects, bills] = await Promise.all([getDocument("project", id), listTasks(), listProjects(), listBillChoices()]);
  const mine = tasks.filter((task) => task.projectId === id);
  const project = found.project;
  return (
    <>
      <RecordCrumb title={project.name} />
      <p className="kicker"><Link href="/projects">Projects</Link></p>
      <ProjectHeader id={id} name={project.name} summary={project.summary || ""} status={project.status} archived={Boolean(project.archived_at)} />
      <ProjectBills projectId={id} bills={found.bills} choices={bills} />
      <div className="grid-2">
        <section className="card glass">
          <div className="card-head"><h2>Project note</h2></div>
          <div className="card-body">
            <NoteEditor ownerType="project" ownerId={id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
          </div>
        </section>
        <section className="card glass">
          <div className="card-head"><h2>Pages</h2></div>
          <div className="card-body">
            <ProjectPages projectId={id} pages={found.pages.map((page) => ({ id: page.id, title: page.title, archived: Boolean(page.archived_at) }))} />
          </div>
        </section>
      </div>
      <section style={{ marginTop: 18 }}>
        <h2 style={{ fontSize: 16, margin: "0 0 10px" }}>Tasks in this project</h2>
        <TaskBoard tasks={mine} projectId={id} bills={bills} projects={projects.map((item) => ({ id: item.id, name: item.name }))} />
      </section>
    </>
  );
}
