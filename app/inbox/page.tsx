import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { markAlertRead, setAlertPref } from "@/lib/actions";
import { listAlertPrefs, listAlerts } from "@/lib/alerts";
import { PageHead } from "@/components/ui";
import { formatWhen } from "@/lib/format";

export default async function InboxPage() {
  await requirePage();
  const [alerts, prefs] = await Promise.all([listAlerts(), listAlertPrefs()]);
  return (
    <>
      <PageHead eyebrow="Watched bills" title="Inbox" sub="Hearings, status, votes, amendments, versions, and fiscal notes. Push goes out when the alerts job runs." />
      <section className="card">
        <h2>Alert types</h2>
        <div className="row wrap">
          {prefs.map((pref) => (
            <form key={pref.kind} action={async () => { "use server"; await setAlertPref(pref.kind, !pref.enabled); }}>
              <button type="submit" className={`btn btn-sm ${pref.enabled ? "" : "btn-ghost"}`}>{pref.kind} {pref.enabled ? "On" : "Off"}</button>
            </form>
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
                  <form action={async () => { "use server"; await markAlertRead(alert.id); }}>
                    <button type="submit" className="btn btn-sm">Mark read</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
