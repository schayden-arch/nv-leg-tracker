"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell, CalendarDays, CheckSquare, ChevronRight, FolderKanban, History, Landmark, LayoutDashboard, Menu,
  Newspaper, NotebookPen, ScrollText, Search, Users, X, type LucideIcon,
} from "lucide-react";
import { NAV, titleFor, type NavGroup } from "@/lib/nav";
import { CommandPalette } from "@/components/command-palette";
import { initials } from "@/lib/palette";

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

export function AppShell({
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
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const crumbs = titleFor(pathname);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette((open) => !open);
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        setPalette(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
                <button className="btn btn-ghost icon-btn spacer-left" style={{ marginLeft: "auto" }} onClick={() => setDrawer(false)} aria-label="Close menu"><X /></button>
              </div>
              <NavList groups={groups} pathname={pathname} onNavigate={() => setDrawer(false)} layoutId="drawer-active" />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <div className="main">
        <header className="topbar glass">
          <button className="btn btn-ghost icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu /></button>
          <div className="crumbs">
            {crumbs.parent ? (
              <>
                <span className="crumb-parent">{crumbs.parent}</span>
                <ChevronRight className="crumb-parent" />
              </>
            ) : null}
            <strong className="truncate">{crumbs.title}</strong>
          </div>
          <button className="search-trigger" onClick={() => setPalette(true)} aria-label="Search bills, people and pages">
            <Search />
            <span>Search bills, people, pages</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          <span className="session-chip"><i />{session}</span>
        </header>
        <main className="content">{children}</main>
      </div>

      <CommandPalette open={palette} onOpenChange={setPalette} groups={groups} />
    </div>
  );
}
