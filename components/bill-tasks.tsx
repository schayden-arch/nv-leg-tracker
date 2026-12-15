import { SaveForm } from "@/components/save-form";
import { billLabel, formatDay } from "@/lib/format";
import { saveTask } from "@/lib/workspace-actions";
import type { TaskRow } from "@/lib/workspace";

export function BillTasks({ billId, tasks }: { billId: string; tasks: TaskRow[] }) {
  const mine = tasks.filter((task) => task.billId === billId);
  return (
    <section className="card">
      <h2>Tasks</h2>
      <SaveForm label="Task" action={saveTask} className="quick-add">
        <input type="hidden" name="billId" value={billId} />
        <input type="hidden" name="status" value="To Do" />
        <input name="title" placeholder="Add a task for this bill" aria-label="Task" required />
        <input type="date" name="due" aria-label="Due date" />
        <button className="btn btn-primary" type="submit">Add</button>
      </SaveForm>
      {mine.length === 0 ? <p className="muted">No tasks on this bill yet.</p> : (
        <ul className="list">
          {mine.map((task) => (
            <li key={task.id} className="list-row">
              <span className="main-text"><strong>{task.title}</strong><small>{task.status}{task.due ? ` · Due ${formatDay(task.due)}` : ""}</small></span>
              {task.billNumber || task.bdr ? <span className="end">{billLabel({ bill_number: task.billNumber, bdr_number: task.bdr })}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
