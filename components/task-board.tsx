"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckSquare, ListTodo, Plus } from "lucide-react";
import { useSave } from "@/components/toaster";
import { EmptyState } from "@/components/ui";
import { MotionCheck, MotionIcon } from "@/components/motion-icons";
import { billLabel, formatDay } from "@/lib/format";
import { dropTask, patchTask, taskLane } from "@/lib/task-model";
import { addCheckItem, deleteTask, removeCheckItem, saveTask, setTaskStatus, toggleCheck } from "@/lib/workspace-actions";
import type { TaskRow } from "@/lib/workspace";
import { PRIORITIES } from "@/lib/constants";

const COLUMNS = ["To Do", "In Progress", "Blocked", "Done"];
type BillChoice = { id: string; label: string; title: string | null };

export function TaskBoard({ tasks, projects, projectId, bills = [], compose = false, focusId = null }: { tasks: TaskRow[]; projects: Array<{ id: string; name: string }>; projectId?: string; bills?: BillChoice[]; compose?: boolean; focusId?: string | null }) {
  const router = useRouter();
  const save = useSave();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const titleRef = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<"mine" | "board">("mine");
  const [items, setItems] = useState(tasks);
  const [openId, setOpenId] = useState<string | null>(focusId);
  useEffect(() => { setItems(tasks); }, [tasks]);
  useEffect(() => { if (compose) titleRef.current?.focus(); }, [compose]);
  useEffect(() => { if (focusId) setOpenId(focusId); }, [focusId]);
  const groups = useMemo(() => ({
    overdue: items.filter((task) => taskLane(task, today) === "overdue"),
    today: items.filter((task) => taskLane(task, today) === "today"),
    upcoming: items.filter((task) => taskLane(task, today) === "upcoming"),
    none: items.filter((task) => taskLane(task, today) === "none"),
  }), [items, today]);
  const open = items.find((task) => task.id === openId) || null;

  async function finish(task: TaskRow) {
    const next = task.status === "Done" ? "To Do" : "Done";
    const back = task.status;
    patch(task.id, { status: next });
    const result = await save("Task", () => setTaskStatus(task.id, next), () => {
      patch(task.id, { status: back });
      void save("Task", () => setTaskStatus(task.id, back));
    });
    if (!result.ok) patch(task.id, { status: back });
  }

  function patch(id: string, next: Partial<TaskRow>) {
    setItems((current) => patchTask(current, id, next));
  }

  return (
    <div className="workspace">
      <div className="row wrap">
        <div className="segmented">
          <button type="button" className={view === "mine" ? "on" : ""} onClick={() => setView("mine")}>My tasks</button>
          <button type="button" className={view === "board" ? "on" : ""} onClick={() => setView("board")}>Board</button>
        </div>
      </div>
      <form className="quick-add" onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const title = String(form.get("title") || "").trim();
        if (!title) return;
        const due = String(form.get("due") || "") || null;
        const priority = String(form.get("priority") || "Medium");
        const reminderLocal = String(form.get("reminder") || "") || null;
        const nextProject = projectId || String(form.get("projectId") || "") || null;
        setItems((current) => [{ id: `new-${Date.now()}`, title, type: null, due, status: "To Do", priority, reminderAt: null, reminderLocal, notes: null, checklist: [], billId: null, billNumber: null, bdr: null, projectId: nextProject, projectName: null }, ...current]);
        await save("Task", () => saveTask(form));
        event.currentTarget.reset();
        router.refresh();
      }}>
        <Plus size={16} />
        <input ref={titleRef} name="title" placeholder="Add a task" required aria-label="Task" />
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
          <TaskColumn title="Overdue" hint="Past the due date" tasks={groups.overdue} onOpen={setOpenId} onFinish={finish} icon={CalendarClock} />
          <TaskColumn title="Today" hint="Due in Pacific time" tasks={groups.today} onOpen={setOpenId} onFinish={finish} icon={CheckSquare} />
          <TaskColumn title="Upcoming" hint="Still ahead" tasks={groups.upcoming} onOpen={setOpenId} onFinish={finish} icon={ListTodo} />
          <TaskColumn title="No date" hint="No due date, so it stays visible" tasks={groups.none} onOpen={setOpenId} onFinish={finish} icon={ListTodo} />
        </div>
      ) : (
        <div className="board">
          {COLUMNS.map((status) => {
            const column = items.filter((task) => task.status === status);
            return (
              <section key={status} className="board-col" onDragOver={(event) => event.preventDefault()} onDrop={async (event) => {
                const id = event.dataTransfer.getData("text/plain");
                if (!id) return;
                patch(id, { status });
                await save("Task", () => setTaskStatus(id, status));
              }}>
                <header><strong>{status}</strong><span className="count">{column.length}</span></header>
                {column.length === 0 ? <p className="lane-empty">Drop a task here</p> : <TaskCards tasks={column} onOpen={setOpenId} onFinish={finish} />}
              </section>
            );
          })}
        </div>
      )}
      {open ? (
        <TaskSheet
          task={open}
          projects={projects}
          bills={bills}
          onClose={() => setOpenId(null)}
          onPatch={(next) => patch(open.id, next)}
          onDelete={async () => {
            setItems((current) => dropTask(current, open.id));
            setOpenId(null);
            await save("Task", () => deleteTask(open.id));
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function TaskColumn({ title, hint, tasks, onOpen, onFinish, icon }: { title: string; hint: string; tasks: TaskRow[]; onOpen: (id: string) => void; onFinish: Finish; icon: typeof ListTodo }) {
  return (
    <section className="task-column card">
      <header><h2><MotionIcon name="check" active={title === "Today"} />{title}</h2><span>{tasks.length}</span></header>
      <p className="faint">{hint}</p>
      {tasks.length === 0 ? <EmptyState icon={icon} title={title === "No date" ? "Nothing without a date" : `Nothing ${title.toLowerCase()}`}>{title === "No date" ? "A task without a due date stays in this lane." : "This lane stays clear until a due date falls in it."}</EmptyState> : null}
      <TaskCards tasks={tasks} onOpen={onOpen} onFinish={onFinish} />
    </section>
  );
}

type Finish = (task: TaskRow) => Promise<void>;

/** Cards make room for each other, and a finished one leaves after its check has drawn. */
function TaskCards({ tasks, onOpen, onFinish }: { tasks: TaskRow[]; onOpen: (id: string) => void; onFinish: Finish }) {
  return (
    <AnimatePresence initial={false}>
      {tasks.map((task) => (
        <motion.div
          key={task.id}
          className="task-slot"
          layout="position"
          initial={{ opacity: 0, scale: 0.94, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, height: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 36 }}
        >
          <TaskCard task={task} onOpen={onOpen} onFinish={onFinish} />
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

const CHECK_MS = 620;

function TaskCard({ task, onOpen, onFinish }: { task: TaskRow; onOpen: (id: string) => void; onFinish: Finish }) {
  const [leaving, setLeaving] = useState(false);
  const done = leaving || task.status === "Done";
  function tick() {
    if (leaving) return;
    if (task.status === "Done") { void onFinish(task); return; }
    setLeaving(true);
    window.setTimeout(() => { setLeaving(false); void onFinish(task); }, CHECK_MS);
  }
  return (
    <article className={`task-card ${done ? "is-done" : ""}`} draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", task.id)}>
      <button type="button" className="task-tick" onClick={tick} aria-pressed={done} aria-label={done ? `Reopen ${task.title}` : `Finish ${task.title}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-6.5" pathLength="1" /></svg>
      </button>
      <button type="button" className="task-title" onClick={() => onOpen(task.id)}><span>{task.title}</span></button>
      <p className="faint">{task.due ? formatDay(task.due) : "No date"}{task.priority ? ` · ${task.priority}` : ""} · {task.status}</p>
      {task.billNumber || task.bdr ? <p className="task-bill">{billLabel({ bill_number: task.billNumber, bdr_number: task.bdr })}</p> : null}
    </article>
  );
}

function TaskSheet({ task, projects, bills, onClose, onPatch, onDelete }: { task: TaskRow; projects: Array<{ id: string; name: string }>; bills: BillChoice[]; onClose: () => void; onPatch: (next: Partial<TaskRow>) => void; onDelete: () => Promise<void> }) {
  const report = useSave();
  const [billQuery, setBillQuery] = useState("");
  const [step, setStep] = useState("");
  const matches = bills.filter((bill) => `${bill.label} ${bill.title || ""}`.toLowerCase().includes(billQuery.trim().toLowerCase())).slice(0, 8);

  async function save(next: Partial<TaskRow>) {
    const merged = { ...task, ...next };
    onPatch(next);
    const form = new FormData();
    form.set("id", task.id);
    form.set("title", merged.title);
    form.set("type", merged.type || "");
    form.set("due", merged.due || "");
    form.set("status", merged.status);
    form.set("priority", merged.priority || "");
    form.set("reminder", merged.reminderLocal || "");
    form.set("notes", merged.notes || "");
    form.set("billId", merged.billId || "");
    form.set("projectId", merged.projectId || "");
    await report("Task", () => saveTask(form));
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" role="dialog" aria-label="Task" onClick={(event) => event.stopPropagation()} onSubmit={(event) => event.preventDefault()}>
        <div className="row wrap">
          <h2>Task</h2>
          <button type="button" className="btn btn-sm spacer-left" onClick={onClose}>Close</button>
        </div>
        <label className="field">Title<input className="input" value={task.title} aria-label="Title" onChange={(event) => onPatch({ title: event.target.value })} onBlur={(event) => void save({ title: event.target.value })} /></label>
        <label className="field">Due<input className="input" type="date" value={task.due || ""} aria-label="Due" onChange={(event) => void save({ due: event.target.value || null })} /></label>
        <label className="field">Reminder<input className="input" type="datetime-local" value={task.reminderLocal || ""} aria-label="Reminder" onChange={(event) => void save({ reminderLocal: event.target.value || null })} /></label>
        <label className="field">Priority
          <select className="select" value={task.priority || "Medium"} aria-label="Priority" onChange={(event) => void save({ priority: event.target.value })}>
            {PRIORITIES.map((priority) => <option key={priority}>{priority}</option>)}
          </select>
        </label>
        <label className="field">Status
          <select className="select" value={task.status} aria-label="Status" onChange={(event) => void save({ status: event.target.value })}>
            {COLUMNS.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label className="field">Project
          <select className="select" value={task.projectId || ""} aria-label="Project" onChange={(event) => void save({ projectId: event.target.value || null })}>
            <option value="">No project</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
        <label className="field">Bill
          <input className="input" value={billQuery} placeholder={task.billNumber || task.bdr ? billLabel({ bill_number: task.billNumber, bdr_number: task.bdr }) : "Search bills"} aria-label="Bill" onChange={(event) => setBillQuery(event.target.value)} />
        </label>
        {billQuery.trim() ? (
          <ul className="list">
            {matches.map((bill) => (
              <li key={bill.id}><button type="button" className="btn btn-sm" onClick={() => { setBillQuery(""); void save({ billId: bill.id, billNumber: bill.label, bdr: null }); }}>{bill.label} {bill.title || ""}</button></li>
            ))}
            <li><button type="button" className="btn btn-sm" onClick={() => { setBillQuery(""); void save({ billId: null, billNumber: null, bdr: null }); }}>Clear bill</button></li>
          </ul>
        ) : null}
        <label className="field">Notes<textarea className="textarea" value={task.notes || ""} aria-label="Notes" onChange={(event) => onPatch({ notes: event.target.value })} onBlur={(event) => void save({ notes: event.target.value })} /></label>
        <h3>Checklist</h3>
        <ul className="task-checks">
          {task.checklist.map((check, index) => (
            <li key={`${check.text}-${index}`}>
              <MotionCheck checked={check.done} onChange={() => {
                const checklist = task.checklist.map((item, itemIndex) => itemIndex === index ? { ...item, done: !item.done } : item);
                onPatch({ checklist });
                void report("Checklist", () => toggleCheck(task.id, index));
              }}>{check.text}</MotionCheck>
              <button type="button" className="btn btn-sm" onClick={() => {
                onPatch({ checklist: task.checklist.filter((_, itemIndex) => itemIndex !== index) });
                void report("Checklist", () => removeCheckItem(task.id, index));
              }}>Remove</button>
            </li>
          ))}
        </ul>
        <div className="row">
          <input className="input" value={step} placeholder="Add a checklist step" aria-label="Checklist step" onChange={(event) => setStep(event.target.value)} />
          <button type="button" className="btn btn-sm" onClick={() => {
            const text = step.trim();
            if (!text) return;
            onPatch({ checklist: [...task.checklist, { text, done: false }] });
            setStep("");
            void report("Checklist", () => addCheckItem(task.id, text));
          }}>Add</button>
        </div>
        <button type="button" className="btn" onClick={() => { if (window.confirm("Delete this task?")) void onDelete(); }}>Delete task</button>
      </form>
    </div>
  );
}
