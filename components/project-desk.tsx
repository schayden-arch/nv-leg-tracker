"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileText } from "lucide-react";
import { SaveForm } from "@/components/save-form";
import { useSave } from "@/components/toaster";
import { EmptyState } from "@/components/ui";
import { MotionIcon } from "@/components/motion-icons";
import {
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
} from "@/lib/workspace-actions";

type BillChoice = { id: string; label: string; title: string | null; href: string };
type PageRow = { id: string; title: string; archived: boolean };

export function ProjectHeader({
  id,
  name,
  summary,
  status,
  archived,
}: {
  id: string;
  name: string;
  summary: string;
  status: string;
  archived: boolean;
}) {
  const save = useSave();
  const router = useRouter();
  const [title, setTitle] = useState(name);
  const [line, setLine] = useState(summary);
  const [state, setState] = useState(status);
  const [held, setHeld] = useState(archived);
  const [saved, setSaved] = useState({ title: name, line: summary, state: status });

  async function persist(next: { title: string; line: string; state: string }) {
    if (next.title === saved.title && next.line === saved.line && next.state === saved.state) return;
    const form = new FormData();
    form.set("id", id);
    form.set("name", next.title);
    form.set("summary", next.line);
    form.set("status", next.state);
    const result = await save("Project", () => saveProject(form));
    if (!result.ok) {
      setTitle(saved.title);
      setLine(saved.line);
      setState(saved.state);
      return;
    }
    setSaved(next);
    router.refresh();
  }

  async function toggleArchive() {
    const next = !held;
    setHeld(next);
    const result = await save("Project", () => setProjectArchived(id, next), () => {
      setHeld(!next);
      void setProjectArchived(id, !next);
    });
    if (!result.ok) setHeld(!next);
    else router.refresh();
  }

  async function remove() {
    const result = await save("Project", () => deleteProject(id), () => {
      void restoreProject(id);
      router.push(`/projects/${id}`);
    });
    if (result.ok) router.push("/projects");
  }

  return (
    <form className="project-hero card" onSubmit={(event) => event.preventDefault()}>
      {held ? <span className="pill">Archived</span> : null}
      <input className="hero-name" aria-label="Project name" value={title} onChange={(event) => setTitle(event.target.value)} onBlur={() => void persist({ title, line, state })} />
      <input className="hero-summary" aria-label="Summary" value={line} placeholder="What this project is for" onChange={(event) => setLine(event.target.value)} onBlur={() => void persist({ title, line, state })} />
      <div className="row wrap">
        <select aria-label="Status" value={state} onChange={(event) => { const next = event.target.value; setState(next); void persist({ title, line, state: next }); }}>
          <option>Active</option>
          <option>Paused</option>
          <option>Done</option>
        </select>
        <button type="button" className="btn btn-sm" onClick={() => void toggleArchive()}>{held ? "Unarchive" : "Archive"}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => void remove()}>Delete</button>
      </div>
    </form>
  );
}

export function ProjectBills({ projectId, bills, choices }: { projectId: string; bills: BillChoice[]; choices: BillChoice[] }) {
  const save = useSave();
  const [rows, setRows] = useState(bills);
  const [query, setQuery] = useState("");
  const taken = new Set(rows.map((bill) => bill.id));
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? choices.filter((bill) => !taken.has(bill.id) && `${bill.label} ${bill.title || ""}`.toLowerCase().includes(needle)).slice(0, 6)
    : [];

  async function add(bill: BillChoice) {
    const result = await save("Bill", () => addProjectBill(projectId, bill.id));
    if (!result.ok) return;
    setRows((current) => current.some((row) => row.id === bill.id) ? current : [...current, bill]);
    setQuery("");
  }

  async function remove(bill: BillChoice) {
    setRows((current) => current.filter((row) => row.id !== bill.id));
    const result = await save("Bill", () => removeProjectBill(projectId, bill.id), () => {
      setRows((current) => current.some((row) => row.id === bill.id) ? current : [...current, bill]);
      void addProjectBill(projectId, bill.id);
    });
    if (!result.ok) setRows((current) => current.some((row) => row.id === bill.id) ? current : [...current, bill]);
  }

  return (
    <section className="card">
      <div className="card-head"><h2>Bills</h2></div>
      <div className="card-body">
        {rows.length === 0 ? <p className="muted">No bills in this project yet.</p> : (
          <ul className="list">
            {rows.map((bill) => (
              <li key={bill.id} className="list-row">
                <Link href={bill.href}>{bill.label}</Link>
                <span className="muted">{bill.title}</span>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => void remove(bill)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
        <input className="input" value={query} placeholder="Add a bill" aria-label="Add a bill" onChange={(event) => setQuery(event.target.value)} />
        {matches.length > 0 ? (
          <ul className="list">
            {matches.map((bill) => (
              <li key={bill.id} className="list-row">
                <button type="button" className="btn btn-sm" onClick={() => void add(bill)}>{bill.label}</button>
                <span className="muted">{bill.title}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

export function ProjectPages({ projectId, pages }: { projectId: string; pages: PageRow[] }) {
  const save = useSave();
  const router = useRouter();
  const [rows, setRows] = useState(pages);

  async function toggle(page: PageRow) {
    const next = !page.archived;
    setRows((current) => current.map((row) => row.id === page.id ? { ...row, archived: next } : row));
    const result = await save("Page", () => setPageArchived(page.id, next), () => {
      setRows((current) => current.map((row) => row.id === page.id ? { ...row, archived: !next } : row));
      void setPageArchived(page.id, !next);
    });
    if (!result.ok) setRows((current) => current.map((row) => row.id === page.id ? { ...row, archived: page.archived } : row));
  }

  async function remove(page: PageRow) {
    setRows((current) => current.filter((row) => row.id !== page.id));
    const result = await save("Page", () => deletePage(page.id), () => {
      setRows((current) => current.some((row) => row.id === page.id) ? current : [...current, page].sort((a, b) => a.title.localeCompare(b.title)));
      void restorePage(page.id);
    });
    if (!result.ok) setRows((current) => current.some((row) => row.id === page.id) ? current : [...current, page]);
    else router.refresh();
  }

  return (
    <>
      {rows.length === 0 ? <EmptyState icon={FileText} title="No pages yet">A page is a longer note that lives with this project.</EmptyState> : (
        <ul className="list">
          {rows.map((page) => (
            <li key={page.id} className="list-row">
              <Link href={`/pages/${page.id}`}>{page.title}</Link>
              {page.archived ? <span className="pill">Archived</span> : null}
              <button type="button" className="btn btn-sm" onClick={() => void toggle(page)}>{page.archived ? "Unarchive" : "Archive"}</button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => void remove(page)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      <SaveForm label="Page" action={savePage} className="quick-add">
        <input type="hidden" name="projectId" value={projectId} />
        <input name="title" placeholder="New page" required aria-label="Page title" />
        <button className="btn" type="submit">Add</button>
      </SaveForm>
    </>
  );
}

export function PageHeader({
  id,
  title,
  projectId,
  archived,
}: {
  id: string;
  title: string;
  projectId: string | null;
  archived: boolean;
}) {
  const save = useSave();
  const router = useRouter();
  const [name, setName] = useState(title);
  const [held, setHeld] = useState(archived);
  const [saved, setSaved] = useState(title);

  async function persist() {
    if (name === saved) return;
    const result = await save("Page", () => renamePage(id, name));
    if (!result.ok) {
      setName(saved);
      return;
    }
    setSaved(name);
    router.refresh();
  }

  async function toggleArchive() {
    const next = !held;
    setHeld(next);
    const result = await save("Page", () => setPageArchived(id, next), () => {
      setHeld(!next);
      void setPageArchived(id, !next);
    });
    if (!result.ok) setHeld(!next);
    else router.refresh();
  }

  async function remove() {
    const result = await save("Page", () => deletePage(id), () => {
      void restorePage(id);
      router.push(`/pages/${id}`);
    });
    if (result.ok) router.push(projectId ? `/projects/${projectId}` : "/projects");
  }

  return (
    <div className="stack">
      {held ? <span className="pill">Archived</span> : null}
      <div className="row"><MotionIcon name="pages" active /><input className="hero-name" aria-label="Page title" value={name} onChange={(event) => setName(event.target.value)} onBlur={() => void persist()} /></div>
      <div className="row wrap">
        <button type="button" className="btn btn-sm" onClick={() => void toggleArchive()}>{held ? "Unarchive" : "Archive"}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => void remove()}>Delete</button>
      </div>
    </div>
  );
}
