import Link from "next/link";
import { PageHead } from "@/components/ui";
import { saveProject } from "@/lib/workspace-actions";
import { listProjects } from "@/lib/workspace";

export default async function ProjectsPage() {
  const projects = await listProjects();
  return (
    <>
      <PageHead eyebrow="Workspace" title="Projects" sub="Work that is not a single bill. Each project holds pages, notes, and tasks." />
      <form action={saveProject} className="card row wrap" style={{ marginBottom: 16 }}>
        <input className="input" name="name" placeholder="Project name" required style={{ flex: "1 1 200px" }} />
        <input className="input" name="summary" placeholder="One line" style={{ flex: "2 1 260px" }} />
        <button className="btn btn-primary" type="submit">Create</button>
      </form>
      <div className="grid-2">
        {projects.map((project) => (
          <Link key={project.id} href={`/projects/${project.id}`} className="card">
            <span className="pill">{project.status}</span>
            <h2>{project.name}</h2>
            <p className="muted">{project.summary || "No summary."}</p>
            <p className="faint">{project.open_tasks} open tasks · {project.pages} pages</p>
          </Link>
        ))}
      </div>
    </>
  );
}
