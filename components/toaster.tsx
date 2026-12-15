"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";

type Toast = { tone: "pending" | "success" | "failure"; text: string; undo?: () => void };
type Show = (toast: Toast) => void;

const ToastContext = createContext<Show | null>(null);

export function Toaster({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | null>(null);
  const show = useCallback<Show>((next) => {
    setToast(next);
    if (timer.current) window.clearTimeout(timer.current);
    if (next.tone === "pending") return;
    timer.current = window.setTimeout(() => setToast(null), next.undo ? 6000 : 2800);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <div className="toast glass-strong" role="status" data-tone={toast.tone}>
          <span>{toast.text}</span>
          {toast.undo ? <button type="button" className="btn btn-sm" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button> : null}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("Toaster is missing");
  return show;
}

export function useSave() {
  const show = useToast();
  return useCallback(async function save<T extends object>(label: string, work: () => Promise<ActionResult<T>>, undo?: () => void) {
    show({ tone: "pending", text: `Saving ${label}` });
    const result = await work();
    if (!result.ok) {
      show({ tone: "failure", text: result.error || `Could not save ${label}` });
      return result;
    }
    show({ tone: "success", text: `Saved ${label}`, undo });
    return result;
  }, [show]);
}
