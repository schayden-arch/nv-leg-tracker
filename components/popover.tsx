"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { popoverPlacement, shouldDismissPopover } from "@/lib/motion";
import { usePhone } from "@/lib/mobile";

export function Popover({
  open,
  onClose,
  label,
  boundary,
  className = "",
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  boundary?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (shouldDismissPopover({ key: event.key, insideTrigger: false, insidePanel: false })) onClose();
    }
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      const insideTrigger = Boolean(boundary?.current?.contains(target));
      const insidePanel = Boolean(panel.current?.contains(target));
      if (shouldDismissPopover({ insideTrigger, insidePanel })) onClose();
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, onClose, boundary]);
  if (!open) return null;
  const placement = popoverPlacement(phone ? 390 : 1200);
  return (
    <div ref={panel} className={`popover glass-strong ${placement === "sheet" ? "sheet-pop" : ""} ${className}`.trim()} role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
