"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig, useDragControls } from "framer-motion";
import { ChevronRight, ChevronsUpDown, Grid2x2, LogOut, X } from "lucide-react";
import { crumbsFor, NAV, TABS, type NavGroup } from "@/lib/nav";
import { MotionIcon, motionIconName } from "@/components/motion-icons";
import { CommandPalette } from "@/components/command-palette";
import { BackToList, BillPager, useBillTravel } from "@/components/bill-pager";
import { DeskFiller } from "@/components/desk-filler";
import { CrumbProvider, useCrumbRecord } from "@/components/record-crumb";
import { Toaster } from "@/components/toaster";
import { Popover } from "@/components/popover";
import { ChangePassword } from "@/components/change-password";
import { LiquidMotion } from "@/components/liquid-motion";
import { signOut } from "@/lib/login-actions";
import { PROJECTS, projectFor, SUITE } from "@/lib/suite";
import { initials } from "@/lib/palette";
import { shortcutFor } from "@/lib/shortcuts";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Rendering this page records your visit, so it is never loaded ahead of time. */
const MARKS_SEEN = "/changes";

function plainClick(event: React.MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function NavList({ groups, pathname, onGo }: { groups: NavGroup[]; pathname: string; onGo: (href: string) => void }) {
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState("");
  const [spot, setSpot] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
    const nav = box.current;
    if (!nav) return;
    const place = () => {
      const link = nav.querySelector<HTMLElement>(".nav-link.active");
      setSpot(link ? { x: link.offsetLeft, y: link.offsetTop, w: link.offsetWidth, h: link.offsetHeight } : null);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(nav);
    return () => watch.disconnect();
  }, [pathname]);

  return (
    <nav className="nav" aria-label="Main" ref={box} data-pill={spot ? "" : undefined}>
      {spot ? <span className="nav-pill" aria-hidden="true" style={{ ["--x" as string]: `${spot.x}px`, ["--y" as string]: `${spot.y}px`, ["--w" as string]: `${spot.w}px`, ["--h" as string]: `${spot.h}px` }} /> : null}
      {groups.map((group) => (
        <div key={group.label} className="nav-group">
          <div className="eyebrow">{group.label}</div>
          {group.items.map((item) => {
            const icon = motionIconName(item.icon);
            if (item.soon) {
              return (
                <span key={item.href} className="nav-link nav-soon" aria-disabled="true" title="Not built yet">
                  <MotionIcon name={icon} />
                  {item.label}
                  <span className="soon">Soon</span>
                </span>
              );
            }
            const active = isActive(pathname, item.href);
            return (
              <Link key={item.href} href={item.href} prefetch={near === item.href && item.href !== MARKS_SEEN ? true : null} onPointerEnter={() => setNear(item.href)} onFocus={() => setNear(item.href)} title={item.label} className={`nav-link ${active ? "active" : ""}`} onClick={(event) => { if (plainClick(event)) onGo(item.href); }} aria-current={active ? "page" : undefined}>
                <MotionIcon name={icon} active={active} />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

const SPRING = { type: "spring", stiffness: 380, damping: 38, mass: 0.9 } as const;

function Mark({ mark, name, tagline }: { mark: string; name: string; tagline: string }) {
  return (
    <>
      <span className="brand-mark">{mark}</span>
      <span className="brand-text"><strong>{name}</strong><small>{tagline}</small></span>
    </>
  );
}

/** Names the open project and moves between projects. */
function Switcher({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = projectFor(pathname) || PROJECTS[0];
  useEffect(() => setOpen(false), [pathname]);
  return (
    <div className="switcher" ref={box}>
      <button type="button" className="brand" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Mark mark={current.mark} name={current.name} tagline={current.tagline} />
        <ChevronsUpDown className="brand-chevron" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} label="Switch project" boundary={box} className="switcher-pop">
        {PROJECTS.map((project) => (
          <Link key={project.id} href={project.href} className="menu-item" aria-current={project.id === current.id ? "true" : undefined}><span className="brand-mark sm">{project.mark}</span>{project.name}</Link>
        ))}
        <Link href={SUITE.home} className="menu-item"><Grid2x2 />All projects</Link>
      </Popover>
    </div>
  );
}

/** The offline copies of hearing pages leave the device with you. */
function forgetOffline() {
  if ("caches" in window) void caches.delete("bill-desk-packet");
}

function Account({ viewer, via }: { viewer: string; via: Via }) {
  return (
    <div className="sidebar-foot">
      <span className="avatar sm">{initials(viewer)}</span>
      <span className="who">
        <strong className="truncate">{viewer}</strong>
        <span>{via === "local" ? "Local preview, not signed in" : via === "grok" ? "Signed in with Grok" : "Signed in"}</span>
      </span>
      {via === "password" ? <ChangePassword email={viewer} /> : null}
      {via === "password" ? (
        <form action={signOut} onSubmit={forgetOffline}><button type="submit" className="btn btn-ghost icon-btn" aria-label="Sign out" title="Sign out"><LogOut /></button></form>
      ) : null}
    </div>
  );
}

/** Phone navigation. A glass bar with a lens that slides to the open tab. */
function TabBar({ pathname, moreOpen, onMore, onGo }: { pathname: string; moreOpen: boolean; onMore: () => void; onGo: (href: string) => void }) {
  const current = TABS.find((tab) => isActive(pathname, tab.href));
  const more = moreOpen || !current;
  const spot = more ? TABS.length : TABS.indexOf(current!);
  return (
    <nav className="tabbar lg-glass" aria-label="Main" data-lens="">
      <span className="tab-lens" aria-hidden="true" style={{ ["--at" as string]: spot }} />
      {TABS.map((tab) => {
        const active = !moreOpen && tab === current;
        return (
          <Link key={tab.href} href={tab.href} prefetch className={`tab ${active ? "active" : ""}`} onClick={(event) => { if (plainClick(event)) onGo(tab.href); }} aria-current={active ? "page" : undefined}>
            <MotionIcon name={motionIconName(tab.icon)} active={active} />
            <span>{tab.label}</span>
          </Link>
        );
      })}
      <button type="button" className={`tab ${more ? "active" : ""}`} onClick={onMore} aria-haspopup="dialog" aria-expanded={moreOpen}>
        <MotionIcon name="menu" active={more} />
        <span>More</span>
      </button>
    </nav>
  );
}

type Via = "password" | "grok" | "local";

export function AppShell(props: {
  viewer: string;
  via: Via;
  session: string;
  groups?: NavGroup[];
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
    <CrumbProvider>
      <Toaster>
        <LiquidMotion />
        <DeskFiller />
        <div className="lg-sky" aria-hidden="true" />
        <ShellBody {...props} />
      </Toaster>
    </CrumbProvider>
    </MotionConfig>
  );
}

function ShellBody({
  viewer,
  via,
  session,
  groups = NAV,
  children,
}: {
  viewer: string;
  via: Via;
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
  const sheetDrag = useDragControls();
  const buffer = useRef("");
  const armTimer = useRef<number | null>(null);
  const travel = useBillTravel(record?.bill);
  const parent = record?.parentLabel ? { label: record.parentLabel, href: record.parentHref } : undefined;
  const crumbs = crumbsFor(pathname, record ? { title: record.title, parent } : undefined);
  if (travel.trail?.label) crumbs.splice(1, 0, { label: travel.trail.label, href: travel.trail.href });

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

  // The menu answers the tap at once. The page follows when it is ready.
  const [heading, setHeading] = useState<string | null>(null);
  useEffect(() => { setDrawer(false); setHeading(null); }, [pathname]);
  useEffect(() => {
    if (!heading) return;
    const timer = window.setTimeout(() => setHeading(null), 6000);
    return () => window.clearTimeout(timer);
  }, [heading]);
  const place = heading ?? pathname;

  if (pathname === SUITE.home) {
    return (
      <div className="suite">
        <header className="suite-bar">
          <span className="brand"><Mark mark={SUITE.mark} name={SUITE.name} tagline="Projects" /></span>
          <Account viewer={viewer} via={via} />
        </header>
        <main className="suite-main">{children}</main>
      </div>
    );
  }

  return (
    <div className="app">
      <a className="skip" href="#content">Skip to content</a>
      <aside className="sidebar lg-glass">
        <Switcher pathname={pathname} />
        <NavList groups={groups} pathname={place} onGo={setHeading} />
        <Account viewer={viewer} via={via} />
      </aside>

      <AnimatePresence>
        {drawer ? (
          <>
            <motion.div className="drawer-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside
              className="drawer lg-glass"
              role="dialog"
              aria-modal="true"
              aria-label="All pages"
              initial={{ y: "105%" }}
              animate={{ y: 0 }}
              exit={{ y: "105%" }}
              transition={SPRING}
              drag="y"
              dragControls={sheetDrag}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.9 }}
              onDragEnd={(_, info) => { if (info.offset.y > 90 || info.velocity.y > 500) setDrawer(false); }}
            >
              <div className="drawer-grab" onPointerDown={(event) => sheetDrag.start(event)}>
                <i />
                <Link href={SUITE.home} className="btn btn-sm"><Grid2x2 />All projects</Link>
                <button className="btn btn-ghost icon-btn spacer-left" onClick={() => setDrawer(false)} aria-label="Close menu"><X /></button>
              </div>
              <NavList groups={groups} pathname={place} onGo={(href) => { setHeading(href); setDrawer(false); }} />
              <Account viewer={viewer} via={via} />
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      <div className="main">
        <div className="desk-sheet">
        <header className="topbar">
          <div className="bar-lead lg-glass" data-lens="">
          {record?.bill ? <BackToList travel={travel} /> : null}
          <nav className="crumbs" aria-label="Breadcrumb">
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1;
              return (
                <span key={`${crumb.label}-${index}`} className="crumb">
                  {index > 0 ? <ChevronRight /> : null}
                  {last || !crumb.href ? <strong className="truncate">{crumb.label}</strong> : <Link href={crumb.href} onClick={(event) => {
                    // The list the bill came from opens at that bill, after any edit is saved.
                    if (!travel.trail || crumb.href !== travel.trail.href || !plainClick(event)) return;
                    event.preventDefault();
                    travel.back();
                  }}>{crumb.label}</Link>}
                </span>
              );
            })}
          </nav>
          </div>
          <div className="bar-tools lg-glass" data-lens="">
          {record?.bill ? <BillPager travel={travel} /> : null}
          <button className="search-trigger" onClick={() => setPalette(true)} aria-label="Search bills, people and pages">
            <MotionIcon name="search" />
            <span>Search bills, people, pages</span>
            <kbd className="kbd">⌘K</kbd>
          </button>
          <span className="session-chip"><i />{session}</span>
          </div>
        </header>
        <div className="top-fade" aria-hidden="true" />
        <main className="content" id="content" tabIndex={-1}>{children}</main>
        </div>
      </div>

      <TabBar pathname={place} onGo={(href) => { setHeading(href); setDrawer(false); }} moreOpen={drawer} onMore={() => setDrawer((open) => !open)} />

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
              <li className="list-row"><span>← and →</span><span>Previous and next bill</span></li>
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
