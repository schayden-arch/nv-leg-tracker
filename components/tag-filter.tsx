"use client";

import { Bell } from "lucide-react";

export type BillTag = { id: string; name: string; n: number };
export const TRACKED = "Tracked";

/** Tracked first, then the owner's own tags. Press the chosen one again to show everything. */
export function TagFilter({ tags, value, onChange, all = "All updates" }: { tags: BillTag[]; value: string; onChange: (id: string) => void; all?: string }) {
  const order = [...tags].sort((a, b) => Number(b.name === TRACKED) - Number(a.name === TRACKED) || a.name.localeCompare(b.name)).filter((tag) => tag.n > 0 || tag.name === TRACKED);
  if (order.length === 0) return null;
  return (
    <div className="row wrap tag-filter" role="group" aria-label="Filter by tag">
      {all ? <button type="button" className={value ? "chip" : "chip on"} aria-pressed={!value} onClick={() => onChange("")}>{all}</button> : null}
      {order.map((tag) => (
        <button key={tag.id} type="button" className={value === tag.id ? "chip on" : "chip"} aria-pressed={value === tag.id} onClick={() => onChange(value === tag.id ? "" : tag.id)}>
          {tag.name === TRACKED ? <Bell size={14} /> : null}{tag.name} <b>{tag.n}</b>
        </button>
      ))}
    </div>
  );
}
