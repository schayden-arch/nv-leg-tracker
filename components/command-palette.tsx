"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CornerDownLeft, FileText, Landmark, ListPlus, Newspaper, ScrollText, Search, SquareCheck, User } from "lucide-react";
import type { NavGroup } from "@/lib/nav";
import { useSave } from "@/components/toaster";
import { addBillSlugToList } from "@/lib/actions";
import { currentBillSlug } from "@/lib/shortcuts";
import { HighlightMarks } from "@/components/snippet";
import { StatusDot } from "@/components/status-dot";

type Hit = { href: string; label: string; detail: string };
type Result = {
  bills: Array<{ href: string; number: string; title: string | null; status: string }>;
  legislators: Array<{ href: string; name: string; detail: string }>;
  committees: Array<{ href: string; name: string; detail: string }>;
  notes: Hit[];
  tasks: Hit[];
  projects: Hit[];
  pages: Hit[];
  news: Hit[];
  texts: Hit[];
};

const EMPTY: Result = { bills: [], legislators: [], committees: [], notes: [], tasks: [], projects: [], pages: [], news: [], texts: [] };

export function CommandPalette({ open, onOpenChange, groups, pathname }: { open: boolean; onOpenChange: (open: boolean) => void; groups: NavGroup[]; pathname: string }) {
  const router = useRouter();
  const save = useSave();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [listing, setListing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const slug = currentBillSlug(pathname);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults(EMPTY);
    setListing(false);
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
        if (response.ok) setResults({ ...EMPTY, ...(await response.json()) });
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

  function HitGroup({ heading, icon, items, go }: { heading: string; icon: ReactNode; items: Hit[]; go: (href: string) => void }) {
  if (!items.length) return null;
  return (
    <Command.Group heading={heading}>
      {items.map((item) => (
        <Command.Item key={`${heading}-${item.href}`} value={`${heading}-${item.href}`} onSelect={() => go(item.href)}>
          {icon}
          <span className="truncate">{item.label}</span>
          <span className="cmdk-sub">{item.detail}</span>
        </Command.Item>
      ))}
    </Command.Group>
  );
}

function go(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  const q = query.trim().toLowerCase();
  const pages = groups.flatMap((group) => group.items).filter((item) => !item.soon && (!q || item.label.toLowerCase().includes(q)));
  const actions = [
    { id: "new-task", label: "New task", run: () => go("/tasks?new=1") },
    ...(slug ? [{ id: "add-list", label: "Add current bill to list", run: () => setListing(true) }] : []),
    { id: "next-hearing", label: "Go to next hearing", run: () => { void openNext(); } },
  ].filter((item) => !q || item.label.toLowerCase().includes(q));
  const groupsEmpty = results.bills.length + results.legislators.length + results.committees.length + results.notes.length + results.tasks.length + results.projects.length + results.pages.length + results.news.length + results.texts.length === 0;
  const nothing = q && !loading && pages.length === 0 && actions.length === 0 && groupsEmpty;

  async function openNext() {
    const response = await fetch(`/api/next-hearing${slug ? `?bill=${encodeURIComponent(slug)}` : ""}`);
    const data = response.ok ? await response.json() : { href: null };
    if (data.href) go(data.href);
    else onOpenChange(false);
  }

  async function saveList() {
    if (!slug) return;
    const name = query.trim();
    if (!name) return;
    await save("List", () => addBillSlugToList(slug, name));
    onOpenChange(false);
    router.refresh();
  }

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
              <Command shouldFilter={false} loop onKeyDown={(event) => {
                if (event.key === "Escape") {
                  if (listing) setListing(false);
                  else onOpenChange(false);
                }
                if (listing && event.key === "Enter") {
                  event.preventDefault();
                  void saveList();
                }
              }}>
                <Search className="cmdk-search-icon" />
                <Command.Input ref={inputRef} value={query} onValueChange={setQuery} placeholder={listing ? "Name the list, then press return" : "Search bills, notes, tasks, news…"} />
                <Command.List>
                  {listing ? <Command.Empty>The list is created if it does not exist yet.</Command.Empty> : null}
                  {!listing && nothing ? <Command.Empty>No match for “{query}”.</Command.Empty> : null}
                  {!listing && actions.length ? (
                    <Command.Group heading="Actions">
                      {actions.map((item) => (
                        <Command.Item key={item.id} value={item.id} onSelect={item.run}>
                          {item.id === "add-list" ? <ListPlus /> : item.id === "next-hearing" ? <Landmark /> : <SquareCheck />}
                          {item.label}
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                  {!listing && results.bills.length ? (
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
                  {!listing && results.legislators.length ? (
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
                  {!listing && results.committees.length ? (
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
                  {!listing ? <HitGroup heading="Notes" icon={<FileText />} items={results.notes} go={go} /> : null}
                  {!listing ? <HitGroup heading="Tasks" icon={<SquareCheck />} items={results.tasks} go={go} /> : null}
                  {!listing ? <HitGroup heading="Projects" icon={<ArrowRight />} items={results.projects} go={go} /> : null}
                  {!listing ? <HitGroup heading="Pages" icon={<FileText />} items={results.pages} go={go} /> : null}
                  {!listing && results.texts.length ? (
                    <Command.Group heading="Bill text">
                      {results.texts.map((item) => (
                        <Command.Item key={item.href} value={`text-${item.href}`} onSelect={() => go(item.href)}>
                          <ScrollText />
                          <span className="cmdk-hit">
                            <span className="cmdk-hit-label">{item.label}</span>
                            <span className="cmdk-snippet"><HighlightMarks text={item.detail} /></span>
                          </span>
                        </Command.Item>
                      ))}
                    </Command.Group>
                  ) : null}
                  {!listing ? <HitGroup heading="News" icon={<Newspaper />} items={results.news} go={go} /> : null}
                  {!listing && pages.length ? (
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
                  <span className="spacer-left">{loading ? "Searching…" : "Bills, text, notes, tasks, news"}</span>
                </div>
              </Command>
            </motion.div>
          </div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
