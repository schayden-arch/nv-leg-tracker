"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useToast } from "@/components/toaster";
import { askReturn, spotIn, stepTrail, trailFor, type BillSpot, type BillTrail } from "@/lib/bill-trail";
import { settleSaves } from "@/lib/pending-saves";
import { billTitleOf } from "@/lib/nav";

export type BillPlace = { here: string; spot: BillSpot; text?: boolean };

/** Saves first, then moves. If a save fails, the first press stays put and says so. */
export function useBillTravel(place: BillPlace | undefined) {
  const router = useRouter();
  const show = useToast();
  const [trail, setTrail] = useState<BillTrail | null>(null);
  const [ready, setReady] = useState(false);
  const [moving, start] = useTransition();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const warned = useRef(false);
  const here = place?.here;
  const text = Boolean(place?.text);

  useLayoutEffect(() => {
    setTrail(here ? trailFor(here) : null);
    setReady(Boolean(here));
    warned.current = false;
  }, [here]);

  const leave = useCallback(async (go: () => void) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const saved = await settleSaves();
      if (!saved && !warned.current) {
        warned.current = true;
        show({ tone: "failure", text: "Your last edit is not saved yet. Press again to move on; a copy of your note stays on this device." });
        return;
      }
      start(go);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }, [show]);

  const spot = place ? (trail ? spotIn(trail.stops, place.here) : null) ?? place.spot : null;
  const step = useCallback((to: string | null | undefined) => {
    if (!to) return;
    void leave(() => { stepTrail(to); router.replace(text ? `${to}/text` : to); });
  }, [leave, router, text]);
  const back = useCallback(() => {
    if (!here) return;
    void leave(() => { askReturn(here); router.push(trail?.href || "/bills", { scroll: false }); });
  }, [here, leave, router, trail]);

  const up = useCallback(() => {
    if (here) void leave(() => router.push(here));
  }, [here, leave, router]);

  return { ready, trail, spot, step, back, up: text ? up : null, here, busy: moving || saving };
}

export type BillTravel = ReturnType<typeof useBillTravel>;

export function BackToList({ travel }: { travel: BillTravel }) {
  const label = travel.up && travel.here ? `Back to ${billTitleOf(travel.here)}` : travel.trail?.label ? `Back to ${travel.trail.label}` : "Back to all bills";
  return <button type="button" className="round-btn" onClick={travel.up ?? travel.back} aria-label={label} title={label}><ArrowLeft /></button>;
}

export function BillPager({ travel }: { travel: BillTravel }) {
  const { spot, step, ready, busy } = travel;
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.defaultPrevented || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=dialog], [role=listbox]") || document.querySelector("[aria-modal=true]")) return;
      event.preventDefault();
      step(event.key === "ArrowLeft" ? spot?.prev : spot?.next);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spot, step]);

  if (!spot) return null;
  const name = (href: string | null) => (href ? billTitleOf(href) : "");
  return (
    <div className="bill-pager" role="group" aria-label="Move through the bills" data-ready={ready || undefined} data-busy={busy || undefined}>
      <button type="button" className="round-btn" disabled={!spot.prev} onClick={() => step(spot.prev)} aria-label={spot.prev ? `Previous bill, ${name(spot.prev)}` : "No bill before this one"} title={spot.prev ? `Previous: ${name(spot.prev)}` : undefined}><ChevronLeft /></button>
      <span className="pager-count" aria-live="polite"><b>{spot.at.toLocaleString()}</b><span data-long={spot.total > 999 || undefined}> of {spot.total.toLocaleString()}</span></span>
      <button type="button" className="round-btn" disabled={!spot.next} onClick={() => step(spot.next)} aria-label={spot.next ? `Next bill, ${name(spot.next)}` : "No bill after this one"} title={spot.next ? `Next: ${name(spot.next)}` : undefined}><ChevronRight /></button>
    </div>
  );
}
