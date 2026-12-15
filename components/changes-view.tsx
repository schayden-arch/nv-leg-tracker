"use client";

import { useRouter } from "next/navigation";
import { DayBars } from "@/components/charts";
import { formatWhen } from "@/lib/format";

type Day = { day: string; human: number; ingest: number; import: number; other: number; total: number };
type Row = { id: string; happened_at: string; source: string; entity_label: string | null; action: string; field: string | null; summary: string | null; old_value: unknown; new_value: unknown };

export function ChangesView({ days, selected, rows }: { days: Day[]; selected: string | null; rows: Row[] }) {
  const router = useRouter();
  return (
    <div className="stack">
      <section className="card">
        <DayBars
          data={days}
          selected={selected}
          onSelect={(day) => router.push(`/changes?day=${day}`)}
          keys={[
            { key: "human", name: "By hand", color: "#6236ff" },
            { key: "ingest", name: "Scan", color: "#0284c7" },
            { key: "import", name: "Import", color: "#94a3b8" },
            { key: "other", name: "Other", color: "#d97706" },
          ]}
        />
      </section>
      <section className="card">
        <h2>{selected || "No day selected"}</h2>
        <ul className="log">
          {rows.map((row) => (
            <li key={row.id} className={`source ${row.source}`}>
              <span className="pill">{row.source}</span>
              <span>{row.summary || `${row.action} ${row.entity_label || ""}`}</span>
              <small>{formatWhen(row.happened_at)}{row.field ? ` · ${row.field}` : ""}</small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
