import { SessionCalendar } from "@/components/session-calendar";
import { PageHead } from "@/components/ui";
import { calendarAll } from "@/lib/queries";
import { listTasks } from "@/lib/workspace";

export default async function CalendarPage() {
  const [calendar, tasks] = await Promise.all([calendarAll(), listTasks()]);
  return (
    <>
      <PageHead eyebrow="Pacific time" title="Calendar" sub="Hearings, statutory deadlines, and task due dates." />
      <SessionCalendar hearings={calendar.hearings} deadlines={calendar.deadlines} tasks={tasks.filter((task) => task.due)} />
    </>
  );
}
