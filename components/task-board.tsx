"use client";

import { useMemo, useState } from "react";
import { CalendarClock, CheckSquare, ListTodo, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui";
import { billLabel } from "@/lib/format";
import { addCheckItem, saveTask, setTaskStatus, toggleCheck } from "@/lib/workspace-actions";
import type { TaskRow } from "@/lib/workspace";

const COLUMNS = ["To Do", "In Progress", "Blocked", "Done"];
const PRIORITIES = ["High", "Medium", "Low", "None"];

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
    <div className="workspace">
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <div className="segmented">
          <button type="button" className={view === "mine" ? "on" : ""} onClick={() => setView("mine")}>My tasks</button>
          <button type="button" className={view === "board" ? "on" : ""} onClick={() => setView("board")}>Board</button>
        </div>
      </div>
      <form action={saveTask} className="quick-add glass-strong">
        <Plus size={16} />
        <input name="title" placeholder="Add a task" required aria-label="Task" />
        <input type="date" name="due" aria-label="Due date" />
        <input type="datetime-local" name="reminder" aria-label="Reminder" />
        <select name="priority" defaultValue="Medium" aria-label="Priority">{PRIORITIES.map((item) => <option key={item}>{item}</option>)}</select>
        <input type="hidden" name="status" value="To Do" />
        {projectId ? <input type="hidden" name="projectId" value={projectId} /> : (
          <select name="projectId" defaultValue="" aria-label="Project">
            <option value="">No project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        )}
        <button className="btn btn-primary" type="submit">Add</button>
      </form>
      {view === "mine" ? (
        <div className="task-columns">
          <TaskColumn title="Overdue" hint="Past the due date" tasks={groups.overdue} projects={projects} icon={CalendarClock} />
          <TaskColumn title="Today" hint="Due in Pacific time" tasks={groups.today} projects={projects} icon={CheckSquare} />
          <TaskColumn title="Upcoming" hint="Still ahead" tasks={groups.upcoming} projects={projects} icon={ListTodo} />
        </div>
      ) : (
        <div className="board">
          {COLUMNS.map((status) => {
            const column = tasks.filter((task) => task.status === status);
            return (
              <section key={status} className="board-col glass" onDragOver={(event) => event.preventDefault()} onDrop={async (event) => {
                const id = event.dataTransfer.getData("text/plain");
                if (id) await setTaskStatus(id, status);
              }}>
                <header><strong>{status}</strong><span className="count">{column.length}</span></header>
                {column.length === 0 ? <p className="lane-empty">Drop a task here</p> : column.map((task) => <TaskCard key={task.id} task={task} projects={projects} />)}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TaskColumn({ title, hint, tasks, projects, icon }: { title: string; hint: string; tasks: TaskRow[]; projects: Array<{ id: string; name: string }>; icon: typeof ListTodo }) {
  return (
    <section className="task-column glass">
      <header><h2>{title}</h2><span>{tasks.length}</span></header>
      <p className="faint">{hint}</p>
      {tasks.length === 0 ? <EmptyState icon={icon} title={`Nothing ${title.toLowerCase()}`}>{title === "Today" ? "A task due today lands here." : "This lane stays clear until a due date falls in it."}</EmptyState> : tasks.map((task) => <TaskCard key={task.id} task={task} projects={projects} />)}
    </section>
  );
}

function TaskCard({ task, projects }: { task: TaskRow; projects: Array<{ id: string; name: string }> }) {
  const [item, setItem] = useState("");
  return (
    <article className="task-card" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)}>
      <form action={saveTask} className="task-edit">
        <input type="hidden" name="id" value={task.id} />
        <input type="hidden" name="type" value={task.type || ""} />
        <input type="hidden" name="notes" value={task.notes || ""} />
        <input type="hidden" name="billId" value={task.billId || ""} />
        <input className="task-title" name="title" defaultValue={task.title} aria-label="Title" onBlur={(event) => { if (event.target.value.trim() && event.target.value !== task.title) event.currentTarget.form?.requestSubmit(); }} />
        <div className="task-meta">
          <input type="date" name="due" defaultValue={task.due || ""} aria-label="Due" onChange={(event) => event.currentTarget.form?.requestSubmit()} />
          <input type="datetime-local" name="reminder" defaultValue={task.reminderLocal || ""} aria-label="Reminder" onChange={(event) => event.currentTarget.form?.requestSubmit()} />
          <select name="priority" defaultValue={task.priority || "Medium"} aria-label="Priority" onChange={(event) => event.currentTarget.form?.requestSubmit()}>
            {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
          </select>
          <select name="status" defaultValue={task.status} aria-label="Status" onChange={(event) => event.currentTarget.form?.requestSubmit()}>
            {COLUMNS.map((status) => <option key={status}>{status}</option>)}
          </select>
          <select name="projectId" defaultValue={task.projectId || ""} aria-label="Project" onChange={(event) => event.currentTarget.form?.requestSubmit()}>
            <option value="">No project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </div>
      </form>
      {task.reminderLocal ? <p className="faint">Reminder {task.reminderLocal.replace("T", " ")} Pacific</p> : null}
      {task.billNumber || task.bdr ? <p className="task-bill">{billLabel({ bill_number: task.billNumber, bdr_number: task.bdr })}</p> : null}
      {task.checklist.length > 0 ? (
        <ul className="task-checks">
          {task.checklist.map((check, index) => (
            <li key={`${check.text}-${index}`}><label><input type="checkbox" checked={check.done} onChange={() => toggleCheck(task.id, index)} /> <span>{check.text}</span></label></li>
          ))}
        </ul>
      ) : null}
      <form className="check-add" action={async (form) => { await addCheckItem(task.id, String(form.get("item") || "")); setItem(""); }}>
        <input name="item" value={item} onChange={(event) => setItem(event.target.value)} placeholder="Add a checklist step" aria-label="Checklist step" />
      </form>
    </article>
  );
}
