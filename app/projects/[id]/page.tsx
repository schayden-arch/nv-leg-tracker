import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { NoteEditor } from "@/components/editor";
import { TaskBoard } from "@/components/task-board";
import { RecordCrumb } from "@/components/record-crumb";
import { EmptyState } from "@/components/ui";
import { SaveForm } from "@/components/save-form";
import { savePage, saveProject } from "@/lib/workspace-actions";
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
      <p className="kicker" style={{ marginBottom: 8 }}><Link href="/projects">Projects</Link></p>
      <SaveForm label="Project" action={saveProject} className="project-hero card">
        <input type="hidden" name="id" value={id} />
        <input className="hero-name" name="name" defaultValue={project.name} aria-label="Project name" required />
        <input className="hero-summary" name="summary" defaultValue={project.summary || ""} placeholder="What this project is for" aria-label="Summary" />
        <div className="row wrap">
          <select name="status" defaultValue={project.status} aria-label="Status">
            <option>Active</option>
            <option>Paused</option>
            <option>Done</option>
          </select>
          <button className="btn btn-primary" type="submit">Save</button>
        </div>
      </SaveForm>
      <div className="grid-2" style={{ marginTop: 16 }}>
        <section className="card glass">
          <div className="card-head"><h2>Project note</h2></div>
          <div className="card-body">
            <NoteEditor ownerType="project" ownerId={id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
          </div>
        </section>
        <section className="card glass">
          <div className="card-head"><h2>Pages</h2></div>
          <div className="card-body">
            {found.pages.length === 0 ? <EmptyState icon={FileText} title="No pages yet">A page is a longer note that lives with this project.</EmptyState> : (
              <ul className="page-links">
                {found.pages.map((page) => <li key={page.id}><Link href={`/pages/${page.id}`}>{page.title}</Link></li>)}
              </ul>
            )}
            <SaveForm label="Page" action={savePage} className="quick-add">
              <input type="hidden" name="projectId" value={id} />
              <input name="title" placeholder="New page" required aria-label="Page title" />
              <button className="btn" type="submit">Add</button>
            </SaveForm>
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
