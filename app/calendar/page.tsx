import { requirePage } from "@/lib/auth";
import { SessionCalendar } from "@/components/session-calendar";
import { PageHead } from "@/components/ui";
import { calendarAll } from "@/lib/queries";
import { listTasks } from "@/lib/workspace";

export default async function CalendarPage() {
  await requirePage();
  const [calendar, tasks] = await Promise.all([calendarAll(), listTasks()]);
  return (
    <>
      <PageHead eyebrow="Pacific time" title="Calendar" icon="calendar" sub="Hearings, statutory deadlines, and task due dates." actions={<><a className="btn btn-primary" href="/api/calendar">Download .ics</a><a className="btn" href="/tasks">Tasks</a></>} />
      <SessionCalendar hearings={calendar.hearings} deadlines={calendar.deadlines} tasks={tasks.filter((task) => task.due)} />
    </>
  );
}
