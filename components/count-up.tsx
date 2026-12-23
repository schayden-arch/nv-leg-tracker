"use client";

import { useEffect, useRef, useState } from "react";

/** Shows the number at once, and rolls only when it changes while you are looking. */
export function CountUp({ value, suffix = "", duration = 600 }: { value: number; suffix?: string; duration?: number }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);

  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setShown(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [duration, value]);

  return <span className="num">{shown.toLocaleString()}{suffix}</span>;
}
