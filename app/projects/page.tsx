import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { FolderKanban, Plus } from "lucide-react";
import { EmptyState, PageHead } from "@/components/ui";
import { saveProject } from "@/lib/workspace-actions";
import { listProjects } from "@/lib/workspace";

export default async function ProjectsPage() {
  await requirePage();
  const projects = await listProjects();
  return (
    <>
      <PageHead eyebrow="Workspace" title="Projects" sub="Work that is bigger than one bill. Each project holds a note, pages, and tasks." />
      <div className="project-grid">
        {projects.map((project) => (
          <Link key={project.id} href={`/projects/${project.id}`} className="project-card glass">
            <span className="pill">{project.status}</span>
            <h2>{project.name}</h2>
            <p>{project.summary || "No summary yet."}</p>
            <footer><b>{project.open_tasks}</b> open tasks · <b>{project.pages}</b> pages</footer>
          </Link>
        ))}
        <form action={saveProject} className="project-card project-new glass-strong">
          <Plus size={16} />
          <strong>New project</strong>
          <input name="name" placeholder="Name" required aria-label="Project name" />
          <input name="summary" placeholder="One line about the work" aria-label="Summary" />
          <button className="btn btn-primary" type="submit">Create</button>
        </form>
      </div>
      {projects.length === 0 ? <EmptyState icon={FolderKanban} title="No projects yet">Create one for session week, a committee, or a stack of related bills.</EmptyState> : null}
    </>
  );
}
