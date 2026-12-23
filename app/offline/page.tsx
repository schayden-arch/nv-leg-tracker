import { requirePage } from "@/lib/auth";
import { todayPacket } from "@/lib/packet";
import { PageHead } from "@/components/ui";
import Link from "next/link";

export default async function OfflinePage() {
  await requirePage();
  const packet = await todayPacket();
  return (
    <>
      <PageHead eyebrow="Read only" title="Hearing day" icon="calendar" sub={`Saved at ${packet.savedAt}`} actions={<a className="btn btn-primary" href="/calendar">Calendar</a>} />
      {packet.hearings.length === 0 ? <p className="muted">No hearings today. Opening the app while online saves the next hearing day.</p> : packet.hearings.map((hearing) => (
        <section key={hearing.id} className="card">
          <h2><Link href={`/hearings/${hearing.id}`}>{hearing.committee}</Link></h2>
          <p className="muted">{hearing.when}{hearing.room ? ` · ${hearing.room}` : ""}</p>
          {hearing.bills.length === 0 ? <p className="muted">No bills on this agenda.</p> : (
            <ul className="list">
              {hearing.bills.map((bill) => (
                <li key={bill.href} className="list-row">
                  <span className="main-text">
                    <Link href={bill.href}><strong>{bill.label}</strong></Link>
                    <small>{bill.title}</small>
                    <small>{bill.note || "No note"}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}
