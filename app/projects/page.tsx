import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { FolderKanban } from "lucide-react";
import { NewProject } from "@/components/new-project";
import { EmptyState, PageHead } from "@/components/ui";
import { listProjects } from "@/lib/workspace";

export default async function ProjectsPage() {
  await requirePage();
  const projects = await listProjects();
  return (
    <>
      <PageHead eyebrow="Workspace" title="Projects" icon="folder" sub="Work that is bigger than one bill. Each project holds bills, a note, pages, and tasks." actions={<><Link className="btn btn-primary" href="/tasks">Tasks</Link><Link className="btn" href="/bills">Bills</Link></>} />
      <div className="project-grid">
        {projects.map((project) => (
          <Link key={project.id} href={`/projects/${project.id}`} className="project-card glass">
            <span className="row wrap">{project.archived_at ? <span className="pill">Archived</span> : null}<span className="pill">{project.status}</span></span>
            <h2>{project.name}</h2>
            <p>{project.summary || "No summary yet."}</p>
            <footer><b>{project.bills}</b> {Number(project.bills) === 1 ? "bill" : "bills"} · <b>{project.open_tasks}</b> open {Number(project.open_tasks) === 1 ? "task" : "tasks"} · <b>{project.pages}</b> {Number(project.pages) === 1 ? "page" : "pages"}</footer>
          </Link>
        ))}
        <NewProject />
      </div>
      {projects.length === 0 ? <EmptyState icon={FolderKanban} title="No projects yet">Create one for session week, a committee, or a stack of related bills.</EmptyState> : null}
    </>
  );
}
