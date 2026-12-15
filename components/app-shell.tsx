"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell, CalendarDays, CheckSquare, ChevronRight, FolderKanban, History, Landmark, LayoutDashboard, Menu,
  Newspaper, NotebookPen, ScrollText, Search, Users, X, type LucideIcon,
} from "lucide-react";
import { crumbsFor, NAV, type NavGroup } from "@/lib/nav";
import { CommandPalette } from "@/components/command-palette";
import { CrumbProvider, useCrumbRecord } from "@/components/record-crumb";
import { Toaster } from "@/components/toaster";
import { initials } from "@/lib/palette";
import { shortcutFor } from "@/lib/shortcuts";

const ICONS: Record<string, LucideIcon> = {
  layout: LayoutDashboard,
  scroll: ScrollText,
  calendar: CalendarDays,
  history: History,
  users: Users,
  landmark: Landmark,
  notebook: NotebookPen,
  check: CheckSquare,
  folder: FolderKanban,
  news: Newspaper,
  bell: Bell,
};

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ groups, pathname, onNavigate, layoutId }: { groups: NavGroup[]; pathname: string; onNavigate?: () => void; layoutId: string }) {
  return (
    <nav className="nav" aria-label="Main">
      {groups.map((group) => (
        <div key={group.label} className="nav-group">
          <div className="eyebrow">{group.label}</div>
          {group.items.map((item) => {
            const Icon = ICONS[item.icon] || LayoutDashboard;
            if (item.soon) {
              return (
                <span key={item.href} className="nav-link nav-soon" aria-disabled="true" title="Not built yet">
                  <Icon />
                  {item.label}
                  <span className="soon">Soon</span>
                </span>
              );
            }
            const active = isActive(pathname, item.href);
            return (
              <Link key={item.href} href={item.href} className={`nav-link ${active ? "active" : ""}`} onClick={onNavigate} aria-current={active ? "page" : undefined}>
                {active ? <motion.span layoutId={layoutId} className="nav-active" transition={{ type: "spring", stiffness: 520, damping: 40 }} /> : null}
                <Icon />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="brand">
      <span className="brand-mark">NV</span>
      <span>
        <strong>Bill Desk</strong>
        <span>84th Session · 2027</span>
      </span>
    </Link>
  );
}

export function AppShell(props: {
  viewer: string;
  simulated: boolean;
  session: string;
  groups?: NavGroup[];
  children: React.ReactNode;
}) {
  return (
    <CrumbProvider>
      <Toaster>
        <ShellBody {...props} />
      </Toaster>
    </CrumbProvider>
  );
}

function ShellBody({
  viewer,
  simulated,
  session,
  groups = NAV,
  children,
}: {
  viewer: string;
  simulated: boolean;
  session: string;
  groups?: NavGroup[];
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/";
  const record = useCrumbRecord();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const buffer = useRef("");
  const armTimer = useRef<number | null>(null);
  const crumbs = crumbsFor(pathname, record ? {
    title: record.title,
    parent: record.parentLabel ? { label: record.parentLabel, href: record.parentHref } : undefined,
  } : undefined);

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const response = await fetch("/api/offline/packet");
        if (!response.ok || cancel) return;
        const packet = await response.json();
        const cache = await caches.open("bill-desk-packet");
        const origin = location.origin;
        await cache.put(new Request(`${origin}/api/offline/packet`), new Response(JSON.stringify(packet), { headers: { "content-type": "application/json" } }));
        for (const page of packet.pages || []) {
          await cache.put(new Request(`${origin}${page.path}`), new Response(page.html, { headers: { "content-type": "text/html; charset=utf-8" } }));
        }
      } catch {
        // Saving the hearing day is best effort. The desk still works online.
      }
    })();
    return () => { cancel = true; };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette((open) => !open);
        return;
      }
      if (palette || help || typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "/") {
        event.preventDefault();
        setPalette(true);
        return;
      }
      const result = shortcutFor(buffer.current, event.key, pathname);
      buffer.current = result.next;
      if (armTimer.current) window.clearTimeout(armTimer.current);
      if (result.next === "g") armTimer.current = window.setTimeout(() => { buffer.current = ""; }, 1000);
      if (!result.action || result.action.kind === "arm") return;
      event.preventDefault();
      if (result.action.kind === "go") router.push(result.action.href);
      if (result.action.kind === "task") router.push("/tasks?new=1");
      if (result.action.kind === "note") {
        const node = document.querySelector("#bill-note .ProseMirror") as HTMLElement | null;
        (node || document.getElementById("bill-note"))?.focus();
      }
      if (result.action.kind === "help") setHelp(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help, palette, pathname, router]);

  useEffect(() => setDrawer(false), [pathname]);

  return (
    <div className="app">
      <aside className="sidebar glass">
        <Brand />
        <NavList groups={groups} pathname={pathname} layoutId="nav-active" />
        <div className="sidebar-foot">
          <span className="avatar sm">{initials(viewer)}</span>
          <span className="who">
            <strong className="truncate">{viewer}</strong>
            <span>{simulated ? "Local preview, not signed in" : "Signed in with Grok Build"}</span>
          </span>
        </div>
      </aside>

      <AnimatePresence>
        {drawer ? (
          <>
            <motion.div className="drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside
              className="drawer glass-strong"
              initial={{ x: -320, opacity: 0.6 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -320, opacity: 0 }}
              transition={{ type: "spring", stiffness: 420, damping: 38 }}
            >
              <div className="row" style={{ position: "relative" }}>
                <Brand />
                <button className="btn btn-ghost icon-btn spacer-left" onClick={() => setDrawer(false)} aria-label="Close menu"><X /></button>
              </div>
              <NavList groups={groups} pathname={pathname} onNavigate={() => setDrawer(false)} layoutId="drawer-active" />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <div className="main">
        <header className="topbar glass">
          <button className="btn btn-ghost icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu /></button>
          <nav className="crumbs" aria-label="Breadcrumb">
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1;
              return (
                <span key={`${crumb.label}-${index}`} className="crumb">
                  {index > 0 ? <ChevronRight /> : null}
                  {last || !crumb.href ? <strong className="truncate">{crumb.label}</strong> : <Link href={crumb.href}>{crumb.label}</Link>}
                </span>
              );
            })}
          </nav>
          <button className="search-trigger" onClick={() => setPalette(true)} aria-label="Search bills, people and pages">
            <Search />
            <span>Search bills, people, pages</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          <span className="session-chip"><i />{session}</span>
        </header>
        <main className="content">{children}</main>
      </div>

      {help ? (
        <div className="sheet-backdrop" onClick={() => setHelp(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(event) => event.stopPropagation()}>
            <header><h2>Shortcuts</h2></header>
            <ul className="list">
              <li className="list-row"><span>g then b</span><span>Bills</span></li>
              <li className="list-row"><span>g then t</span><span>Tasks</span></li>
              <li className="list-row"><span>g then c</span><span>Calendar</span></li>
              <li className="list-row"><span>g then d</span><span>Dashboard</span></li>
              <li className="list-row"><span>n</span><span>New task</span></li>
              <li className="list-row"><span>e</span><span>Focus the bill note</span></li>
              <li className="list-row"><span>?</span><span>This list</span></li>
              <li className="list-row"><span>/</span><span>Search</span></li>
            </ul>
            <button type="button" className="btn" onClick={() => setHelp(false)}>Close</button>
          </div>
        </div>
      ) : null}

      <CommandPalette open={palette} onOpenChange={setPalette} groups={groups} pathname={pathname} />
    </div>
  );
}
