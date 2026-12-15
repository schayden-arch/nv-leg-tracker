"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CornerDownLeft, Landmark, ScrollText, Search, User } from "lucide-react";
import type { NavGroup } from "@/lib/nav";
import { StatusDot } from "@/components/status-dot";

type Result = {
  bills: Array<{ href: string; number: string; title: string | null; status: string }>;
  legislators: Array<{ href: string; name: string; detail: string }>;
  committees: Array<{ href: string; name: string; detail: string }>;
  extra?: Array<{ href: string; label: string; detail: string; kind: string }>;
};

const EMPTY: Result = { bills: [], legislators: [], committees: [] };

export function CommandPalette({ open, onOpenChange, groups }: { open: boolean; onOpenChange: (open: boolean) => void; groups: NavGroup[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result>(EMPTY);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults(EMPTY);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 1) {
      setResults(EMPTY);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (response.ok) setResults(await response.json());
      } catch {
        /* aborted */
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 110);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  function go(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  const q = query.trim().toLowerCase();
  const pages = groups.flatMap((group) => group.items).filter((item) => !item.soon && (!q || item.label.toLowerCase().includes(q)));
  const nothing = q && !loading && pages.length === 0 && results.bills.length === 0 && results.legislators.length === 0 && results.committees.length === 0 && !(results.extra?.length);

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div className="cmdk-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => onOpenChange(false)} />
          <div cmdk-dialog="" role="dialog" aria-modal="true" aria-label="Command menu">
            <motion.div
              className="cmdk-panel glass-strong"
              initial={{ opacity: 0, scale: 0.97, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -6 }}
              transition={{ type: "spring", stiffness: 520, damping: 38 }}
            >
              <Command shouldFilter={false} loop onKeyDown={(event) => { if (event.key === "Escape") onOpenChange(false); }}>
                <Search className="cmdk-search-icon" />
                <Command.Input ref={inputRef} value={query} onValueChange={setQuery} placeholder="Type a bill number, a name, a committee…" />
                <Command.List>
                  {nothing ? <Command.Empty>No match for “{query}”.</Command.Empty> : null}
                  {results.bills.length ? (
                    <Command.Group heading="Bills">
                      {results.bills.map((bill) => (
                        <Command.Item key={bill.href} value={`bill-${bill.href}`} onSelect={() => go(bill.href)}>
                          <ScrollText />
                          <span className="mono">{bill.number}</span>
                          <span className="truncate">{bill.title || "Untitled request"}</span>
                          <span className="cmdk-sub"><StatusDot status={bill.status} /> {bill.status}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                  {results.legislators.length ? (
                    <Command.Group heading="Legislators">
                      {results.legislators.map((person) => (
                        <Command.Item key={person.href} value={`leg-${person.href}`} onSelect={() => go(person.href)}>
                          <User />
                          <span className="truncate">{person.name}</span>
                          <span className="cmdk-sub">{person.detail}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                  {results.committees.length ? (
                    <Command.Group heading="Committees">
                      {results.committees.map((committee) => (
                        <Command.Item key={committee.href} value={`com-${committee.href}`} onSelect={() => go(committee.href)}>
                          <Landmark />
                          <span className="truncate">{committee.name}</span>
                          <span className="cmdk-sub">{committee.detail}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                  {results.extra?.length ? (
                    <Command.Group heading="Workspace">
                      {results.extra.map((item) => (
                        <Command.Item key={item.href} value={`ws-${item.href}`} onSelect={() => go(item.href)}>
                          <ArrowRight />
                          <span className="truncate">{item.label}</span>
                          <span className="cmdk-sub">{item.detail}</span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                  {pages.length ? (
                    <Command.Group heading="Go to">
                      {pages.map((item) => (
                        <Command.Item key={item.href} value={`nav-${item.href}`} onSelect={() => go(item.href)}>
                          <ArrowRight />
                          {item.label}
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                </Command.List>
                <div className="cmdk-foot">
                  <span className="row"><CornerDownLeft size={12} /> open</span>
                  <span>↑↓ move</span>
                  <span>esc close</span>
                  <span style={{ marginLeft: "auto" }}>{loading ? "Searching…" : "Bills, BDRs, members, committees"}</span>
                </div>
              </Command>
            </motion.div>
          </div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
