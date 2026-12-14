import Link from "next/link";
import { formatWhen } from "@/lib/format";
import { changes } from "@/lib/queries";

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const params = await searchParams;
  const data = await changes(params.day || null);
  return (
    <>
      <header className="page-head">
        <div>
          <p className="kicker">From the change log</p>
          <h1>What changed</h1>
        </div>
        {data.selected ? <p className="count-line">{data.selected}</p> : null}
      </header>
      <div className="chips">
        {data.days.map((day) => (
          <Link key={day.day} href={`/changes?day=${day.day}`} className={day.day === data.selected ? "chip on" : "chip"}>
            {day.day.slice(5)} <b>{day.n}</b>
          </Link>
        ))}
      </div>
      <ul className="summary">
        {data.summary.map((row) => (
          <li key={`${row.entity_type}-${row.action}`}>
            <b>{row.n}</b>
            <span>{row.entity_type} {row.action}</span>
          </li>
        ))}
      </ul>
      <ol className="log">
        {data.rows.map((row) => (
          <li key={row.id}>
            <time>{formatWhen(row.happened_at)}</time>
            <div>
              <strong>{row.entity_label || row.entity_type}</strong>
              <span>{row.summary || `${row.action}${row.field ? ` · ${row.field}` : ""}`}</span>
              {row.field && row.action !== "import" ? (
                <small>{stringify(row.old_value)} → {stringify(row.new_value)}</small>
              ) : null}
            </div>
            <em>{row.source}</em>
          </li>
        ))}
      </ol>
    </>
  );
}

function stringify(value: unknown): string {
  if (value == null) return "empty";
  if (typeof value === "string") return value.replace(/^"|"$/g, "");
  return JSON.stringify(value);
}
