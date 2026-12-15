"use client";

import { createContext, useContext, useLayoutEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

export type CrumbRecord = { title: string; parentLabel?: string; parentHref?: string };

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

export function RecordCrumb({ title, parentLabel, parentHref }: CrumbRecord) {
  const setRecord = useContext(CrumbContext);
  useLayoutEffect(() => {
    if (!setRecord) return;
    setRecord({ title, parentLabel, parentHref });
    return () => setRecord(null);
  }, [title, parentLabel, parentHref, setRecord]);
  return null;
}
