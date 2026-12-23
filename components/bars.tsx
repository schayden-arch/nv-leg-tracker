"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/ui";
import { statusColor } from "@/lib/palette";

export function StatusFunnel({
  data,
  selected = [],
  onSelect,
  hideEmpty = false,
}: {
  data: Array<{ status: string; n: number }>;
  selected?: string[];
  onSelect?: (status: string) => void;
  hideEmpty?: boolean;
}) {
  const rows = hideEmpty ? data.filter((row) => row.n > 0) : data;
  const max = Math.max(1, ...rows.map((row) => row.n));
  const [hover, setHover] = useState<string | null>(null);
  if (rows.every((row) => row.n === 0)) return <EmptyState icon={BarChart3} title="No bills in this cut">Clear a filter to see the pipeline.</EmptyState>;
  return (
    <div className="funnel" role="list" aria-label="Bills by status" onMouseLeave={() => setHover(null)}>
      {rows.map((row) => {
        const on = selected.includes(row.status);
        const dim = (selected.length > 0 && !on) || (hover != null && hover !== row.status);
        return (
          <button
            key={row.status}
            type="button"
            role="listitem"
            className={`funnel-row ${on ? "on" : ""} ${dim ? "dim" : ""}`}
            onClick={() => onSelect?.(row.status)}
            onMouseEnter={() => setHover(row.status)}
            title={`${row.status}: ${row.n.toLocaleString()} — click to filter`}
          >
            <span className="f-label"><i style={{ ["--c" as string]: statusColor(row.status) }} />{row.status}</span>
            <span className="f-track">
              <span className="f-bar" style={{ ["--c" as string]: statusColor(row.status), ["--w" as string]: `${(row.n / max) * 100}%` }} />
            </span>
            <span className="f-n">{row.n.toLocaleString()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function SponsorBarList({
  data,
  selected = [],
  onSelect,
}: {
  data: Array<{ id: string; name: string; party: string | null; photo: boolean; n: number; detail?: string }>;
  selected?: string[];
  onSelect?: (id: string) => void;
}) {
  if (data.length === 0) return <EmptyState icon={BarChart3} title="No member sponsors in this cut" />;
  const max = Math.max(1, ...data.map((row) => row.n));
  return (
    <div className="barlist">
      {data.map((row) => (
        <button key={row.id} type="button" className={`barlist-row ${selected.includes(row.id) ? "on" : ""}`} onClick={() => onSelect?.(row.id)} title={`${row.name}: ${row.n} — click to filter`}>
          <span className="b-fill" style={{ ["--w" as string]: `${(row.n / max) * 100}%` }} />
          <span className="b-label">
            <Avatar id={row.id} name={row.name} party={row.party} hasPhoto={row.photo} size="xs" />
            <span className="truncate">{row.name}</span>
            {row.detail ? <span className="faint b-detail">{row.detail}</span> : null}
          </span>
          <span className="b-n">{row.n}</span>
        </button>
      ))}
    </div>
  );
}
