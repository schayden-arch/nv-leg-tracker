"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import type { ActionResult } from "@/lib/action-result";
import { trackSave } from "@/lib/pending-saves";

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
      <AnimatePresence>
      {toast ? (
        <motion.div
          className="toast glass-strong"
          role="status"
          data-tone={toast.tone}
          initial={{ opacity: 0, x: "-50%", y: 28, scale: 0.9 }}
          animate={{ opacity: 1, x: "-50%", y: 0, scale: 1 }}
          exit={{ opacity: 0, x: "-50%", y: 16, scale: 0.94 }}
          transition={{ type: "spring", stiffness: 460, damping: 30 }}
        >
          <svg className="toast-mark" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" pathLength="1" />
            <path d={toast.tone === "failure" ? "M12 7v6.5M12 16.8v.2" : "m7.6 12.4 3 3 5.8-6.4"} pathLength="1" />
          </svg>
          <span>{toast.text}</span>
          {toast.undo ? <button type="button" className="btn btn-sm" onClick={() => { toast.undo?.(); setToast(null); }}>Undo</button> : null}
        </motion.div>
      ) : null}
      </AnimatePresence>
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
    show({ tone: "pending", text: `Saving ${label.toLowerCase()}` });
    let result: ActionResult<T>;
    try {
      result = await trackSave(work());
    } catch {
      result = { ok: false, error: `Could not save ${label.toLowerCase()}. Check the connection.` };
    }
    if (!result.ok) {
      show({ tone: "failure", text: result.error || `Could not save ${label.toLowerCase()}` });
      return result;
    }
    show({ tone: "success", text: `Saved ${label.toLowerCase()}`, undo });
    return result;
  }, [show]);
}
