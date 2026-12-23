"use client";

import { useState } from "react";
import Link from "next/link";
import { MarkRead } from "@/components/inbox-actions";
import { TagFilter, type BillTag } from "@/components/tag-filter";
import { EmptyState } from "@/components/ui";
import { formatWhen } from "@/lib/format";

type Alert = { id: string; title: string; body: string; href: string; read_at: string | null; created_at: string; tags: string[] };

export function InboxList({ alerts, tags }: { alerts: Alert[]; tags: BillTag[] }) {
  const [tag, setTag] = useState("");
  const [unread, setUnread] = useState(false);
  const shown = alerts.filter((alert) => (!tag || alert.tags.includes(tag)) && (!unread || !alert.read_at));
  return (
    <div className="stack">
      <div className="row wrap list-tools">
        <TagFilter tags={tags} value={tag} onChange={setTag} />
        <button type="button" className={unread ? "chip on spacer-left" : "chip spacer-left"} aria-pressed={unread} onClick={() => setUnread((value) => !value)}>Unread only</button>
      </div>
      <section className="card flush">
        {shown.length === 0 ? (
          <EmptyState title={alerts.length ? "Nothing here" : "No updates yet"}>{alerts.length ? "Try another tag." : "Press Track on a bill and its updates arrive here."}</EmptyState>
        ) : (
          <ul className="list">
            {shown.map((alert) => (
              <li key={alert.id} className="list-row" data-read={alert.read_at ? "" : undefined}>
                <span className="main-text">
                  <Link href={alert.href}><strong>{alert.title}</strong></Link>
                  <small>{alert.body} · {formatWhen(alert.created_at)}{alert.read_at ? " · Read" : ""}</small>
                </span>
                {alert.read_at ? null : <MarkRead id={alert.id} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
