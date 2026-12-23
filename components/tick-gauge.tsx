"use client";

import { useEffect, useState } from "react";

const TICKS = 37;

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function TickGauge({
  value,
  max,
  label,
  detail,
}: {
  value: number;
  max: number;
  label: string;
  detail: string;
}) {
  const ratio = max <= 0 ? 0 : Math.max(0, Math.min(1, value / max));
  const target = Math.round(ratio * TICKS);
  const [filled, setFilled] = useState(target);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    if (reducedMotion()) {
      setFilled(target);
      return;
    }
    setFilled(0);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setFilled(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <div className={`gauge ${active != null ? "is-hot" : ""}`} onMouseLeave={() => setActive(null)}>
      <svg className="gauge-svg" viewBox="0 0 220 132" role="img" aria-label={`${label}: ${detail}`}>
        {Array.from({ length: TICKS }, (_, index) => {
          const angle = Math.PI - (index / (TICKS - 1)) * Math.PI;
          const inner = 72;
          const outer = index % 6 === 0 ? 96 : 90;
          const x1 = 110 + Math.cos(angle) * inner;
          const y1 = 112 - Math.sin(angle) * inner;
          const x2 = 110 + Math.cos(angle) * outer;
          const y2 = 112 - Math.sin(angle) * outer;
          const on = index < filled;
          return (
            <line
              key={index}
              className={`gauge-tick ${on ? "on" : ""} ${active === index ? "hot" : ""} ${active != null && active !== index ? "dim" : ""}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              onMouseEnter={() => setActive(index)}
            />
          );
        })}
      </svg>
      <div className="gauge-center">
        <strong className="num">{Math.round(ratio * 100)}%</strong>
        <span>{label}</span>
      </div>
      <p className="gauge-detail">{detail}</p>
      {active != null ? (
        <div className="chart-tooltip gauge-tip">
          <strong>{label}</strong>
          <div className="t-row">Tick {active + 1} of {TICKS}<b>{active < filled ? "Filled" : "Open"}</b></div>
          <div className="t-hint">{detail}</div>
        </div>
      ) : null}
    </div>
  );
}
