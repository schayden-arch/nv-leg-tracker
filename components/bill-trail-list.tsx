"use client";

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { leaveTrail, takeReturn } from "@/lib/bill-trail";

/** Wraps a drawn list of bill links, so a bill opened from it can step through that list and come back to its place. */
export function BillTrailList({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const links = () => [...(box.current?.querySelectorAll<HTMLAnchorElement>("a[href^='/bills/']") || [])];

  function remember(event: MouseEvent) {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[href^='/bills/']");
    if (!link) return;
    leaveTrail({
      href: `${window.location.pathname}${window.location.search}`,
      label,
      stops: links().map((item) => item.getAttribute("href") || ""),
      at: link.getAttribute("href") || "",
    });
  }

  useEffect(() => {
    const target = takeReturn();
    const row = target ? links().find((item) => item.getAttribute("href") === target) : null;
    if (!row) return;
    const frame = requestAnimationFrame(() => {
      row.scrollIntoView({ block: "center", behavior: "instant" });
      row.classList.add("came-back");
    });
    const timer = window.setTimeout(() => row.classList.remove("came-back"), 2400);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(timer); };
  }, []);

  return <div ref={box} className={className} onClickCapture={remember}>{children}</div>;
}
