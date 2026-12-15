import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteEditor } from "@/components/editor";
import { TaskBoard } from "@/components/task-board";
import { savePage } from "@/lib/workspace-actions";
import { getDocument, getProject, listProjects, listTasks } from "@/lib/workspace";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await getProject(id);
  if (!found) notFound();
  const [doc, tasks, projects] = await Promise.all([getDocument("project", id), listTasks(), listProjects()]);
  const mine = tasks.filter((task) => task.projectId === id);
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker"><Link href="/projects">Projects</Link> · {found.project.status}</p>
          <h1>{found.project.name}</h1>
          <p className="muted">{found.project.summary}</p>
        </div>
      </header>
      <div className="grid-2">
        <section className="card">
          <h2>Project note</h2>
          <NoteEditor ownerType="project" ownerId={id} initial={doc.blocks} plainText={doc.plainText} updatedAt={doc.updatedAt} versions={doc.versions} />
        </section>
        <section className="card">
          <h2>Pages</h2>
          <ul className="list">{found.pages.map((page) => <li key={page.id}><Link href={`/pages/${page.id}`}>{page.title}</Link></li>)}</ul>
          <form action={savePage} className="row" style={{ marginTop: 10 }}>
            <input type="hidden" name="projectId" value={id} />
            <input className="input" name="title" placeholder="New page" required />
            <button className="btn" type="submit">Add</button>
          </form>
        </section>
      </div>
      <section style={{ marginTop: 16 }}>
        <h2>Tasks in this project</h2>
        <TaskBoard tasks={mine} projectId={id} projects={projects.map((project) => ({ id: project.id, name: project.name }))} />
      </section>
    </>
  );
}
