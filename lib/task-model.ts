export type TaskLane = "overdue" | "today" | "upcoming" | "none";

export function taskLane(task: { due: string | null; status: string }, today: string): TaskLane | "hidden" {
  if (!task.due) return "none";
  if (task.status === "Done") return "hidden";
  if (task.due < today) return "overdue";
  if (task.due === today) return "today";
  return "upcoming";
}

export function patchTask<T extends { id: string }>(tasks: T[], id: string, patch: Partial<T>): T[] {
  return tasks.map((task) => (task.id === id ? { ...task, ...patch } : task));
}

export function dropTask<T extends { id: string }>(tasks: T[], id: string): T[] {
  return tasks.filter((task) => task.id !== id);
}

export function reminderButtonLabel(input: {
  hasNotification: boolean;
  permission: "granted" | "denied" | "default" | "missing";
  hasKey: boolean;
}): "On" | "Blocked by browser" | "Push not configured" | "Enable reminders" {
  if (!input.hasNotification || input.permission === "denied" || input.permission === "missing") return "Blocked by browser";
  if (!input.hasKey) return "Push not configured";
  if (input.permission === "granted") return "On";
  return "Enable reminders";
}
