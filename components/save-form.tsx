"use client";

import type { ReactNode } from "react";
import { useSave } from "@/components/toaster";
import type { ActionResult } from "@/lib/action-result";

export function SaveForm({
  label,
  action,
  className,
  children,
}: {
  label: string;
  action: (form: FormData) => Promise<ActionResult<object>>;
  className?: string;
  children: ReactNode;
}) {
  const save = useSave();
  return (
    <form className={className} action={async (form) => { await save(label, () => action(form)); }}>
      {children}
    </form>
  );
}
