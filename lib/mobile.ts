"use client";

import { useEffect, useState } from "react";

export const PHONE_MAX = 700;
export const TAP_MIN = 44;
export const FOLD_HEIGHT = 844;

export function isPhone(width: number) {
  return width <= PHONE_MAX;
}

export function filterBarSlots(width: number): readonly ["search", "filters"] | readonly ["search", "status", "charts", "filters", "group", "view"] {
  return isPhone(width) ? ["search", "filters"] : ["search", "status", "charts", "filters", "group", "view"];
}

export function sessionTrackMode(width: number): "list" | "rail" {
  return isPhone(width) ? "list" : "rail";
}

export function phoneBillCard(bill: { number: string; title: string; status: string; nextHearing: string; position: string | null }) {
  return {
    number: bill.number,
    title: bill.title || "Untitled",
    status: bill.status,
    nextHearing: bill.nextHearing,
    position: bill.position || null,
  };
}

export function cardPositionLine(position: string | null | undefined) {
  return position ? `Position: ${position}` : null;
}

export function positionLabel(position: string | null | undefined) {
  return position ? `Position: ${position}` : "Position: not set";
}

export function controlsAboveFold(top: number, height: number, fold = FOLD_HEIGHT) {
  return top >= 0 && top + height <= fold;
}

export function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${PHONE_MAX}px)`);
    const apply = () => setPhone(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  return phone;
}
