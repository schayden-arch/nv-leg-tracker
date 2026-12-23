"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/ui";
import { statusColor } from "@/lib/palette";

type Row = { key: string; n: number; color?: string };

/** Labels, bars and counts share one set of columns, so every bar starts and ends in line. */
function BarRows({ rows, label, selected, onSelect }: { rows: Row[]; label: string; selected: string[]; onSelect?: (key: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((row) => row.n));
  return (
    <div className="funnel" role="group" aria-label={label} onMouseLeave={() => setHover(null)}>
      {rows.map((row) => {
        const on = selected.includes(row.key);
        const dim = (selected.length > 0 && !on) || (hover != null && hover !== row.key);
        const color = { ["--c" as string]: row.color ?? "var(--accent)" };
        return (
          <button
            key={row.key}
            type="button"
            className={`funnel-row ${on ? "on" : ""} ${dim ? "dim" : ""}`}
            onClick={() => onSelect?.(row.key)}
            onMouseEnter={() => setHover(row.key)}
            aria-pressed={onSelect ? on : undefined}
            aria-label={`${row.key}, ${row.n.toLocaleString()} ${row.n === 1 ? "bill" : "bills"}`}
          >
            <span className="f-label">{row.color ? <i style={color} /> : null}{row.key}</span>
            <span className="f-track">{row.n > 0 ? <span className="f-bar" style={{ ...color, ["--w" as string]: `${(row.n / max) * 100}%` }} /> : null}</span>
            <span className="f-n">{row.n.toLocaleString()}</span>
          </button>
        );
      })}
    </div>
  );
}

export function StatusFunnel({ data, selected = [], onSelect, hideEmpty = false }: { data: Array<{ status: string; n: number }>; selected?: string[]; onSelect?: (status: string) => void; hideEmpty?: boolean }) {
  const rows = hideEmpty ? data.filter((row) => row.n > 0) : data;
  if (rows.every((row) => row.n === 0)) return <EmptyState icon={BarChart3} title="No bills in this cut">Clear a filter to see the pipeline.</EmptyState>;
  return <BarRows label="Bills by status" rows={rows.map((row) => ({ key: row.status, n: row.n, color: statusColor(row.status) }))} selected={selected} onSelect={onSelect} />;
}

export function IssueBars({ data, selected = [], onSelect }: { data: Array<{ tag: string; n: number }>; selected?: string[]; onSelect?: (tag: string) => void }) {
  if (data.every((row) => row.n === 0)) return <EmptyState icon={BarChart3} title="No issue tags in this cut" />;
  return <BarRows label="Bills by issue" rows={data.map((row) => ({ key: row.tag, n: row.n }))} selected={selected} onSelect={onSelect} />;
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
        <button key={row.id} type="button" className={`barlist-row ${selected.includes(row.id) ? "on" : ""}`} onClick={() => onSelect?.(row.id)} title={`${row.name}: ${row.n}`}>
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
