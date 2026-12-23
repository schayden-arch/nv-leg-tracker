import { requirePerson } from "@/lib/auth";
import { getPool } from "@/lib/db";
import { SESSION, daysUntil, formatWhen, pacificToday } from "@/lib/format";

export type Fact = { label: string; value: string };

/** The live numbers on the Bill Desk tile. */
export async function billDeskFacts(): Promise<Fact[]> {
  await requirePerson();
  const db = getPool();
  const [hearing, tasks, mine] = await Promise.all([
    db.query<{ starts_at: Date; committee: string }>(
      `select h.starts_at, c.name as committee from hearings h join committees c on c.id = h.committee_id
       where h.starts_at > now() order by h.starts_at limit 1`,
    ),
    db.query<{ n: number }>("select count(*)::int as n from tasks where status is distinct from 'Done' and due_date <= $1::date", [pacificToday()]),
    db.query<{ n: number }>("select count(*)::int as n from bill_stances where position is not null or priority in ('High', 'Medium')"),
  ]);
  const toConvene = daysUntil(SESSION.convenes);
  const toSineDie = daysUntil(SESSION.sineDie);
  const session = toConvene > 0
    ? { label: "Session convenes", value: `${toConvene} ${toConvene === 1 ? "day" : "days"}` }
    : toSineDie >= 0 ? { label: "Session", value: `Day ${1 - toConvene} of 120` } : { label: "Session", value: "Adjourned" };
  const next = hearing.rows[0];
  return [
    session,
    { label: "Bills you track", value: mine.rows[0].n.toLocaleString() },
    { label: "Tasks due", value: tasks.rows[0].n.toLocaleString() },
    { label: "Next hearing", value: next ? `${next.committee}, ${formatWhen(next.starts_at)}` : "None posted" },
  ];
}

export function greeting(now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function longToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric" }).format(now);
}
