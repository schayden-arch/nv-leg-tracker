"use client";

import { useSave } from "@/components/toaster";
import { markAlertRead, setAlertPref } from "@/lib/actions";

export function AlertToggle({ kind, enabled }: { kind: string; enabled: boolean }) {
  const save = useSave();
  return (
    <button type="button" className={`btn btn-sm ${enabled ? "" : "btn-ghost"}`} onClick={() => void save("Alerts", () => setAlertPref(kind, !enabled))}>
      {kind} {enabled ? "On" : "Off"}
    </button>
  );
}

export function MarkRead({ id }: { id: string }) {
  const save = useSave();
  return <button type="button" className="btn btn-sm" onClick={() => void save("Alert", () => markAlertRead(id))}>Mark read</button>;
}
