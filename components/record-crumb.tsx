"use client";

import type { BillPlace } from "@/components/bill-pager";
import { createContext, useContext, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

export type CrumbRecord = { title: string; parentLabel?: string; parentHref?: string; bill?: BillPlace };

const CrumbContext = createContext<Dispatch<SetStateAction<CrumbRecord | null>> | null>(null);
const CrumbValue = createContext<CrumbRecord | null>(null);

export function CrumbProvider({ children }: { children: ReactNode }) {
  const [record, setRecord] = useState<CrumbRecord | null>(null);
  return (
    <CrumbContext.Provider value={setRecord}>
      <CrumbValue.Provider value={record}>{children}</CrumbValue.Provider>
    </CrumbContext.Provider>
  );
}

export function useCrumbRecord() {
  return useContext(CrumbValue);
}

export function RecordCrumb({ title, parentLabel, parentHref, bill }: CrumbRecord) {
  const setRecord = useContext(CrumbContext);
  const place = useRef(bill);
  place.current = bill;
  const key = bill ? `${bill.here} ${bill.text ? "text" : ""} ${bill.spot.at} ${bill.spot.total}` : "";
  useLayoutEffect(() => {
    if (!setRecord) return;
    setRecord({ title, parentLabel, parentHref, bill: place.current });
    return () => setRecord(null);
  }, [title, parentLabel, parentHref, key, setRecord]);
  return null;
}
