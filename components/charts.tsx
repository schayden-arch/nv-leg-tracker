export function VolumeChart({ points }: { points: Array<{ day: string; n: number }> }) {
  if (!points.length) return <p className="quiet">No posts dated yet.</p>;
  const max = Math.max(...points.map((point) => point.n), 1);
  const width = 360;
  const height = 96;
  const gap = 6;
  const bar = Math.max(8, (width - gap * (points.length - 1)) / points.length);
  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height + 18}`} role="img" aria-label="Posts per day">
      {points.map((point, index) => {
        const h = Math.max(4, (point.n / max) * height);
        const x = index * (bar + gap);
        return (
          <g key={point.day}>
            <rect x={x} y={height - h} width={bar} height={h} rx="2" />
            <text x={x + bar / 2} y={height + 14} textAnchor="middle">
              {point.day.slice(5)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function SentimentChart({
  rows,
}: {
  rows: Array<{ sentiment: string; n: number }>;
}) {
  const total = rows.reduce((sum, row) => sum + row.n, 0);
  if (!total) return <p className="quiet">No sentiment yet.</p>;
  return (
    <div className="sentiment">
      <div className="stack" aria-hidden="true">
        {rows.map((row) => (
          <span key={row.sentiment} data-sentiment={row.sentiment} style={{ flexGrow: row.n }} />
        ))}
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.sentiment}>
            <i data-sentiment={row.sentiment} />
            {row.sentiment} · {row.n}
          </li>
        ))}
      </ul>
    </div>
  );
}
