"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { TextStatus } from "@/lib/bill-text/auto";

type Shown = TextStatus | "looking" | "idle";

/** Brings the PDF in by itself when a bill opens. With text already here it only checks quietly for a newer version. */
export function BillTextFetch({ billId, due, last, stored, numbered, nelisUrl }: { billId: string; due: boolean; last: TextStatus | null; stored: boolean; numbered: boolean; nelisUrl: string | null }) {
  const router = useRouter();
  const [shown, setShown] = useState<Shown>(numbered ? (due ? "looking" : last ?? "idle") : "not-numbered");
  const asked = useRef("");

  const look = useCallback(async (again: boolean) => {
    setShown("looking");
    try {
      const response = await fetch(`/api/bills/${billId}/text${again ? "?again=1" : ""}`, { method: "POST" });
      if (!response.ok) throw new Error("failed");
      const { status } = await response.json() as { status: TextStatus };
      setShown(status);
      if (status === "stored") router.refresh();
    } catch {
      setShown("unreachable");
    }
  }, [billId, router]);

  useEffect(() => {
    if (!due || !numbered || asked.current === billId) return;
    asked.current = billId;
    void look(false);
  }, [billId, due, numbered, look]);

  // Another open page is already getting this one, so pick it up when it lands.
  useEffect(() => {
    if (shown !== "waiting" || stored) return;
    let rounds = 0;
    const timer = window.setInterval(() => { rounds += 1; router.refresh(); if (rounds >= 6) window.clearInterval(timer); }, 5000);
    return () => window.clearInterval(timer);
  }, [shown, stored, router]);

  if (stored) return null;
  const busy = shown === "looking" || shown === "waiting" || (shown === "stored" && due);
  const message = shown === "not-numbered" ? "This is still a request. The text arrives here once it has a bill number."
    : busy ? "Getting the PDF from the Legislature. It shows here when it is ready."
      : shown === "unreachable" ? "The Legislature's site did not answer. The desk will try again by itself."
        : "The Legislature has not posted text for this bill yet. The desk keeps checking.";
  return (
    <div className="text-fetch" role="status">
      <p className="muted">{busy ? <i className="spin" aria-hidden="true" /> : null}{message}</p>
      {!busy && numbered ? (
        <div className="row wrap">
          <button type="button" className="btn btn-sm" onClick={() => void look(true)}>Check now</button>
          {nelisUrl ? <a className="btn btn-sm" href={nelisUrl} target="_blank" rel="noreferrer">Open on NELIS</a> : null}
        </div>
      ) : null}
    </div>
  );
}
