"use client";

import { useSave } from "@/components/toaster";
import { saveProject } from "@/lib/workspace-actions";

export function NewProject() {
  const save = useSave();
  return (
    <form className="project-card project-new card" onSubmit={async (event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const result = await save("Project", () => saveProject(form));
      if (result.ok) event.currentTarget.reset();
    }}>
      <strong>New project</strong>
      <input name="name" placeholder="Name" required aria-label="Project name" />
      <input name="summary" placeholder="One line about the work" aria-label="Summary" />
      <button className="btn btn-primary" type="submit">Create</button>
    </form>
  );
}
