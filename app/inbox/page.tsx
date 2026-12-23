import { requirePage } from "@/lib/auth";
import Link from "next/link";
import { AlertToggle } from "@/components/inbox-actions";
import { InboxList } from "@/components/inbox-list";
import { listAlertPrefs, listAlerts } from "@/lib/alerts";
import { PageHead } from "@/components/ui";
import { billTags } from "@/lib/queries";

export default async function InboxPage() {
  await requirePage();
  const [alerts, prefs, tags] = await Promise.all([listAlerts(), listAlertPrefs(), billTags()]);
  return (
    <>
      <PageHead eyebrow="Tracked bills" title="Inbox" icon="bell" sub="Every update on the bills you track." actions={<><Link className="btn btn-primary" href="/changes">What changed</Link><Link className="btn" href="/bills">Bills</Link></>} />
      <InboxList alerts={alerts.map((alert) => ({ ...alert, created_at: String(new Date(alert.created_at).toISOString()) }))} tags={tags} />
      <section className="card">
        <h2>What arrives here</h2>
        <div className="row wrap">
          {prefs.map((pref) => (
            <AlertToggle key={pref.kind} kind={pref.kind} enabled={pref.enabled} />
          ))}
        </div>
      </section>
    </>
  );
}
