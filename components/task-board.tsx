"use client";

import { useMemo, useState } from "react";
import { addCheckItem, saveTask, setTaskStatus, toggleCheck } from "@/lib/workspace-actions";
import type { TaskRow } from "@/lib/workspace";

const COLUMNS = ["To Do", "In Progress", "Blocked", "Done"];

function bucket(task: TaskRow, today: string): "overdue" | "today" | "upcoming" | "later" {
  if (!task.due || task.status === "Done") return "later";
  if (task.due < today) return "overdue";
  if (task.due === today) return "today";
  return "upcoming";
}

export function TaskBoard({ tasks, projects, projectId }: { tasks: TaskRow[]; projects: Array<{ id: string; name: string }>; projectId?: string }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const [view, setView] = useState<"mine" | "board">("mine");
  const groups = useMemo(() => ({
    overdue: tasks.filter((task) => bucket(task, today) === "overdue"),
    today: tasks.filter((task) => bucket(task, today) === "today"),
    upcoming: tasks.filter((task) => bucket(task, today) === "upcoming"),
  }), [tasks, today]);
  return (
    <div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <div className="segmented">
          <button type="button" className={view === "mine" ? "on" : ""} onClick={() => setView("mine")}>My tasks</button>
          <button type="button" className={view === "board" ? "on" : ""} onClick={() => setView("board")}>Board</button>
        </div>
      </div>
      <form action={saveTask} className="card stack" style={{ marginBottom: 14 }}>
        <strong>New task</strong>
        <div className="row wrap">
          <input className="input" name="title" placeholder="What needs doing" required style={{ flex: "1 1 220px" }} />
          <input className="input" type="date" name="due" />
          <input className="input" type="datetime-local" name="reminder" title="Reminder" />
          <select className="select" name="priority" defaultValue="Medium"><option>High</option><option>Medium</option><option>Low</option><option>None</option></select>
          <select className="select" name="status" defaultValue="To Do">{COLUMNS.map((status) => <option key={status}>{status}</option>)}</select>
          <select className="select" name="projectId" defaultValue={projectId || ""}><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
          <button className="btn btn-primary" type="submit">Add</button>
        </div>
      </form>
      {view === "mine" ? (
        <div className="grid-3">
          <TaskColumn title="Overdue" tasks={groups.overdue} />
          <TaskColumn title="Today" tasks={groups.today} />
          <TaskColumn title="Upcoming" tasks={groups.upcoming} />
        </div>
      ) : (
        <div className="board">
          {COLUMNS.map((status) => (
            <section key={status} className="board-col" onDragOver={(event) => event.preventDefault()} onDrop={async (event) => {
              const id = event.dataTransfer.getData("text/plain");
              if (id) await setTaskStatus(id, status);
            }}>
              <header><strong>{status}</strong><span className="count">{tasks.filter((task) => task.status === status).length}</span></header>
              {tasks.filter((task) => task.status === status).map((task) => <TaskCard key={task.id} task={task} />)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function TaskColumn({ title, tasks }: { title: string; tasks: TaskRow[] }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {tasks.length === 0 ? <p className="muted">Nothing here.</p> : tasks.map((task) => <TaskCard key={task.id} task={task} />)}
    </section>
  );
}

function TaskCard({ task }: { task: TaskRow }) {
  const [item, setItem] = useState("");
  return (
    <article className="board-card" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)} style={{ display: "block", marginBottom: 8 }}>
      <strong>{task.title}</strong>
      <p className="faint" style={{ fontSize: 12 }}>{[task.due, task.priority, task.projectName, task.billNumber || task.bdr].filter(Boolean).join(" · ") || "No due date"}</p>
      {task.reminderAt ? <p className="faint" style={{ fontSize: 12 }}>Reminder {new Date(task.reminderAt).toLocaleString()}</p> : null}
      <ul>
        {task.checklist.map((check, index) => (
          <li key={`${check.text}-${index}`}><label><input type="checkbox" checked={check.done} onChange={() => toggleCheck(task.id, index)} /> {check.text}</label></li>
        ))}
      </ul>
      <form className="row" action={async (form) => { await addCheckItem(task.id, String(form.get("item") || "")); setItem(""); }} style={{ marginTop: 6 }}>
        <input className="input" name="item" value={item} onChange={(event) => setItem(event.target.value)} placeholder="Checklist item" style={{ minHeight: 30 }} />
      </form>
    </article>
  );
}
