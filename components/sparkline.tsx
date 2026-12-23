"use client";

import { useMemo, useState } from "react";

export function Sparkline({
  points,
  label,
  format,
}: {
  points: number[];
  label: string;
  format?: (value: number, index: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const series = points.length ? points : [0];
  const max = Math.max(1, ...series);
  const min = Math.min(0, ...series);
  const span = Math.max(1, max - min);
  const coords = useMemo(
    () => series.map((value, index) => {
      const x = series.length === 1 ? 50 : (index / (series.length - 1)) * 100;
      const y = 36 - ((value - min) / span) * 28;
      return { x, y, value };
    }),
    [min, series, span],
  );
  const path = coords.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const area = `${path} L100 40 L0 40 Z`;
  const current = active == null ? null : coords[active];

  return (
    <div
      className={`spark ${active != null ? "is-hot" : ""}`}
      onMouseLeave={() => setActive(null)}
    >
      <svg className="spark-svg" viewBox="0 0 100 40" role="img" aria-label={label} preserveAspectRatio="none">
        <path className="spark-fill" d={area} />
        <path className="spark-line" d={path} />
        {coords.map((point, index) => (
          <circle
            key={`${label}-${index}`}
            className={`spark-hit ${active === index ? "on" : ""} ${active != null && active !== index ? "dim" : ""}`}
            cx={point.x}
            cy={point.y}
            r="3.2"
            onMouseEnter={() => setActive(index)}
          />
        ))}
      </svg>
      {current ? (
        <div
          className="chart-tooltip spark-tip"
          style={{ ["--x" as string]: `${current.x}%`, ["--y" as string]: `${(current.y / 40) * 100}%` }}
        >
          <strong>{label}</strong>
          <div className="t-row">
            Point {active! + 1}
            <b>{format ? format(current.value, active!) : current.value.toLocaleString()}</b>
          </div>
        </div>
      ) : null}
      {current ? <i className="spark-dot" style={{ ["--x" as string]: `${current.x}%`, ["--y" as string]: `${(current.y / 40) * 100}%` }} /> : null}
    </div>
  );
}
