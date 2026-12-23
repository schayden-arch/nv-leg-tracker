import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { AlertToggle, MarkRead } from "@/components/inbox-actions";
import { listAlertPrefs, listAlerts } from "@/lib/alerts";
import { PageHead } from "@/components/ui";
import { formatWhen } from "@/lib/format";

export default async function InboxPage() {
  await requirePage();
  const [alerts, prefs] = await Promise.all([listAlerts(), listAlertPrefs()]);
  return (
    <>
      <PageHead eyebrow="Watched bills" title="Inbox" icon="bell" sub="Hearings, status, votes, amendments, versions, and fiscal notes. Push goes out when the alerts job runs." actions={<><Link className="btn btn-primary" href="/changes">What changed</Link><Link className="btn" href="/bills">Bills</Link></>} />
      <section className="card">
        <h2>Alert types</h2>
        <div className="row wrap">
          {prefs.map((pref) => (
            <AlertToggle key={pref.kind} kind={pref.kind} enabled={pref.enabled} />
          ))}
        </div>
      </section>
      <section className="card flush">
        {alerts.length === 0 ? <p className="muted">No alerts yet.</p> : (
          <ul className="list">
            {alerts.map((alert) => (
              <li key={alert.id} className="list-row">
                <span className="main-text">
                  <Link href={alert.href}><strong>{alert.title}</strong></Link>
                  <small>{alert.body} · {formatWhen(alert.created_at)}{alert.read_at ? " · Read" : ""}</small>
                </span>
                {alert.read_at ? null : (
                  <MarkRead id={alert.id} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
