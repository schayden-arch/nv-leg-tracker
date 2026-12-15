export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + days));
  return next.toISOString().slice(0, 10);
}

export function deskWindow(today: string) {
  return { today, tomorrow: addDays(today, 1), deadlineEnd: addDays(today, 7) };
}

export function onDeskDay(day: string, today: string): boolean {
  const window = deskWindow(today);
  return day === window.today || day === window.tomorrow;
}

export function deadlineSoon(day: string, today: string): boolean {
  const window = deskWindow(today);
  return day >= window.today && day <= window.deadlineEnd;
}

export function taskDueOrOverdue(due: string | null, status: string | null, today: string): boolean {
  if (!due || status === "Done") return false;
  return due.slice(0, 10) <= today;
}

export function seriesHasCounts(rows: Array<{ n?: number; total?: number }>): boolean {
  return rows.some((row) => Number(row.n ?? row.total ?? 0) > 0);
}
