"use client";

import { useSave } from "@/components/toaster";
import { sentenceCase } from "@/lib/format";
import { markAlertRead, setAlertPref } from "@/lib/actions";

const ALERT_NAMES: Record<string, string> = { hearing: "Hearings", status: "Status", vote: "Votes", amendment: "Amendments", version: "New text", fiscal: "Fiscal notes", annotation: "Highlights" };

export function AlertToggle({ kind, enabled }: { kind: string; enabled: boolean }) {
  const save = useSave();
  return (
    <button type="button" className={enabled ? "chip on" : "chip"} aria-pressed={enabled} onClick={() => void save("Alerts", () => setAlertPref(kind, !enabled))}>
      {ALERT_NAMES[kind] || sentenceCase(kind)}
    </button>
  );
}

export function MarkRead({ id }: { id: string }) {
  const save = useSave();
  return <button type="button" className="btn btn-sm" onClick={() => void save("Alert", () => markAlertRead(id))}>Mark read</button>;
}
