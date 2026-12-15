export type AgendaBill = {
  id?: string;
  bill_number: string | null;
  bdr_number: string;
  title: string | null;
  yours?: boolean;
};

export type CalHearing = {
  id: string;
  starts_at: string;
  day?: string;
  type: string | null;
  event: string | null;
  committee: string;
  agenda: AgendaBill[];
};

export type CalDeadline = { name: string; deadline_date: string; description: string | null };
export type CalTask = { id: string; title: string; due: string | null };

export type Mark = { kind: "hearing" | "deadline" | "task"; label: string };

export function monthOf(today: string): { year: number; month: number } {
  const [year, month] = today.split("-").map(Number);
  return { year, month: month - 1 };
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function monthGrid(year: number, month: number, today: string) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = dayKey(date);
    return { key, date: date.getDate(), muted: date.getMonth() !== month, today: key === today };
  });
}

export function marksFor(
  hearings: CalHearing[],
  deadlines: CalDeadline[],
  tasks: CalTask[],
  hearingDay: (hearing: CalHearing) => string,
): Map<string, Mark[]> {
  const map = new Map<string, Mark[]>();
  const add = (key: string, mark: Mark) => map.set(key, [...(map.get(key) || []), mark]);
  for (const hearing of hearings) add(hearingDay(hearing), { kind: "hearing", label: hearing.committee });
  for (const deadline of deadlines) add(deadline.deadline_date.slice(0, 10), { kind: "deadline", label: deadline.name });
  for (const task of tasks) if (task.due) add(task.due.slice(0, 10), { kind: "task", label: task.title });
  return map;
}

export function clip(marks: Mark[], limit = 3) {
  return { shown: marks.slice(0, limit), more: Math.max(0, marks.length - limit) };
}
